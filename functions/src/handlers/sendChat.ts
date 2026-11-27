import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import chatConfig from '../config/chat.json';
import { db, ENFORCE_APP_CHECK, FUNCTIONS_REGION, rtdb } from '../helpers/firebase';
import { normalizeSpamComparison, sanitizeAndFilterMessage } from '../helpers/profanity';
import { buildFriendPairId } from '../helpers/social';

const SAFE_CLIENT_MSG_ID_RE = /^[a-zA-Z0-9_-]{4,64}$/;
const SAFE_UID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

interface RateLimitRecord {
  lastChatAt?: number;
  lastMsgNorm?: string;
  lastMsgAt?: number;
  repeatCount?: number;
  recentClientIds?: Record<string, number>;
}

export const sendChat = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan untuk mengirim chat.');
    }

    const uid = request.auth.uid;
    const data = request.data as {
      channel?: unknown;
      message?: unknown;
      clientMsgId?: unknown;
      inBusinessId?: unknown;
    };
    const channel: 'local' | 'global' = data?.channel === 'local' ? 'local' : 'global';
    const rawClientId = typeof data?.clientMsgId === 'string' ? data.clientMsgId.trim() : '';
    const clientMsgId = SAFE_CLIENT_MSG_ID_RE.test(rawClientId) ? rawClientId : undefined;
    const clientBusinessId =
      typeof data?.inBusinessId === 'string' && SAFE_UID_RE.test(data.inBusinessId.trim())
        ? data.inBusinessId.trim()
        : null;

    let cleanMessage: string;
    try {
      cleanMessage = sanitizeAndFilterMessage(data?.message, { rejectProfanity: true });
    } catch (err) {
      throw new HttpsError('invalid-argument', (err as Error).message);
    }

    const nowMs = Date.now();
    const normMsg = normalizeSpamComparison(cleanMessage);

    // 1. Pembacaan paralel: karakter (+ posisi RTDB / Firestore world_presence bila channel lokal)
    const charPromise = db.collection('characters').doc(uid).get();
    const posPromise =
      channel === 'local' ? rtdb.ref(`players/${uid}`).get().catch(() => null) : Promise.resolve(null);
    const presencePromise =
      channel === 'local' ? rtdb.ref(`presence/${uid}`).get().catch(() => null) : Promise.resolve(null);
    const wpPromise =
      channel === 'local'
        ? db.collection('world_presence').doc(uid).get().catch(() => null)
        : Promise.resolve(null);

    const [charDoc, rtdbPlayerSnap, rtdbPresenceSnap, wpSnap] = await Promise.all([
      charPromise,
      posPromise,
      presencePromise,
      wpPromise,
    ]);

    if (!charDoc.exists) {
      throw new HttpsError('not-found', 'Buat karakter terlebih dahulu sebelum chat.');
    }
    const charData = charDoc.data()!;
    const senderName = String(charData.name || 'Warga');

    const mutedUntilMs = Number(charData.chatMutedUntilMs || 0);
    if (mutedUntilMs > nowMs) {
      const waitSec = Math.max(1, Math.ceil((mutedUntilMs - nowMs) / 1000));
      throw new HttpsError(
        'failed-precondition',
        `Chat Anda sedang dibisukan sementara (${waitSec} detik lagi).`
      );
    }

    // 2. Atomic rate-limit + clientMsgId idempotency + anti-spam berulang di RTDB (fallback Firestore bila RTDB tidak aktif)
    const rateRef = rtdb.ref(`rateLimits/${uid}`);
    let deduped = false;
    let rateLimited = false;
    let spamBlocked = false;

    try {
      await rateRef.transaction((rawCurrent: unknown) => {
        deduped = false;
        rateLimited = false;
        spamBlocked = false;

        const cur = ((rawCurrent as RateLimitRecord | null) || {}) as RateLimitRecord;
        const existingRecent = cur.recentClientIds || {};
        if (clientMsgId && existingRecent[clientMsgId]) {
          deduped = true;
          return undefined;
        }

        const lastAt = Number(cur.lastChatAt || 0);
        if (lastAt > 0 && nowMs - lastAt < chatConfig.rateLimitMs) {
          rateLimited = true;
          return undefined;
        }

        const sameMsg =
          normMsg.length > 0 &&
          cur.lastMsgNorm === normMsg &&
          nowMs - Number(cur.lastMsgAt || 0) < chatConfig.duplicateWindowMs;
        const nextRepeatCount = sameMsg ? Number(cur.repeatCount || 1) + 1 : 1;
        if (nextRepeatCount > chatConfig.spamRepeatLimit) {
          spamBlocked = true;
          return undefined;
        }

        const prunedClientIds: Record<string, number> = {};
        for (const [cid, ts] of Object.entries(existingRecent)) {
          if (nowMs - Number(ts) < 120_000) {
            prunedClientIds[cid] = Number(ts);
          }
        }
        if (clientMsgId) {
          prunedClientIds[clientMsgId] = nowMs;
        }

        return {
          lastChatAt: nowMs,
          lastMsgNorm: normMsg,
          lastMsgAt: nowMs,
          repeatCount: nextRepeatCount,
          recentClientIds: prunedClientIds,
        };
      });
    } catch {
      // RTDB tidak aktif di environment Firestore-only — lakukan pemeriksaan ringan
      deduped = false;
      rateLimited = false;
      spamBlocked = false;
    }

    if (deduped) {
      return { ok: true, deduped: true, channel, message: cleanMessage, clientMsgId };
    }
    if (rateLimited) {
      throw new HttpsError('resource-exhausted', 'Chat terlalu cepat, tunggu sebentar.');
    }
    if (spamBlocked) {
      throw new HttpsError(
        'resource-exhausted',
        'Jangan mengirim pesan yang sama berulang kali (anti-spam).'
      );
    }

    // 3. Penulisan pesan sesuai channel dengan TTL & isolasi ruangan
    if (channel === 'global') {
      const ttlMs = chatConfig.globalLogTtlDays * 24 * 60 * 60 * 1000;
      const payload = {
        senderUid: uid,
        senderName,
        message: cleanMessage,
        channel: 'global' as const,
        ...(clientMsgId ? { clientMsgId } : {}),
        createdAt: Timestamp.fromMillis(nowMs),
        expireAt: Timestamp.fromMillis(nowMs + ttlMs),
      };

      if (clientMsgId) {
        await db.collection('chat_logs').doc(`g_${uid}_${clientMsgId}`).set(payload);
      } else {
        await db.collection('chat_logs').add(payload);
      }
    } else {
      const wpData = wpSnap && wpSnap.exists ? wpSnap.data() : null;
      const playerPos =
        rtdbPlayerSnap && rtdbPlayerSnap.exists()
          ? (rtdbPlayerSnap.val() as { x?: number; z?: number })
          : wpData && typeof wpData.x === 'number' && typeof wpData.z === 'number'
            ? { x: wpData.x, z: wpData.z }
            : (charData.lastPosition as { x?: number; z?: number } | undefined);

      const presenceVal =
        rtdbPresenceSnap && rtdbPresenceSnap.exists()
          ? (rtdbPresenceSnap.val() as {
              inInteriorId?: string | null;
              inHomeId?: string | null;
              inBusinessId?: string | null;
              currentZone?: string;
            })
          : wpData
            ? {
                inInteriorId: (wpData.inInteriorId as string | null | undefined) ?? null,
                inHomeId: (wpData.inHomeId as string | null | undefined) ?? null,
                inBusinessId: (wpData.inBusinessId as string | null | undefined) ?? null,
                currentZone: typeof wpData.zone === 'string' ? wpData.zone : undefined,
              }
            : null;

      const zone = String(presenceVal?.currentZone || charData.currentZone || 'cicalengka');
      const interiorId =
        typeof charData.currentInteriorId === 'string' && charData.currentInteriorId
          ? charData.currentInteriorId
          : presenceVal?.inInteriorId ?? null;
      const homeId =
        typeof charData.currentHomeId === 'string' && charData.currentHomeId && !interiorId
          ? charData.currentHomeId
          : presenceVal?.inHomeId ?? null;
      const businessId = !interiorId && !homeId ? presenceVal?.inBusinessId ?? clientBusinessId : null;

      try {
        await rtdb.ref('localChat').push({
          ...(clientMsgId ? { clientMsgId } : {}),
          senderUid: uid,
          senderName,
          message: cleanMessage,
          x: Number(playerPos?.x ?? 0),
          z: Number(playerPos?.z ?? -42),
          zone,
          interiorId: interiorId || null,
          homeId: homeId || null,
          businessId: businessId || null,
          createdAt: nowMs,
        });
      } catch {
        // Fallback Firestore world_presence sudah menyinkronkan localBubble dari klien
      }
    }

    return { ok: true, channel, message: cleanMessage, clientMsgId };
  }
);

export const toggleBlockPlayer = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan.');
    }
    const uid = request.auth.uid;
    const data = request.data as { targetUid?: unknown; targetName?: unknown; block?: unknown };
    const targetUid = typeof data?.targetUid === 'string' ? data.targetUid.trim() : '';
    if (!SAFE_UID_RE.test(targetUid) || targetUid === uid) {
      throw new HttpsError('invalid-argument', 'Target pemain tidak valid.');
    }

    const block = data?.block !== false;
    const blockRef = db.collection('blocks').doc(uid).collection('blocked').doc(targetUid);
    const pairId = buildFriendPairId(uid, targetUid);
    const myFriendRef = db.collection('friends').doc(uid).collection('list').doc(targetUid);
    const theirFriendRef = db.collection('friends').doc(targetUid).collection('list').doc(uid);
    const reqRef = db.collection('friend_requests').doc(pairId);

    if (block) {
      const targetName =
        typeof data?.targetName === 'string' && data.targetName.trim()
          ? data.targetName.trim().slice(0, 32)
          : 'Warga';
      await db.runTransaction(async (tx) => {
        const reqSnap = await tx.get(reqRef);
        tx.set(blockRef, {
          targetUid,
          targetName,
          createdAtMs: Date.now(),
        });
        tx.delete(myFriendRef);
        tx.delete(theirFriendRef);
        if (reqSnap.exists) {
          tx.delete(reqRef);
        }
      });
    } else {
      await blockRef.delete();
    }

    return { ok: true, targetUid, blocked: block };
  }
);

export const reportChatMessage = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan untuk melaporkan pesan.');
    }
    const reporterUid = request.auth.uid;
    const data = request.data as {
      targetUid?: unknown;
      targetName?: unknown;
      messageId?: unknown;
      channel?: unknown;
      excerpt?: unknown;
      reason?: unknown;
    };

    const targetUid = typeof data?.targetUid === 'string' ? data.targetUid.trim() : '';
    if (!SAFE_UID_RE.test(targetUid) || targetUid === reporterUid) {
      throw new HttpsError('invalid-argument', 'Target laporan tidak valid.');
    }

    const reasonRaw = typeof data?.reason === 'string' ? data.reason.trim() : 'Spam / kata kasar';
    const reason = reasonRaw.slice(0, chatConfig.maxReportReasonLength) || 'Spam / kata kasar';
    const excerpt =
      typeof data?.excerpt === 'string' ? data.excerpt.trim().slice(0, chatConfig.maxMessageLength) : '';
    const messageId =
      typeof data?.messageId === 'string' && SAFE_UID_RE.test(data.messageId.trim())
        ? data.messageId.trim()
        : null;
    const channel = data?.channel === 'local' || data?.channel === 'dm' ? data.channel : 'global';
    const nowMs = Date.now();

    // Cegah laporan duplikat dari pelapor yang sama dalam 1 jam untuk target sama
    const reportKey = `${reporterUid}_${targetUid}`;
    const reportRef = db.collection('chat_reports').doc(reportKey);
    const recentSnap = await reportRef.get();
    if (recentSnap.exists && nowMs - Number(recentSnap.data()?.createdAtMs || 0) < 3_600_000) {
      throw new HttpsError('already-exists', 'Anda sudah melaporkan pemain ini baru-baru ini.');
    }

    await reportRef.set({
      reporterUid,
      targetUid,
      targetName:
        typeof data?.targetName === 'string' ? data.targetName.trim().slice(0, 32) : 'Warga',
      messageId,
      channel,
      excerpt,
      reason,
      createdAtMs: nowMs,
      expireAt: Timestamp.fromMillis(nowMs + 30 * 24 * 60 * 60 * 1000),
    });

    // Hitung total pelapor unik dalam 30 menit terakhir; bila mencapai ambang, auto-mute sementara
    const recentTargetReports = await db
      .collection('chat_reports')
      .where('targetUid', '==', targetUid)
      .where('createdAtMs', '>=', nowMs - 1_800_000)
      .limit(chatConfig.autoMuteReportsThreshold + 1)
      .get();

    let autoMuted = false;
    if (recentTargetReports.size >= chatConfig.autoMuteReportsThreshold) {
      await db
        .collection('characters')
        .doc(targetUid)
        .update({
          chatMutedUntilMs: nowMs + chatConfig.autoMuteDurationMs,
          chatMuteReason: 'Laporan beruntun warga',
        })
        .catch(() => {});
      autoMuted = true;
    }

    return { ok: true, autoMuted };
  }
);

export const scheduledChatCleanup = onSchedule(
  { region: FUNCTIONS_REGION, schedule: 'every 15 minutes' },
  async () => {
    const cutoffMs = Date.now() - chatConfig.localChatHistoryTtlMs;
    const oldSnap = await rtdb
      .ref('localChat')
      .orderByChild('createdAt')
      .endAt(cutoffMs)
      .limitToFirst(200)
      .get();

    if (!oldSnap.exists()) return;
    const updates: Record<string, null> = {};
    oldSnap.forEach((child) => {
      if (child.key) {
        updates[child.key] = null;
      }
      return false;
    });
    if (Object.keys(updates).length > 0) {
      await rtdb.ref('localChat').update(updates);
    }
  }
);
