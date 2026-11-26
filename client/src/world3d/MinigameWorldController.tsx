import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  advanceRaceCheckpoint,
  computeBasketShotOutcome,
  detectFutsalGoal,
  getBasketTargetHoop,
  getMinigameVenueById,
  getRaceRouteWaypoints,
  isNpcParticipantUid,
  stepSportsBallPhysics,
  type BallPhysicsState,
} from '../../../functions/src/helpers/minigamesMultiplayer';
import { AvatarMesh } from '../components/AvatarMesh';
import { FloatingTag } from '../components/FloatingTag';
import type {
  CharacterDoc,
  MinigameBallState,
  MinigameRoomDoc,
  RTDBPlayer,
} from '../types/game';
import { clearKeysRecord, isTextInputElement, isTypingInTextInput } from './inputGuard';
import {
  createInitialNpcRuntimeAgents,
  stepMinigameNpcs,
  type MinigameNpcRuntimeAgent,
} from './minigameNpcEngine';
import type { CameraOrbitState } from './ThirdPersonCamera';
import { VehicleModelMesh } from './vehicles/VehicleModelMesh';

export interface MinigameActionControls {
  shotMeter: number; // 0..1 oscillating gauge while aiming in basketball
  isAimingBasket: boolean;
  isCarryingBall: boolean;
  canSteal: boolean;
  raceNextLabel: string;
}

interface MinigameWorldControllerProps {
  room: MinigameRoomDoc;
  character: CharacterDoc;
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  cameraOrbitRef: React.MutableRefObject<CameraOrbitState>;
  remotePlayers: RTDBPlayer[];
  serverOffsetMs: number;
  movementLocked: boolean;
  primaryActionNonce: number;
  secondaryActionNonce: number;
  onSyncRoom: (roomId: string, patch: Partial<MinigameRoomDoc>, immediate?: boolean) => void;
  onControlsState?: (state: MinigameActionControls) => void;
  onNotify?: (msg: string) => void;
}

/**
 * Kontroler gameplay 3D real-time di dalam dunia untuk Futsal, Basket Streetball, dan Balap Motor.
 * Mendukung mode Multiplayer maupun Solo lawan NPC (kiper, pemain lapangan, dan pembalap sirkuit NPC).
 */
export const MinigameWorldController: React.FC<MinigameWorldControllerProps> = ({
  room,
  character,
  playerPosRef,
  cameraOrbitRef,
  remotePlayers,
  serverOffsetMs,
  movementLocked,
  primaryActionNonce,
  secondaryActionNonce,
  onSyncRoom,
  onControlsState,
  onNotify,
}) => {
  const venue = useMemo(() => getMinigameVenueById(room.venueId), [room.venueId]);
  const ballGroupRef = useRef<THREE.Group>(null);
  const ballShadowRef = useRef<THREE.Mesh>(null);
  const ballMeshRef = useRef<THREE.Mesh>(null);

  const localBallRef = useRef<BallPhysicsState>({
    x: room.ball.x,
    y: room.ball.y,
    z: room.ball.z,
    vx: room.ball.vx,
    vy: room.ball.vy,
    vz: room.ball.vz,
    radius: room.kind === 'basket' ? 0.25 : 0.22,
  });
  const localCarrierRef = useRef<string | null>(room.ball.carrierUid ?? null);
  const lastTouchUidRef = useRef<string | null>(room.ball.lastTouchUid ?? null);
  const shotSeqRef = useRef<number>(room.ball.shotSeq || 0);
  const lastSyncedSnapshotAtRef = useRef<number>(0);
  const localAuthoritativeBallUntilRef = useRef<number>(0);

  // Basket shot animation & oscillating gauge state
  const [isAimingBasket, setIsAimingBasket] = useState(false);
  const aimMeterRef = useRef(0.5);
  const aimDirRef = useRef(1);
  const activeShotArcRef = useRef<{
    startX: number;
    startY: number;
    startZ: number;
    targetX: number;
    targetY: number;
    targetZ: number;
    elapsed: number;
    duration: number;
    scored: boolean;
  } | null>(null);
  const seenRemoteShotSeqRef = useRef<number>(room.ball.shotSeq || 0);

  // Facing & movement inference for directional kicks/passes
  const prevPlayerPosRef = useRef<{ x: number; z: number } | null>(null);
  const prevRaceHumanPosRef = useRef<{ x: number; z: number } | null>(null);
  const facingYawRef = useRef<number>(0);
  const hasMovedFacingRef = useRef<boolean>(false);
  const pickupLockUntilRef = useRef<number>(0);
  const ballPickupLockSecRef = useRef<number>(0);
  const stealGraceSecRef = useRef<number>(0);
  const hudPushTimerRef = useRef<number>(0);
  const raceCompleteNotifiedRef = useRef<string | null>(null);
  const keysRef = useRef<Record<string, boolean>>({});
  const prevPrimaryNonceRef = useRef(primaryActionNonce);
  const prevSecondaryNonceRef = useRef(secondaryActionNonce);

  // NPC Runtime state & refs (updated 60fps without React re-renders)
  const myTeam = room.participants[character.uid]?.team ?? (room.kind === 'balap_motor' ? 'racer' : 'a');
  const npcRosterSignature = useMemo(() => {
    const npcKeys = Object.keys(room.participants)
      .filter((k) => isNpcParticipantUid(k) || room.participants[k]?.isNpc)
      .sort()
      .join(',');
    return `${room.id}:${room.venueId}:${myTeam}:${npcKeys}`;
  }, [myTeam, room.id, room.participants, room.venueId]);

  const npcAgentsRef = useRef<MinigameNpcRuntimeAgent[]>([]);
  const npcGroupRefs = useRef<Record<string, THREE.Group | null>>({});
  const npcLeanGroupRefs = useRef<Record<string, THREE.Group | null>>({});
  const [npcVisualList, setNpcVisualList] = useState<MinigameNpcRuntimeAgent[]>([]);
  const [npcAnimMap, setNpcAnimMap] = useState<Record<string, 'idle' | 'walk' | 'driving'>>({});
  const npcSyncTimerRef = useRef<number>(0);

  useEffect(() => {
    if (!venue) {
      npcAgentsRef.current = [];
      setNpcVisualList([]);
      return;
    }
    const initial = createInitialNpcRuntimeAgents({
      venue,
      participants: room.participants,
      humanTeam: myTeam,
    });
    npcAgentsRef.current = initial;
    setNpcVisualList(initial);
    const anims: Record<string, 'idle' | 'walk' | 'driving'> = {};
    for (const a of initial) {
      anims[a.uid] = a.anim;
    }
    setNpcAnimMap(anims);
    // Hanya re-inisialisasi saat signature room / roster NPC berubah
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [npcRosterSignature, venue]);

  // Sinkronkan bola lokal ketika ada pembaruan signifikan dari server/host lain (anti rubber-banding)
  useEffect(() => {
    const incomingSeq = room.ball.shotSeq || 0;
    if (incomingSeq < shotSeqRef.current && room.status === 'playing') {
      return;
    }

    if (incomingSeq > seenRemoteShotSeqRef.current) {
      seenRemoteShotSeqRef.current = incomingSeq;
      shotSeqRef.current = incomingSeq;
      if (
        room.kind === 'basket' &&
        typeof room.ball.shotFromX === 'number' &&
        typeof room.ball.shotFromZ === 'number' &&
        typeof room.ball.shotTargetX === 'number' &&
        typeof room.ball.shotTargetZ === 'number'
      ) {
        activeShotArcRef.current = {
          startX: room.ball.shotFromX,
          startY: 1.65,
          startZ: room.ball.shotFromZ,
          targetX: room.ball.shotTargetX,
          targetY: room.ball.shotTargetY ?? 3.05,
          targetZ: room.ball.shotTargetZ,
          elapsed: 0,
          duration: 0.72,
          scored: Boolean(room.ball.shotScored),
        };
      }
    }

    if (room.status !== 'playing') {
      activeShotArcRef.current = null;
      localCarrierRef.current = null;
      lastTouchUidRef.current = null;
      localBallRef.current = {
        ...localBallRef.current,
        x: room.ball.x,
        y: room.ball.y,
        z: room.ball.z,
        vx: 0,
        vy: 0,
        vz: 0,
      };
      return;
    }

    // Jangan timpa simulasi bola lokal yang baru saja ditendang/dioper/direset oleh pemain lokal ini
    if (
      room.updatedByUid === character.uid &&
      Date.now() < localAuthoritativeBallUntilRef.current &&
      incomingSeq <= shotSeqRef.current
    ) {
      return;
    }

    const iAmCarrier = localCarrierRef.current === character.uid;
    const npcIsCarrier = Boolean(
      localCarrierRef.current && isNpcParticipantUid(localCarrierRef.current) && room.hostUid === character.uid
    );
    const remoteSaysSomeoneElse =
      room.ball.carrierUid && room.ball.carrierUid !== character.uid;
    if ((!iAmCarrier && !npcIsCarrier) || (remoteSaysSomeoneElse && !isNpcParticipantUid(room.ball.carrierUid || ''))) {
      localCarrierRef.current = room.ball.carrierUid ?? null;
      lastTouchUidRef.current = room.ball.lastTouchUid ?? null;
      const dist = Math.hypot(
        localBallRef.current.x - room.ball.x,
        localBallRef.current.z - room.ball.z
      );
      if (remoteSaysSomeoneElse || dist > 1.8) {
        localBallRef.current = {
          ...localBallRef.current,
          x: room.ball.x,
          y: room.ball.y,
          z: room.ball.z,
          vx: room.ball.vx,
          vy: room.ball.vy,
          vz: room.ball.vz,
        };
      }
    }
  }, [
    character.uid,
    room.ball.carrierUid,
    room.ball.lastTouchUid,
    room.ball.shotFromX,
    room.ball.shotFromZ,
    room.ball.shotScored,
    room.ball.shotSeq,
    room.ball.shotTargetX,
    room.ball.shotTargetY,
    room.ball.shotTargetZ,
    room.ball.vx,
    room.ball.vy,
    room.ball.vz,
    room.ball.x,
    room.ball.y,
    room.ball.z,
    room.hostUid,
    room.kind,
    room.status,
    room.updatedByUid,
  ]);

  const getForwardDir = useCallback(() => {
    const yaw = facingYawRef.current;
    return { dx: Math.sin(yaw), dz: Math.cos(yaw) };
  }, []);

  const executePrimaryAction = useCallback(() => {
    if (!venue || room.status !== 'playing' || movementLocked) return;
    if (venue.kind === 'balap_motor') return;

    const myUid = character.uid;
    const isCarrier = localCarrierRef.current === myUid;

    if (venue.kind === 'futsal') {
      if (!isCarrier) {
        // Jika belum membawa bola tapi dekat bola bebas -> tendang langsung!
        const distToBall = Math.hypot(
          playerPosRef.current.x - localBallRef.current.x,
          playerPosRef.current.z - localBallRef.current.z
        );
        if (distToBall > 2.0 || localCarrierRef.current) return;
      }
      let { dx, dz } = getForwardDir();
      // Bantu koreksi arah tembakan ringan jika pemain mengarah ke gawang lawan
      const teamSign = room.participants[myUid]?.team === 'b' ? -1 : 1;
      const goalX = venue.center.x + teamSign * (venue.length / 2);
      const toGoalX = goalX - playerPosRef.current.x;
      const toGoalZ = venue.center.z - playerPosRef.current.z;
      const toGoalDist = Math.hypot(toGoalX, toGoalZ);
      if (toGoalDist > 0.5 && toGoalDist <= 15) {
        const gnx = toGoalX / toGoalDist;
        const gnz = toGoalZ / toGoalDist;
        const dot = dx * gnx + dz * gnz;
        if (dot >= 0.84) {
          const blendX = dx * 0.45 + gnx * 0.55;
          const blendZ = dz * 0.45 + gnz * 0.55;
          const bLen = Math.max(0.01, Math.hypot(blendX, blendZ));
          dx = blendX / bLen;
          dz = blendZ / bLen;
        }
      }

      const speed = 13.8;
      const nextShotSeq = shotSeqRef.current + 1;
      shotSeqRef.current = nextShotSeq;
      localCarrierRef.current = null;
      lastTouchUidRef.current = myUid;
      pickupLockUntilRef.current = Date.now() + 550;
      ballPickupLockSecRef.current = 0.55;
      localAuthoritativeBallUntilRef.current = Date.now() + 800;
      localBallRef.current = {
        ...localBallRef.current,
        x: playerPosRef.current.x + dx * 0.85,
        y: Math.max(0.28, localBallRef.current.y),
        z: playerPosRef.current.z + dz * 0.85,
        vx: dx * speed,
        vy: 2.8,
        vz: dz * speed,
      };
      onSyncRoom(
        room.id,
        {
          ball: {
            ...localBallRef.current,
            carrierUid: null,
            lastTouchUid: myUid,
            shotSeq: nextShotSeq,
          },
        },
        true
      );
      return;
    }

    if (venue.kind === 'basket') {
      if (!isCarrier) return;
      if (!isAimingBasket) {
        aimMeterRef.current = 0.25;
        aimDirRef.current = 1;
        setIsAimingBasket(true);
        return;
      }
      // Eksekusi tembakan pada nilai aimMeterRef saat ini
      setIsAimingBasket(false);
      const shooterTeam = room.participants[myUid]?.team === 'b' ? 'b' : 'a';
      const outcome = computeBasketShotOutcome({
        venue,
        shooterTeam,
        shooterX: playerPosRef.current.x,
        shooterZ: playerPosRef.current.z,
        meterValue: aimMeterRef.current,
      });

      localCarrierRef.current = null;
      lastTouchUidRef.current = myUid;
      pickupLockUntilRef.current = Date.now() + 900;
      ballPickupLockSecRef.current = 0.9;
      localAuthoritativeBallUntilRef.current = Date.now() + 900;
      const nextShotSeq = shotSeqRef.current + 1;
      shotSeqRef.current = nextShotSeq;

      const hoop = outcome.hoopPos;
      activeShotArcRef.current = {
        startX: playerPosRef.current.x,
        startY: 1.65,
        startZ: playerPosRef.current.z,
        targetX: hoop.x + (outcome.scored ? 0 : (Math.random() - 0.5) * 0.85),
        targetY: hoop.y,
        targetZ: hoop.z + (outcome.scored ? 0 : (Math.random() - 0.5) * 0.85),
        elapsed: 0,
        duration: 0.72,
        scored: outcome.scored,
      };

      const nextParticipants = { ...room.participants };
      let nextScoreA = room.scoreA;
      let nextScoreB = room.scoreB;
      let eventText = `${character.name} melepaskan tembakan... meleset di bibir ring!`;

      if (outcome.scored) {
        if (shooterTeam === 'b') nextScoreB += outcome.points;
        else nextScoreA += outcome.points;
        if (nextParticipants[myUid]) {
          nextParticipants[myUid] = {
            ...nextParticipants[myUid],
            score: (nextParticipants[myUid].score || 0) + outcome.points,
          };
        }
        eventText = outcome.isThreePointer
          ? `TRI POIN! ${character.name} mencetak +3 poin!`
          : `MASUK! ${character.name} mencetak +2 poin!`;
        onNotify?.(eventText);
      }

      // Reset bola turun di bawah ring setelah tembakan
      const dropBall: MinigameBallState = {
        x: outcome.scored ? venue.center.x : hoop.x + (hoop.x > venue.center.x ? -1.4 : 1.4),
        y: outcome.scored ? 0.25 : 1.2,
        z: outcome.scored ? venue.center.z : hoop.z,
        vx: 0,
        vy: 0,
        vz: 0,
        carrierUid: null,
        lastTouchUid: myUid,
        shotSeq: nextShotSeq,
        shotFromX: playerPosRef.current.x,
        shotFromZ: playerPosRef.current.z,
        shotTargetX: hoop.x,
        shotTargetY: hoop.y,
        shotTargetZ: hoop.z,
        shotScored: outcome.scored,
        shotPoints: outcome.points,
      };
      localBallRef.current = {
        ...localBallRef.current,
        x: dropBall.x,
        y: dropBall.y,
        z: dropBall.z,
        vx: 0,
        vy: 0,
        vz: 0,
      };

      onSyncRoom(
        room.id,
        {
          scoreA: nextScoreA,
          scoreB: nextScoreB,
          participants: nextParticipants,
          ball: dropBall,
          lastEventText: eventText,
        },
        true
      );
    }
  }, [
    character.name,
    character.uid,
    getForwardDir,
    isAimingBasket,
    movementLocked,
    onNotify,
    onSyncRoom,
    playerPosRef,
    room.id,
    room.participants,
    room.scoreA,
    room.scoreB,
    room.status,
    venue,
  ]);

  const executeSecondaryAction = useCallback(() => {
    if (!venue || room.status !== 'playing' || movementLocked) return;
    if (venue.kind === 'balap_motor') return;

    const myUid = character.uid;
    const isCarrier = localCarrierRef.current === myUid;

    if (isCarrier) {
      // Oper bola ke rekan tim NPC/pemain yang berada di arah hadap atau langsung mendatar
      setIsAimingBasket(false);
      let { dx, dz } = getForwardDir();
      const playerTeam = room.participants[myUid]?.team === 'b' ? 'b' : 'a';
      let bestMateDot = 0.25;
      for (const mate of npcAgentsRef.current) {
        if (mate.team !== playerTeam || mate.role === 'keeper') continue;
        const mdx = mate.x - playerPosRef.current.x;
        const mdz = mate.z - playerPosRef.current.z;
        const dist = Math.hypot(mdx, mdz);
        if (dist < 1.2 || dist > 16) continue;
        const dot = (mdx / dist) * dx + (mdz / dist) * dz;
        if (dot > bestMateDot) {
          bestMateDot = dot;
          dx = mdx / dist;
          dz = mdz / dist;
        }
      }

      const passSpeed = 8.8;
      const nextSeq = shotSeqRef.current + 1;
      shotSeqRef.current = nextSeq;
      localCarrierRef.current = null;
      lastTouchUidRef.current = myUid;
      pickupLockUntilRef.current = Date.now() + 500;
      ballPickupLockSecRef.current = 0.5;
      localAuthoritativeBallUntilRef.current = Date.now() + 750;
      localBallRef.current = {
        ...localBallRef.current,
        x: playerPosRef.current.x + dx * 0.85,
        y: venue.kind === 'basket' ? 0.85 : 0.22,
        z: playerPosRef.current.z + dz * 0.85,
        vx: dx * passSpeed,
        vy: venue.kind === 'basket' ? 1.8 : 0.4,
        vz: dz * passSpeed,
      };
      onSyncRoom(
        room.id,
        {
          ball: {
            ...localBallRef.current,
            carrierUid: null,
            lastTouchUid: myUid,
            shotSeq: nextSeq,
          },
          lastEventText: `${character.name} mengoper bola.`,
        },
        true
      );
      return;
    }

    // Rebut bola dari pemain lain atau NPC jika berada dalam jarak <= 2.4m
    const holderUid = localCarrierRef.current;
    if (holderUid && holderUid !== myUid) {
      const holderRemote = remotePlayers.find((rp) => rp.uid === holderUid);
      const holderNpc = npcAgentsRef.current.find((np) => np.uid === holderUid);
      const bx = holderRemote
        ? holderRemote.x
        : holderNpc
          ? holderNpc.x
          : localBallRef.current.x;
      const bz = holderRemote
        ? holderRemote.z
        : holderNpc
          ? holderNpc.z
          : localBallRef.current.z;
      const dist = Math.hypot(playerPosRef.current.x - bx, playerPosRef.current.z - bz);
      if (dist <= 2.4) {
        const nextSeq = shotSeqRef.current + 1;
        shotSeqRef.current = nextSeq;
        localCarrierRef.current = myUid;
        lastTouchUidRef.current = myUid;
        stealGraceSecRef.current = 2.2;
        localAuthoritativeBallUntilRef.current = Date.now() + 750;
        onNotify?.('Bola berhasil direbut!');
        onSyncRoom(
          room.id,
          {
            ball: {
              ...localBallRef.current,
              x: playerPosRef.current.x,
              y: venue.kind === 'basket' ? 0.9 : 0.22,
              z: playerPosRef.current.z,
              vx: 0,
              vy: 0,
              vz: 0,
              carrierUid: myUid,
              lastTouchUid: myUid,
              shotSeq: nextSeq,
            },
            lastEventText: `${character.name} merebut bola!`,
          },
          true
        );
      }
    }
  }, [
    character.name,
    character.uid,
    getForwardDir,
    movementLocked,
    onNotify,
    onSyncRoom,
    playerPosRef,
    remotePlayers,
    room.id,
    room.participants,
    room.status,
    venue,
  ]);

  // Trigger aksi dari tombol HUD mobile / desktop
  useEffect(() => {
    if (primaryActionNonce !== prevPrimaryNonceRef.current) {
      prevPrimaryNonceRef.current = primaryActionNonce;
      executePrimaryAction();
    }
  }, [executePrimaryAction, primaryActionNonce]);

  useEffect(() => {
    if (secondaryActionNonce !== prevSecondaryNonceRef.current) {
      prevSecondaryNonceRef.current = secondaryActionNonce;
      executeSecondaryAction();
    }
  }, [executeSecondaryAction, secondaryActionNonce]);

  // Keyboard bindings untuk Futsal & Basket (Space / KeyK = Tendang / Tembak, KeyJ = Oper / Rebut)
  useEffect(() => {
    if (!venue || venue.kind === 'balap_motor') return;
    const onDown = (e: KeyboardEvent) => {
      if (isTextInputElement(e.target) || e.repeat || movementLocked) return;
      keysRef.current[e.code] = true;
      if (e.code === 'Space' || e.code === 'KeyK') {
        e.preventDefault();
        executePrimaryAction();
      } else if (e.code === 'KeyJ') {
        e.preventDefault();
        executeSecondaryAction();
      }
    };
    const onUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    const onBlur = () => clearKeysRecord(keysRef.current);
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [executePrimaryAction, executeSecondaryAction, movementLocked, venue]);

  useFrame((_, delta) => {
    if (!venue) return;
    const dt = Math.min(delta, 0.05);
    const nowWall = Date.now();
    const serverNow = nowWall + serverOffsetMs;
    const px = playerPosRef.current.x;
    const pz = playerPosRef.current.z;

    // Pertahankan arah hadap terakhir karakter saat berhenti; inisialisasi dari kamera hanya sebelum bergerak
    if (prevPlayerPosRef.current) {
      const dx = px - prevPlayerPosRef.current.x;
      const dz = pz - prevPlayerPosRef.current.z;
      if (Math.hypot(dx, dz) > 0.012) {
        hasMovedFacingRef.current = true;
        facingYawRef.current = Math.atan2(dx, dz);
      } else if (!hasMovedFacingRef.current) {
        const camYaw = cameraOrbitRef.current.yaw;
        facingYawRef.current = Math.atan2(-Math.sin(camYaw), -Math.cos(camYaw));
      }
    }
    prevPlayerPosRef.current = { x: px, z: pz };

    // Transisi otomatis countdown -> playing (host atau fallback jika host lambat)
    if (
      room.status === 'countdown' &&
      room.countdownEndsAtMs &&
      serverNow >= room.countdownEndsAtMs &&
      (room.hostUid === character.uid || serverNow >= room.countdownEndsAtMs + 800)
    ) {
      onSyncRoom(
        room.id,
        {
          status: 'playing',
          lastEventText:
            venue.kind === 'balap_motor'
              ? 'MULAI! Pacu motormu melewati seluruh checkpoint!'
              : 'MULAI! Pertandingan dimulai!',
        },
        true
      );
    }

    // Batas waktu pertandingan berakhir
    if (
      room.status === 'playing' &&
      room.matchEndsAtMs &&
      serverNow >= room.matchEndsAtMs &&
      (room.hostUid === character.uid || serverNow >= room.matchEndsAtMs + 1000)
    ) {
      onSyncRoom(
        room.id,
        {
          status: 'finished',
          ball: { ...room.ball, carrierUid: null, vx: 0, vy: 0, vz: 0 },
          lastEventText: 'Waktu habis! Pertandingan selesai.',
        },
        true
      );
    }

    // Update posisi visual 3D semua NPC (60fps tanpa re-render React)
    const syncNpcTransforms = (agents: MinigameNpcRuntimeAgent[]) => {
      let animChanged = false;
      for (const a of agents) {
        const grp = npcGroupRefs.current[a.uid];
        if (grp) {
          grp.position.set(a.x, a.y, a.z);
          grp.rotation.y = a.rotY;
        }
        const leanGrp = npcLeanGroupRefs.current[a.uid];
        if (leanGrp) {
          leanGrp.rotation.z = a.leanAngle;
        }
        if (npcAnimMap[a.uid] !== a.anim) {
          animChanged = true;
        }
      }
      if (animChanged) {
        setNpcAnimMap((prev) => {
          const next = { ...prev };
          for (const a of agents) next[a.uid] = a.anim;
          return next;
        });
      }
    };

    // --- MODE BALAP MOTOR ---
    if (venue.kind === 'balap_motor') {
      // Step NPC Racers (host menjalankan simulasi NPC pembalap)
      let npcRaceEventText: string | null = null;
      let npcRaceUpdated = false;
      if (room.hostUid === character.uid && npcAgentsRef.current.length > 0 && room.status === 'playing') {
        const npcStep = stepMinigameNpcs({
          venue,
          agents: npcAgentsRef.current,
          ball: localBallRef.current,
          carrierUid: null,
          lastTouchUid: null,
          humanUid: character.uid,
          humanTeam: myTeam,
          humanX: px,
          humanZ: pz,
          dtSec: dt,
          nowMs: serverNow,
          status: room.status,
          ballPickupLockSec: 0,
          stealGraceSec: 0,
        });
        npcAgentsRef.current = npcStep.agents;
        npcRaceUpdated = npcStep.raceUpdated;
        npcRaceEventText = npcStep.eventText;
      }
      syncNpcTransforms(npcAgentsRef.current);

      const me = room.participants[character.uid];
      let nextParticipantsPatch: Record<string, typeof me> | null = null;
      let humanEventLabel: string | null = null;
      let everyoneDone = false;
      let nextLabel = '';

      if (room.status === 'playing' && me && !me.finishedAtMs) {
        const prevRacePos = prevRaceHumanPosRef.current;
        const res = advanceRaceCheckpoint({
          venue,
          posX: px,
          posZ: pz,
          prevPosX: prevRacePos?.x,
          prevPosZ: prevRacePos?.z,
          progress: {
            lap: me.lap || 1,
            checkpoint: me.checkpoint || 0,
            finishedAtMs: me.finishedAtMs ?? null,
          },
          nowMs: serverNow,
        });
        nextLabel = res.nextTargetLabel;

        if (res.event !== 'none') {
          nextParticipantsPatch = {
            ...room.participants,
            [character.uid]: {
              ...me,
              lap: res.lap,
              checkpoint: res.checkpoint,
              finishedAtMs: res.finishedAtMs,
            },
          };
          humanEventLabel =
            res.event === 'finished'
              ? `${character.name} mencapai GARIS FINIS!`
              : res.event === 'lap_complete'
                ? `${character.name} masuk Putaran ${res.lap}!`
                : `${character.name} melewati checkpoint.`;

          if (res.event === 'finished' && raceCompleteNotifiedRef.current !== room.id) {
            raceCompleteNotifiedRef.current = room.id;
            onNotify?.('Finis! Kamu menyelesaikan balapan motor!');
          } else if (res.event === 'lap_complete') {
            onNotify?.(`Putaran ${res.lap} dari ${venue.totalLaps ?? 2}!`);
          }
        }
      }
      prevRaceHumanPosRef.current = { x: px, z: pz };

      npcSyncTimerRef.current += dt;
      if (npcRaceUpdated || nextParticipantsPatch) {
        const merged = { ...(nextParticipantsPatch ?? room.participants) };
        for (const a of npcAgentsRef.current) {
          if (merged[a.uid]) {
            merged[a.uid] = {
              ...merged[a.uid],
              lap: a.lap,
              checkpoint: a.checkpoint,
              finishedAtMs: a.finishedAtMs,
            };
          }
        }
        everyoneDone = room.participantUids.every((id) => merged[id]?.finishedAtMs != null);
        if (npcRaceEventText && !humanEventLabel) {
          onNotify?.(npcRaceEventText);
        }
        onSyncRoom(
          room.id,
          {
            participants: merged,
            status: everyoneDone ? 'finished' : 'playing',
            lastEventText: humanEventLabel ?? npcRaceEventText ?? room.lastEventText,
          },
          true
        );
      }

      if (room.status === 'playing' && me && !me.finishedAtMs) {
        hudPushTimerRef.current += dt;
        if (hudPushTimerRef.current >= 0.12 && onControlsState) {
          hudPushTimerRef.current = 0;
          onControlsState({
            shotMeter: 0.5,
            isAimingBasket: false,
            isCarryingBall: false,
            canSteal: false,
            raceNextLabel: nextLabel,
          });
        }
      }
      return;
    }

    // --- MODE FUTSAL & BASKET ---
    if (isAimingBasket && !isTypingInTextInput()) {
      aimMeterRef.current += aimDirRef.current * dt * 1.45;
      if (aimMeterRef.current >= 1) {
        aimMeterRef.current = 1;
        aimDirRef.current = -1;
      } else if (aimMeterRef.current <= 0) {
        aimMeterRef.current = 0;
        aimDirRef.current = 1;
      }
    }

    // Update posisi bola yang digiring pemain manusia / remote atau fisika bola bebas LEBIH DULU
    // sebelum langkah AI NPC agar kiper & defender melihat koordinat akurat frame ini (swept shot save!)
    let freeStepPrevX: number | undefined;
    let freeStepPrevZ: number | undefined;
    if (!activeShotArcRef.current) {
      const preCarrier = localCarrierRef.current;
      if (preCarrier === character.uid && room.status === 'playing') {
        const { dx, dz } = getForwardDir();
        const dribbleBounce =
          venue.kind === 'basket'
            ? 0.45 + Math.abs(Math.sin(nowWall * 0.0085)) * 0.48
            : 0.22;
        localBallRef.current.x = px + dx * 0.72;
        localBallRef.current.y = dribbleBounce;
        localBallRef.current.z = pz + dz * 0.72;
        localBallRef.current.vx = 0;
        localBallRef.current.vy = 0;
        localBallRef.current.vz = 0;
      } else if (preCarrier && !isNpcParticipantUid(preCarrier)) {
        const carrierRemote = remotePlayers.find((rp) => rp.uid === preCarrier);
        if (carrierRemote) {
          const rdx = Math.sin(carrierRemote.rotY || 0);
          const rdz = Math.cos(carrierRemote.rotY || 0);
          localBallRef.current.x = THREE.MathUtils.lerp(
            localBallRef.current.x,
            carrierRemote.x + rdx * 0.72,
            0.35
          );
          localBallRef.current.y =
            venue.kind === 'basket'
              ? 0.45 + Math.abs(Math.sin(nowWall * 0.0085)) * 0.48
              : 0.22;
          localBallRef.current.z = THREE.MathUtils.lerp(
            localBallRef.current.z,
            carrierRemote.z + rdz * 0.72,
            0.35
          );
        }
      } else if (!preCarrier) {
        freeStepPrevX = localBallRef.current.x;
        freeStepPrevZ = localBallRef.current.z;
        localBallRef.current = stepSportsBallPhysics(venue, localBallRef.current, dt);
      }
    }

    // Simulasi AI NPC (dijalankan oleh host saat pertandingan berlangsung)
    let npcBasketShotEvent: ReturnType<typeof stepMinigameNpcs>['basketShot'] = null;
    let npcActionText: string | null = null;
    if (
      room.hostUid === character.uid &&
      npcAgentsRef.current.length > 0 &&
      room.status === 'playing' &&
      !activeShotArcRef.current
    ) {
      const prevCarrier = localCarrierRef.current;
      const stepRes = stepMinigameNpcs({
        venue,
        agents: npcAgentsRef.current,
        ball: localBallRef.current,
        prevBallX: freeStepPrevX,
        prevBallZ: freeStepPrevZ,
        carrierUid: localCarrierRef.current,
        lastTouchUid: lastTouchUidRef.current,
        humanUid: character.uid,
        humanTeam: myTeam,
        humanX: px,
        humanZ: pz,
        dtSec: dt,
        nowMs: serverNow,
        status: room.status,
        ballPickupLockSec: ballPickupLockSecRef.current,
        stealGraceSec: stealGraceSecRef.current,
      });
      npcAgentsRef.current = stepRes.agents;
      localBallRef.current = stepRes.ball;
      localCarrierRef.current = stepRes.carrierUid;
      lastTouchUidRef.current = stepRes.lastTouchUid;
      ballPickupLockSecRef.current = stepRes.ballPickupLockSec;
      stealGraceSecRef.current = stepRes.stealGraceSec;
      npcBasketShotEvent = stepRes.basketShot;
      npcActionText = stepRes.eventText;

      if (prevCarrier !== stepRes.carrierUid && stepRes.carrierUid && isNpcParticipantUid(stepRes.carrierUid)) {
        localAuthoritativeBallUntilRef.current = nowWall + 600;
        if (prevCarrier === character.uid && npcActionText) {
          onNotify?.(npcActionText);
        }
        onSyncRoom(
          room.id,
          {
            ball: {
              ...stepRes.ball,
              carrierUid: stepRes.carrierUid,
              lastTouchUid: stepRes.lastTouchUid,
              shotSeq: shotSeqRef.current,
            },
            ...(npcActionText ? { lastEventText: npcActionText } : {}),
          },
          true
        );
      }
    }
    syncNpcTransforms(npcAgentsRef.current);

    // Proses tembakan basket yang dilepaskan oleh NPC
    if (npcBasketShotEvent) {
      const nextShotSeq = shotSeqRef.current + 1;
      shotSeqRef.current = nextShotSeq;
      localAuthoritativeBallUntilRef.current = nowWall + 900;
      activeShotArcRef.current = {
        startX: npcBasketShotEvent.fromX,
        startY: 1.65,
        startZ: npcBasketShotEvent.fromZ,
        targetX: npcBasketShotEvent.targetX + (npcBasketShotEvent.scored ? 0 : 0.35),
        targetY: npcBasketShotEvent.targetY,
        targetZ: npcBasketShotEvent.targetZ + (npcBasketShotEvent.scored ? 0 : -0.3),
        elapsed: 0,
        duration: 0.72,
        scored: npcBasketShotEvent.scored,
      };
      const nextParticipants = { ...room.participants };
      let nextScoreA = room.scoreA;
      let nextScoreB = room.scoreB;
      if (npcBasketShotEvent.scored) {
        if (npcBasketShotEvent.shooterTeam === 'b') nextScoreB += npcBasketShotEvent.points;
        else nextScoreA += npcBasketShotEvent.points;
        if (nextParticipants[npcBasketShotEvent.shooterUid]) {
          nextParticipants[npcBasketShotEvent.shooterUid] = {
            ...nextParticipants[npcBasketShotEvent.shooterUid],
            score:
              (nextParticipants[npcBasketShotEvent.shooterUid].score || 0) +
              npcBasketShotEvent.points,
          };
        }
        if (npcActionText) onNotify?.(npcActionText);
      }
      onSyncRoom(
        room.id,
        {
          scoreA: nextScoreA,
          scoreB: nextScoreB,
          participants: nextParticipants,
          ball: {
            ...localBallRef.current,
            carrierUid: null,
            lastTouchUid: npcBasketShotEvent.shooterUid,
            shotSeq: nextShotSeq,
            shotFromX: npcBasketShotEvent.fromX,
            shotFromZ: npcBasketShotEvent.fromZ,
            shotTargetX: npcBasketShotEvent.targetX,
            shotTargetY: npcBasketShotEvent.targetY,
            shotTargetZ: npcBasketShotEvent.targetZ,
            shotScored: npcBasketShotEvent.scored,
            shotPoints: npcBasketShotEvent.points,
          },
          lastEventText: npcActionText ?? room.lastEventText,
        },
        true
      );
    }

    // Animasi busur parabola bola basket yang sedang ditembak
    if (activeShotArcRef.current) {
      const arc = activeShotArcRef.current;
      arc.elapsed += dt;
      const t = Math.min(1, arc.elapsed / arc.duration);
      const bx = THREE.MathUtils.lerp(arc.startX, arc.targetX, t);
      const bz = THREE.MathUtils.lerp(arc.startZ, arc.targetZ, t);
      const linearY = THREE.MathUtils.lerp(arc.startY, arc.targetY, t);
      const parabolaLift = 4 * 2.15 * t * (1 - t);
      const by = linearY + parabolaLift;

      if (ballGroupRef.current) {
        ballGroupRef.current.position.set(bx, by, bz);
      }
      if (ballShadowRef.current) {
        ballShadowRef.current.position.set(bx, 0.055, bz);
        ballShadowRef.current.scale.setScalar(Math.max(0.4, 1 - by * 0.12));
      }
      if (ballMeshRef.current) {
        ballMeshRef.current.rotation.x += dt * 10;
      }
      if (t >= 1) {
        activeShotArcRef.current = null;
      }
    } else {
      const carrierUid = localCarrierRef.current;

      if (carrierUid === character.uid && room.status === 'playing') {
        if (nowWall - lastSyncedSnapshotAtRef.current >= 220) {
          lastSyncedSnapshotAtRef.current = nowWall;
          onSyncRoom(room.id, {
            ball: {
              ...localBallRef.current,
              carrierUid: character.uid,
              lastTouchUid: character.uid,
              shotSeq: shotSeqRef.current,
            },
          });
        }
      } else if (carrierUid && isNpcParticipantUid(carrierUid)) {
        // Bola sedang digiring oleh NPC (posisinya sudah diupdate oleh stepMinigameNpcs)
        if (nowWall - lastSyncedSnapshotAtRef.current >= 320) {
          lastSyncedSnapshotAtRef.current = nowWall;
          onSyncRoom(room.id, {
            ball: {
              ...localBallRef.current,
              carrierUid,
              lastTouchUid: lastTouchUidRef.current,
              shotSeq: shotSeqRef.current,
            },
          });
        }
      } else if (!carrierUid) {
        const stepped = localBallRef.current;

        // Ambil bola otomatis jika pemain dekat bola bebas di dalam arena
        const inPitch =
          Math.abs(px - venue.center.x) <= venue.length / 2 + 1 &&
          Math.abs(pz - venue.center.z) <= venue.width / 2 + 1;
        if (
          room.status === 'playing' &&
          inPitch &&
          nowWall >= pickupLockUntilRef.current &&
          ballPickupLockSecRef.current <= 0 &&
          Math.hypot(px - stepped.x, pz - stepped.z) <= 1.2
        ) {
          localCarrierRef.current = character.uid;
          lastTouchUidRef.current = character.uid;
          stealGraceSecRef.current = 1.8;
          localAuthoritativeBallUntilRef.current = nowWall + 650;
          onSyncRoom(
            room.id,
            {
              ball: {
                ...stepped,
                carrierUid: character.uid,
                lastTouchUid: character.uid,
                shotSeq: shotSeqRef.current,
              },
            },
            true
          );
        } else if (room.status === 'playing') {
          const authoritative =
            lastTouchUidRef.current === character.uid ||
            ((!lastTouchUidRef.current || isNpcParticipantUid(lastTouchUidRef.current)) &&
              room.hostUid === character.uid);

          if (authoritative) {
            // Cek Gol Futsal
            if (venue.kind === 'futsal') {
              const goal = detectFutsalGoal(venue, stepped.x, stepped.z, stepped.radius);
              if (goal.scoredTeam) {
                const scorerUid = lastTouchUidRef.current;
                const scorerName =
                  (scorerUid && room.participants[scorerUid]?.name) || character.name;
                const nextScoreA = room.scoreA + (goal.scoredTeam === 'a' ? 1 : 0);
                const nextScoreB = room.scoreB + (goal.scoredTeam === 'b' ? 1 : 0);
                const nextParticipants = { ...room.participants };
                if (scorerUid && nextParticipants[scorerUid]) {
                  nextParticipants[scorerUid] = {
                    ...nextParticipants[scorerUid],
                    score: (nextParticipants[scorerUid].score || 0) + 1,
                  };
                }
                const resetBall: BallPhysicsState = {
                  x: venue.center.x,
                  y: 0.22,
                  z: venue.center.z,
                  vx: 0,
                  vy: 0,
                  vz: 0,
                  radius: 0.22,
                };
                const nextShotSeq = shotSeqRef.current + 1;
                shotSeqRef.current = nextShotSeq;
                localBallRef.current = resetBall;
                localCarrierRef.current = null;
                lastTouchUidRef.current = null;
                pickupLockUntilRef.current = nowWall + 950;
                ballPickupLockSecRef.current = 0.95;
                localAuthoritativeBallUntilRef.current = nowWall + 950;
                // Kembalikan NPC ke posisi formasi kickoff
                npcAgentsRef.current = npcAgentsRef.current.map((a) => ({
                  ...a,
                  x: a.homeX,
                  z: a.homeZ,
                  vx: 0,
                  vz: 0,
                  actionCooldownSec: 0.85,
                  windupSec: 0,
                }));
                const goalMsg = `GOL! Tim ${goal.scoredTeam === 'a' ? 'Merah' : 'Biru'} (${scorerName})!`;
                onNotify?.(goalMsg);
                onSyncRoom(
                  room.id,
                  {
                    scoreA: nextScoreA,
                    scoreB: nextScoreB,
                    participants: nextParticipants,
                    ball: {
                      ...resetBall,
                      carrierUid: null,
                      lastTouchUid: null,
                      shotSeq: nextShotSeq,
                    },
                    lastEventText: goalMsg,
                  },
                  true
                );
              }
            }

            const speed = Math.hypot(stepped.vx, stepped.vz);
            if (speed > 0.15 && nowWall - lastSyncedSnapshotAtRef.current >= 220) {
              lastSyncedSnapshotAtRef.current = nowWall;
              onSyncRoom(room.id, {
                ball: {
                  ...stepped,
                  carrierUid: null,
                  lastTouchUid: lastTouchUidRef.current,
                  shotSeq: shotSeqRef.current,
                },
              });
            }
          }
        }
      }

      if (ballGroupRef.current) {
        ballGroupRef.current.position.set(
          localBallRef.current.x,
          localBallRef.current.y,
          localBallRef.current.z
        );
      }
      if (ballShadowRef.current) {
        ballShadowRef.current.position.set(localBallRef.current.x, 0.055, localBallRef.current.z);
        ballShadowRef.current.scale.setScalar(Math.max(0.5, 1 - localBallRef.current.y * 0.14));
      }
      if (ballMeshRef.current) {
        const sp = Math.hypot(localBallRef.current.vx, localBallRef.current.vz);
        if (sp > 0.1 || localCarrierRef.current) {
          ballMeshRef.current.rotation.x += dt * (localCarrierRef.current ? 5 : sp * 1.4);
          ballMeshRef.current.rotation.z += dt * 1.5;
        }
      }
    }

    // Push telemetry ke MinigameHUD (~15Hz saat aktif membidik/main)
    hudPushTimerRef.current += dt;
    if (hudPushTimerRef.current >= (isAimingBasket ? 0.05 : 0.16) && onControlsState) {
      hudPushTimerRef.current = 0;
      const holder = localCarrierRef.current;
      let canSteal = false;
      if (holder && holder !== character.uid) {
        const remoteHolder = remotePlayers.find((rp) => rp.uid === holder);
        const npcHolder = npcAgentsRef.current.find((np) => np.uid === holder);
        const hx = remoteHolder
          ? remoteHolder.x
          : npcHolder
            ? npcHolder.x
            : localBallRef.current.x;
        const hz = remoteHolder
          ? remoteHolder.z
          : npcHolder
            ? npcHolder.z
            : localBallRef.current.z;
        canSteal = Math.hypot(px - hx, pz - hz) <= 2.4;
      }
      onControlsState({
        shotMeter: aimMeterRef.current,
        isAimingBasket,
        isCarryingBall: holder === character.uid,
        canSteal,
        raceNextLabel: '',
      });
    }
  });

  if (!venue) return null;

  // Render NPC Pembalap Motor 3D + Checkpoint arches
  if (venue.kind === 'balap_motor') {
    const me = room.participants[character.uid];
    const myCpIdx = me?.checkpoint ?? 0;
    const cps = venue.checkpoints ?? [];
    const targetIsFinish = myCpIdx >= cps.length;

    return (
      <group>
        {/* Pembalap NPC 3D dengan Motor & Helm */}
        {npcVisualList.map((npc) => (
          <group
            key={npc.uid}
            ref={(el) => {
              npcGroupRefs.current[npc.uid] = el;
            }}
            position={[npc.x, npc.y, npc.z]}
            rotation={[0, npc.rotY, 0]}
          >
            <group
              ref={(el) => {
                npcLeanGroupRefs.current[npc.uid] = el;
              }}
            >
              <VehicleModelMesh
                modelId={npc.motorModelId ?? 'motor_sport'}
                color={npc.motorColor ?? '#0EA5E9'}
                headlightsOn
                lod="simple"
                castShadow={false}
              />
              <group position={[0, 0.42, -0.08]}>
                <AvatarMesh
                  gender={npc.gender}
                  skinColor={npc.skinColor}
                  hairColor={npc.hairColor}
                  shirtColor={npc.shirtColor}
                  pantsColor={npc.pantsColor}
                  anim="driving"
                  ridingHelmet
                  castShadow={false}
                />
              </group>
            </group>
            <FloatingTag name={npc.name} yOffset={2.25} visible />
          </group>
        ))}

        {/* Garis Start/Finish highlight bila target berikutnya */}
        {room.status === 'playing' && targetIsFinish && (
          <group position={[venue.center.x, 0, venue.center.z]} rotation={[0, venue.yaw, 0]}>
            <mesh position={[0, 7, 0]}>
              <cylinderGeometry args={[0.9, 1.3, 14, 12, 1, true]} />
              <meshBasicMaterial color="#10b981" transparent opacity={0.22} depthWrite={false} />
            </mesh>
            <Text
              position={[0, 4.9, 0]}
              fontSize={0.55}
              color="#6ee7b7"
              outlineWidth={0.05}
              outlineColor="#064e3b"
              anchorX="center"
              anchorY="middle"
            >
              FINIS / PUTARAN BERIKUTNYA
            </Text>
          </group>
        )}

        {cps.map((cp, idx) => {
          const isNext = room.status === 'playing' && !me?.finishedAtMs && idx === myCpIdx;
          const isPassed = idx < myCpIdx;
          const archColor = isNext ? '#22c55e' : isPassed ? '#64748b' : '#f59e0b';
          const halfSpan = (cp.width || 8) / 2;

          return (
            <group key={cp.id} position={[cp.x, 0, cp.z]} rotation={[0, cp.rotY, 0]}>
              {/* Dua tiang checkpoint */}
              <mesh position={[-halfSpan, 1.8, 0]}>
                <cylinderGeometry args={[0.14, 0.16, 3.6, 8]} />
                <meshStandardMaterial color={archColor} roughness={0.45} />
              </mesh>
              <mesh position={[halfSpan, 1.8, 0]}>
                <cylinderGeometry args={[0.14, 0.16, 3.6, 8]} />
                <meshStandardMaterial color={archColor} roughness={0.45} />
              </mesh>
              <mesh position={[0, 3.5, 0]}>
                <boxGeometry args={[cp.width || 8, 0.36, 0.3]} />
                <meshStandardMaterial
                  color={archColor}
                  emissive={isNext ? '#16a34a' : '#000000'}
                  emissiveIntensity={isNext ? 0.8 : 0}
                  roughness={0.4}
                />
              </mesh>

              {/* Pilar cahaya langit khusus checkpoint berikutnya */}
              {isNext && (
                <>
                  <mesh position={[0, 7, 0]}>
                    <cylinderGeometry args={[0.65, 1.05, 14, 10, 1, true]} />
                    <meshBasicMaterial color="#22c55e" transparent opacity={0.22} depthWrite={false} />
                  </mesh>
                  <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[1.6, 2.3, 20]} />
                    <meshBasicMaterial color="#4ade80" transparent opacity={0.7} depthWrite={false} />
                  </mesh>
                </>
              )}

              <Text
                position={[0, 4.15, 0]}
                fontSize={0.42}
                color={isNext ? '#bbf7d0' : '#fef3c7'}
                outlineWidth={0.04}
                outlineColor="#0f172a"
                anchorX="center"
                anchorY="middle"
              >
                {`CP ${idx + 1}: ${cp.label}`}
              </Text>
            </group>
          );
        })}

        {/* Penanda Tikungan Sirkuit di Aspal agar Pembalap Mengikuti Jalur Resmi */}
        {room.status === 'playing' &&
          getRaceRouteWaypoints(venue).map((wp, idx, arr) => {
            if (!wp.isCorner) return null;
            const nextWp = arr[(idx + 1) % arr.length];
            const arrowYaw = Math.atan2(nextWp.x - wp.x, nextWp.z - wp.z);
            return (
              <group key={`corner_${idx}`} position={[wp.x, 0.06, wp.z]} rotation={[0, arrowYaw, 0]}>
                <mesh rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[1.4, 2.0, 16]} />
                  <meshBasicMaterial color="#38bdf8" transparent opacity={0.55} depthWrite={false} />
                </mesh>
                <mesh position={[0, 0.01, 1.4]} rotation={[-Math.PI / 2, 0, 0]}>
                  <coneGeometry args={[0.75, 1.35, 3]} />
                  <meshBasicMaterial color="#fde047" transparent opacity={0.85} depthWrite={false} />
                </mesh>
              </group>
            );
          })}
      </group>
    );
  }

  // Visual NPC Pemain Futsal & Basket + Bola Interaktif
  const activeHumanTeam = room.participants[character.uid]?.team === 'b' ? 'b' : 'a';
  const targetHoop = venue.kind === 'basket' ? getBasketTargetHoop(venue, activeHumanTeam) : null;

  return (
    <group>
      {/* Pemain & Kiper NPC 3D */}
      {npcVisualList.map((npc) => {
        const ringColor =
          npc.role === 'keeper'
            ? '#fbbf24'
            : npc.team === 'b'
              ? '#38bdf8'
              : '#f87171';
        return (
          <group
            key={npc.uid}
            ref={(el) => {
              npcGroupRefs.current[npc.uid] = el;
            }}
            position={[npc.x, npc.y, npc.z]}
            rotation={[0, npc.rotY, 0]}
          >
            <AvatarMesh
              gender={npc.gender}
              skinColor={npc.skinColor}
              hairColor={npc.hairColor}
              shirtColor={npc.shirtColor}
              pantsColor={npc.pantsColor}
              anim={npcAnimMap[npc.uid] ?? npc.anim}
              castShadow
            />
            <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.38, 0.5, 16]} />
              <meshBasicMaterial color={ringColor} transparent opacity={0.85} depthWrite={false} />
            </mesh>
            <FloatingTag name={npc.name} yOffset={2.1} visible />
          </group>
        );
      })}

      {/* Bayangan bola di lantai */}
      <mesh
        ref={ballShadowRef}
        position={[room.ball.x, 0.055, room.ball.z]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <circleGeometry args={[0.26, 12]} />
        <meshBasicMaterial color="#0f172a" transparent opacity={0.35} depthWrite={false} />
      </mesh>

      {/* Bola 3D Interaktif */}
      <group ref={ballGroupRef} position={[room.ball.x, room.ball.y, room.ball.z]}>
        <mesh ref={ballMeshRef} castShadow>
          <icosahedronGeometry args={[venue.kind === 'basket' ? 0.25 : 0.22, 1]} />
          <meshStandardMaterial
            color={venue.kind === 'basket' ? '#ea580c' : '#f8fafc'}
            roughness={0.55}
          />
        </mesh>
        {venue.kind === 'futsal' && (
          <mesh>
            <icosahedronGeometry args={[0.223, 0]} />
            <meshStandardMaterial color="#0f172a" wireframe />
          </mesh>
        )}
        {venue.kind === 'basket' && (
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.245, 0.018, 6, 16]} />
            <meshStandardMaterial color="#1e293b" roughness={0.6} />
          </mesh>
        )}
      </group>

      {/* Cincin penanda target ring basket agar pemain langsung paham arah menyerang */}
      {venue.kind === 'basket' && targetHoop && room.status === 'playing' && (
        <mesh position={[targetHoop.x, targetHoop.y + 0.04, targetHoop.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.32, 0.44, 16]} />
          <meshBasicMaterial color="#22c55e" transparent opacity={0.75} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};
