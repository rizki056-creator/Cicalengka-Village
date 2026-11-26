import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  advanceRaceCheckpoint,
  buildMinigameInviteUrl,
  buildMinigameNpcRoster,
  computeBasketShotOutcome,
  computeMinigameReward,
  detectFutsalGoal,
  extractRoomJoinToken,
  generateMinigameRoomCode,
  getBasketTargetHoop,
  getEffectiveRoomCode,
  getMinigameVenueById,
  getMinigameVenuesInZone,
  getRaceRouteWaypoints,
  hasNpcParticipants,
  isShortRoomCode,
  MAX_REWARDED_MINIGAME_MATCHES_PER_DAY,
  MINIGAME_VENUES,
  stepSportsBallPhysics,
} from '../../../../functions/src/helpers/minigamesMultiplayer';
import {
  createInitialNpcRuntimeAgents,
  stepMinigameNpcs,
} from '../../world3d/minigameNpcEngine';
import { createInitialBallState } from '../../world3d/useMinigameSync';
import { classifyTerrainAt } from '../../world3d/vehicles/vehiclePhysics';
import type { MinigameParticipant, MinigameRoomDoc } from '../../types/game';
import { localSimulation, type LocalSimulationState } from '../localSimulation';

describe('Arena Minigame Multiplayer (Futsal, Basket Streetball, Balap Motor)', () => {
  let simState!: LocalSimulationState;
  let unsubscribe: (() => void) | null = null;

  beforeEach(() => {
    localSimulation.reset();
    unsubscribe = localSimulation.subscribe((s) => {
      simState = s;
    });
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
  });

  afterEach(() => {
    unsubscribe?.();
    unsubscribe = null;
  });

  it('menyediakan seluruh 12 venue (Futsal, Basket, Balap Motor) di Cicalengka, Bandung, Rancaekek, dan Nagreg beserta lintasan balap 7 checkpoint', () => {
    expect(MINIGAME_VENUES).toHaveLength(12);
    expect(getMinigameVenuesInZone('cicalengka')).toHaveLength(3);
    expect(getMinigameVenuesInZone('bandung')).toHaveLength(3);
    expect(getMinigameVenuesInZone('rancaekek')).toHaveLength(3);
    expect(getMinigameVenuesInZone('nagreg')).toHaveLength(3);

    for (const circuitId of ['balap_cicalengka', 'balap_bandung', 'balap_rancaekek', 'balap_nagreg']) {
      const circuit = getMinigameVenueById(circuitId);
      expect(circuit).not.toBeNull();
      expect(circuit?.checkpoints).toHaveLength(7);
      expect(circuit?.startGrid).toHaveLength(8);
      expect(circuit?.totalLaps).toBe(2);
    }
  });

  it('mensimulasikan fisika bola futsal, pantulan dinding samping, dan deteksi gol tim A & B', () => {
    const futsal = getMinigameVenueById('futsal_cicalengka')!;
    const initialBall = createInitialBallState(futsal);

    // Tendang miring menuju dinding samping (+Z) dan pantul balik
    const stepped = stepSportsBallPhysics(
      futsal,
      {
        x: initialBall.x,
        y: initialBall.y,
        z: futsal.center.z + futsal.width / 2 - 0.1,
        vx: 0,
        vy: 0,
        vz: 10,
        radius: 0.22,
      },
      0.04
    );
    expect(stepped.vz).toBeLessThan(0);
    expect(stepped.z).toBeLessThanOrEqual(futsal.center.z + futsal.width / 2);

    // Tembak ke gawang timur (+X) -> Tim A mencetak gol
    const eastGoal = detectFutsalGoal(futsal, futsal.center.x + futsal.length / 2 - 0.1, futsal.center.z, 0.22);
    expect(eastGoal.scoredTeam).toBe('a');

    // Tembak ke gawang barat (-X) -> Tim B mencetak gol
    const westGoal = detectFutsalGoal(futsal, futsal.center.x - futsal.length / 2 + 0.1, futsal.center.z, 0.22);
    expect(westGoal.scoredTeam).toBe('b');

    // Di luar lebar gawang -> bukan gol
    const wideShot = detectFutsalGoal(futsal, futsal.center.x + futsal.length / 2 - 0.1, futsal.center.z + 4.0, 0.22);
    expect(wideShot.scoredTeam).toBeNull();
  });

  it('menghitung akurasi tembakan basket 2 poin, 3 poin, dan tembakan meleset terhadap ring 3.05m', () => {
    const basket = getMinigameVenueById('basket_bandung')!;
    const hoopA = getBasketTargetHoop(basket, 'a');
    expect(hoopA.y).toBe(3.05);
    expect(hoopA.x).toBeGreaterThan(basket.center.x);

    // Tembakan jarak dekat (2 poin) tepat di sweet spot 0.50
    const twoPt = computeBasketShotOutcome({
      venue: basket,
      shooterTeam: 'a',
      shooterX: hoopA.x - 3.2,
      shooterZ: hoopA.z,
      meterValue: 0.5,
    });
    expect(twoPt.scored).toBe(true);
    expect(twoPt.points).toBe(2);
    expect(twoPt.isThreePointer).toBe(false);

    // Tembakan di luar garis busur >= 6.2m (3 poin) tepat di sweet spot 0.51
    const threePt = computeBasketShotOutcome({
      venue: basket,
      shooterTeam: 'a',
      shooterX: hoopA.x - 7.5,
      shooterZ: hoopA.z + 1.5,
      meterValue: 0.51,
    });
    expect(threePt.scored).toBe(true);
    expect(threePt.points).toBe(3);
    expect(threePt.isThreePointer).toBe(true);

    // Meter meleset jauh (0.92) -> tidak masuk
    const missed = computeBasketShotOutcome({
      venue: basket,
      shooterTeam: 'a',
      shooterX: hoopA.x - 4.0,
      shooterZ: hoopA.z,
      meterValue: 0.92,
    });
    expect(missed.scored).toBe(false);
    expect(missed.points).toBe(0);
  });

  it('melacak progres 7 checkpoint berurutan pada 2 putaran hingga finis balap motor', () => {
    const circuit = getMinigameVenueById('balap_bandung')!;
    const cps = circuit.checkpoints!;
    let progress = { lap: 1, checkpoint: 0, finishedAtMs: null as number | null };

    // Melewati posisi acak di luar CP 1 tidak memajukan checkpoint
    const ignored = advanceRaceCheckpoint({
      venue: circuit,
      posX: 0,
      posZ: 0,
      progress,
      nowMs: 1_000,
    });
    expect(ignored.event).toBe('none');
    expect(ignored.checkpoint).toBe(0);

    // Putaran 1: lewati seluruh 7 checkpoint + garis finis/start
    for (let i = 0; i < cps.length; i += 1) {
      const res = advanceRaceCheckpoint({
        venue: circuit,
        posX: cps[i].x,
        posZ: cps[i].z,
        progress,
        nowMs: 2_000 + i * 1_000,
      });
      expect(res.event).toBe('checkpoint');
      progress = { lap: res.lap, checkpoint: res.checkpoint, finishedAtMs: res.finishedAtMs };
    }
    const lapDone = advanceRaceCheckpoint({
      venue: circuit,
      posX: circuit.center.x,
      posZ: circuit.center.z,
      progress,
      nowMs: 10_000,
    });
    expect(lapDone.event).toBe('lap_complete');
    expect(lapDone.lap).toBe(2);
    expect(lapDone.checkpoint).toBe(0);
    progress = { lap: lapDone.lap, checkpoint: lapDone.checkpoint, finishedAtMs: lapDone.finishedAtMs };

    // Putaran 2: lewati seluruh 7 checkpoint + garis finis
    for (let i = 0; i < cps.length; i += 1) {
      const res = advanceRaceCheckpoint({
        venue: circuit,
        posX: cps[i].x,
        posZ: cps[i].z,
        progress,
        nowMs: 12_000 + i * 1_000,
      });
      progress = { lap: res.lap, checkpoint: res.checkpoint, finishedAtMs: res.finishedAtMs };
    }
    const raceFinish = advanceRaceCheckpoint({
      venue: circuit,
      posX: circuit.center.x,
      posZ: circuit.center.z,
      progress,
      nowMs: 25_000,
    });
    expect(raceFinish.event).toBe('finished');
    expect(raceFinish.finishedAtMs).toBe(25_000);
  });

  it('menghitung hadiah multiplayer vs solo serta memvalidasi klaim idempoten dan batas harian WIB di simulasi lokal', () => {
    // Evaluasi perhitungan hadiah
    expect(
      computeMinigameReward({
        kind: 'futsal',
        mode: 'multiplayer',
        uid: 'u1',
        participantTeam: 'a',
        scoreA: 3,
        scoreB: 1,
      }).moneyReward
    ).toBe(25_000);

    expect(
      computeMinigameReward({
        kind: 'balap_motor',
        mode: 'multiplayer',
        uid: 'u1',
        participantTeam: 'racer',
        scoreA: 0,
        scoreB: 0,
        raceStandings: [
          { uid: 'u1', finishedAtMs: 22_000, lap: 2, checkpoint: 7 },
          { uid: 'u2', finishedAtMs: 26_000, lap: 2, checkpoint: 7 },
        ],
      }).placementLabel
    ).toContain('Juara 1');

    // Uji alur simulasi lokal lengkap
    localSimulation.activateNewCharacter('u_arena_1', {
      name: 'Bima Arena',
      username: 'bima.arena',
      gender: 'laki-laki',
      skinColor: '#E8B88E',
      hairColor: '#1F2937',
      shirtColor: '#2563EB',
      pantsColor: '#1E293B',
    });

    const startMoney = simState.character!.money;
    const room: MinigameRoomDoc = {
      id: 'mg_futsal_sim_1',
      venueId: 'futsal_cicalengka',
      kind: 'futsal',
      zone: 'cicalengka',
      hostUid: 'u_arena_1',
      hostName: 'Bima Arena',
      title: 'Futsal Simulasi',
      status: 'finished',
      mode: 'multiplayer',
      participantUids: ['u_arena_1', 'u_arena_2'],
      participants: {
        u_arena_1: {
          uid: 'u_arena_1',
          name: 'Bima Arena',
          team: 'a',
          ready: true,
          joinedAtMs: 1000,
          score: 2,
          lap: 1,
          checkpoint: 0,
          finishedAtMs: null,
        },
        u_arena_2: {
          uid: 'u_arena_2',
          name: 'Lawan',
          team: 'b',
          ready: true,
          joinedAtMs: 1000,
          score: 0,
          lap: 1,
          checkpoint: 0,
          finishedAtMs: null,
        },
      },
      scoreA: 2,
      scoreB: 0,
      ball: createInitialBallState(getMinigameVenueById('futsal_cicalengka')!),
      lastEventText: 'Pertandingan selesai!',
      countdownEndsAtMs: 1000,
      matchEndsAtMs: 2000,
      createdAtMs: 500,
      updatedAtMs: 2000,
      updatedByUid: 'u_arena_1',
    };

    localSimulation.upsertMinigameRoom(room);
    expect(simState.minigameRooms).toHaveLength(1);

    const claim1 = localSimulation.claimMinigameReward(room.id);
    expect(claim1.ok).toBe(true);
    expect(claim1.alreadyClaimed).toBe(false);
    expect(claim1.moneyReward).toBe(25_000);
    expect(simState.character!.money).toBe(startMoney + 25_000);

    // Klaim ulang pada room sama harus idempoten tanpa menambah uang ganda
    const claimAgain = localSimulation.claimMinigameReward(room.id);
    expect(claimAgain.alreadyClaimed).toBe(true);
    expect(simState.character!.money).toBe(startMoney + 25_000);

    // Klaim hingga mencapai batas 10x per hari WIB -> klaim ke-11 tidak memberi uang tambahan
    for (let i = 2; i <= MAX_REWARDED_MINIGAME_MATCHES_PER_DAY + 1; i += 1) {
      const nextRoom: MinigameRoomDoc = {
        ...room,
        id: `mg_futsal_sim_${i}`,
      };
      localSimulation.upsertMinigameRoom(nextRoom);
      const claimRes = localSimulation.claimMinigameReward(nextRoom.id);
      if (i <= MAX_REWARDED_MINIGAME_MATCHES_PER_DAY) {
        expect(claimRes.cappedDaily).toBe(false);
        expect(claimRes.moneyReward).toBe(25_000);
      } else {
        expect(claimRes.cappedDaily).toBe(true);
        expect(claimRes.moneyReward).toBe(0);
      }
    }

    localSimulation.deleteMinigameRoom(room.id);
    expect(simState.minigameRooms.some((r) => r.id === room.id)).toBe(false);
  });

  it('membentuk roster NPC untuk Futsal, Basket, dan Balap Motor serta mensimulasikan AI lawan NPC', () => {
    const futsal = getMinigameVenueById('futsal_cicalengka')!;
    const basket = getMinigameVenueById('basket_bandung')!;
    const circuit = getMinigameVenueById('balap_nagreg')!;

    const futsalRoster = buildMinigameNpcRoster({ venue: futsal, humanTeam: 'a' });
    expect(futsalRoster).toHaveLength(5);
    expect(futsalRoster.filter((n) => n.team === 'a')).toHaveLength(2);
    expect(futsalRoster.filter((n) => n.team === 'b')).toHaveLength(3);
    expect(futsalRoster.some((n) => n.role === 'keeper' && n.team === 'b')).toBe(true);

    const basketRoster = buildMinigameNpcRoster({ venue: basket, humanTeam: 'a' });
    expect(basketRoster).toHaveLength(3);
    expect(basketRoster.filter((n) => n.team === 'b')).toHaveLength(2);

    const raceRoster = buildMinigameNpcRoster({ venue: circuit, humanTeam: 'racer' });
    expect(raceRoster).toHaveLength(4);
    expect(raceRoster.every((n) => Boolean(n.motorModelId))).toBe(true);

    const toParticipants = (roster: typeof futsalRoster): Record<string, MinigameParticipant> => {
      const map: Record<string, MinigameParticipant> = {
        u_solo: {
          uid: 'u_solo',
          name: 'Pemain Solo',
          team: roster[0]?.team === 'racer' ? 'racer' : 'a',
          ready: true,
          joinedAtMs: 1000,
          score: 0,
          lap: 1,
          checkpoint: 0,
          finishedAtMs: null,
        },
      };
      for (const n of roster) {
        map[n.uid] = {
          uid: n.uid,
          name: n.name,
          team: n.team,
          ready: true,
          joinedAtMs: 1000,
          score: 0,
          lap: 1,
          checkpoint: 0,
          finishedAtMs: null,
          isNpc: true,
          npcRole: n.role,
          motorModelId: n.motorModelId,
          motorColor: n.motorColor,
        };
      }
      return map;
    };

    const futsalParticipants = toParticipants(futsalRoster);
    expect(hasNpcParticipants(futsalParticipants)).toBe(true);

    // Simulasi AI Futsal: NPC lawan mengejar & menembak bola saat menguasai bola di area tembak
    let futsalAgents = createInitialNpcRuntimeAgents({
      venue: futsal,
      participants: futsalParticipants,
      humanTeam: 'a',
    });
    const oppStriker = futsalAgents.find((a) => a.team === 'b' && a.role === 'striker')!;
    oppStriker.x = futsal.center.x - 5.5;
    oppStriker.z = futsal.center.z;
    oppStriker.windupSec = 1.0;
    oppStriker.actionCooldownSec = 0;

    const futsalStep = stepMinigameNpcs({
      venue: futsal,
      agents: futsalAgents,
      ball: { x: oppStriker.x, y: 0.22, z: oppStriker.z, vx: 0, vy: 0, vz: 0, radius: 0.22 },
      carrierUid: oppStriker.uid,
      lastTouchUid: oppStriker.uid,
      humanUid: 'u_solo',
      humanTeam: 'a',
      humanX: futsal.center.x + 2,
      humanZ: futsal.center.z + 3,
      dtSec: 0.04,
      nowMs: 50_000,
      status: 'playing',
      ballPickupLockSec: 0,
      stealGraceSec: 0,
    });
    expect(futsalStep.carrierUid).toBeNull();
    expect(futsalStep.ball.vx).toBeLessThan(-5);

    // Simulasi AI Basket: NPC membawa bola menembak ke ringnya
    const basketAgents = createInitialNpcRuntimeAgents({
      venue: basket,
      participants: toParticipants(basketRoster),
      humanTeam: 'a',
    });
    const basketOpp = basketAgents.find((a) => a.team === 'b')!;
    basketOpp.x = basket.center.x - 6.0;
    basketOpp.z = basket.center.z;
    basketOpp.windupSec = 1.5;
    basketOpp.actionCooldownSec = 0;

    const basketStep = stepMinigameNpcs({
      venue: basket,
      agents: basketAgents,
      ball: { x: basketOpp.x, y: 0.6, z: basketOpp.z, vx: 0, vy: 0, vz: 0, radius: 0.25 },
      carrierUid: basketOpp.uid,
      lastTouchUid: basketOpp.uid,
      humanUid: 'u_solo',
      humanTeam: 'a',
      humanX: basket.center.x + 4,
      humanZ: basket.center.z + 4,
      dtSec: 0.04,
      nowMs: 60_000,
      status: 'playing',
      ballPickupLockSec: 0,
      stealGraceSec: 0,
    });
    expect(basketStep.basketShot).not.toBeNull();
    expect(basketStep.basketShot?.shooterUid).toBe(basketOpp.uid);

    // Simulasi AI Balap Motor: Pembalap NPC melaju ke arah CP 1
    const raceAgents = createInitialNpcRuntimeAgents({
      venue: circuit,
      participants: toParticipants(raceRoster),
      humanTeam: 'racer',
    });
    const startX = raceAgents[0].x;
    const raceStep = stepMinigameNpcs({
      venue: circuit,
      agents: raceAgents,
      ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, radius: 0.22 },
      carrierUid: null,
      lastTouchUid: null,
      humanUid: 'u_solo',
      humanTeam: 'racer',
      humanX: circuit.center.x - 6,
      humanZ: circuit.center.z,
      dtSec: 0.05,
      nowMs: 70_000,
      status: 'playing',
      ballPickupLockSec: 0,
      stealGraceSec: 0,
    });
    expect(raceStep.agents[0].x).not.toBe(startX);
    expect(Math.hypot(raceStep.agents[0].vx, raceStep.agents[0].vz)).toBeGreaterThan(0);
  });

  it('menghitung hadiah kompetitif Solo vs NPC berdasarkan menang/kalah dan peringkat balapan', () => {
    const winVsNpc = computeMinigameReward({
      kind: 'futsal',
      mode: 'solo_practice',
      hasNpcOpponents: true,
      uid: 'u1',
      participantTeam: 'a',
      scoreA: 4,
      scoreB: 2,
    });
    expect(winVsNpc.moneyReward).toBe(25_000);
    expect(winVsNpc.placementLabel).toContain('Menang vs NPC');

    const lossVsNpc = computeMinigameReward({
      kind: 'basket',
      mode: 'solo_practice',
      hasNpcOpponents: true,
      uid: 'u1',
      participantTeam: 'a',
      scoreA: 6,
      scoreB: 9,
    });
    expect(lossVsNpc.moneyReward).toBe(9_000);
    expect(lossVsNpc.placementLabel).toContain('Partisipasi vs NPC');

    const raceSecondVsNpc = computeMinigameReward({
      kind: 'balap_motor',
      mode: 'solo_practice',
      hasNpcOpponents: true,
      uid: 'u1',
      participantTeam: 'racer',
      scoreA: 0,
      scoreB: 0,
      raceStandings: [
        { uid: 'npc_racer_1', finishedAtMs: 20_000, lap: 2, checkpoint: 7 },
        { uid: 'u1', finishedAtMs: 22_000, lap: 2, checkpoint: 7 },
        { uid: 'npc_racer_2', finishedAtMs: 25_000, lap: 2, checkpoint: 7 },
      ],
    });
    expect(raceSecondVsNpc.moneyReward).toBe(20_000);
    expect(raceSecondVsNpc.placementLabel).toContain('Juara 2 vs Pembalap NPC');

    // Verifikasi claimMinigameReward di simulasi lokal juga mengevaluasi rank NPC racer
    localSimulation.activateNewCharacter('u_solo_race', {
      name: 'Raka Solo',
      username: 'raka.solo',
      gender: 'laki-laki',
      skinColor: '#E8B88E',
      hairColor: '#1F2937',
      shirtColor: '#2563EB',
      pantsColor: '#1E293B',
    });
    const startMoney = simState.character!.money;
    const circuit = getMinigameVenueById('balap_cicalengka')!;
    const raceRoom: MinigameRoomDoc = {
      id: 'mg_race_npc_1',
      venueId: circuit.id,
      kind: 'balap_motor',
      zone: 'cicalengka',
      hostUid: 'u_solo_race',
      hostName: 'Raka Solo',
      title: 'Balap vs NPC',
      status: 'finished',
      mode: 'solo_practice',
      participantUids: ['u_solo_race'],
      participants: {
        u_solo_race: {
          uid: 'u_solo_race',
          name: 'Raka Solo',
          team: 'racer',
          ready: true,
          joinedAtMs: 1000,
          score: 0,
          lap: 2,
          checkpoint: 7,
          finishedAtMs: 21_000,
        },
        npc_racer_1: {
          uid: 'npc_racer_1',
          name: 'Mang Ujang (NPC)',
          team: 'racer',
          ready: true,
          joinedAtMs: 1000,
          score: 0,
          lap: 2,
          checkpoint: 7,
          finishedAtMs: 24_000,
          isNpc: true,
        },
      },
      scoreA: 0,
      scoreB: 0,
      ball: createInitialBallState(circuit),
      lastEventText: 'Finis!',
      countdownEndsAtMs: 1000,
      matchEndsAtMs: 50_000,
      createdAtMs: 500,
      updatedAtMs: 24_000,
      updatedByUid: 'u_solo_race',
    };
    localSimulation.upsertMinigameRoom(raceRoom);
    const claim = localSimulation.claimMinigameReward(raceRoom.id);
    expect(claim.moneyReward).toBe(32_000);
    expect(claim.placementLabel).toContain('Juara 1 vs Pembalap NPC');
    expect(simState.character!.money).toBe(startMoney + 32_000);
  });

  it('menjaga seluruh pembalap NPC balap motor di Cicalengka, Bandung, Rancaekek, dan Nagreg tetap berada di jalan aspal tanpa memotong tikungan', () => {
    for (const circuitId of ['balap_cicalengka', 'balap_bandung', 'balap_rancaekek', 'balap_nagreg']) {
      const circuit = getMinigameVenueById(circuitId)!;
      const waypoints = getRaceRouteWaypoints(circuit);
      expect(waypoints.length).toBeGreaterThanOrEqual(circuit.checkpoints!.length);
      expect(waypoints.some((w) => w.isCorner)).toBe(true);

      const roster = buildMinigameNpcRoster({ venue: circuit, humanTeam: 'racer' });
      const participants: Record<string, MinigameParticipant> = {
        u_human: {
          uid: 'u_human',
          name: 'Pembalap Uji',
          team: 'racer',
          ready: true,
          joinedAtMs: 1000,
          score: 0,
          lap: 1,
          checkpoint: 0,
          finishedAtMs: null,
        },
      };
      for (const n of roster) {
        participants[n.uid] = {
          uid: n.uid,
          name: n.name,
          team: n.team,
          ready: true,
          joinedAtMs: 1000,
          score: 0,
          lap: 1,
          checkpoint: 0,
          finishedAtMs: null,
          isNpc: true,
          npcRole: n.role,
          motorModelId: n.motorModelId,
          motorColor: n.motorColor,
        };
      }

      let agents = createInitialNpcRuntimeAgents({
        venue: circuit,
        participants,
        humanTeam: 'racer',
      });

      let nowMs = 100_000;
      const dtSec = 0.05;
      // Simulasikan 50 detik balapan (1000 langkah) mencakup tikungan pertama hingga garis lap
      for (let stepIdx = 0; stepIdx < 1000; stepIdx += 1) {
        nowMs += Math.round(dtSec * 1000);
        const res = stepMinigameNpcs({
          venue: circuit,
          agents,
          ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, radius: 0.22 },
          carrierUid: null,
          lastTouchUid: null,
          humanUid: 'u_human',
          humanTeam: 'racer',
          humanX: circuit.center.x - 6,
          humanZ: circuit.center.z,
          dtSec,
          nowMs,
          status: 'playing',
          ballPickupLockSec: 0,
          stealGraceSec: 0,
        });
        agents = res.agents;

        for (const a of agents) {
          const terrain = classifyTerrainAt(a.x, a.z, circuit.zone);
          expect(
            terrain.surface,
            `${circuitId} langkah ${stepIdx}: ${a.name} keluar aspal di (${a.x.toFixed(2)}, ${a.z.toFixed(2)})`
          ).toBe('asphalt');
        }
      }

      // Pastikan seluruh pembalap NPC sudah melaju melewati beberapa checkpoint atau bahkan putaran baru
      for (const a of agents) {
        const progressed = (a.lap - 1) * circuit.checkpoints!.length + a.checkpoint;
        expect(progressed).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it('mendeteksi penyelamatan kiper futsal secara swept (anti-tunneling) dan pantulan tiang gawang', () => {
    const futsal = getMinigameVenueById('futsal_cicalengka')!;
    const roster = buildMinigameNpcRoster({ venue: futsal, humanTeam: 'a' });
    const participants: Record<string, MinigameParticipant> = {
      u_striker: {
        uid: 'u_striker',
        name: 'Striker',
        team: 'a',
        ready: true,
        joinedAtMs: 1000,
        score: 0,
        lap: 1,
        checkpoint: 0,
        finishedAtMs: null,
      },
    };
    for (const n of roster) {
      participants[n.uid] = {
        uid: n.uid,
        name: n.name,
        team: n.team,
        ready: true,
        joinedAtMs: 1000,
        score: 0,
        lap: 1,
        checkpoint: 0,
        finishedAtMs: null,
        isNpc: true,
        npcRole: n.role,
      };
    }

    const agents = createInitialNpcRuntimeAgents({
      venue: futsal,
      participants,
      humanTeam: 'a',
    });
    const keeperB = agents.find((a) => a.team === 'b' && a.role === 'keeper')!;
    keeperB.x = futsal.center.x + futsal.length / 2 - 1.25;
    keeperB.z = futsal.center.z;
    keeperB.actionCooldownSec = 0;

    // Tembakan cepat lurus mengarah ke kiper (meski posisi akhir bola sudah melewati kiper dalam 1 frame)
    const savedRes = stepMinigameNpcs({
      venue: futsal,
      agents,
      ball: {
        x: keeperB.x + 0.8,
        y: 0.22,
        z: keeperB.z + 0.1,
        vx: 15.5,
        vy: 0,
        vz: 0,
        radius: 0.22,
      },
      prevBallX: keeperB.x - 0.9,
      prevBallZ: keeperB.z,
      carrierUid: null,
      lastTouchUid: 'u_striker',
      humanUid: 'u_striker',
      humanTeam: 'a',
      humanX: futsal.center.x + 4,
      humanZ: futsal.center.z,
      dtSec: 0.04,
      nowMs: 80_000,
      status: 'playing',
      ballPickupLockSec: 0,
      stealGraceSec: 0,
    });
    expect(savedRes.ball.vx).toBeLessThan(0);
    expect(savedRes.eventText).toContain('menyelamatkan gawang');

    // Pantulan tiang gawang timur (+X, z = center.z + 2.0)
    const postHit = stepSportsBallPhysics(
      futsal,
      {
        x: futsal.center.x + futsal.length / 2 - 0.25,
        y: 0.22,
        z: futsal.center.z + 2.02,
        vx: 10,
        vy: 0,
        vz: 0.4,
        radius: 0.22,
      },
      0.04
    );
    expect(postHit.vx).toBeLessThan(0);
  });

  it('membuat kode room acak yang valid, membangun link undangan, dan mengekstrak token dari link atau kode', () => {
    const code = generateMinigameRoomCode(6);
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(isShortRoomCode(code)).toBe(true);
    expect(isShortRoomCode('mg_futsal_cicalengka_123')).toBe(false);

    const inviteUrl = buildMinigameInviteUrl('https://cicalengka-life.web.app/', code);
    expect(inviteUrl).toBe(`https://cicalengka-life.web.app/?room=${code}`);
    expect(extractRoomJoinToken(inviteUrl)).toBe(code);
    expect(extractRoomJoinToken(`/?room=${code}&ref=chat`)).toBe(code);
    expect(extractRoomJoinToken(`  ${code.toLowerCase()}  `)).toBe(code.toLowerCase());
    expect(extractRoomJoinToken('https://example.com/?room=mg_futsal_cicalengka_abc')).toBe(
      'mg_futsal_cicalengka_abc'
    );

    expect(getEffectiveRoomCode({ id: 'mg_1', roomCode: 'k7m4p9' })).toBe('K7M4P9');
    expect(getEffectiveRoomCode({ id: 'mg_legacy_1' })).toBe('mg_legacy_1');
  });
});
