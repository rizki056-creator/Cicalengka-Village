import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import balanceConfig from '../../../../functions/src/config/balance.json';
import trafficJson from '../../../../functions/src/config/traffic.json';
import type { CharacterDoc, CharacterStatsDoc } from '../../types/game';
import { getDestinationsForMenu } from '../../world3d/interactions/registry';
import { localSimulation, type LocalSimulationState } from '../localSimulation';

function seedWorker(
  uid: string,
  name: string,
  money = 5_000_000,
  skills = { komunikasi: 10, fisik: 10, hitung: 10, teknis: 10 }
): {
  character: CharacterDoc;
  getState: () => LocalSimulationState;
} {
  localSimulation.reset();
  let snapshot!: LocalSimulationState;
  localSimulation.subscribe((s) => {
    snapshot = s;
  });
  const now = Date.now();
  const character: CharacterDoc = {
    uid,
    name,
    nameLower: name.toLowerCase(),
    gender: 'laki-laki',
    skinColor: '#e0ac69',
    hairColor: '#1e1b18',
    shirtColor: '#2563eb',
    pantsColor: '#1e293b',
    money,
    health: 100,
    hygiene: 100,
    mood: 90,
    currentZone: 'cicalengka',
    skills,
    currentJob: null,
    activeShift: null,
    activeTrip: null,
    activeClinic: null,
    activeCourse: null,
    faintedCount: 0,
    lastPosition: { x: 0, y: 0, z: 0, rotY: 0 },
    reputation: 85,
    creditScore: 80,
    completedShifts: 2,
    homeless: false,
    currentHomeId: null,
    wantedLevel: 0,
    wantedUpdatedAtMs: now,
    createdAt: now,
    updatedAt: now,
  };
  const stats: CharacterStatsDoc = {
    uid,
    hunger: 100,
    thirst: 100,
    energy: 100,
    health: 100,
    hygiene: 100,
    mood: 90,
    lastCalculatedAt: now,
  };
  localSimulation.seedFromFirestore(character, stats);
  return { character, getState: () => snapshot };
}

describe('Langkah 11 — Pekerjaan Berbasis Kendaraan (Ojek Online, Kurir Motor, Sopir Angkot, Logistik)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-01T08:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function completeEmbodiedBatchForTest(params: {
    workplaceId: 'pos_kurir' | 'pangkalan_ojek' | 'terminal_angkot' | 'pasar_grosir';
    vehicleId?: string;
    loadPlanId?: string;
  }) {
    const depBayCoords: Record<string, { x: number; z: number }> = {
      pos_kurir: { x: 1.8, z: -33.2 },
      pangkalan_ojek: { x: 12.2, z: -43.4 },
      terminal_angkot: { x: 5.8, z: -43.8 },
      pasar_grosir: { x: 49.6, z: -17.2 },
    };
    const c = localSimulation.clockIn(params.vehicleId);
    const sessionId = c.session!.sessionId;
    const t0 = Date.now();
    const bay = depBayCoords[params.workplaceId];
    const pick = localSimulation.submitWorkEvents({
      sessionId,
      events: [
        {
          eventId: `${params.workplaceId}_pick_${t0}`,
          type: 'pickup_parcel_batch',
          stationId: 'loading_bay',
          occurredAtMs: t0 + 2_000,
          coords: { ...bay, interiorId: null },
          payload: {
            rutePickup: {
              carryDurationMs: 1_500,
              loadPlanId: params.loadPlanId ?? 'balanced_sembako',
            },
          },
        },
      ],
      playerPos: { ...bay, interiorId: null },
      nowOverrideMs: t0 + 2_000,
    });
    expect(pick.acceptedEventIds).toHaveLength(1);
    const batch = pick.session.state?.ruteBatch as {
      sequential: boolean;
      requiresVehicle: boolean;
      stops: Array<{
        stopId: string;
        x: number;
        z: number;
        pinCode: string;
        manifestCode: string;
        codAmount: number;
        buyerPaidCash: number;
        fareTotal: number;
        unexpectedEvent: string | null;
      }>;
    };

    const evtType = params.workplaceId === 'pos_kurir' ? 'deliver_parcel' : 'complete_route_stop';
    let cursorMs = t0 + 6_000;
    for (let i = 0; i < batch.stops.length; i++) {
      const s = batch.stops[i];
      const stopRes = localSimulation.submitWorkEvents({
        sessionId,
        events: [
          {
            eventId: `${params.workplaceId}_stop_${i}_${t0}`,
            type: evtType,
            stationId: s.stopId,
            occurredAtMs: cursorMs,
            coords: { x: s.x, z: s.z, interiorId: null },
            payload: {
              hasValidVehicle: batch.requiresVehicle ? Boolean(params.vehicleId) : true,
              ruteStop: {
                stopId: s.stopId,
                pinEntered: s.pinCode,
                actionMode: s.unexpectedEvent === 'rumah_kosong' ? 'safe_locker' : 'deliver',
                rainCoverApplied: true,
                changeGivenRp: Math.max(0, s.buyerPaidCash - s.codAmount),
                helmGiven: true,
                rerouteConfirmed: true,
                fareCollectedRp: s.fareTotal,
                manifestMatched: s.manifestCode,
                strapSecured: true,
              },
            },
          },
        ],
        playerPos: { x: s.x, z: s.z, interiorId: null },
        nowOverrideMs: cursorMs,
      });
      expect(stopRes.acceptedEventIds).toHaveLength(1);
      cursorMs += 4_000;
    }

    vi.advanceTimersByTime(36_000);
    const done = localSimulation.clockOut({
      sessionId,
      autoClaim: true,
      nowOverrideMs: t0 + 36_000,
    });
    return { session: c.session!, batch, done };
  }

  it('mengharuskan SIM C + motor untuk Ojek Online dan memberi bonus +20% untuk motor_ojek / box_kurir', () => {
    const { getState } = seedWorker('ojol_1', 'Kang Asep Ojol');

    // Gagal tanpa SIM C
    expect(() => localSimulation.applyJob('ojek_online')).toThrow(/SIM C/i);

    // Lulus ujian SIM C, masih gagal jika belum punya motor
    const simRes = localSimulation.takeLicenseExam('C', [1, 0, 2, 1, 0]);
    expect(simRes.passed).toBe(true);
    expect(() => localSimulation.applyJob('ojek_online')).toThrow(/sepeda motor/i);

    // Beli motor_bebek (tanpa bonus)
    const bebek = localSimulation.buyVehicle('dealer_motor_baru', 'motor_bebek');
    localSimulation.applyJob('ojek_online');
    const rBebek = completeEmbodiedBatchForTest({
      workplaceId: 'pangkalan_ojek',
      vehicleId: bebek.vehicle.id,
    });
    expect(rBebek.batch.sequential).toBe(true);
    expect(rBebek.batch.requiresVehicle).toBe(true);
    expect(rBebek.batch.stops).toHaveLength(2);
    expect(rBebek.done.vehicleBonusRate).toBe(0);
    expect(rBebek.done.vehicleBonusPay).toBe(0);

    // Pasang box_kurir di bengkel -> bonus +20% aktif
    localSimulation.serviceVehicle({
      vehicleId: bebek.vehicle.id,
      serviceType: 'accessory',
      accessoryId: 'box_kurir',
    });
    vi.advanceTimersByTime(balanceConfig.antiFarming.shiftCooldownSec * 1000);
    const rBox = completeEmbodiedBatchForTest({
      workplaceId: 'pangkalan_ojek',
      vehicleId: bebek.vehicle.id,
    });
    expect(rBox.done.vehicleBonusRate).toBe(0.2);
    expect(rBox.done.vehicleBonusPay).toBeGreaterThan(0);
    expect(getState().character?.currentJob?.shiftsCompleted).toBe(2);
  });

  it('mengharuskan SIM A + mobil_angkot untuk Sopir Angkot, melewati 4 halte resmi berurutan, dan memberi bonus +15% kondisi prima', () => {
    seedWorker('angkot_1', 'Mang Dadang Angkot');

    // Gagal tanpa SIM A
    expect(() => localSimulation.applyJob('sopir_angkot')).toThrow(/SIM A/i);
    expect(localSimulation.takeLicenseExam('A', [2, 1, 0, 2, 1]).passed).toBe(true);

    // Beli sedan (bukan angkot) -> tetap ditolak
    localSimulation.buyVehicle('showroom_mobil_baru', 'mobil_sedan');
    expect(() => localSimulation.applyJob('sopir_angkot')).toThrow(/Angkot/i);

    // Beli mobil_angkot (kondisi awal 100 >= 75)
    const angkot = localSimulation.buyVehicle('showroom_mobil_baru', 'mobil_angkot');
    localSimulation.applyJob('sopir_angkot');
    const rAngkot = completeEmbodiedBatchForTest({
      workplaceId: 'terminal_angkot',
      vehicleId: angkot.vehicle.id,
    });

    expect(rAngkot.batch.sequential).toBe(true);
    expect(rAngkot.batch.stops.map((s) => s.stopId)).toEqual(
      trafficJson.halteSpots.map((h) => `${h.id}_b0`)
    );
    expect(rAngkot.batch.stops).toHaveLength(4);
    expect(rAngkot.done.score).toBeGreaterThanOrEqual(80);
    expect(rAngkot.done.vehicleBonusRate).toBe(0.15);
    expect(rAngkot.done.vehicleBonusPay).toBeGreaterThan(0);
  });

  it('menghitung rute pengiriman Pasar Grosir dan skala bonus kapasitas bagasi untuk Sopir Logistik', () => {
    seedWorker('logistik_1', 'Kang Ujang Niaga');
    expect(localSimulation.takeLicenseExam('A', [2, 1, 0, 2, 1]).passed).toBe(true);

    // Beli mobil_pickup (trunkCapacity = 60 -> (60-50)/150 = 0.07)
    const pickup = localSimulation.buyVehicle('showroom_mobil_baru', 'mobil_pickup');
    localSimulation.applyJob('sopir_logistik');
    const rPickup = completeEmbodiedBatchForTest({
      workplaceId: 'pasar_grosir',
      vehicleId: pickup.vehicle.id,
    });
    expect(rPickup.batch.stops).toHaveLength(2);
    expect(rPickup.done.vehicleBonusRate).toBe(0.07);

    // Tambah mobil_truk_kecil + pasang rak_atap (trunkCapacity 90 + 10 = 100 -> (100-50)/150 = 0.33)
    const truk = localSimulation.buyVehicle('showroom_mobil_baru', 'mobil_truk_kecil');
    localSimulation.serviceVehicle({
      vehicleId: truk.vehicle.id,
      serviceType: 'accessory',
      accessoryId: 'rak_atap',
    });
    localSimulation.mountVehicle(truk.vehicle.id);
    vi.advanceTimersByTime(balanceConfig.antiFarming.shiftCooldownSec * 1000);

    const rTruk = completeEmbodiedBatchForTest({
      workplaceId: 'pasar_grosir',
      vehicleId: truk.vehicle.id,
    });
    expect(rTruk.session.assignedVehicleId).toBe(truk.vehicle.id);
    expect(rTruk.done.vehicleBonusRate).toBe(0.33);
    expect(rTruk.done.vehicleBonusPay).toBeGreaterThan(rPickup.done.vehicleBonusPay ?? 0);
  });

  it('menjaga Kurir tetap bisa jalan kaki (bonus 0%) sekaligus memberi +15% motor biasa dan +30% motor_ojek/box_kurir', () => {
    seedWorker('kurir_1', 'Teh Rani Kurir');
    localSimulation.applyJob('kurir');

    // 1. Jalan kaki (tanpa kendaraan / vehicleId)
    const rFoot = completeEmbodiedBatchForTest({
      workplaceId: 'pos_kurir',
    });
    expect(rFoot.done.vehicleBonusRate).toBe(0);
    expect(rFoot.done.vehicleBonusPay).toBe(0);

    // 2. Naik motor matic biasa (+15%)
    const matic = localSimulation.buyVehicle('dealer_motor_baru', 'motor_matic');
    vi.advanceTimersByTime(balanceConfig.antiFarming.shiftCooldownSec * 1000);
    const rMatic = completeEmbodiedBatchForTest({
      workplaceId: 'pos_kurir',
      vehicleId: matic.vehicle.id,
    });
    expect(rMatic.done.vehicleBonusRate).toBe(0.15);

    // 3. Naik motor_ojek (+30%)
    const ojol = localSimulation.buyVehicle('dealer_motor_baru', 'motor_ojek');
    vi.advanceTimersByTime(balanceConfig.antiFarming.shiftCooldownSec * 1000);
    const rOjol = completeEmbodiedBatchForTest({
      workplaceId: 'pos_kurir',
      vehicleId: ojol.vehicle.id,
    });
    expect(rOjol.done.vehicleBonusRate).toBe(0.3);
    expect(rOjol.done.vehicleBonusPay).toBeGreaterThan(rMatic.done.vehicleBonusPay ?? 0);
  });

  it('menyelesaikan tujuan navigasi untuk ojek_online, sopir_angkot, dan sopir_logistik', () => {
    const { character } = seedWorker('nav_worker', 'Warga Navigasi');
    for (const [jobId, expectedLabelPart] of [
      ['ojek_online', 'CikOjek'],
      ['sopir_angkot', 'Terminal'],
      ['sopir_logistik', 'Pasar Grosir'],
    ] as const) {
      const dests = getDestinationsForMenu('jobs', {
        character,
        targetJobId: jobId,
      });
      expect(dests).toHaveLength(1);
      expect(dests[0].id).toBe(jobId);
      expect(dests[0].zone).toBe('cicalengka');
      expect(dests[0].label).toContain(expectedLabelPart);
    }
  });
});
