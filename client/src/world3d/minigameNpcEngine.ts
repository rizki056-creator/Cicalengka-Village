import {
  advanceRaceCheckpoint,
  buildMinigameNpcRoster,
  computeBasketShotOutcome,
  getBasketTargetHoop,
  getRaceRouteWaypoints,
  isNpcParticipantUid,
  pointToSegmentDistance2D,
  type BallPhysicsState,
  type MinigameNpcProfile,
  type MinigameNpcRole,
  type MinigameVenueDef,
} from '../../../functions/src/helpers/minigamesMultiplayer';
import type { MinigameParticipant, MinigameTeamId } from '../types/game';

export interface MinigameNpcRuntimeAgent {
  uid: string;
  name: string;
  team: MinigameTeamId;
  role: MinigameNpcRole;
  gender: 'laki-laki' | 'perempuan';
  skinColor: string;
  hairColor: string;
  shirtColor: string;
  pantsColor: string;
  motorModelId?: string;
  motorColor?: string;
  speedFactor: number;
  x: number;
  y: number;
  z: number;
  rotY: number;
  vx: number;
  vz: number;
  anim: 'idle' | 'walk' | 'driving';
  wheelSpinRad: number;
  leanAngle: number;
  homeX: number;
  homeZ: number;
  laneOffset: number;
  actionCooldownSec: number;
  windupSec: number;
  lap: number;
  checkpoint: number;
  routeWaypointIdx: number;
  finishedAtMs: number | null;
}

export interface MinigameNpcStepContext {
  venue: MinigameVenueDef;
  agents: MinigameNpcRuntimeAgent[];
  ball: BallPhysicsState;
  prevBallX?: number;
  prevBallZ?: number;
  carrierUid: string | null;
  lastTouchUid: string | null;
  humanUid: string;
  humanTeam: MinigameTeamId;
  humanX: number;
  humanZ: number;
  dtSec: number;
  nowMs: number;
  status: 'lobby' | 'countdown' | 'playing' | 'finished';
  ballPickupLockSec: number;
  stealGraceSec: number;
}

export interface MinigameNpcBasketShotEvent {
  shooterUid: string;
  shooterName: string;
  shooterTeam: MinigameTeamId;
  fromX: number;
  fromZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  scored: boolean;
  points: 0 | 2 | 3;
  isThreePointer: boolean;
}

export interface MinigameNpcStepResult {
  agents: MinigameNpcRuntimeAgent[];
  ball: BallPhysicsState;
  carrierUid: string | null;
  lastTouchUid: string | null;
  ballPickupLockSec: number;
  stealGraceSec: number;
  basketShot: MinigameNpcBasketShotEvent | null;
  raceUpdated: boolean;
  eventText: string | null;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function deterministicUnit(seed: string, tick: number): number {
  let h = 2166136261;
  const full = `${seed}_${Math.floor(tick)}`;
  for (let i = 0; i < full.length; i += 1) {
    h ^= full.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}

function moveTowards(
  agent: MinigameNpcRuntimeAgent,
  targetX: number,
  targetZ: number,
  maxSpeed: number,
  dt: number,
  stopDist = 0.25
): void {
  const dx = targetX - agent.x;
  const dz = targetZ - agent.z;
  const dist = Math.hypot(dx, dz);
  if (dist <= stopDist) {
    agent.vx = 0;
    agent.vz = 0;
    agent.anim = 'idle';
    return;
  }
  const speed = dist < 0.8 ? maxSpeed * 0.65 : maxSpeed;
  agent.vx = (dx / dist) * speed;
  agent.vz = (dz / dist) * speed;
  agent.x += agent.vx * dt;
  agent.z += agent.vz * dt;
  agent.rotY = Math.atan2(agent.vx, agent.vz);
  agent.anim = 'walk';
}

export function createInitialNpcRuntimeAgents(params: {
  venue: MinigameVenueDef;
  participants: Record<string, MinigameParticipant>;
  humanTeam: MinigameTeamId;
}): MinigameNpcRuntimeAgent[] {
  const { venue, participants, humanTeam } = params;
  const roster = buildMinigameNpcRoster({ venue, humanTeam });
  const rosterMap = new Map<string, MinigameNpcProfile>(roster.map((r) => [r.uid, r]));

  const npcEntries = Object.values(participants).filter(
    (p) => p && (isNpcParticipantUid(p.uid) || p.isNpc)
  );
  const sourceProfiles: MinigameNpcProfile[] =
    npcEntries.length > 0
      ? npcEntries.map((p, idx) => {
          const matched = rosterMap.get(p.uid);
          if (matched) return matched;
          return {
            uid: p.uid,
            name: p.name,
            team: p.team,
            role: p.npcRole ?? (venue.kind === 'balap_motor' ? 'racer' : 'forward'),
            gender: idx % 2 === 1 ? 'perempuan' : 'laki-laki',
            skinColor: '#E8B88E',
            hairColor: '#1F2937',
            shirtColor: p.team === 'b' ? '#2563EB' : '#DC2626',
            pantsColor: '#0F172A',
            motorModelId: p.motorModelId ?? 'motor_sport',
            motorColor: p.motorColor ?? '#0EA5E9',
            speedFactor: 0.88 + (idx % 4) * 0.04,
          };
        })
      : [];

  const halfLen = venue.length / 2;
  const cx = venue.center.x;
  const cz = venue.center.z;

  if (venue.kind === 'balap_motor') {
    const startGrid = venue.startGrid ?? [];
    return sourceProfiles.map((prof, idx) => {
      const slot = startGrid[(idx + 1) % Math.max(1, startGrid.length)] ?? {
        x: cx - 6 - idx * 3,
        z: cz + (idx % 2 === 0 ? -1.5 : 1.5),
        rotY: Math.PI / 2,
      };
      const participant = participants[prof.uid];
      const laneOffsets = [-1.05, -0.35, 0.35, 1.05];
      return {
        ...prof,
        speedFactor: prof.speedFactor ?? 0.9,
        x: slot.x,
        y: 0.1,
        z: slot.z,
        rotY: slot.rotY,
        vx: 0,
        vz: 0,
        anim: 'driving',
        wheelSpinRad: 0,
        leanAngle: 0,
        homeX: slot.x,
        homeZ: slot.z,
        laneOffset: laneOffsets[idx % laneOffsets.length],
        actionCooldownSec: 0,
        windupSec: 0,
        lap: participant?.lap ?? 1,
        checkpoint: participant?.checkpoint ?? 0,
        routeWaypointIdx: 0,
        finishedAtMs: participant?.finishedAtMs ?? null,
      };
    });
  }

  let oppFwdCount = 0;
  return sourceProfiles.map((prof, idx) => {
    const isTeamA = prof.team === 'a';
    const sideSign = isTeamA ? -1 : 1;
    let homeX = cx + sideSign * 4.0;
    let homeZ = cz;

    if (venue.kind === 'futsal') {
      if (prof.role === 'keeper') {
        homeX = cx + sideSign * (halfLen - 1.15);
        homeZ = cz;
      } else if (isTeamA) {
        homeX = cx - 4.4;
        homeZ = cz + 2.8;
      } else {
        oppFwdCount += 1;
        homeX = cx + 4.4;
        homeZ = cz + (oppFwdCount === 1 ? -2.4 : 2.6);
      }
    } else {
      // Basket 2v2
      if (isTeamA) {
        homeX = cx - 3.6;
        homeZ = cz + 2.8;
      } else {
        oppFwdCount += 1;
        homeX = cx + (oppFwdCount === 1 ? 3.8 : 5.4);
        homeZ = cz + (oppFwdCount === 1 ? -2.1 : 2.2);
      }
    }

    const participant = participants[prof.uid];
    return {
      ...prof,
      speedFactor: prof.speedFactor ?? 0.95,
      x: homeX,
      y: 0.02,
      z: homeZ,
      rotY: isTeamA ? Math.PI / 2 : -Math.PI / 2,
      vx: 0,
      vz: 0,
      anim: 'idle',
      wheelSpinRad: 0,
      leanAngle: 0,
      homeX,
      homeZ,
      laneOffset: (idx % 2 === 0 ? -1 : 1) * 1.6,
      actionCooldownSec: 0.35,
      windupSec: 0,
      lap: participant?.lap ?? 1,
      checkpoint: participant?.checkpoint ?? 0,
      routeWaypointIdx: 0,
      finishedAtMs: participant?.finishedAtMs ?? null,
    };
  });
}

export function stepMinigameNpcs(ctx: MinigameNpcStepContext): MinigameNpcStepResult {
  const {
    venue,
    humanUid,
    humanTeam,
    humanX,
    humanZ,
    nowMs,
    status,
  } = ctx;
  const dt = clamp(ctx.dtSec, 0.001, 0.05);
  const agents = ctx.agents.map((a) => ({
    ...a,
    actionCooldownSec: Math.max(0, a.actionCooldownSec - dt),
  }));
  let ball: BallPhysicsState = { ...ctx.ball };
  let carrierUid = ctx.carrierUid;
  let lastTouchUid = ctx.lastTouchUid;
  let ballPickupLockSec = Math.max(0, ctx.ballPickupLockSec - dt);
  let stealGraceSec = Math.max(0, ctx.stealGraceSec - dt);
  let basketShot: MinigameNpcBasketShotEvent | null = null;
  let raceUpdated = false;
  let eventText: string | null = null;

  if (agents.length === 0 || status !== 'playing') {
    return {
      agents,
      ball,
      carrierUid,
      lastTouchUid,
      ballPickupLockSec,
      stealGraceSec,
      basketShot,
      raceUpdated,
      eventText,
    };
  }

  // --- BALAP MOTOR SIRKUIT AI (MENGIKUTI WAYPOINT JALAN ASPAL TANPA MEMOTONG) ---
  if (venue.kind === 'balap_motor') {
    const route = getRaceRouteWaypoints(venue);
    for (const npc of agents) {
      if (npc.finishedAtMs != null) {
        npc.vx *= Math.exp(-3 * dt);
        npc.vz *= Math.exp(-3 * dt);
        npc.x += npc.vx * dt;
        npc.z += npc.vz * dt;
        npc.leanAngle = THREE_LERP(npc.leanAngle, 0, Math.min(1, dt * 6));
        if (Math.hypot(npc.vx, npc.vz) < 0.2) {
          npc.vx = 0;
          npc.vz = 0;
          npc.anim = 'idle';
        }
        continue;
      }

      if (route.length === 0) continue;
      let wpIdx = ((npc.routeWaypointIdx ?? 0) % route.length + route.length) % route.length;
      let wp = route[wpIdx];

      // Majukan waypoint bila sudah masuk radius tikungan / garis jalan
      let advanceGuard = 0;
      while (advanceGuard < 3) {
        const reachRadius = wp.isCorner ? 2.1 : 2.8;
        if (Math.hypot(wp.x - npc.x, wp.z - npc.z) <= reachRadius) {
          wpIdx = (wpIdx + 1) % route.length;
          wp = route[wpIdx];
          advanceGuard += 1;
        } else {
          break;
        }
      }
      npc.routeWaypointIdx = wpIdx;

      const prevWp = route[(wpIdx - 1 + route.length) % route.length];
      const nextWp = route[(wpIdx + 1) % route.length];
      const segDx = wp.x - prevWp.x;
      const segDz = wp.z - prevWp.z;
      const segLen = Math.max(0.01, Math.hypot(segDx, segDz));
      const perpX = -segDz / segLen;
      const perpZ = segDx / segLen;

      const distToWp = Math.hypot(wp.x - npc.x, wp.z - npc.z);
      const isCornerOrApproachingCorner = Boolean(wp.isCorner || (nextWp.isCorner && distToWp < 7.5));
      // Tarik jalur mendekati tengah aspal saat mendekati persimpangan 90 derajat agar tidak melebar keluar jalan
      const offsetFade = wp.isCorner ? 0 : nextWp.isCorner && distToWp < 8 ? Math.max(0, distToWp / 8) : 1;
      const clampedLane = clamp(npc.laneOffset, -1.05, 1.05) * offsetFade;
      const tx = wp.x + perpX * clampedLane;
      const tz = wp.z + perpZ * clampedLane;

      const desiredYaw = Math.atan2(tx - npc.x, tz - npc.z);
      const yawDiff = normalizeAngle(desiredYaw - npc.rotY);
      const maxTurn = (isCornerOrApproachingCorner || Math.abs(yawDiff) > 0.45 ? 4.8 : 3.4) * dt;
      npc.rotY = normalizeAngle(npc.rotY + clamp(yawDiff, -maxTurn, maxTurn));

      const cornerFactor =
        Math.abs(yawDiff) > 0.75
          ? 0.56
          : isCornerOrApproachingCorner || Math.abs(yawDiff) > 0.35
            ? 0.72
            : 1.0;
      const targetSpeed = 19.8 * npc.speedFactor * cornerFactor;
      const curSpeed = Math.hypot(npc.vx, npc.vz);
      const accelLerp = targetSpeed < curSpeed ? Math.min(1, dt * 5.2) : Math.min(1, dt * 2.8);
      const nextSpeed = curSpeed + (targetSpeed - curSpeed) * accelLerp;

      const prevNpcX = npc.x;
      const prevNpcZ = npc.z;
      npc.vx = Math.sin(npc.rotY) * nextSpeed;
      npc.vz = Math.cos(npc.rotY) * nextSpeed;
      npc.x += npc.vx * dt;
      npc.z += npc.vz * dt;
      npc.wheelSpinRad += (nextSpeed / 0.32) * dt;
      npc.leanAngle = THREE_LERP(npc.leanAngle, clamp(-yawDiff * 0.48, -0.35, 0.35), Math.min(1, dt * 8));
      npc.anim = 'driving';

      const res = advanceRaceCheckpoint({
        venue,
        posX: npc.x,
        posZ: npc.z,
        prevPosX: prevNpcX,
        prevPosZ: prevNpcZ,
        progress: {
          lap: npc.lap,
          checkpoint: npc.checkpoint,
          finishedAtMs: npc.finishedAtMs,
        },
        nowMs,
      });
      if (res.event !== 'none') {
        npc.lap = res.lap;
        npc.checkpoint = res.checkpoint;
        npc.finishedAtMs = res.finishedAtMs;
        raceUpdated = true;
        if (res.event === 'finished') {
          eventText = `${npc.name} melewati GARIS FINIS!`;
        } else if (res.event === 'lap_complete') {
          eventText = `${npc.name} masuk Putaran ${res.lap}!`;
        }
      }
    }

    return {
      agents,
      ball,
      carrierUid,
      lastTouchUid,
      ballPickupLockSec,
      stealGraceSec,
      basketShot,
      raceUpdated,
      eventText,
    };
  }

  // --- FUTSAL & BASKETBALL AI ---
  const halfLen = venue.length / 2;
  const halfWid = venue.width / 2;
  const minX = venue.center.x - halfLen + 0.65;
  const maxX = venue.center.x + halfLen - 0.65;
  const minZ = venue.center.z - halfWid + 0.65;
  const maxZ = venue.center.z + halfWid - 0.65;

  const carrierParticipantTeam: MinigameTeamId | null =
    carrierUid === humanUid
      ? humanTeam
      : agents.find((a) => a.uid === carrierUid)?.team ?? null;

  // Tentukan outfielder terdekat per tim untuk mengejar bola / menekan pembawa bola
  const nearestChaserByTeam: Record<'a' | 'b', string | null> = { a: null, b: null };
  for (const teamId of ['a', 'b'] as const) {
    let bestUid: string | null = null;
    let bestDist = Infinity;
    for (const a of agents) {
      if (a.team !== teamId || a.role === 'keeper') continue;
      const d = Math.hypot(a.x - ball.x, a.z - ball.z);
      if (d < bestDist) {
        bestDist = d;
        bestUid = a.uid;
      }
    }
    nearestChaserByTeam[teamId] = bestUid;
  }

  for (const npc of agents) {
    const myTeam: 'a' | 'b' = npc.team === 'b' ? 'b' : 'a';
    const attackDir = myTeam === 'a' ? 1 : -1;
    const targetGoalX = venue.center.x + attackDir * halfLen;
    const ownGoalX = venue.center.x - attackDir * halfLen;

    // 1. Kiper Futsal (deteksi sapuan bola cepat agar tembakan kencang tidak tembus begitu saja)
    if (venue.kind === 'futsal' && npc.role === 'keeper') {
      const guardX = ownGoalX + attackDir * 1.15;
      const guardZ = clamp(ball.z, venue.center.z - 1.75, venue.center.z + 1.75);
      moveTowards(npc, guardX, guardZ, 4.2, dt, 0.12);
      npc.rotY = Math.atan2(ball.x - npc.x, ball.z - npc.z);

      const segDistToBall =
        typeof ctx.prevBallX === 'number' && typeof ctx.prevBallZ === 'number'
          ? pointToSegmentDistance2D(npc.x, npc.z, ctx.prevBallX, ctx.prevBallZ, ball.x, ball.z)
          : Math.hypot(npc.x - ball.x, npc.z - ball.z);
      const ballSpeed = Math.hypot(ball.vx, ball.vz);
      const effectiveReach = ballSpeed >= 11.5 ? 0.72 : 1.05;
      if (
        (!carrierUid || carrierUid === npc.uid) &&
        segDistToBall <= effectiveReach &&
        ball.y <= 2.0 &&
        npc.actionCooldownSec <= 0
      ) {
        // Kiper menepis / menendang bola jauh keluar dari mulut gawang
        const clearVz = clamp((ball.z - venue.center.z) * 1.8, -4.5, 4.5);
        carrierUid = null;
        lastTouchUid = npc.uid;
        ballPickupLockSec = 0.5;
        npc.actionCooldownSec = 0.85;
        ball = {
          ...ball,
          x: npc.x + attackDir * 0.85,
          y: 0.25,
          z: npc.z,
          vx: attackDir * 10.6,
          vy: 2.3,
          vz: clearVz,
        };
        eventText = `${npc.name} menyelamatkan gawang!`;
      }
      continue;
    }

    // 2. NPC sedang membawa bola
    if (carrierUid === npc.uid) {
      npc.windupSec += dt;

      if (venue.kind === 'futsal') {
        const dribbleTargetX = venue.center.x + attackDir * (halfLen - 4.2);
        const dribbleTargetZ = clamp(venue.center.z + npc.laneOffset * 0.75, minZ + 0.8, maxZ - 0.8);
        moveTowards(npc, dribbleTargetX, dribbleTargetZ, 4.45, dt, 0.4);
        ball.x = npc.x + Math.sin(npc.rotY) * 0.7;
        ball.y = 0.22;
        ball.z = npc.z + Math.cos(npc.rotY) * 0.7;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;

        // Rekan tim sesekali mengoper ke pemain manusia jika pemain berada di posisi lebih maju
        const distNpcToGoal = Math.abs(targetGoalX - npc.x);
        const distHumanToGoal = Math.abs(targetGoalX - humanX);
        if (
          myTeam === humanTeam &&
          distHumanToGoal + 2.2 < distNpcToGoal &&
          npc.windupSec >= 0.8 &&
          npc.actionCooldownSec <= 0
        ) {
          const pdx = humanX - npc.x;
          const pdz = humanZ - npc.z;
          const pDist = Math.max(0.1, Math.hypot(pdx, pdz));
          carrierUid = null;
          lastTouchUid = npc.uid;
          ballPickupLockSec = 0.45;
          npc.actionCooldownSec = 1.1;
          npc.windupSec = 0;
          ball = {
            ...ball,
            x: npc.x + (pdx / pDist) * 0.75,
            y: 0.22,
            z: npc.z + (pdz / pDist) * 0.75,
            vx: (pdx / pDist) * 9.5,
            vy: 0.45,
            vz: (pdz / pDist) * 9.5,
          };
          eventText = `${npc.name} mengoper bola kepadamu!`;
          continue;
        }

        // Tembak ke gawang saat dalam jarak tembak
        if (distNpcToGoal <= 9.2 && npc.windupSec >= 0.75 && npc.actionCooldownSec <= 0) {
          const u = deterministicUnit(npc.uid, nowMs / 350);
          const aimZ = venue.center.z + (u - 0.5) * 3.1;
          const sx = targetGoalX - npc.x;
          const sz = aimZ - npc.z;
          const sLen = Math.max(0.1, Math.hypot(sx, sz));
          const shotSpeed = 13.0;
          carrierUid = null;
          lastTouchUid = npc.uid;
          ballPickupLockSec = 0.55;
          npc.actionCooldownSec = 1.25;
          npc.windupSec = 0;
          npc.rotY = Math.atan2(sx, sz);
          ball = {
            ...ball,
            x: npc.x + (sx / sLen) * 0.75,
            y: 0.26,
            z: npc.z + (sz / sLen) * 0.75,
            vx: (sx / sLen) * shotSpeed,
            vy: 2.4,
            vz: (sz / sLen) * shotSpeed,
          };
          eventText = `${npc.name} melepaskan tendangan keras!`;
        }
        continue;
      }

      // Basket NPC carrier
      const targetHoop = getBasketTargetHoop(venue, myTeam);
      const spotX = targetHoop.x - attackDir * 4.4;
      const spotZ = clamp(venue.center.z + npc.laneOffset * 0.85, minZ + 1.0, maxZ - 1.0);
      moveTowards(npc, spotX, spotZ, 4.4, dt, 0.35);
      ball.x = npc.x + Math.sin(npc.rotY) * 0.65;
      ball.y = 0.45 + Math.abs(Math.sin(nowMs * 0.0085)) * 0.42;
      ball.z = npc.z + Math.cos(npc.rotY) * 0.65;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;

      const distToHoop = Math.hypot(npc.x - targetHoop.x, npc.z - targetHoop.z);
      if (distToHoop <= 7.8 && npc.windupSec >= 1.15 && npc.actionCooldownSec <= 0) {
        const guardedByHuman =
          myTeam !== humanTeam && Math.hypot(humanX - npc.x, humanZ - npc.z) <= 2.2;
        const u = deterministicUnit(npc.uid, nowMs / 400);
        // Sweet spot 0.5 +/- spread (~62% akurasi saat terbuka, ~36% saat dijaga ketat)
        const spread = guardedByHuman ? 0.25 : 0.17;
        const meterValue = clamp(0.5 + (u - 0.5) * 2 * spread, 0.05, 0.95);
        const outcome = computeBasketShotOutcome({
          venue,
          shooterTeam: myTeam,
          shooterX: npc.x,
          shooterZ: npc.z,
          meterValue,
        });
        carrierUid = null;
        lastTouchUid = npc.uid;
        ballPickupLockSec = 0.85;
        npc.actionCooldownSec = 1.4;
        npc.windupSec = 0;
        npc.rotY = Math.atan2(targetHoop.x - npc.x, targetHoop.z - npc.z);
        ball = {
          ...ball,
          x: outcome.scored
            ? venue.center.x
            : targetHoop.x + (targetHoop.x > venue.center.x ? -1.4 : 1.4),
          y: outcome.scored ? 0.25 : 1.2,
          z: outcome.scored ? venue.center.z : targetHoop.z,
          vx: 0,
          vy: 0,
          vz: 0,
        };
        basketShot = {
          shooterUid: npc.uid,
          shooterName: npc.name,
          shooterTeam: myTeam,
          fromX: npc.x,
          fromZ: npc.z,
          targetX: outcome.hoopPos.x,
          targetY: outcome.hoopPos.y,
          targetZ: outcome.hoopPos.z,
          scored: outcome.scored,
          points: outcome.points,
          isThreePointer: outcome.isThreePointer,
        };
        eventText = outcome.scored
          ? `${npc.name} mencetak +${outcome.points} poin!`
          : `${npc.name} menembak ring... meleset!`;
      }
      continue;
    }

    npc.windupSec = 0;

    // 3. Bola bebas: chaser terdekat mengejar & mengambil bola (jangan rebutan langsung jika rekan manusia lebih dekat)
    if (!carrierUid) {
      const humanCloserAndTeammate =
        myTeam === humanTeam &&
        Math.hypot(humanX - ball.x, humanZ - ball.z) + 0.5 <
          Math.hypot(npc.x - ball.x, npc.z - ball.z);

      if (nearestChaserByTeam[myTeam] === npc.uid && !humanCloserAndTeammate) {
        moveTowards(npc, ball.x, ball.z, 4.75, dt, 0.2);
        const canCatchPassOrLoose =
          (ballPickupLockSec <= 0 || (lastTouchUid === humanUid && myTeam === humanTeam && ballPickupLockSec <= 0.28)) &&
          npc.actionCooldownSec <= 0 &&
          Math.hypot(npc.x - ball.x, npc.z - ball.z) <= 1.02 &&
          ball.y <= 1.85;
        if (canCatchPassOrLoose) {
          carrierUid = npc.uid;
          lastTouchUid = npc.uid;
          npc.actionCooldownSec = 0.35;
          npc.windupSec = 0;
        }
      } else {
        const supportX = clamp(
          ball.x * 0.45 + venue.center.x * 0.55 + (myTeam === humanTeam ? attackDir * 2.5 : -attackDir * 2.2),
          minX + 1,
          maxX - 1
        );
        const supportZ = clamp(
          humanZ > venue.center.z ? venue.center.z - 2.9 : venue.center.z + 2.9,
          minZ + 0.8,
          maxZ - 0.8
        );
        moveTowards(npc, supportX, supportZ, 4.15, dt, 0.4);
      }
      continue;
    }

    // 4. Bola dibawa lawan: defender terdekat menekan & bisa merebut bola
    if (carrierParticipantTeam && carrierParticipantTeam !== myTeam) {
      if (nearestChaserByTeam[myTeam] === npc.uid) {
        const targetX = clamp(ball.x - attackDir * 0.4, minX, maxX);
        const targetZ = clamp(ball.z, minZ, maxZ);
        moveTowards(npc, targetX, targetZ, 4.55, dt, 0.35);

        if (
          stealGraceSec <= 0 &&
          npc.actionCooldownSec <= 0 &&
          Math.hypot(npc.x - ball.x, npc.z - ball.z) <= 1.12
        ) {
          carrierUid = npc.uid;
          lastTouchUid = npc.uid;
          stealGraceSec = 2.2;
          npc.actionCooldownSec = 0.5;
          npc.windupSec = 0;
          eventText = `${npc.name} merebut bola!`;
        }
      } else {
        // Jaga zona pertahanan
        const zoneX = clamp(ownGoalX + attackDir * 5.2, minX + 1, maxX - 1);
        const zoneZ = clamp(venue.center.z + npc.laneOffset, minZ + 0.8, maxZ - 0.8);
        moveTowards(npc, zoneX, zoneZ, 4.0, dt, 0.35);
      }
      continue;
    }

    // 5. Bola dibawa rekan satu tim -> buka ruang umpan di sayap lawan
    const rawAttackX =
      attackDir > 0
        ? Math.max(venue.center.x + halfLen * 0.48, humanX + 3.2)
        : Math.min(venue.center.x - halfLen * 0.48, humanX - 3.2);
    const attackRunX = clamp(rawAttackX, minX + 1.2, maxX - 1.2);
    const attackRunZ = clamp(
      humanZ > venue.center.z ? venue.center.z - 3.6 : venue.center.z + 3.6,
      minZ + 0.8,
      maxZ - 0.8
    );
    moveTowards(npc, attackRunX, attackRunZ, 4.35, dt, 0.45);
  }

  // Soft separation antar-NPC + terhadap pemain manusia agar tidak saling bertumpuk
  for (let i = 0; i < agents.length; i += 1) {
    const a = agents[i];
    if (a.role !== 'keeper') {
      const minHumanDist = a.team === humanTeam && carrierUid === humanUid ? 1.25 : 0.88;
      const dhx = a.x - humanX;
      const dhz = a.z - humanZ;
      const dh = Math.hypot(dhx, dhz);
      if (dh > 0.001 && dh < minHumanDist) {
        const push = (minHumanDist - dh) * 0.55;
        a.x += (dhx / dh) * push;
        a.z += (dhz / dh) * push;
      }
    }
    for (let j = i + 1; j < agents.length; j += 1) {
      const b = agents[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.001 && d < 0.9) {
        const push = (0.9 - d) * 0.5;
        a.x -= (dx / d) * push;
        a.z -= (dz / d) * push;
        b.x += (dx / d) * push;
        b.z += (dz / d) * push;
      }
    }
    a.x = clamp(a.x, minX, maxX);
    a.z = clamp(a.z, minZ, maxZ);
  }

  return {
    agents,
    ball,
    carrierUid,
    lastTouchUid,
    ballPickupLockSec,
    stealGraceSec,
    basketShot,
    raceUpdated,
    eventText,
  };
}

function THREE_LERP(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
