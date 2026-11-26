import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import clinicJson from '../../../../functions/src/config/clinic.json';
import { generateNpcFreeChatReply } from '../../../../functions/src/helpers/dialogueEngine';
import {
  DEFAULT_GAME_DAY_DURATION_MS,
  DEFAULT_GAME_EPOCH_MS,
  EFFECTIVE_POLICY_VERSION,
} from '../../../../functions/src/helpers/vitals';
import { localSimulation, type LocalSimulationState } from '../localSimulation';
import {
  checkPlayerVehicleTrafficBump,
  checkTrafficVehicleHitPlayer,
} from '../../world3d/vehicles/trafficCollision';
import type { NpcTrafficPositionEntry } from '../../world3d/vehicles/NpcTraffic3D';

let activeUnsub: (() => void) | null = null;

function seedCitizen(overrides: {
  uid?: string;
  money?: number;
  health?: number;
  energy?: number;
  hunger?: number;
  thirst?: number;
  mood?: number;
  lastPosition?: { x: number; y: number; z: number; rotY: number };
  lastCalculatedAt?: number;
} = {}) {
  if (activeUnsub) {
    activeUnsub();
    activeUnsub = null;
  }
  localSimulation.reset();
  let snapshot!: LocalSimulationState;
  activeUnsub = localSimulation.subscribe((s) => {
    snapshot = s;
  });
  const now = DEFAULT_GAME_EPOCH_MS + 10 * (DEFAULT_GAME_DAY_DURATION_MS / 24);
  const uid = overrides.uid ?? 'traffic_hospital_npc_tester';
  localSimulation.seedFromFirestore(
    {
      uid,
      name: 'Rizki Tester',
      nameLower: 'rizki tester',
      gender: 'laki-laki',
      skinColor: '#e0ac69',
      hairColor: '#1f2937',
      shirtColor: '#2563eb',
      pantsColor: '#1e293b',
      money: overrides.money ?? 50_000,
      health: overrides.health ?? 100,
      hygiene: 90,
      mood: overrides.mood ?? 80,
      policyVersion: EFFECTIVE_POLICY_VERSION,
      currentZone: 'cicalengka',
      skills: { komunikasi: 10, fisik: 10, hitung: 10, teknis: 10 },
      currentJob: null,
      activeShift: null,
      activeTrip: null,
      activeClinic: null,
      activeCourse: null,
      faintedCount: 0,
      lastPosition: overrides.lastPosition ?? { x: 10, y: 1, z: -10, rotY: 0 },
      reputation: 65,
      homeless: false,
      currentHomeId: 'prop_kos_kampung_5',
      createdAt: DEFAULT_GAME_EPOCH_MS,
      updatedAt: now,
    },
    {
      uid,
      hunger: overrides.hunger ?? 90,
      thirst: overrides.thirst ?? 90,
      energy: overrides.energy ?? 90,
      health: overrides.health ?? 100,
      hygiene: 90,
      mood: overrides.mood ?? 80,
      policyVersion: EFFECTIVE_POLICY_VERSION,
      lastCalculatedAt: overrides.lastCalculatedAt ?? now,
    }
  );
  return { uid, now, getState: () => snapshot };
}

describe('Mekanik Tertabrak Kendaraan, Evakuasi RS + Tagihan Pingsan, & Chat NPC', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localSimulation.reset();
  });

  afterEach(() => {
    if (activeUnsub) {
      activeUnsub();
      activeUnsub = null;
    }
    vi.useRealTimers();
    localSimulation.reset();
  });

  it('1. Mendeteksi tabrakan kendaraan NPC (mobil & motor) dengan pejalan kaki + bump kendaraan pemain', () => {
    const npcTrafficMap: Record<string, NpcTrafficPositionEntry> = {
      slot_motor_1: {
        slotId: 'slot_motor_1',
        modelId: 'motor_matic_harian',
        category: 'motorcycle',
        isMotorcycle: true,
        riderName: 'Mang Dadang',
        plateNumber: 'D 4512 CKL',
        x: 0,
        z: 0,
        rotY: 0, // menghadap +Z
        speedMps: 9.5,
        routeId: 'jalan_raya',
        yieldStopped: false,
      },
      slot_car_stopped: {
        slotId: 'slot_car_stopped',
        modelId: 'hatchback_kota',
        category: 'car',
        isMotorcycle: false,
        riderName: 'Pak Hendra',
        plateNumber: 'D 1001 CKL',
        x: 20,
        z: 20,
        rotY: 0,
        speedMps: 0.4, // terlalu pelan -> tidak menabrak
        routeId: 'jalan_raya',
        yieldStopped: true,
      },
      slot_car_fast: {
        slotId: 'slot_car_fast',
        modelId: 'hatchback_kota',
        category: 'car',
        isMotorcycle: false,
        riderName: 'Ibu Susi',
        plateNumber: 'D 1889 CKL',
        x: 40,
        z: -5,
        rotY: Math.PI / 2,
        speedMps: 11.2,
        routeId: 'jalan_raya',
        yieldStopped: false,
      },
    };

    // Kendaraan yang berhenti tidak menabrak pemain
    const stoppedHit = checkTrafficVehicleHitPlayer({
      playerX: 20,
      playerY: 1,
      playerZ: 20,
      npcTrafficMap,
      remoteVehicles: [],
    });
    expect(stoppedHit).toBeNull();

    // Tertabrak motor melaju
    const motorHit = checkTrafficVehicleHitPlayer({
      playerX: 0.25,
      playerY: 1,
      playerZ: 0.4,
      npcTrafficMap,
      remoteVehicles: [],
    });
    expect(motorHit).not.toBeNull();
    expect(motorHit?.isMotorcycle).toBe(true);
    expect(motorHit?.damageHealth).toBeGreaterThanOrEqual(8);
    expect(Math.hypot(motorHit!.knockVx, motorHit!.knockVz)).toBeGreaterThan(2);

    // Tertabrak mobil melaju lebih sakit daripada motor dengan jarak sama
    const carHit = checkTrafficVehicleHitPlayer({
      playerX: 40.3,
      playerY: 1,
      playerZ: -5.2,
      npcTrafficMap,
      remoteVehicles: [],
    });
    expect(carHit).not.toBeNull();
    expect(carHit?.isMotorcycle).toBe(false);
    expect(carHit!.damageHealth).toBeGreaterThanOrEqual(motorHit!.damageHealth);

    // Bump kendaraan pemain ke lalu lintas NPC
    const playerBump = checkPlayerVehicleTrafficBump({
      vehX: 40.6,
      vehZ: -5.2,
      vehSpeedMps: 8.5,
      vehHalfLength: 2.0,
      vehHalfWidth: 0.85,
      npcTrafficMap,
    });
    expect(playerBump).not.toBeNull();
    expect(playerBump?.slotKey).toBe('slot_car_fast');
  });

  it('2. Saat tertabrak hingga pingsan meski uang 0 atau kurang, tetap dievakuasi ke Rumah Sakit dan sisanya menjadi Tagihan yang bisa dilunasi', () => {
    const hospitalPos = clinicJson.faintPenalty.hospitalPos;
    const maxFee = clinicJson.faintPenalty.maxFee;

    // A. Kasus uang = 0 -> tetap dibawa ke Rumah Sakit & tagihan full maxFee (Rp25.000)
    const zeroSim = seedCitizen({ uid: 'broke_crash', money: 0, health: 12, mood: 60 });
    vi.setSystemTime(zeroSim.now);

    const crashRes = localSimulation.reportTrafficAccidentOrFaint({
      kind: 'traffic_hit',
      vehicleModelId: 'hatchback_kota',
      vehicleLabel: 'Hatchback Kota',
      plateNumber: 'D 1889 CKL',
      speedMps: 12,
      damageHealth: 24,
      damageMood: 12,
    });

    expect(crashRes.fainted).toBe(true);
    expect(crashRes.cashPaid).toBe(0);
    expect(crashRes.billedAmount).toBe(maxFee);
    expect(crashRes.totalFee).toBe(maxFee);
    expect(crashRes.billId).toBeTruthy();
    expect(crashRes.hospitalPos?.x).toBe(hospitalPos.x);
    expect(crashRes.hospitalPos?.z).toBe(hospitalPos.z);

    const stZero = zeroSim.getState();
    expect(stZero.character?.lastPosition.x).toBe(hospitalPos.x);
    expect(stZero.character?.lastPosition.z).toBe(hospitalPos.z);
    expect(stZero.character?.faintedCount).toBe(1);
    expect(stZero.character?.money).toBe(0);

    const billsZero = localSimulation.getBills().bills;
    const hospBill = billsZero.find((b) => b.id === crashRes.billId);
    expect(hospBill).toBeTruthy();
    expect(hospBill?.billType).toBe('hospital_emergency');
    expect(hospBill?.amount).toBe(maxFee);
    expect(hospBill?.status).toBe('unpaid');

    // Beri uang lalu lunasi tagihan Rumah Sakit
    stZero.character!.money = 40_000;
    const payRes = localSimulation.payBill(hospBill!.id);
    expect(payRes.ok).toBe(true);
    expect(localSimulation.getBills().bills.find((b) => b.id === hospBill!.id)?.status).toBe('paid');

    // B. Kasus uang parsial (Rp10.000) saat pingsan lewat syncPlayerState -> bayar Rp10.000, sisa Rp15.000 jadi tagihan
    const partialNow = DEFAULT_GAME_EPOCH_MS + 10 * (DEFAULT_GAME_DAY_DURATION_MS / 24);
    const partialSim = seedCitizen({
      uid: 'partial_faint',
      money: 10_000,
      health: 0,
      hunger: 0,
      thirst: 0,
      energy: 0,
      lastCalculatedAt: partialNow - 2 * 150_000,
    });
    vi.setSystemTime(partialNow);

    const syncRes = localSimulation.syncPlayerState();
    expect(syncRes.fainted).toBe(true);
    expect(syncRes.cashPaid).toBe(10_000);
    expect(syncRes.billedAmount).toBe(maxFee - 10_000);
    expect(syncRes.hospitalPos?.x).toBe(hospitalPos.x);
    expect(partialSim.getState().character?.money).toBe(0);
    expect(partialSim.getState().character?.lastPosition.x).toBe(hospitalPos.x);
    expect(
      localSimulation
        .getBills()
        .bills.some(
          (b) => b.billType === 'hospital_emergency' && b.amount === maxFee - 10_000 && b.status === 'unpaid'
        )
    ).toBe(true);
  });

  it('3. Chat langsung dengan NPC menghasilkan balasan kontekstual, menambah kedekatan (affinity), dan menjaga riwayat ringkas', () => {
    const sim = seedCitizen({
      uid: 'npc_chatter',
      lastPosition: { x: -30, y: 1, z: -16, rotY: 0 },
    });
    vi.setSystemTime(sim.now);

    const directReply = generateNpcFreeChatReply(
      {
        npcName: 'Teh Neng (Warung)',
        npcRole: 'pedagang',
        personality: 'Hangat dan ramah',
        activity: 'kerja',
        zoneTag: 'warung',
        affinity: 25,
        timeOfDay: 'pagi',
        weather: 'cerah',
        playerName: 'Rizki',
        playerHealth: 90,
        playerWantedLevel: 0,
        isJailed: false,
      },
      'Halo Teh Neng, menu sarapan hari ini ada apa ya?'
    );
    expect(directReply.reply.length).toBeGreaterThan(10);

    const chatRes = localSimulation.chatWithNpc(
      'npc_teh_neng',
      'Halo Teh, lagi ramai pembeli pagi ini?'
    );
    expect(chatRes.ok).toBe(true);
    expect(chatRes.npcId).toBe('npc_teh_neng');
    expect(chatRes.reply.length).toBeGreaterThan(10);
    expect(chatRes.affinity).toBeGreaterThan(0);

    // Chat lagi dengan cooldown (tidak menolak, tetap balas dan menjaga affinity stabil selama <30s)
    const chatRes2 = localSimulation.chatWithNpc(
      'npc_teh_neng',
      'Makasih infonya Teh, sehat selalu ya!'
    );
    expect(chatRes2.ok).toBe(true);
    expect(chatRes2.reply.length).toBeGreaterThan(10);
  });
});
