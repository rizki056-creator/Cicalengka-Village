import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db, ENFORCE_APP_CHECK, FUNCTIONS_REGION } from '../helpers/firebase';
import {
  computeMinigameReward,
  getMinigameVenueById,
  getMinigameWibDayKey,
  hasNpcParticipants,
  MAX_REWARDED_MINIGAME_MATCHES_PER_DAY,
  type MinigameKind,
  type MinigameTeamId,
} from '../helpers/minigamesMultiplayer';
import { appendTransaction, GAME_DAY_DURATION_MS } from '../helpers/phase2';
import { calculateLazyStats } from '../helpers/stats';
import {
  applyCappedMoodGain,
  resolveEffectiveDecayRates,
  type MoodDailyTracker,
} from '../helpers/vitals';

export const claimMinigameReward = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan untuk mengklaim hadiah Arena.');
    }

    const uid = request.auth.uid;
    const reqData = (request.data && typeof request.data === 'object' ? request.data : {}) as Record<
      string,
      unknown
    >;
    const roomId = typeof reqData.roomId === 'string' ? reqData.roomId.trim() : '';
    if (!roomId || roomId.length > 80 || !/^[a-zA-Z0-9_-]+$/.test(roomId)) {
      throw new HttpsError('invalid-argument', 'ID room arena tidak valid.');
    }

    const roomRef = db.collection('minigame_rooms').doc(roomId);
    const charRef = db.collection('characters').doc(uid);
    const statsRef = db.collection('character_stats').doc(uid);
    const configRef = db.collection('config').doc('game');
    const claimRef = charRef.collection('minigame_claims').doc(roomId);

    const nowMs = Date.now();
    const now = Timestamp.fromMillis(nowMs);
    const wibDayKey = getMinigameWibDayKey(nowMs);

    const result = await db.runTransaction(async (tx) => {
      const [roomDoc, charDoc, statsDoc, configDoc, existingClaimDoc] = await Promise.all([
        tx.get(roomRef),
        tx.get(charRef),
        tx.get(statsRef),
        tx.get(configRef),
        tx.get(claimRef),
      ]);

      if (!roomDoc.exists) {
        throw new HttpsError('not-found', 'Room arena tidak ditemukan.');
      }
      if (!charDoc.exists || !statsDoc.exists) {
        throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
      }
      if (existingClaimDoc.exists) {
        const existingData = existingClaimDoc.data()!;
        return {
          ok: true,
          alreadyClaimed: true,
          roomId,
          moneyReward: Number(existingData.moneyReward || 0),
          moodGain: Number(existingData.moodGain || 0),
          fisikGain: Number(existingData.fisikGain || 0),
          placementLabel: String(existingData.placementLabel || 'Sudah Diklaim'),
          money: Number(charDoc.data()!.money || 0),
          cappedDaily: Boolean(existingData.cappedDaily),
        };
      }

      const room = roomDoc.data()!;
      if (room.status !== 'finished') {
        throw new HttpsError('failed-precondition', 'Pertandingan belum selesai.');
      }
      const participantUids = Array.isArray(room.participantUids)
        ? (room.participantUids as string[])
        : [];
      if (!participantUids.includes(uid)) {
        throw new HttpsError('permission-denied', 'Kamu bukan peserta pada room pertandingan ini.');
      }

      const venue = getMinigameVenueById(String(room.venueId || ''));
      const kind = (venue?.kind ?? room.kind ?? 'futsal') as MinigameKind;
      const participants = (room.participants && typeof room.participants === 'object'
        ? room.participants
        : {}) as Record<string, Record<string, unknown>>;
      const me = participants[uid] ?? {};
      const participantTeam = ((me.team as string) || (kind === 'balap_motor' ? 'racer' : 'a')) as MinigameTeamId;
      const mode = participantUids.length > 1 ? 'multiplayer' : 'solo_practice';
      const hasNpcOpponents = hasNpcParticipants(
        participants as Record<string, { isNpc?: boolean } | undefined>
      );

      const allStandingIds = Array.from(new Set([...participantUids, ...Object.keys(participants)]));
      const raceStandings = allStandingIds.map((pUid) => {
        const p = participants[pUid] ?? {};
        return {
          uid: pUid,
          finishedAtMs: typeof p.finishedAtMs === 'number' ? p.finishedAtMs : null,
          lap: Number(p.lap || 1),
          checkpoint: Number(p.checkpoint || 0),
        };
      });

      const evalResult = computeMinigameReward({
        kind,
        mode,
        hasNpcOpponents,
        uid,
        participantTeam,
        scoreA: Number(room.scoreA || 0),
        scoreB: Number(room.scoreB || 0),
        raceStandings,
      });

      const charData = charDoc.data()!;
      const statsData = statsDoc.data()!;
      const prevDayKey = String(charData.minigameRewardDayKey || '');
      const prevCountToday =
        prevDayKey === wibDayKey ? Number(charData.minigameRewardCountToday || 0) : 0;
      const cappedDaily = prevCountToday >= MAX_REWARDED_MINIGAME_MATCHES_PER_DAY;

      const moneyReward = cappedDaily ? 0 : evalResult.moneyReward;
      const moodGain = cappedDaily ? 2 : evalResult.moodGain;
      const fisikGain = cappedDaily ? 0.2 : evalResult.fisikGain;

      const rates = resolveEffectiveDecayRates(configDoc.exists ? configDoc.data() : null);
      const dayDurationMs = Number(configDoc.data()?.dayDurationMs ?? GAME_DAY_DURATION_MS);

      const currentStats = calculateLazyStats(
        {
          hunger: Number(statsData.hunger),
          thirst: Number(statsData.thirst),
          energy: Number(statsData.energy),
          health: typeof statsData.health === 'number' ? statsData.health : Number(charData.health ?? 100),
          hygiene: typeof statsData.hygiene === 'number' ? statsData.hygiene : Number(charData.hygiene ?? 100),
          mood: typeof statsData.mood === 'number' ? statsData.mood : Number(charData.mood ?? 80),
          lastCalculatedAtMs: (statsData.lastCalculatedAt as Timestamp).toMillis(),
        },
        nowMs,
        rates,
        {
          isHomeless: Boolean(charData.homeless),
          protectLegacyFaint: typeof charData.policyVersion !== 'number',
        }
      );

      const moodTracker = (charData.moodDailyTracker as MoodDailyTracker) ?? undefined;
      const moodResult = applyCappedMoodGain({
        currentMood: currentStats.mood,
        tracker: moodTracker,
        category: 'socialOrWorship',
        rawGain: moodGain,
        nowMs,
        dayDurationMs,
      });

      const currentMoney = Number(charData.money || 0);
      const nextMoney = currentMoney + moneyReward;
      const currentSkills = (charData.skills && typeof charData.skills === 'object'
        ? charData.skills
        : {}) as Record<string, number>;
      const nextFisik = Math.min(100, Number((Number(currentSkills.fisik || 0) + fisikGain).toFixed(2)));

      tx.update(charRef, {
        money: nextMoney,
        mood: moodResult.nextMood,
        moodDailyTracker: moodResult.tracker,
        'skills.fisik': nextFisik,
        minigameRewardDayKey: wibDayKey,
        minigameRewardCountToday: prevCountToday + (cappedDaily ? 0 : 1),
        updatedAt: now,
      });

      tx.set(
        statsRef,
        {
          hunger: currentStats.hunger,
          thirst: currentStats.thirst,
          energy: currentStats.energy,
          health: currentStats.health,
          hygiene: currentStats.hygiene,
          mood: moodResult.nextMood,
          lastCalculatedAt: now,
        },
        { merge: true }
      );

      if (moneyReward > 0) {
        appendTransaction(tx, db, uid, {
          type: 'income',
          category: 'minigame_arena',
          amount: moneyReward,
          balanceAfter: nextMoney,
          description: `${venue?.shortName ?? 'Arena'}: ${evalResult.placementLabel}`,
          nowMs,
        });
      }

      tx.set(claimRef, {
        uid,
        roomId,
        venueId: String(room.venueId || ''),
        kind,
        mode,
        moneyReward,
        moodGain: moodResult.appliedGain,
        fisikGain,
        placementLabel: cappedDaily ? `${evalResult.placementLabel} (Batas Harian)` : evalResult.placementLabel,
        cappedDaily,
        claimedAtMs: nowMs,
      });

      return {
        ok: true,
        alreadyClaimed: false,
        roomId,
        moneyReward,
        moodGain: moodResult.appliedGain,
        fisikGain,
        placementLabel: cappedDaily ? `${evalResult.placementLabel} (Batas Harian)` : evalResult.placementLabel,
        money: nextMoney,
        cappedDaily,
      };
    });

    return result;
  }
);
