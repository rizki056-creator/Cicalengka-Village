import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  limitToLast,
  onDisconnect,
  onValue,
  query,
  ref,
  remove,
  serverTimestamp,
  set,
  update,
} from 'firebase/database';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query as fsQuery,
  serverTimestamp as fsServerTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import * as THREE from 'three';
import { callSavePosition } from '../firebase/api';
import { auth, db, rtdb } from '../firebase/config';
import { localSimulation } from '../firebase/localSimulation';
import type {
  CharacterDoc,
  PlayerAnimState,
  RTDBLocalChat,
  RTDBPlayer,
  RTDBPresence,
  RTDBVehicle,
  ZoneId,
} from '../types/game';
import { ensureSafeSpawnPosition } from './layout/layoutHelpers';
import {
  computeLocalChatBubbles,
  computeVisibleLocalChatHistory,
  computeVisibleRemotePlayers,
  LOCAL_CHAT_HISTORY_TTL_MS,
  LOCAL_CHAT_MAX_HISTORY,
  type RemotePlayerAppearance,
} from './multiplayerCulling';
import {
  buildWorldPresenceWritePayload,
  mapWorldPresenceDoc,
} from './worldPresenceFirestore';
import {
  cullRemoteVehicles,
  getTabSessionId,
  normalizeAngleRad,
  type CulledRemoteVehicle,
} from './vehicles/vehicleMultiplayer';
import type { TurnSignalMode } from './vehicles/vehiclePhysics';
import {
  getZoneId,
  STATION_SPAWN,
} from './worldConstants';
import { PLAYER_CAPSULE_CONFIG } from './physicsConfig';

export type { RemotePlayerAppearance };

const FIRESTORE_MOVE_SYNC_MIN_MS = 900;
const FIRESTORE_IDLE_HEARTBEAT_MS = 15_000;

export interface SyncVehicleTransformPayload {
  vehicleId: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  vx: number;
  vz: number;
  speed: number;
  steerAngle: number;
  headlights: boolean;
  turnSignal: TurnSignalMode;
  hornAtMs: number;
  maxSpeed: number;
}

export interface ActiveVehicleSyncContext {
  drivingVehicleId?: string | null;
  passengerVehicleId?: string | null;
  passengerSeatIndex?: number;
  interiorRoomId?: string | null;
  inBusinessId?: string | null;
  localBubble?: string | null;
  localBubbleSeq?: number;
  highFreqSync?: boolean;
  onListenerLifecycle?: (event: 'attach' | 'detach') => void;
}

export function createMultiplayerListenerTracker() {
  let attachCount = 0;
  let detachCount = 0;
  let activeKey: string | null = null;

  return {
    syncKey(nextKey: string | null, subscribe: () => () => void): (() => void) | null {
      if (activeKey === nextKey) {
        return null;
      }
      if (activeKey !== null) {
        detachCount += 1;
      }
      activeKey = nextKey;
      if (!nextKey) return null;
      attachCount += 1;
      const unsub = subscribe();
      return () => {
        detachCount += 1;
        activeKey = null;
        unsub();
      };
    },
    getCounts() {
      return { attachCount, detachCount, activeKey };
    },
  };
}

export function useMultiplayerSync(
  character: CharacterDoc | null,
  playerPosRef: React.MutableRefObject<THREE.Vector3>,
  inHomeId: string | null = null,
  activeVehicleCtx?: ActiveVehicleSyncContext
) {
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [remotePlayers, setRemotePlayers] = useState<RTDBPlayer[]>([]);
  const [remoteVehicles, setRemoteVehicles] = useState<CulledRemoteVehicle[]>([]);
  const [rtdbVehiclesMap, setRtdbVehiclesMap] = useState<Record<string, RTDBVehicle>>({});
  const [rtdbVehiclesReady, setRtdbVehiclesReady] = useState(false);
  const [playerAppearances, setPlayerAppearances] = useState<Record<string, RemotePlayerAppearance>>({});
  const [localBubbles, setLocalBubbles] = useState<Record<string, string>>({});
  const [localChatHistory, setLocalChatHistory] = useState<RTDBLocalChat[]>([]);
  const [onlineCount, setOnlineCount] = useState(1);

  const tabSessionId = useMemo(() => getTabSessionId(), []);
  const uid = character?.uid ?? null;
  const drivingVehicleId = activeVehicleCtx?.drivingVehicleId ?? null;
  const passengerVehicleId = activeVehicleCtx?.passengerVehicleId ?? null;
  const passengerSeatIndex = activeVehicleCtx?.passengerSeatIndex ?? 1;
  const interiorRoomId = activeVehicleCtx?.interiorRoomId ?? null;
  const inBusinessId = activeVehicleCtx?.inBusinessId ?? null;
  const localBubble = activeVehicleCtx?.localBubble ?? null;
  const localBubbleSeq = activeVehicleCtx?.localBubbleSeq ?? 0;
  const highFreqSync = Boolean(activeVehicleCtx?.highFreqSync);

  const currentZone = character?.currentZone || 'cicalengka';
  const inTrain = Boolean(character?.activeTrip);
  const isHomeless = Boolean(character?.homeless);

  const initialSafePos =
    currentZone === 'cicalengka'
      ? ensureSafeSpawnPosition(character?.lastPosition ?? STATION_SPAWN, {
          isJailed: Boolean(character?.sentence?.active),
        }).position
      : character?.lastPosition ?? STATION_SPAWN;

  const latestPosRef = useRef({
    x: initialSafePos.x,
    y: initialSafePos.y,
    z: initialSafePos.z,
    rotY: initialSafePos.rotY ?? 0,
  });
  const latestInteriorPosRef = useRef<{ x: number; y: number; z: number; rotY: number }>({
    x: 0,
    y: PLAYER_CAPSULE_CONFIG.interiorFloorSpawnY,
    z: 0,
    rotY: 0,
  });
  const latestAnimRef = useRef<PlayerAnimState>('idle');
  const dirtyForSaveRef = useRef(false);
  const presenceMapRef = useRef<Record<string, RTDBPresence>>({});
  const rawPlayersRef = useRef<Record<string, RTDBPlayer>>({});
  const rawInteriorPlayersRef = useRef<Record<string, RTDBPlayer>>({});
  const rawVehiclesRef = useRef<Record<string, RTDBVehicle>>({});
  const rawRtdbChatsRef = useRef<RTDBLocalChat[]>([]);
  const rawFallbackChatsRef = useRef<RTDBLocalChat[]>([]);
  const rawFallbackChatHistoryRef = useRef<RTDBLocalChat[]>([]);
  const appearanceSigRef = useRef<string>('');
  const localChatSigRef = useRef<string>('');
  const lastVehicleUpdatedAtRef = useRef<Record<string, number>>({});
  const lastFsWriteAtRef = useRef<number>(0);
  const lastFsContextSigRef = useRef<string>('');
  const lastBubbleTimestampRef = useRef<{ text: string | null; seq: number; atMs: number | null }>({
    text: null,
    seq: 0,
    atMs: null,
  });
  const listenerAttachCountRef = useRef(0);
  const onListenerLifecycleRef = useRef(activeVehicleCtx?.onListenerLifecycle);
  onListenerLifecycleRef.current = activeVehicleCtx?.onListenerLifecycle;

  // Catat waktu terbit bubble lokal agar bertahan sesuai TTL di fallback Firestore
  if (
    localBubble !== lastBubbleTimestampRef.current.text ||
    localBubbleSeq !== lastBubbleTimestampRef.current.seq
  ) {
    lastBubbleTimestampRef.current = {
      text: localBubble,
      seq: localBubbleSeq,
      atMs: localBubble ? Date.now() + serverOffsetMs : null,
    };
  }

  const zoneOverrideRef = useRef<{ zone: ZoneId; untilMs: number } | null>(null);
  if (zoneOverrideRef.current && currentZone === zoneOverrideRef.current.zone) {
    zoneOverrideRef.current = null;
  }

  const getEffectiveZone = useCallback(
    (ctxZone: ZoneId): ZoneId => {
      const ov = zoneOverrideRef.current;
      if (ov && Date.now() < ov.untilMs) return ov.zone;
      if (ov) zoneOverrideRef.current = null;
      return ctxZone;
    },
    []
  );

  // Simpan referensi parameter terbaru untuk callback snapshot stabil tanpa re-attach listener
  const liveCtxRef = useRef({
    character,
    currentZone,
    inHomeId,
    inBusinessId,
    interiorRoomId,
    inTrain,
    isHomeless,
    drivingVehicleId,
    passengerVehicleId,
    passengerSeatIndex,
    serverOffsetMs,
    highFreqSync,
  });
  liveCtxRef.current = {
    character,
    currentZone: getEffectiveZone(currentZone),
    inHomeId,
    inBusinessId,
    interiorRoomId,
    inTrain,
    isHomeless,
    drivingVehicleId,
    passengerVehicleId,
    passengerSeatIndex,
    serverOffsetMs,
    highFreqSync,
  };

  const recomputeCulledEntities = useCallback(() => {
    const ctx = liveCtxRef.current;
    if (!ctx.character) return;
    const myPos = playerPosRef.current;
    const myZone = ctx.character.currentZone || 'cicalengka';
    const now = Date.now() + ctx.serverOffsetMs;

    const result = computeVisibleRemotePlayers({
      myUid: ctx.character.uid,
      myZone,
      myX: myPos.x,
      myZ: myPos.z,
      interiorRoomId: ctx.interiorRoomId,
      inHomeId: ctx.inHomeId,
      inBusinessId: ctx.inBusinessId,
      nowMs: now,
      rawPlayers: rawPlayersRef.current,
      rawInteriorPlayers: rawInteriorPlayersRef.current,
      presenceMap: presenceMapRef.current,
    });

    const culledVehicles =
      ctx.interiorRoomId || ctx.inHomeId || ctx.inBusinessId
        ? []
        : cullRemoteVehicles(rawVehiclesRef.current, {
            myUid: ctx.character.uid,
            myZone,
            myX: myPos.x,
            myZ: myPos.z,
            activeDriveVehicleId: ctx.drivingVehicleId,
            nowMs: now,
          });

    if (result.appearanceSignature !== appearanceSigRef.current) {
      appearanceSigRef.current = result.appearanceSignature;
      setPlayerAppearances(result.appearances);
    }

    const activeChats = rtdb ? rawRtdbChatsRef.current : rawFallbackChatHistoryRef.current;
    const activeBubblesSource = rtdb ? rawRtdbChatsRef.current : rawFallbackChatsRef.current;

    setLocalBubbles(
      computeLocalChatBubbles({
        messages: activeBubblesSource,
        myX: myPos.x,
        myZ: myPos.z,
        myZone,
        interiorRoomId: ctx.interiorRoomId,
        inHomeId: ctx.inHomeId,
        inBusinessId: ctx.inBusinessId,
        nowMs: now,
      })
    );

    const nextHistory = computeVisibleLocalChatHistory({
      messages: activeChats,
      myX: myPos.x,
      myZ: myPos.z,
      myZone,
      interiorRoomId: ctx.interiorRoomId,
      inHomeId: ctx.inHomeId,
      inBusinessId: ctx.inBusinessId,
      nowMs: now,
    });
    const nextChatSig = nextHistory
      .map((m) => `${m.id ?? ''}:${m.clientMsgId ?? ''}:${m.senderUid}:${m.createdAt}:${m.message}`)
      .join('|');
    if (nextChatSig !== localChatSigRef.current) {
      localChatSigRef.current = nextChatSig;
      setLocalChatHistory(nextHistory);
    }

    setOnlineCount(result.onlineCount);
    setRemotePlayers(result.remotePlayers);
    setRemoteVehicles(culledVehicles);
  }, [playerPosRef]);

  const flushFirestorePresence = useCallback((forceImmediate = false, zoneOverride?: ZoneId) => {
    if (rtdb) return;
    const ctx = liveCtxRef.current;
    if (!ctx.character) return;
    if (!auth.currentUser || auth.currentUser.uid !== ctx.character.uid) return;

    const effectiveZone = zoneOverride ?? getEffectiveZone(ctx.currentZone);
    const nowMs = Date.now();
    const bubbleState = lastBubbleTimestampRef.current;
    const contextSig = [
      effectiveZone,
      ctx.inHomeId ?? '',
      ctx.inBusinessId ?? '',
      ctx.interiorRoomId ?? '',
      ctx.inTrain ? '1' : '0',
      ctx.drivingVehicleId ?? '',
      ctx.passengerVehicleId ?? '',
      latestAnimRef.current,
      bubbleState.text ?? '',
      String(bubbleState.seq),
    ].join('|');

    const moveSyncMinMs = ctx.highFreqSync ? 220 : FIRESTORE_MOVE_SYNC_MIN_MS;
    const contextChanged = contextSig !== lastFsContextSigRef.current;
    if (
      !forceImmediate &&
      !contextChanged &&
      nowMs - lastFsWriteAtRef.current < moveSyncMinMs
    ) {
      return;
    }

    lastFsWriteAtRef.current = nowMs;
    lastFsContextSigRef.current = contextSig;

    const coords = ctx.interiorRoomId ? latestInteriorPosRef.current : latestPosRef.current;
    const seatIndex = ctx.drivingVehicleId
      ? 0
      : ctx.passengerVehicleId
        ? ctx.passengerSeatIndex
        : undefined;

    const payload = buildWorldPresenceWritePayload({
      character:
        effectiveZone === ctx.character.currentZone
          ? ctx.character
          : { ...ctx.character, currentZone: effectiveZone },
      x: coords.x,
      y: coords.y,
      z: coords.z,
      rotY: coords.rotY,
      anim: latestAnimRef.current,
      online: true,
      inTrain: ctx.inTrain,
      interiorRoomId: ctx.interiorRoomId,
      inHomeId: ctx.inHomeId,
      inBusinessId: ctx.inBusinessId,
      drivingVehicleId: ctx.drivingVehicleId,
      passengerVehicleId: ctx.passengerVehicleId,
      seatIndex,
      chatText: bubbleState.text,
      chatAtMs: bubbleState.atMs,
      updatedAtValue: fsServerTimestamp(),
    });

    setDoc(doc(db, 'world_presence', ctx.character.uid), payload).catch(() => {});
  }, [getEffectiveZone]);

  // Mode Realtime Database: hanya mount/unmount saat uid / tabSessionId berubah (tidak pernah detach saat stats/money/lastPosition berubah)
  useEffect(() => {
    if (!uid || !rtdb) {
      return;
    }
    const rtdbDb = rtdb;
    listenerAttachCountRef.current += 1;
    onListenerLifecycleRef.current?.('attach');

    const offsetRef = ref(rtdbDb, '.info/serverTimeOffset');
    const unsubOffset = onValue(offsetRef, (snap) => {
      if (typeof snap.val() === 'number') {
        setServerOffsetMs(snap.val());
      }
    });

    const connectedRef = ref(rtdbDb, '.info/connected');
    const presenceRef = ref(rtdbDb, `presence/${uid}`);
    const myPlayerRef = ref(rtdbDb, `players/${uid}`);

    const buildPresencePayload = (online: boolean) => {
      const ctx = liveCtxRef.current;
      const payload: Record<string, unknown> = {
        online,
        lastSeen: serverTimestamp(),
        inTrain: online ? ctx.inTrain : false,
        currentZone: ctx.currentZone,
        isHomeless: ctx.isHomeless,
        sessionId: tabSessionId,
      };
      if (online && ctx.inHomeId) {
        payload.inHomeId = ctx.inHomeId;
      }
      if (online && ctx.inBusinessId) {
        payload.inBusinessId = ctx.inBusinessId;
      }
      if (online && ctx.interiorRoomId) {
        payload.inInteriorId = ctx.interiorRoomId;
      }
      if (online && ctx.drivingVehicleId) {
        payload.drivingVehicleId = ctx.drivingVehicleId;
      }
      if (online && ctx.passengerVehicleId) {
        payload.passengerVehicleId = ctx.passengerVehicleId;
      }
      return payload;
    };

    const unsubConnected = onValue(connectedRef, (snap) => {
      if (snap.val() === true) {
        const ctx = liveCtxRef.current;
        const char = ctx.character;
        if (!char) return;

        onDisconnect(presenceRef).set(buildPresencePayload(false)).catch(() => {});
        onDisconnect(myPlayerRef).remove().catch(() => {});
        if (ctx.interiorRoomId) {
          onDisconnect(ref(rtdbDb, `interiors/${ctx.interiorRoomId}/players/${uid}`))
            .remove()
            .catch(() => {});
        }
        if (ctx.drivingVehicleId) {
          onDisconnect(ref(rtdbDb, `vehicles/${ctx.drivingVehicleId}`)).remove().catch(() => {});
        }
        if (ctx.passengerVehicleId) {
          onDisconnect(ref(rtdbDb, `vehicles/${ctx.passengerVehicleId}/passengers/${uid}`))
            .remove()
            .catch(() => {});
        }

        set(presenceRef, buildPresencePayload(true)).catch(() => {});

        const lp = latestPosRef.current;
        const playerPayload: Record<string, unknown> = {
          uid,
          name: char.name,
          gender: char.gender,
          skinColor: char.skinColor,
          hairColor: char.hairColor,
          shirtColor: char.shirtColor,
          pantsColor: char.pantsColor,
          x: Number(lp.x.toFixed(2)),
          y: Number(lp.y.toFixed(2)),
          z: Number(lp.z.toFixed(2)),
          rotY: Number(normalizeAngleRad(lp.rotY).toFixed(3)),
          anim: ctx.drivingVehicleId ? 'driving' : ctx.passengerVehicleId ? 'passenger' : 'idle',
          zone: getZoneId(lp.x, lp.z),
          currentZone: ctx.currentZone,
          updatedAt: Date.now() + ctx.serverOffsetMs,
        };
        if (ctx.drivingVehicleId) {
          playerPayload.vehicleId = ctx.drivingVehicleId;
          playerPayload.seatIndex = 0;
        } else if (ctx.passengerVehicleId) {
          playerPayload.vehicleId = ctx.passengerVehicleId;
          playerPayload.seatIndex =
            rawVehiclesRef.current[ctx.passengerVehicleId]?.passengers?.[uid]?.seatIndex ??
            ctx.passengerSeatIndex;
        }
        set(myPlayerRef, playerPayload).catch(() => {});
      }
    });

    const unsubPresence = onValue(ref(rtdbDb, 'presence'), (snap) => {
      presenceMapRef.current = (snap.val() as Record<string, RTDBPresence>) || {};
      recomputeCulledEntities();
    });

    const unsubPlayers = onValue(ref(rtdbDb, 'players'), (snap) => {
      rawPlayersRef.current = (snap.val() as Record<string, RTDBPlayer>) || {};
      recomputeCulledEntities();
    });

    const unsubVehicles = onValue(ref(rtdbDb, 'vehicles'), (snap) => {
      const val = (snap.val() as Record<string, RTDBVehicle>) || {};
      rawVehiclesRef.current = val;
      setRtdbVehiclesMap(val);
      setRtdbVehiclesReady(true);
      recomputeCulledEntities();
    });

    const chatQuery = query(ref(rtdbDb, 'localChat'), limitToLast(60));
    const unsubLocalChat = onValue(chatQuery, (snap) => {
      const val = (snap.val() as Record<string, RTDBLocalChat>) || {};
      rawRtdbChatsRef.current = Object.entries(val).map(([id, item]) => ({
        ...item,
        id,
      }));
      recomputeCulledEntities();
    });

    const interval = window.setInterval(() => {
      recomputeCulledEntities();
    }, 1000);

    return () => {
      unsubOffset();
      unsubConnected();
      unsubPresence();
      unsubPlayers();
      unsubVehicles();
      unsubLocalChat();
      window.clearInterval(interval);
      onListenerLifecycleRef.current?.('detach');
    };
  }, [uid, tabSessionId, playerPosRef, recomputeCulledEntities]);

  // Mode Live Firestore Presence (aktif otomatis bila RTDB tidak dikonfigurasi, misalnya preview AI Studio)
  useEffect(() => {
    if (rtdb) return;
    setRtdbVehiclesReady(true);

    if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) {
      rawPlayersRef.current = {};
      presenceMapRef.current = {};
      rawInteriorPlayersRef.current = {};
      rawFallbackChatsRef.current = [];
      rawFallbackChatHistoryRef.current = [];
      return;
    }

    listenerAttachCountRef.current += 1;
    onListenerLifecycleRef.current?.('attach');
    flushFirestorePresence(true);

    const presenceQuery = fsQuery(
      collection(db, 'world_presence'),
      where('online', '==', true),
      limit(50)
    );

    const unsubSnapshot = onSnapshot(
      presenceQuery,
      (snap) => {
        const nowMs = Date.now() + liveCtxRef.current.serverOffsetMs;
        const activeRoomId = liveCtxRef.current.interiorRoomId;
        const nextPlayers: Record<string, RTDBPlayer> = {};
        const nextPresence: Record<string, RTDBPresence> = {};
        const nextInterior: Record<string, RTDBPlayer> = {};
        const nextChats: RTDBLocalChat[] = [];

        for (const docSnap of snap.docs) {
          const data = docSnap.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>;
          const mapped = mapWorldPresenceDoc(docSnap.id, data, nowMs);
          if (!mapped) continue;

          nextPlayers[mapped.uid] = mapped.player;
          nextPresence[mapped.uid] = mapped.presence;
          if (activeRoomId && mapped.interiorRoomId === activeRoomId) {
            nextInterior[mapped.uid] = mapped.player;
          }
          if (mapped.chatMsg) {
            nextChats.push(mapped.chatMsg);
          }
        }

        // Gabungkan pesan lokal ke riwayat fallback (dedup & TTL 5 menit)
        const historyMap = new Map<string, RTDBLocalChat>();
        for (const oldItem of rawFallbackChatHistoryRef.current) {
          if (nowMs - oldItem.createdAt <= LOCAL_CHAT_HISTORY_TTL_MS) {
            historyMap.set(`${oldItem.senderUid}:${oldItem.createdAt}:${oldItem.message}`, oldItem);
          }
        }
        for (const freshItem of nextChats) {
          if (nowMs - freshItem.createdAt <= LOCAL_CHAT_HISTORY_TTL_MS) {
            historyMap.set(`${freshItem.senderUid}:${freshItem.createdAt}:${freshItem.message}`, freshItem);
          }
        }
        rawFallbackChatHistoryRef.current = Array.from(historyMap.values())
          .sort((a, b) => a.createdAt - b.createdAt)
          .slice(-LOCAL_CHAT_MAX_HISTORY);

        rawPlayersRef.current = nextPlayers;
        presenceMapRef.current = nextPresence;
        rawInteriorPlayersRef.current = nextInterior;
        rawFallbackChatsRef.current = nextChats;
        recomputeCulledEntities();
      },
      () => {
        // Jangan crash loop 3D bila koneksi sementara terputus
      }
    );

    const recomputeTimer = window.setInterval(() => {
      recomputeCulledEntities();
    }, 1000);

    const heartbeatTimer = window.setInterval(() => {
      flushFirestorePresence(true);
    }, FIRESTORE_IDLE_HEARTBEAT_MS);

    const cleanupDoc = () => {
      void deleteDoc(doc(db, 'world_presence', uid)).catch(() => {});
    };
    window.addEventListener('pagehide', cleanupDoc);

    return () => {
      unsubSnapshot();
      window.clearInterval(recomputeTimer);
      window.clearInterval(heartbeatTimer);
      window.removeEventListener('pagehide', cleanupDoc);
      cleanupDoc();
      onListenerLifecycleRef.current?.('detach');
    };
  }, [uid, flushFirestorePresence, recomputeCulledEntities]);

  // Sinkronisasi konteks ruang/kendaraan/chat lokal segera pada mode Firestore fallback
  useEffect(() => {
    if (rtdb || !uid) return;
    flushFirestorePresence(true);
    recomputeCulledEntities();
  }, [
    uid,
    currentZone,
    drivingVehicleId,
    flushFirestorePresence,
    inBusinessId,
    inHomeId,
    inTrain,
    interiorRoomId,
    localBubble,
    localBubbleSeq,
    passengerVehicleId,
    recomputeCulledEntities,
  ]);

  // Sinkronisasi pemain di dalam ruangan bangunan publik tertutup (/interiors/{roomId}/players) untuk RTDB
  useEffect(() => {
    if (!uid || !rtdb || !interiorRoomId) {
      if (rtdb) {
        rawInteriorPlayersRef.current = {};
        recomputeCulledEntities();
      }
      return;
    }
    const myInteriorPlayerRef = ref(rtdb, `interiors/${interiorRoomId}/players/${uid}`);
    const roomPlayersRef = ref(rtdb, `interiors/${interiorRoomId}/players`);
    void onDisconnect(myInteriorPlayerRef).remove().catch(() => {});

    const unsubRoom = onValue(roomPlayersRef, (snap) => {
      rawInteriorPlayersRef.current = (snap.val() as Record<string, RTDBPlayer>) || {};
      recomputeCulledEntities();
    });

    return () => {
      unsubRoom();
      void remove(myInteriorPlayerRef).catch(() => {});
      void onDisconnect(myInteriorPlayerRef).cancel().catch(() => {});
      rawInteriorPlayersRef.current = {};
    };
  }, [uid, interiorRoomId, recomputeCulledEntities]);

  // Daftarkan onDisconnect otomatis saat mulai mengemudikan kendaraan
  useEffect(() => {
    if (!uid || !rtdb || !drivingVehicleId) return;
    const vRef = ref(rtdb, `vehicles/${drivingVehicleId}`);
    void onDisconnect(vRef).remove().catch(() => {});
    return () => {
      void onDisconnect(vRef).cancel().catch(() => {});
    };
  }, [uid, drivingVehicleId]);

  // Daftarkan onDisconnect otomatis saat menumpang kendaraan lain
  useEffect(() => {
    if (!uid || !rtdb || !passengerVehicleId) return;
    const pRef = ref(rtdb, `vehicles/${passengerVehicleId}/passengers/${uid}`);
    void onDisconnect(pRef).remove().catch(() => {});
    return () => {
      void onDisconnect(pRef).cancel().catch(() => {});
    };
  }, [uid, passengerVehicleId]);

  // Perbarui metadata presence tanpa melepas listener RTDB
  useEffect(() => {
    if (!uid || !rtdb) return;
    const payload: Record<string, unknown> = {
      online: true,
      lastSeen: serverTimestamp(),
      inTrain,
      currentZone,
      isHomeless,
      sessionId: tabSessionId,
    };
    if (inHomeId) {
      payload.inHomeId = inHomeId;
    }
    if (inBusinessId) {
      payload.inBusinessId = inBusinessId;
    }
    if (interiorRoomId) {
      payload.inInteriorId = interiorRoomId;
    }
    if (drivingVehicleId) {
      payload.drivingVehicleId = drivingVehicleId;
    }
    if (passengerVehicleId) {
      payload.passengerVehicleId = passengerVehicleId;
    }
    set(ref(rtdb, `presence/${uid}`), payload).catch(() => {});
    recomputeCulledEntities();
  }, [
    uid,
    currentZone,
    drivingVehicleId,
    inBusinessId,
    inHomeId,
    inTrain,
    interiorRoomId,
    isHomeless,
    passengerVehicleId,
    recomputeCulledEntities,
    tabSessionId,
  ]);

  // Simpan posisi permanen ke Firestore secara berkala (tiap 20s) dan saat keluar
  useEffect(() => {
    if (!uid) return;
    const saveInterval = window.setInterval(() => {
      if (dirtyForSaveRef.current) {
        dirtyForSaveRef.current = false;
        void callSavePosition(latestPosRef.current).catch(() => {});
      }
    }, 20_000);

    const handleBeforeUnload = () => {
      if (dirtyForSaveRef.current) {
        void callSavePosition(latestPosRef.current).catch(() => {});
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.clearInterval(saveInterval);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (dirtyForSaveRef.current) {
        void callSavePosition(latestPosRef.current).catch(() => {});
      }
    };
  }, [uid]);

  const syncTransform = useCallback(
    (x: number, y: number, z: number, rotY: number, anim: PlayerAnimState) => {
      const ctx = liveCtxRef.current;
      const char = ctx.character;
      if (!char || char.activeTrip) return;
      latestAnimRef.current = anim;

      if (ctx.interiorRoomId) {
        const ix = Math.max(-45, Math.min(45, x));
        const iy = Math.max(-2, Math.min(15, y));
        const iz = Math.max(-45, Math.min(45, z));
        const normRotY = normalizeAngleRad(rotY);
        const safeAnim: 'idle' | 'walk' = anim === 'walk' ? 'walk' : 'idle';
        latestInteriorPosRef.current = { x: ix, y: iy, z: iz, rotY: normRotY };
        latestAnimRef.current = safeAnim;

        if (!rtdb) {
          flushFirestorePresence(false);
          return;
        }
        const roomPlayerRef = ref(rtdb, `interiors/${ctx.interiorRoomId}/players/${char.uid}`);
        set(roomPlayerRef, {
          uid: char.uid,
          name: char.name,
          gender: char.gender,
          skinColor: char.skinColor,
          hairColor: char.hairColor,
          shirtColor: char.shirtColor,
          pantsColor: char.pantsColor,
          x: Number(ix.toFixed(2)),
          y: Number(iy.toFixed(2)),
          z: Number(iz.toFixed(2)),
          rotY: Number(normRotY.toFixed(3)),
          anim: safeAnim,
          roomId: ctx.interiorRoomId,
          updatedAt: Date.now() + ctx.serverOffsetMs,
        }).catch(() => {});
        return;
      }

      if (ctx.inHomeId || ctx.inBusinessId) {
        if (!rtdb) {
          flushFirestorePresence(false);
        }
        return;
      }

      const clampedX = Math.max(-124, Math.min(124, x));
      const clampedY = Math.max(-5, Math.min(45, y));
      const clampedZ = Math.max(-124, Math.min(124, z));
      const normRotY = normalizeAngleRad(rotY);

      latestPosRef.current = { x: clampedX, y: clampedY, z: clampedZ, rotY: normRotY };
      dirtyForSaveRef.current = true;
      localSimulation.syncLivePosition({ x: clampedX, y: clampedY, z: clampedZ, rotY: normRotY });

      if (!rtdb) {
        flushFirestorePresence(false);
        return;
      }

      const playerRef = ref(rtdb, `players/${char.uid}`);
      const payload: Record<string, unknown> = {
        uid: char.uid,
        name: char.name,
        gender: char.gender,
        skinColor: char.skinColor,
        hairColor: char.hairColor,
        shirtColor: char.shirtColor,
        pantsColor: char.pantsColor,
        x: Number(clampedX.toFixed(2)),
        y: Number(clampedY.toFixed(2)),
        z: Number(clampedZ.toFixed(2)),
        rotY: Number(normRotY.toFixed(3)),
        anim,
        zone: getZoneId(clampedX, clampedZ),
        currentZone: getEffectiveZone(ctx.currentZone),
        updatedAt: Date.now() + ctx.serverOffsetMs,
      };
      if (anim === 'driving' && ctx.drivingVehicleId) {
        payload.vehicleId = ctx.drivingVehicleId;
        payload.seatIndex = 0;
      } else if (anim === 'passenger' && ctx.passengerVehicleId) {
        payload.vehicleId = ctx.passengerVehicleId;
        payload.seatIndex =
          rawVehiclesRef.current[ctx.passengerVehicleId]?.passengers?.[char.uid]?.seatIndex ??
          ctx.passengerSeatIndex;
      }
      set(playerRef, payload).catch(() => {});
    },
    [flushFirestorePresence, getEffectiveZone]
  );

  const syncVehicleTransform = useCallback(
    (payload: SyncVehicleTransformPayload) => {
      const ctx = liveCtxRef.current;
      const char = ctx.character;
      if (!char || !rtdb) return;
      const existing = rawVehiclesRef.current[payload.vehicleId];
      if (!existing || existing.driverId !== char.uid) return;
      if (existing.sessionId && existing.sessionId !== tabSessionId) return;

      const safeMaxSpeed = Math.max(5, Math.min(30, existing.maxSpeed || payload.maxSpeed || 15));
      const speedCap = safeMaxSpeed + 1.2;
      const nowServerMs = Date.now() + ctx.serverOffsetMs;
      const prevTs = Math.max(
        Number(existing.updatedAt || 0),
        lastVehicleUpdatedAtRef.current[payload.vehicleId] || 0
      );
      const nextUpdatedAt = Math.min(nowServerMs + 1500, Math.max(nowServerMs, prevTs));
      lastVehicleUpdatedAtRef.current[payload.vehicleId] = nextUpdatedAt;

      const clampedX = Math.max(-124, Math.min(124, payload.x));
      const clampedY = Math.max(-5, Math.min(45, payload.y));
      const clampedZ = Math.max(-124, Math.min(124, payload.z));
      const normRotY = normalizeAngleRad(payload.rotY);
      const safeSpeed = Math.max(0, Math.min(speedCap, Math.abs(payload.speed)));
      const safeVx = Math.max(-speedCap, Math.min(speedCap, payload.vx));
      const safeVz = Math.max(-speedCap, Math.min(speedCap, payload.vz));
      const safeSteer = Math.max(-1.4, Math.min(1.4, payload.steerAngle));
      const safeHornAt = Math.max(0, Math.min(nowServerMs + 2000, Math.round(payload.hornAtMs)));

      const vehRef = ref(rtdb, `vehicles/${payload.vehicleId}`);
      update(vehRef, {
        x: Number(clampedX.toFixed(2)),
        y: Number(clampedY.toFixed(2)),
        z: Number(clampedZ.toFixed(2)),
        rotY: Number(normRotY.toFixed(3)),
        vx: Number(safeVx.toFixed(2)),
        vz: Number(safeVz.toFixed(2)),
        speed: Number(safeSpeed.toFixed(2)),
        steerAngle: Number(safeSteer.toFixed(3)),
        headlights: Boolean(payload.headlights),
        turnSignal: payload.turnSignal || 'off',
        hornAtMs: safeHornAt,
        updatedAt: nextUpdatedAt,
      }).catch(() => {});
    },
    [tabSessionId]
  );

  const flushWorldPosition = useCallback(
    async (x: number, y: number, z: number, rotY = 0, zoneOverride?: ZoneId) => {
      const ctx = liveCtxRef.current;
      const char = ctx.character;
      if (!char) return;
      if (zoneOverride) {
        zoneOverrideRef.current = { zone: zoneOverride, untilMs: Date.now() + 5000 };
        liveCtxRef.current = { ...ctx, currentZone: zoneOverride };
      }
      const targetZone = zoneOverride ?? getEffectiveZone(ctx.currentZone);
      const clampedX = Math.max(-124, Math.min(124, x));
      const clampedY = Math.max(-5, Math.min(45, y));
      const clampedZ = Math.max(-124, Math.min(124, z));
      const normRotY = normalizeAngleRad(rotY);
      const posPayload = { x: clampedX, y: clampedY, z: clampedZ, rotY: normRotY };

      latestPosRef.current = posPayload;
      dirtyForSaveRef.current = false;

      if (!rtdb) {
        flushFirestorePresence(true, targetZone);
      }

      if (localSimulation.isActive()) {
        localSimulation.savePosition(posPayload);
        return;
      }

      let rtdbOk = false;
      if (rtdb) {
        try {
          await Promise.race([
            Promise.all([
              set(ref(rtdb, `players/${char.uid}`), {
                uid: char.uid,
                name: char.name,
                gender: char.gender,
                skinColor: char.skinColor,
                hairColor: char.hairColor,
                shirtColor: char.shirtColor,
                pantsColor: char.pantsColor,
                x: Number(clampedX.toFixed(2)),
                y: Number(clampedY.toFixed(2)),
                z: Number(clampedZ.toFixed(2)),
                rotY: Number(normRotY.toFixed(3)),
                anim: ctx.drivingVehicleId ? 'driving' : 'idle',
                zone: getZoneId(clampedX, clampedZ),
                currentZone: targetZone,
                updatedAt: Date.now() + ctx.serverOffsetMs,
              }),
              update(ref(rtdb, `presence/${char.uid}`), {
                currentZone: targetZone,
                lastSeen: serverTimestamp(),
              }),
            ]),
            new Promise<void>((resolve) => window.setTimeout(resolve, 450)),
          ]);
          rtdbOk = true;
        } catch {
          rtdbOk = false;
        }
      }

      if (!rtdbOk) {
        await callSavePosition(posPayload).catch(() => {});
      }
    },
    [flushFirestorePresence, getEffectiveZone]
  );

  return {
    tabSessionId,
    serverOffsetMs,
    remotePlayers,
    remoteVehicles,
    rtdbVehiclesMap,
    rtdbVehiclesReady,
    playerAppearances,
    localBubbles,
    localChatHistory,
    onlineCount,
    listenerAttachCountRef,
    syncTransform,
    syncVehicleTransform,
    flushWorldPosition,
  };
}
