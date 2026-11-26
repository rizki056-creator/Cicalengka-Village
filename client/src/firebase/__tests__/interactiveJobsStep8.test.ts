import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import balanceConfig from '../../../../functions/src/config/balance.json';
import workSystemJson from '../../../../functions/src/config/workSystem.json';
import type { CharacterDoc, CharacterStatsDoc } from '../../types/game';
import { localSimulation } from '../localSimulation';

function seedRouteWorker(uid: string) {
  localSimulation.reset();
  const now = Date.now();
  const character: CharacterDoc = {
    uid,
    name: 'Tester Langkah 8',
    nameLower: 'tester langkah 8',
    gender: 'laki-laki',
    skinColor: '#e0ac69',
    hairColor: '#1e1b18',
    shirtColor: '#2563eb',
    pantsColor: '#1e293b',
    money: 5_000_000,
    health: 100,
    hygiene: 100,
    mood: 90,
    currentZone: 'cicalengka',
    skills: { komunikasi: 15, fisik: 15, hitung: 15, teknis: 15 },
    currentJob: null,
    activeShift: null,
    activeTrip: null,
    activeClinic: null,
    activeCourse: null,
    faintedCount: 0,
    lastPosition: { x: 0, y: 0, z: 0, rotY: 0 },
    reputation: 90,
    creditScore: 85,
    completedShifts: 1,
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
}

describe('Langkah 8 — Mekanik Embodied 3D Pekerjaan Rute & Armada', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-04T09:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('menjalankan pickup, validasi titik GPS rute 3D, dan settle_cod across 4 pekerjaan rute_armada', () => {
    // 1. Ojek Online + SIM C + motor_ojek
    seedRouteWorker('rute_4in1_ojol');
    expect(localSimulation.takeLicenseExam('C', [1, 0, 2, 1, 0]).passed).toBe(true);
    const motor = localSimulation.buyVehicle('dealer_motor_baru', 'motor_ojek');
    localSimulation.applyJob('ojek_online');

    const oClock = localSimulation.clockIn(motor.vehicle.id);
    const oSid = oClock.session!.sessionId;
    const oT0 = Date.now();
    const oBay = workSystemJson.ruteArmada.workplaces.pangkalan_ojek.stations.loading_bay;
    const oPick = localSimulation.submitWorkEvents({
      sessionId: oSid,
      events: [
        {
          eventId: 'ojol_pick',
          type: 'pickup_parcel_batch',
          stationId: 'loading_bay',
          occurredAtMs: oT0 + 2_000,
          coords: { ...oBay, interiorId: null },
          payload: { rutePickup: { carryDurationMs: 1_400 } },
        },
      ],
      playerPos: { ...oBay, interiorId: null },
      nowOverrideMs: oT0 + 2_000,
    });
    expect(oPick.acceptedEventIds).toEqual(['ojol_pick']);

    const oStops = (oPick.session.state!.ruteBatch as {
      stops: Array<{ stopId: string; x: number; z: number }>;
    }).stops;
    expect(oStops).toHaveLength(2);

    // Mencoba complete_route_stop dari jauh harus ditolak oleh validator jarak rute
    const farRejected = localSimulation.submitWorkEvents({
      sessionId: oSid,
      events: [
        {
          eventId: 'ojol_far',
          type: 'complete_route_stop',
          stationId: oStops[0].stopId,
          occurredAtMs: oT0 + 6_000,
          coords: { x: 999, z: 999, interiorId: null },
          payload: { hasValidVehicle: true, ruteStop: { stopId: oStops[0].stopId, helmGiven: true } },
        },
      ],
      nowOverrideMs: oT0 + 6_000,
    });
    expect(farRejected.rejectedEvents).toHaveLength(1);

    let oCursor = oT0 + 6_000;
    for (let i = 0; i < oStops.length; i++) {
      const s = oStops[i];
      const okStop = localSimulation.submitWorkEvents({
        sessionId: oSid,
        events: [
          {
            eventId: `ojol_ok_${i}`,
            type: 'complete_route_stop',
            stationId: s.stopId,
            occurredAtMs: oCursor,
            coords: { x: s.x, z: s.z, interiorId: null },
            payload: {
              hasValidVehicle: true,
              ruteStop: { stopId: s.stopId, helmGiven: true, rerouteConfirmed: true },
            },
          },
        ],
        playerPos: { x: s.x, z: s.z, interiorId: null },
        nowOverrideMs: oCursor,
      });
      expect(okStop.acceptedEventIds).toEqual([`ojol_ok_${i}`]);
      oCursor += 4_000;
    }
    vi.advanceTimersByTime(30_000);
    const oDone = localSimulation.clockOut({ sessionId: oSid, autoClaim: true });
    expect(oDone.payEarned).toBeGreaterThan(0);

    // 2. Sopir Logistik + SIM A + mobil_pickup (cek manifest & muatan balanced)
    seedRouteWorker('rute_4in1_logistik');
    expect(localSimulation.takeLicenseExam('A', [2, 1, 0, 2, 1]).passed).toBe(true);
    const pickup = localSimulation.buyVehicle('showroom_mobil_baru', 'mobil_pickup');
    localSimulation.applyJob('sopir_logistik');
    const lClock = localSimulation.clockIn(pickup.vehicle.id);
    const lSid = lClock.session!.sessionId;
    const lT0 = Date.now();
    const lBay = workSystemJson.ruteArmada.workplaces.pasar_grosir.stations.loading_bay;
    const lPick = localSimulation.submitWorkEvents({
      sessionId: lSid,
      events: [
        {
          eventId: 'log_pick',
          type: 'pickup_parcel_batch',
          stationId: 'loading_bay',
          occurredAtMs: lT0 + 2_000,
          coords: { ...lBay, interiorId: null },
          payload: { rutePickup: { carryDurationMs: 1_500, loadPlanId: 'balanced_sembako' } },
        },
      ],
      playerPos: { ...lBay, interiorId: null },
      nowOverrideMs: lT0 + 2_000,
    });
    expect(lPick.acceptedEventIds).toEqual(['log_pick']);
    const lStops = (lPick.session.state!.ruteBatch as {
      stops: Array<{ stopId: string; x: number; z: number; manifestCode: string; codAmount: number; buyerPaidCash: number }>;
    }).stops;
    expect(lStops).toHaveLength(2);
    let lCursor = lT0 + 6_000;
    for (let i = 0; i < lStops.length; i++) {
      const s = lStops[i];
      const step = localSimulation.submitWorkEvents({
        sessionId: lSid,
        events: [
          {
            eventId: `log_stop_${i}`,
            type: 'complete_route_stop',
            stationId: s.stopId,
            occurredAtMs: lCursor,
            coords: { x: s.x, z: s.z, interiorId: null },
            payload: {
              hasValidVehicle: true,
              ruteStop: {
                stopId: s.stopId,
                manifestMatched: s.manifestCode,
                strapSecured: true,
                changeGivenRp: Math.max(0, s.buyerPaidCash - s.codAmount),
              },
            },
          },
        ],
        playerPos: { x: s.x, z: s.z, interiorId: null },
        nowOverrideMs: lCursor,
      });
      expect(step.acceptedEventIds).toEqual([`log_stop_${i}`]);
      lCursor += 4_000;
    }
    vi.advanceTimersByTime(30_000);
    const lDone = localSimulation.clockOut({ sessionId: lSid, autoClaim: true });
    expect(lDone.score).toBeGreaterThanOrEqual(80);
    expect(lDone.payEarned).toBeGreaterThan(0);
  });

  it('menjalankan siklus embodied Kurir & Sopir Angkot lengkap via clockIn, rute, COD, dan clockOut', () => {
    seedRouteWorker('route_tester_1');

    // Kurir dengan PIN serah terima di dunia 3D
    localSimulation.applyJob('kurir');
    const kClock = localSimulation.clockIn();
    const kSessionId = kClock.session!.sessionId;
    const t0 = Date.now();
    const pickupRes = localSimulation.submitWorkEvents({
      sessionId: kSessionId,
      events: [
        {
          eventId: 'kurir_pick_1',
          type: 'pickup_parcel_batch',
          stationId: 'loading_bay',
          occurredAtMs: t0 + 2_000,
          coords: { x: 1.8, z: -33.2, interiorId: null },
          payload: { rutePickup: { carryDurationMs: 1_500 } },
        },
      ],
      playerPos: { x: 1.8, z: -33.2, interiorId: null },
      nowOverrideMs: t0 + 2_000,
    });
    expect(pickupRes.acceptedEventIds).toEqual(['kurir_pick_1']);

    const stops = (pickupRes.session.state?.ruteBatch as {
      stops: Array<{
        stopId: string;
        x: number;
        z: number;
        pinCode: string;
        codAmount: number;
        buyerPaidCash: number;
        unexpectedEvent: string | null;
      }>;
    }).stops;
    expect(stops.length).toBeGreaterThanOrEqual(2);

    let cursorMs = t0 + 6_000;
    for (let i = 0; i < stops.length; i++) {
      const s = stops[i];
      const changeNeeded =
        s.unexpectedEvent === 'cod_uang_besar' || s.codAmount > 0
          ? Math.max(0, s.buyerPaidCash - s.codAmount)
          : 0;
      const stopRes = localSimulation.submitWorkEvents({
        sessionId: kSessionId,
        events: [
          {
            eventId: `kurir_stop_${i}`,
            type: 'deliver_parcel',
            stationId: s.stopId,
            occurredAtMs: cursorMs,
            coords: { x: s.x, z: s.z, interiorId: null },
            payload: {
              ruteStop: {
                stopId: s.stopId,
                pinEntered: s.pinCode,
                actionMode: s.unexpectedEvent === 'rumah_kosong' ? 'safe_locker' : 'deliver',
                rainCoverApplied: true,
                isRaining: false,
                changeGivenRp: changeNeeded,
              },
            },
          },
        ],
        playerPos: { x: s.x, z: s.z, interiorId: null },
        nowOverrideMs: cursorMs,
      });
      expect(stopRes.acceptedEventIds).toEqual([`kurir_stop_${i}`]);
      cursorMs += 4_000;
    }

    vi.advanceTimersByTime(30_000);
    const kurirRes = localSimulation.clockOut({
      sessionId: kSessionId,
      autoClaim: true,
      nowOverrideMs: t0 + 30_000,
    });
    expect(kurirRes.score).toBeGreaterThanOrEqual(80);
    expect(kurirRes.payEarned).toBeGreaterThan(0);

    // Sopir Angkot dengan penarikan ongkos halte (tunggu cooldown antar shift)
    vi.advanceTimersByTime(balanceConfig.antiFarming.shiftCooldownSec * 1000);
    localSimulation.resignJob();
    expect(localSimulation.takeLicenseExam('A', [2, 1, 0, 2, 1]).passed).toBe(true);
    const angkot = localSimulation.buyVehicle('showroom_mobil_baru', 'mobil_angkot');
    localSimulation.applyJob('sopir_angkot');

    const aClock = localSimulation.clockIn(angkot.vehicle.id);
    const aSessionId = aClock.session!.sessionId;
    const ta0 = Date.now();
    const aPick = localSimulation.submitWorkEvents({
      sessionId: aSessionId,
      events: [
        {
          eventId: 'angkot_pick_1',
          type: 'pickup_parcel_batch',
          stationId: 'loading_bay',
          occurredAtMs: ta0 + 2_000,
          coords: { x: 5.8, z: -43.8, interiorId: null },
          payload: { rutePickup: { carryDurationMs: 1_500 } },
        },
      ],
      playerPos: { x: 5.8, z: -43.8, interiorId: null },
      nowOverrideMs: ta0 + 2_000,
    });
    expect(aPick.acceptedEventIds).toEqual(['angkot_pick_1']);

    const halts = (aPick.session.state?.ruteBatch as {
      stops: Array<{ stopId: string; x: number; z: number; fareTotal: number }>;
    }).stops;
    let aCursor = ta0 + 6_000;
    for (let i = 0; i < halts.length; i++) {
      const h = halts[i];
      const step = localSimulation.submitWorkEvents({
        sessionId: aSessionId,
        events: [
          {
            eventId: `angkot_halte_${i}`,
            type: 'complete_route_stop',
            stationId: h.stopId,
            occurredAtMs: aCursor,
            coords: { x: h.x, z: h.z, interiorId: null },
            payload: {
              hasValidVehicle: true,
              ruteStop: {
                stopId: h.stopId,
                actionMode: 'collect_fare',
                fareCollectedRp: h.fareTotal,
                rerouteConfirmed: true,
              },
            },
          },
        ],
        playerPos: { x: h.x, z: h.z, interiorId: null },
        nowOverrideMs: aCursor,
      });
      expect(step.acceptedEventIds).toEqual([`angkot_halte_${i}`]);
      aCursor += 4_000;
    }

    vi.advanceTimersByTime(34_000);
    const angkotRes = localSimulation.clockOut({
      sessionId: aSessionId,
      autoClaim: true,
      nowOverrideMs: ta0 + 34_000,
    });
    expect(angkotRes.score).toBeGreaterThanOrEqual(80);
    expect(angkotRes.vehicleBonusPay).toBeGreaterThan(0);
  });
});
