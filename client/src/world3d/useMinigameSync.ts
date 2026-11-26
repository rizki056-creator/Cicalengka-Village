import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  buildMinigameNpcRoster,
  extractRoomJoinToken,
  generateMinigameRoomCode,
  getMinigameVenueById,
  isNpcParticipantUid,
  isShortRoomCode,
  type MinigameVenueDef,
} from '../../../functions/src/helpers/minigamesMultiplayer';
import { callClaimMinigameReward } from '../firebase/api';
import { auth, db, handleFirestoreError, OperationType } from '../firebase/config';
import { localSimulation } from '../firebase/localSimulation';
import type {
  CharacterDoc,
  MinigameBallState,
  MinigameParticipant,
  MinigameRewardClaimResult,
  MinigameRoomDoc,
  MinigameTeamId,
  ZoneId,
} from '../types/game';

const ROOM_STALE_TTL_MS = 15 * 60_000;
const ROOM_SYNC_THROTTLE_MS = 220;

export function createInitialBallState(venue: MinigameVenueDef): MinigameBallState {
  return {
    x: Number(venue.center.x.toFixed(2)),
    y: venue.kind === 'basket' ? 0.25 : 0.22,
    z: Number(venue.center.z.toFixed(2)),
    vx: 0,
    vy: 0,
    vz: 0,
    carrierUid: null,
    lastTouchUid: null,
    shotSeq: 0,
  };
}

function buildNpcParticipantsMap(
  venue: MinigameVenueDef,
  humanTeam: MinigameTeamId,
  nowMs: number
): Record<string, MinigameParticipant> {
  const roster = buildMinigameNpcRoster({ venue, humanTeam });
  const map: Record<string, MinigameParticipant> = {};
  for (const npc of roster) {
    map[npc.uid] = {
      uid: npc.uid,
      name: npc.name,
      team: npc.team,
      ready: true,
      joinedAtMs: nowMs,
      score: 0,
      lap: 1,
      checkpoint: 0,
      finishedAtMs: null,
      isNpc: true,
      npcRole: npc.role,
      ...(npc.motorModelId ? { motorModelId: npc.motorModelId } : {}),
      ...(npc.motorColor ? { motorColor: npc.motorColor } : {}),
    };
  }
  return map;
}

function clampNum(v: number, min: number, max: number): number {
  return Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : 0;
}

function sanitizeParticipantEntry(p: MinigameParticipant): MinigameParticipant {
  const clean: MinigameParticipant = {
    uid: p.uid,
    name: String(p.name || 'Pemain').slice(0, 40),
    team: p.team === 'b' ? 'b' : p.team === 'racer' ? 'racer' : 'a',
    ready: Boolean(p.ready),
    joinedAtMs: Number(p.joinedAtMs || 0),
    score: Math.max(0, Math.round(Number(p.score || 0))),
    lap: Math.max(1, Math.round(Number(p.lap || 1))),
    checkpoint: Math.max(0, Math.round(Number(p.checkpoint || 0))),
    finishedAtMs: typeof p.finishedAtMs === 'number' ? p.finishedAtMs : null,
  };
  if (typeof p.username === 'string' && p.username.length > 0) clean.username = p.username;
  if (typeof p.isNpc === 'boolean') clean.isNpc = p.isNpc;
  if (p.npcRole) clean.npcRole = p.npcRole;
  if (typeof p.motorModelId === 'string' && p.motorModelId.length > 0) clean.motorModelId = p.motorModelId;
  if (typeof p.motorColor === 'string' && p.motorColor.length > 0) clean.motorColor = p.motorColor;
  return clean;
}

function sanitizeParticipantsMap(
  participants: Record<string, MinigameParticipant>
): Record<string, MinigameParticipant> {
  const clean: Record<string, MinigameParticipant> = {};
  for (const [k, v] of Object.entries(participants)) {
    if (v && typeof v === 'object') {
      clean[k] = sanitizeParticipantEntry(v);
    }
  }
  return clean;
}

function sanitizeBallPayload(ball: MinigameBallState): MinigameBallState {
  const ballPayload: MinigameBallState = {
    x: Number(clampNum(ball.x, -145, 145).toFixed(2)),
    y: Number(clampNum(ball.y, -4, 48).toFixed(2)),
    z: Number(clampNum(ball.z, -145, 145).toFixed(2)),
    vx: Number(clampNum(ball.vx, -55, 55).toFixed(2)),
    vy: Number(clampNum(ball.vy, -55, 55).toFixed(2)),
    vz: Number(clampNum(ball.vz, -55, 55).toFixed(2)),
    carrierUid: ball.carrierUid ?? null,
    lastTouchUid: ball.lastTouchUid ?? null,
    shotSeq: Math.max(0, Math.min(999_999, Math.round(ball.shotSeq || 0))),
  };
  if (typeof ball.shotFromX === 'number') ballPayload.shotFromX = Number(clampNum(ball.shotFromX, -145, 145).toFixed(2));
  if (typeof ball.shotFromZ === 'number') ballPayload.shotFromZ = Number(clampNum(ball.shotFromZ, -145, 145).toFixed(2));
  if (typeof ball.shotTargetX === 'number') ballPayload.shotTargetX = Number(clampNum(ball.shotTargetX, -145, 145).toFixed(2));
  if (typeof ball.shotTargetY === 'number') ballPayload.shotTargetY = Number(clampNum(ball.shotTargetY, -4, 48).toFixed(2));
  if (typeof ball.shotTargetZ === 'number') ballPayload.shotTargetZ = Number(clampNum(ball.shotTargetZ, -145, 145).toFixed(2));
  if (typeof ball.shotScored === 'boolean') ballPayload.shotScored = ball.shotScored;
  if (typeof ball.shotPoints === 'number') ballPayload.shotPoints = ball.shotPoints;
  return ballPayload;
}

function sanitizeRoomWritePayload(room: MinigameRoomDoc): Record<string, unknown> {
  const normalizedCode =
    typeof room.roomCode === 'string' && /^[A-Z0-9]{4,12}$/.test(room.roomCode.trim().toUpperCase())
      ? room.roomCode.trim().toUpperCase()
      : null;
  return {
    id: room.id,
    ...(normalizedCode ? { roomCode: normalizedCode } : {}),
    venueId: room.venueId,
    kind: room.kind,
    zone: room.zone,
    hostUid: room.hostUid,
    hostName: room.hostName.slice(0, 40),
    title: room.title.slice(0, 60),
    status: room.status,
    mode: room.mode,
    participantUids: room.participantUids.slice(0, 10),
    participants: sanitizeParticipantsMap(room.participants),
    scoreA: clampNum(Math.round(room.scoreA || 0), 0, 500),
    scoreB: clampNum(Math.round(room.scoreB || 0), 0, 500),
    ball: sanitizeBallPayload(room.ball),
    lastEventText: (room.lastEventText || '').slice(0, 120),
    countdownEndsAtMs: room.countdownEndsAtMs ?? null,
    matchEndsAtMs: room.matchEndsAtMs ?? null,
    createdAtMs: room.createdAtMs,
    updatedAtMs: room.updatedAtMs,
    updatedByUid: room.updatedByUid,
    updatedAt: serverTimestamp(),
  };
}

function chooseBalancedTeam(room: MinigameRoomDoc): MinigameTeamId {
  if (room.kind === 'balap_motor') return 'racer';
  let countA = 0;
  let countB = 0;
  for (const uid of room.participantUids) {
    const p = room.participants[uid];
    if (p?.team === 'b') countB += 1;
    else countA += 1;
  }
  return countA <= countB ? 'a' : 'b';
}

export async function copyMinigameText(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback ke execCommand di bawah jika iframe memblokir clipboard API
  }
  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return copied;
    } catch {
      return false;
    }
  }
  return false;
}

export function useMinigameSync(params: {
  character: CharacterDoc | null;
  simActive: boolean;
  simRooms: MinigameRoomDoc[];
  serverOffsetMs: number;
  onNotify: (msg: string) => void;
}) {
  const { character, simActive, simRooms, serverOffsetMs, onNotify } = params;
  const uid = character?.uid ?? null;
  const [fsRooms, setFsRooms] = useState<MinigameRoomDoc[]>([]);
  const [claimedRewards, setClaimedRewards] = useState<Record<string, MinigameRewardClaimResult>>({});
  const [busy, setBusy] = useState(false);

  const lastWriteAtRef = useRef<number>(0);
  const roomsRef = useRef<MinigameRoomDoc[]>([]);
  const optimisticRoomsRef = useRef<Record<string, { room: MinigameRoomDoc; expiresAtMs: number }>>({});

  useEffect(() => {
    if (!uid || simActive || !auth.currentUser || auth.currentUser.uid !== uid) {
      setFsRooms([]);
      optimisticRoomsRef.current = {};
      return;
    }

    const q = query(
      collection(db, 'minigame_rooms'),
      where('status', 'in', ['lobby', 'countdown', 'playing', 'finished']),
      limit(25)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const nowWall = Date.now();
        const optMap = optimisticRoomsRef.current;
        const list = snap.docs
          .map((d) => {
            const raw = d.data() as Omit<MinigameRoomDoc, 'id'>;
            const serverRoom = {
              ...raw,
              id: d.id,
            } as MinigameRoomDoc;
            const opt = optMap[d.id];
            if (opt && nowWall < opt.expiresAtMs && opt.room.updatedAtMs > (serverRoom.updatedAtMs || 0)) {
              return opt.room;
            }
            if (opt && (serverRoom.updatedAtMs || 0) >= opt.room.updatedAtMs) {
              delete optMap[d.id];
            }
            return serverRoom;
          })
          .sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
        setFsRooms(list);
      },
      (err) => {
        if (err && typeof err === 'object' && 'code' in err && err.code === 'permission-denied') {
          try {
            handleFirestoreError(err, OperationType.LIST, 'minigame_rooms');
          } catch {
            // Biarkan loop 3D tetap berjalan
          }
        }
      }
    );

    return () => unsub();
  }, [simActive, uid]);

  const rooms = useMemo(() => {
    const raw = simActive ? simRooms : fsRooms;
    const now = Date.now() + serverOffsetMs;
    return raw.filter((room) => {
      if (!room || !room.id || !room.venueId) return false;
      const ageMs = now - Number(room.updatedAtMs || room.createdAtMs || now);
      if (room.status === 'finished' && ageMs > 5 * 60_000) return false;
      return ageMs <= ROOM_STALE_TTL_MS;
    });
  }, [fsRooms, serverOffsetMs, simActive, simRooms]);

  roomsRef.current = rooms;

  const activeRoom = useMemo(() => {
    if (!uid) return null;
    return rooms.find((r) => r.participantUids.includes(uid)) ?? null;
  }, [rooms, uid]);

  const setOptimisticRoom = useCallback((room: MinigameRoomDoc) => {
    optimisticRoomsRef.current[room.id] = {
      room,
      expiresAtMs: Date.now() + 2500,
    };
    const nextList = [...roomsRef.current];
    const idx = nextList.findIndex((r) => r.id === room.id);
    if (idx >= 0) nextList[idx] = room;
    else nextList.unshift(room);
    roomsRef.current = nextList;
  }, []);

  const persistFullRoom = useCallback(
    async (room: MinigameRoomDoc) => {
      if (simActive || localSimulation.isActive()) {
        localSimulation.upsertMinigameRoom(room);
        return;
      }
      if (!auth.currentUser) return;
      setOptimisticRoom(room);
      await setDoc(doc(db, 'minigame_rooms', room.id), sanitizeRoomWritePayload(room));
    },
    [setOptimisticRoom, simActive]
  );

  const patchRoom = useCallback(
    async (roomId: string, patch: Partial<MinigameRoomDoc>, immediate = false) => {
      if (!uid) return;
      const nowWall = Date.now();
      if (!immediate && nowWall - lastWriteAtRef.current < ROOM_SYNC_THROTTLE_MS) {
        return;
      }
      lastWriteAtRef.current = nowWall;

      const current = roomsRef.current.find((r) => r.id === roomId);
      if (!current || current.status === 'finished') return;

      const nowMs = nowWall + serverOffsetMs;
      const sanitizedPatch: Partial<MinigameRoomDoc> = { ...patch };
      if (typeof sanitizedPatch.lastEventText === 'string') {
        sanitizedPatch.lastEventText = sanitizedPatch.lastEventText.slice(0, 120);
      }
      if (typeof sanitizedPatch.scoreA === 'number') {
        sanitizedPatch.scoreA = clampNum(Math.round(sanitizedPatch.scoreA), 0, 500);
      }
      if (typeof sanitizedPatch.scoreB === 'number') {
        sanitizedPatch.scoreB = clampNum(Math.round(sanitizedPatch.scoreB), 0, 500);
      }
      if (sanitizedPatch.participants) {
        sanitizedPatch.participants = sanitizeParticipantsMap(sanitizedPatch.participants);
      }
      if (sanitizedPatch.ball) {
        sanitizedPatch.ball = sanitizeBallPayload(sanitizedPatch.ball);
      }

      const nextRoom: MinigameRoomDoc = {
        ...current,
        ...sanitizedPatch,
        updatedAtMs: Math.max(nowMs, (current.updatedAtMs || 0) + 1),
        updatedByUid: uid,
      };

      if (simActive || localSimulation.isActive()) {
        localSimulation.upsertMinigameRoom(nextRoom);
        return;
      }
      if (!auth.currentUser) return;

      setOptimisticRoom(nextRoom);
      if (immediate) {
        setFsRooms((prev) => {
          const idx = prev.findIndex((r) => r.id === roomId);
          if (idx < 0) return prev;
          const copy = [...prev];
          copy[idx] = nextRoom;
          return copy;
        });
      }

      const payload: Record<string, unknown> = {
        ...sanitizedPatch,
        updatedAtMs: nextRoom.updatedAtMs,
        updatedByUid: uid,
        updatedAt: serverTimestamp(),
      };
      await updateDoc(doc(db, 'minigame_rooms', roomId), payload).catch((err) => {
        console.warn('Gagal menyinkronkan room minigame:', (err as Error)?.message ?? err);
      });
    },
    [serverOffsetMs, setOptimisticRoom, simActive, uid]
  );

  const leaveRoom = useCallback(
    async (roomId: string) => {
      if (!uid) return;
      const room = roomsRef.current.find((r) => r.id === roomId);
      if (!room) return;
      const nextUids = room.participantUids.filter((id) => id !== uid);
      const nextParticipants = { ...room.participants };
      delete nextParticipants[uid];

      if (nextUids.length === 0) {
        if (simActive || localSimulation.isActive()) {
          localSimulation.deleteMinigameRoom(roomId);
          return;
        }
        if (auth.currentUser) {
          await deleteDoc(doc(db, 'minigame_rooms', roomId)).catch(() => {});
        }
        return;
      }

      const nextHostUid = nextUids.includes(room.hostUid) ? room.hostUid : nextUids[0];
      const nextHostName = nextParticipants[nextHostUid]?.name || room.hostName;
      const nextBall =
        room.ball.carrierUid === uid ? { ...room.ball, carrierUid: null } : room.ball;
      const nowMs = Date.now() + serverOffsetMs;

      await persistFullRoom({
        ...room,
        hostUid: nextHostUid,
        hostName: nextHostName,
        mode: nextUids.length > 1 ? 'multiplayer' : 'solo_practice',
        participantUids: nextUids,
        participants: nextParticipants,
        ball: nextBall,
        lastEventText: `${character?.name ?? 'Pemain'} keluar dari room.`,
        updatedAtMs: nowMs,
        updatedByUid: uid,
      }).catch(() => {});
    },
    [character?.name, persistFullRoom, serverOffsetMs, simActive, uid]
  );

  const buildFreshSoloRoom = useCallback(
    (venue: MinigameVenueDef, customTitle?: string): MinigameRoomDoc | null => {
      if (!character || !uid) return null;
      const nowMs = Date.now() + serverOffsetMs;
      const roomId = `mg_${venue.id}_${uid.slice(0, 6)}_${nowMs.toString(36)}`;
      const roomCode = generateMinigameRoomCode(6);
      const humanTeam: MinigameTeamId = venue.kind === 'balap_motor' ? 'racer' : 'a';
      const firstParticipant: MinigameParticipant = {
        uid,
        name: character.name,
        ...(character.username ? { username: character.username } : {}),
        team: humanTeam,
        ready: true,
        joinedAtMs: nowMs,
        score: 0,
        lap: 1,
        checkpoint: 0,
        finishedAtMs: null,
      };
      const npcMap = buildNpcParticipantsMap(venue, humanTeam, nowMs);

      return {
        id: roomId,
        roomCode,
        venueId: venue.id,
        kind: venue.kind,
        zone: venue.zone as ZoneId,
        hostUid: uid,
        hostName: character.name,
        title: (customTitle?.trim() || venue.shortName).slice(0, 56),
        status: 'lobby',
        mode: 'solo_practice',
        participantUids: [uid],
        participants: {
          [uid]: firstParticipant,
          ...npcMap,
        },
        scoreA: 0,
        scoreB: 0,
        ball: createInitialBallState(venue),
        lastEventText: 'Siap main Solo lawan NPC atau tunggu pemain lain bergabung.',
        countdownEndsAtMs: null,
        matchEndsAtMs: null,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
        updatedByUid: uid,
      };
    },
    [character, serverOffsetMs, uid]
  );

  const transitionRoomToCountdown = useCallback(
    async (room: MinigameRoomDoc) => {
      if (!uid) return;
      const venue = getMinigameVenueById(room.venueId);
      if (!venue) return;

      const nowMs = Date.now() + serverOffsetMs;
      const isSoloHuman = room.participantUids.length <= 1;
      const hostTeam: MinigameTeamId =
        room.participants[uid]?.team ?? (venue.kind === 'balap_motor' ? 'racer' : 'a');

      const resetParticipants: Record<string, MinigameParticipant> = {};
      for (const pid of room.participantUids) {
        const p = room.participants[pid];
        if (!p) continue;
        resetParticipants[pid] = {
          ...p,
          score: 0,
          lap: 1,
          checkpoint: 0,
          finishedAtMs: null,
        };
      }

      if (isSoloHuman) {
        const npcMap = buildNpcParticipantsMap(venue, hostTeam, nowMs);
        Object.assign(resetParticipants, npcMap);
      }

      const countdownDurationMs = 3600;
      const nextBall = createInitialBallState(venue);
      const nextMode = room.participantUids.length > 1 ? 'multiplayer' : 'solo_practice';
      const nextEvent =
        room.participantUids.length > 1
          ? 'Bersiap! Pertandingan multiplayer segera dimulai!'
          : 'Bersiap! Pertandingan Solo vs Lawan NPC segera dimulai!';
      const countdownEndsAtMs = nowMs + countdownDurationMs;
      const matchEndsAtMs = nowMs + countdownDurationMs + venue.durationSec * 1000;

      const cleanParticipants = sanitizeParticipantsMap(resetParticipants);
      const cleanBall = sanitizeBallPayload(nextBall);

      const countdownRoom: MinigameRoomDoc = {
        ...room,
        status: 'countdown',
        mode: nextMode,
        participants: cleanParticipants,
        scoreA: 0,
        scoreB: 0,
        ball: cleanBall,
        lastEventText: nextEvent.slice(0, 120),
        countdownEndsAtMs,
        matchEndsAtMs,
        updatedAtMs: Math.max(nowMs, (room.updatedAtMs || 0) + 1),
        updatedByUid: uid,
      };

      if (simActive || localSimulation.isActive()) {
        localSimulation.upsertMinigameRoom(countdownRoom);
        return;
      }
      if (!auth.currentUser) return;

      setOptimisticRoom(countdownRoom);
      setFsRooms((prev) => {
        const idx = prev.findIndex((r) => r.id === room.id);
        if (idx < 0) return [countdownRoom, ...prev];
        const copy = [...prev];
        copy[idx] = countdownRoom;
        return copy;
      });

      await updateDoc(doc(db, 'minigame_rooms', room.id), {
        status: 'countdown',
        mode: nextMode,
        participants: cleanParticipants,
        scoreA: 0,
        scoreB: 0,
        ball: cleanBall,
        lastEventText: countdownRoom.lastEventText,
        countdownEndsAtMs,
        matchEndsAtMs,
        updatedAtMs: countdownRoom.updatedAtMs,
        updatedByUid: uid,
        updatedAt: serverTimestamp(),
      });
    },
    [serverOffsetMs, setOptimisticRoom, simActive, uid]
  );

  const createRoom = useCallback(
    async (venueId: string, customTitle?: string): Promise<MinigameRoomDoc | null> => {
      if (!character || !uid) return null;
      const venue = getMinigameVenueById(venueId);
      if (!venue) {
        onNotify('Venue arena tidak ditemukan.');
        return null;
      }

      setBusy(true);
      try {
        if (activeRoom) {
          await leaveRoom(activeRoom.id);
        }

        const newRoom = buildFreshSoloRoom(venue, customTitle);
        if (!newRoom) return null;

        await persistFullRoom(newRoom);
        onNotify(`Room "${newRoom.title}" dibuat! Bisa langsung main vs NPC atau tunggu pemain lain.`);
        return newRoom;
      } catch (err) {
        onNotify((err as Error)?.message || 'Gagal membuat room permainan.');
        return null;
      } finally {
        setBusy(false);
      }
    },
    [activeRoom, buildFreshSoloRoom, character, leaveRoom, onNotify, persistFullRoom, uid]
  );

  const startSoloVsNpc = useCallback(
    async (venueId: string, customTitle?: string): Promise<MinigameRoomDoc | null> => {
      if (!character || !uid) return null;
      const venue = getMinigameVenueById(venueId);
      if (!venue) {
        onNotify('Venue arena tidak ditemukan.');
        return null;
      }

      setBusy(true);
      try {
        if (activeRoom) {
          await leaveRoom(activeRoom.id);
        }

        const newRoom = buildFreshSoloRoom(venue, customTitle);
        if (!newRoom) return null;

        await persistFullRoom(newRoom);
        await transitionRoomToCountdown(newRoom);
        onNotify(`Memulai ${venue.shortName} vs NPC!`);
        return newRoom;
      } catch (err) {
        onNotify((err as Error)?.message || 'Gagal memulai pertandingan vs NPC.');
        return null;
      } finally {
        setBusy(false);
      }
    },
    [
      activeRoom,
      buildFreshSoloRoom,
      character,
      leaveRoom,
      onNotify,
      persistFullRoom,
      transitionRoomToCountdown,
      uid,
    ]
  );

  const joinResolvedRoom = useCallback(
    async (target: MinigameRoomDoc): Promise<{ ok: boolean; room: MinigameRoomDoc | null }> => {
      if (!character || !uid) return { ok: false, room: null };
      if (target.participantUids.includes(uid)) {
        return { ok: true, room: target };
      }

      const venue = getMinigameVenueById(target.venueId);
      const maxPlayers = venue?.maxPlayers ?? 10;
      if (target.participantUids.length >= maxPlayers) {
        onNotify('Room sudah penuh.');
        return { ok: false, room: null };
      }
      if (target.status === 'finished') {
        onNotify('Pertandingan di room ini sudah selesai.');
        return { ok: false, room: null };
      }

      setBusy(true);
      try {
        if (activeRoom && activeRoom.id !== target.id) {
          await leaveRoom(activeRoom.id);
        }

        const nowMs = Date.now() + serverOffsetMs;
        const team = chooseBalancedTeam(target);
        const participant: MinigameParticipant = {
          uid,
          name: character.name,
          ...(character.username ? { username: character.username } : {}),
          team,
          ready: true,
          joinedAtMs: nowMs,
          score: 0,
          lap: 1,
          checkpoint: 0,
          finishedAtMs: null,
        };
        const nextUids = [...target.participantUids, uid];
        const cleanedParticipants: Record<string, MinigameParticipant> = {};
        for (const [k, v] of Object.entries(target.participants)) {
          if (!isNpcParticipantUid(k) && !v?.isNpc) {
            cleanedParticipants[k] = v;
          }
        }
        cleanedParticipants[uid] = participant;

        const updatedRoom: MinigameRoomDoc = {
          ...target,
          mode: nextUids.length > 1 ? 'multiplayer' : 'solo_practice',
          participantUids: nextUids,
          participants: cleanedParticipants,
          lastEventText: `${character.name} bergabung ke pertandingan.`,
          updatedAtMs: nowMs,
          updatedByUid: uid,
        };

        await persistFullRoom(updatedRoom);
        onNotify(`Bergabung ke ${target.title}.`);
        return { ok: true, room: updatedRoom };
      } catch (err) {
        onNotify((err as Error)?.message || 'Gagal bergabung ke room.');
        return { ok: false, room: null };
      } finally {
        setBusy(false);
      }
    },
    [activeRoom, character, leaveRoom, onNotify, persistFullRoom, serverOffsetMs, uid]
  );

  const joinRoom = useCallback(
    async (roomId: string): Promise<boolean> => {
      if (!character || !uid) return false;
      const target = roomsRef.current.find((r) => r.id === roomId);
      if (!target) {
        onNotify('Room sudah tidak tersedia.');
        return false;
      }
      const res = await joinResolvedRoom(target);
      return res.ok;
    },
    [character, joinResolvedRoom, onNotify, uid]
  );

  const joinRoomByCode = useCallback(
    async (rawInput: string): Promise<{ ok: boolean; room: MinigameRoomDoc | null }> => {
      if (!character || !uid) return { ok: false, room: null };
      const token = extractRoomJoinToken(rawInput);
      if (!token) {
        onNotify('Masukkan Kode Room atau Link Room terlebih dahulu.');
        return { ok: false, room: null };
      }

      const upperToken = token.toUpperCase();
      let target: MinigameRoomDoc | null =
        roomsRef.current.find(
          (r) =>
            (typeof r.roomCode === 'string' && r.roomCode.toUpperCase() === upperToken) ||
            r.id === token ||
            r.id.toUpperCase() === upperToken
        ) ?? null;

      if (!target) {
        if (simActive || localSimulation.isActive()) {
          const simList = simRooms ?? [];
          target =
            simList.find(
              (r) =>
                (typeof r.roomCode === 'string' && r.roomCode.toUpperCase() === upperToken) ||
                r.id === token ||
                r.id.toUpperCase() === upperToken
            ) ?? null;
        } else if (auth.currentUser) {
          setBusy(true);
          try {
            if (isShortRoomCode(upperToken)) {
              const codeQuery = query(
                collection(db, 'minigame_rooms'),
                where('roomCode', '==', upperToken),
                limit(5)
              );
              const snap = await getDocs(codeQuery);
              const docs = snap.docs
                .map((d) => ({ ...(d.data() as Omit<MinigameRoomDoc, 'id'>), id: d.id } as MinigameRoomDoc))
                .sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
              target = docs.find((r) => r.status !== 'finished') ?? docs[0] ?? null;
            }
            if (!target && /^[a-zA-Z0-9_-]{1,128}$/.test(token)) {
              const roomSnap = await getDoc(doc(db, 'minigame_rooms', token));
              if (roomSnap.exists()) {
                target = {
                  ...(roomSnap.data() as Omit<MinigameRoomDoc, 'id'>),
                  id: roomSnap.id,
                } as MinigameRoomDoc;
              }
            }
          } catch (err) {
            if (err && typeof err === 'object' && 'code' in err && err.code === 'permission-denied') {
              try {
                handleFirestoreError(err, OperationType.GET, 'minigame_rooms');
              } catch {
                // Tampilkan pesan ramah di UI
              }
            }
            onNotify('Gagal mencari room. Periksa koneksi dan coba lagi.');
            return { ok: false, room: null };
          } finally {
            setBusy(false);
          }
        }
      }

      if (!target) {
        onNotify(`Room dengan kode "${upperToken}" tidak ditemukan atau sudah berakhir.`);
        return { ok: false, room: null };
      }

      if (target.participantUids.includes(uid)) {
        onNotify(`Kamu sudah tergabung di room "${target.title}".`);
        return { ok: true, room: target };
      }

      return joinResolvedRoom(target);
    },
    [character, joinResolvedRoom, onNotify, simActive, simRooms, uid]
  );

  const switchTeam = useCallback(
    async (roomId: string, nextTeam: 'a' | 'b') => {
      if (!uid) return;
      const room = roomsRef.current.find((r) => r.id === roomId);
      if (!room || room.status !== 'lobby' || room.kind === 'balap_motor') return;
      const me = room.participants[uid];
      if (!me || me.team === nextTeam) return;
      const venue = getMinigameVenueById(room.venueId);
      const nowMs = Date.now() + serverOffsetMs;

      let nextParticipants: Record<string, MinigameParticipant> = {
        ...room.participants,
        [uid]: { ...me, team: nextTeam },
      };
      if (room.participantUids.length === 1 && venue) {
        nextParticipants = {
          [uid]: { ...me, team: nextTeam },
          ...buildNpcParticipantsMap(venue, nextTeam, nowMs),
        };
      }

      await persistFullRoom({
        ...room,
        participants: nextParticipants,
        updatedAtMs: nowMs,
        updatedByUid: uid,
      }).catch(() => {});
    },
    [persistFullRoom, serverOffsetMs, uid]
  );

  const startMatch = useCallback(
    async (roomId: string) => {
      if (!uid) return;
      const room = roomsRef.current.find((r) => r.id === roomId);
      if (!room) return;
      if (room.hostUid !== uid) {
        onNotify('Hanya pembuat room yang dapat memulai pertandingan.');
        return;
      }

      setBusy(true);
      try {
        await transitionRoomToCountdown(room);
      } catch (err) {
        onNotify((err as Error)?.message || 'Gagal memulai pertandingan.');
      } finally {
        setBusy(false);
      }
    },
    [onNotify, transitionRoomToCountdown, uid]
  );

  const finishMatch = useCallback(
    async (roomId: string, reasonText?: string) => {
      if (!uid) return;
      const room = roomsRef.current.find((r) => r.id === roomId);
      if (!room || room.status === 'finished') return;
      const nowMs = Date.now() + serverOffsetMs;
      await persistFullRoom({
        ...room,
        status: 'finished',
        ball: {
          ...room.ball,
          carrierUid: null,
          vx: 0,
          vy: 0,
          vz: 0,
        },
        lastEventText: reasonText || 'Pertandingan selesai! Klaim hadiahmu sekarang.',
        updatedAtMs: nowMs,
        updatedByUid: uid,
      }).catch(() => {});
    },
    [persistFullRoom, serverOffsetMs, uid]
  );

  const claimReward = useCallback(
    async (roomId: string): Promise<MinigameRewardClaimResult | null> => {
      if (claimedRewards[roomId]) return claimedRewards[roomId];
      setBusy(true);
      try {
        const res = await callClaimMinigameReward(roomId);
        setClaimedRewards((prev) => ({ ...prev, [roomId]: res }));
        if (res.cappedDaily) {
          onNotify(`${res.placementLabel} · Batas hadiah harian 10x tercapai (Mood +${res.moodGain}).`);
        } else {
          onNotify(
            `${res.placementLabel} · Hadiah +Rp${res.moneyReward.toLocaleString('id-ID')}, Mood +${res.moodGain}, Fisik +${res.fisikGain}!`
          );
        }
        return res;
      } catch (err) {
        onNotify((err as Error)?.message || 'Gagal mengklaim hadiah arena.');
        return null;
      } finally {
        setBusy(false);
      }
    },
    [claimedRewards, onNotify]
  );

  return {
    rooms,
    activeRoom,
    claimedRewards,
    busy,
    createRoom,
    startSoloVsNpc,
    joinRoom,
    joinRoomByCode,
    leaveRoom,
    switchTeam,
    startMatch,
    finishMatch,
    patchRoom,
    claimReward,
  };
}
