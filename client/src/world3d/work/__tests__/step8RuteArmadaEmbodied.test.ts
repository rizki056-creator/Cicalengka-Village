import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import balanceJson from '../../../../../functions/src/config/balance.json';
import jobsJson from '../../../../../functions/src/config/jobs.json';
import workSystemJson from '../../../../../functions/src/config/workSystem.json';
import {
  generateRuteArmadaBatch,
  getRuteExteriorStationCoords,
  normalizeRuteBatch,
} from '../../../../../functions/src/helpers/ruteArmadaRuntime';
import { localSimulation } from '../../../firebase/localSimulation';
import { buildWorkQueueVisualSnapshot } from '../workNpcStateMachine';
import { buildWorkstationSensors, getWorkstationsForWorkplace } from '../workstationRegistry';
import { getLotPlacement, LAYOUT_DATA } from '../../layout/layoutHelpers';

function seedRuteWorker(uid: string) {
  localSimulation.reset();
  localSimulation.activateNewCharacter(uid, {
    name: 'Tester Rute Step 8',
    gender: 'laki-laki',
    skinColor: '#e0ac69',
    hairColor: '#1e1b18',
    shirtColor: '#2563eb',
    pantsColor: '#1e293b',
  });
  let snapshot!: Parameters<Parameters<typeof localSimulation.subscribe>[0]>[0];
  const unsub = localSimulation.subscribe((s) => {
    snapshot = s;
    if (s.character) {
      s.character.currentZone = 'cicalengka';
      s.character.money = 10_000_000;
      s.character.skills = { komunikasi: 15, fisik: 15, hitung: 15, teknis: 15 };
      s.character.reputation = 90;
    }
  });
  unsub();
  return snapshot;
}

function asSettledClaim(res: ReturnType<typeof localSimulation.clockOut>) {
  if (!('payEarned' in res)) {
    throw new Error('Expected settled clockOut payload');
  }
  return res;
}

describe('Step 8 — Pekerjaan Embodied Rute & Armada (Kurir, CikOjek, Angkot, Logistik)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-05T09:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('memverifikasi konfigurasi 4 pekerjaan rute_armada embodied dan stasiun eksterior bebas tabrakan gedung', () => {
    const ruteJobIds = ['kurir', 'ojek_online', 'sopir_angkot', 'sopir_logistik'] as const;
    for (const jobId of ruteJobIds) {
      const def = jobsJson.jobs.find((j) => j.id === jobId);
      expect(def?.workMode).toBe('embodied');
    }

    const workplaces = ['pos_kurir', 'pangkalan_ojek', 'terminal_angkot', 'pasar_grosir'] as const;
    for (const wpId of workplaces) {
      const stations = getWorkstationsForWorkplace(wpId, 'exterior');
      expect(stations.map((s) => s.id)).toEqual(['clock_board', 'loading_bay']);

      const coords = getRuteExteriorStationCoords(wpId);
      expect(coords).not.toBeNull();
      for (const st of stations) {
        for (const lot of LAYOUT_DATA.lots) {
          const lp = getLotPlacement(lot.id);
          const halfW = lp.footprint.width / 2;
          const halfD = lp.footprint.depth / 2;
          const insideX = Math.abs(st.x - lp.x) < halfW - 0.1;
          const insideZ = Math.abs(st.z - lp.z) < halfD - 0.1;
          expect(insideX && insideZ).toBe(false);
        }
      }
    }
  });

  it('menghasilkan sensor eksterior, sensor titik on-foot, dan antrean NPC pangkalan untuk ke-4 lokasi', () => {
    seedRuteWorker('sensor_tester');
    localSimulation.applyJob('kurir');
    const clock = localSimulation.clockIn();
    const sessionId = clock.session!.sessionId;
    const t0 = Date.now();
    const pick = localSimulation.submitWorkEvents({
      sessionId,
      events: [
        {
          eventId: 'pick_sensor_1',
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
    const batch = normalizeRuteBatch(pick.session.state?.ruteBatch);
    expect(batch).not.toBeNull();

    const sensors = buildWorkstationSensors({
      workplaceId: 'pos_kurir',
      locationScope: 'exterior',
      playerJobId: 'kurir',
      playerJobWorkplaceId: 'pos_kurir',
      playerJobWorkMode: 'embodied',
      activeSession: pick.session,
      carriedObject: null,
      workplace: pick.workplace,
      rankIndex: 0,
    });
    const sensorIds = sensors.map((s) => s.id);
    expect(sensorIds).toContain('workstation:pos_kurir:clock_board');
    expect(sensorIds).toContain('workstation:pos_kurir:loading_bay');
    expect(sensorIds).toContain(`workstation:pos_kurir:stop_${batch!.stops[0].stopId}`);

    for (const [wpId, bossName] of [
      ['pos_kurir', 'Kang Dedi'],
      ['pangkalan_ojek', 'Bang Jaja'],
      ['terminal_angkot', 'Mandor Yayat'],
      ['pasar_grosir', 'Pak Hendar'],
    ] as const) {
      const snap = buildWorkQueueVisualSnapshot({
        workplaceId: wpId,
        runtimeFamily: 'rute_armada',
        localUid: 'sensor_tester',
        nowMs: t0,
      });
      expect(snap.boss?.name).toContain(bossName);
      expect(snap.queueNpcs.length).toBeGreaterThan(0);
    }
  });

  it('menjalankan anti-AFK Rp 0, anti-bot, anti-teleport, muatan overload, dan urutan halte wajib', () => {
    seedRuteWorker('validator_worker');
    expect(localSimulation.takeLicenseExam('A', [2, 1, 0, 2, 1]).passed).toBe(true);
    const truk = localSimulation.buyVehicle('showroom_mobil_baru', 'mobil_truk_kecil');
    localSimulation.applyJob('sopir_logistik');

    // 1. AFK tanpa menyelesaikan titik -> Rp 0
    const afkClock = localSimulation.clockIn(truk.vehicle.id);
    vi.advanceTimersByTime(25_000);
    const afkOut = asSettledClaim(
      localSimulation.clockOut({
        sessionId: afkClock.session!.sessionId,
        autoClaim: true,
        nowOverrideMs: Date.now(),
      })
    );
    expect(afkOut.payEarned).toBe(0);

    // 2. Shift baru setelah cooldown: uji muatan overload, anti-bot, sequential order, dan anti-teleport
    vi.advanceTimersByTime(balanceJson.antiFarming.shiftCooldownSec * 1000);
    const workClock = localSimulation.clockIn(truk.vehicle.id);
    const sid = workClock.session!.sessionId;
    const t0 = Date.now();

    const overloadRes = localSimulation.submitWorkEvents({
      sessionId: sid,
      events: [
        {
          eventId: 'overload_try',
          type: 'pickup_parcel_batch',
          stationId: 'loading_bay',
          occurredAtMs: t0 + 2_000,
          coords: { x: 49.6, z: -17.2, interiorId: null },
          payload: { rutePickup: { loadPlanId: 'overload_besi', carryDurationMs: 2_000 } },
        },
      ],
      playerPos: { x: 49.6, z: -17.2, interiorId: null },
      nowOverrideMs: t0 + 2_000,
    });
    expect(overloadRes.acceptedEventIds).toHaveLength(0);
    expect(overloadRes.rejectedEvents[0].reason).toMatch(/gandar|seimbang/i);

    const balancedPick = localSimulation.submitWorkEvents({
      sessionId: sid,
      events: [
        {
          eventId: 'balanced_pick',
          type: 'pickup_parcel_batch',
          stationId: 'loading_bay',
          occurredAtMs: t0 + 5_000,
          coords: { x: 49.6, z: -17.2, interiorId: null },
          payload: { rutePickup: { loadPlanId: 'balanced_sembako', carryDurationMs: 2_000 } },
        },
      ],
      playerPos: { x: 49.6, z: -17.2, interiorId: null },
      nowOverrideMs: t0 + 5_000,
    });
    expect(balancedPick.acceptedEventIds).toEqual(['balanced_pick']);
    const stops = normalizeRuteBatch(balancedPick.session.state?.ruteBatch)!.stops;
    expect(stops).toHaveLength(2);

    // Loncat langsung ke titik ke-2 (melanggar sequential) -> ditolak
    const skipStopRes = localSimulation.submitWorkEvents({
      sessionId: sid,
      events: [
        {
          eventId: 'skip_stop',
          type: 'complete_route_stop',
          stationId: stops[1].stopId,
          occurredAtMs: t0 + 9_000,
          coords: { x: stops[1].x, z: stops[1].z, interiorId: null },
          payload: {
            hasValidVehicle: true,
            ruteStop: {
              stopId: stops[1].stopId,
              manifestMatched: stops[1].manifestCode,
              strapSecured: true,
            },
          },
        },
      ],
      playerPos: { x: stops[1].x, z: stops[1].z, interiorId: null },
      nowOverrideMs: t0 + 9_000,
    });
    expect(skipStopRes.acceptedEventIds).toHaveLength(0);
    expect(skipStopRes.rejectedEvents[0].reason).toMatch(/urutan/i);

    // Koordinat jauh (anti-teleport) -> ditolak
    const farRes = localSimulation.submitWorkEvents({
      sessionId: sid,
      events: [
        {
          eventId: 'far_stop',
          type: 'complete_route_stop',
          stationId: stops[0].stopId,
          occurredAtMs: t0 + 13_000,
          coords: { x: stops[0].x + 35, z: stops[0].z + 35, interiorId: null },
          payload: {
            hasValidVehicle: true,
            ruteStop: {
              stopId: stops[0].stopId,
              manifestMatched: stops[0].manifestCode,
              strapSecured: true,
            },
          },
        },
      ],
      playerPos: { x: stops[0].x + 35, z: stops[0].z + 35, interiorId: null },
      nowOverrideMs: t0 + 13_000,
    });
    expect(farRes.acceptedEventIds).toHaveLength(0);
    expect(farRes.rejectedEvents[0].reason).toMatch(/Dekati titik/i);

    // Selesaikan stop 0 dengan posisi valid, lalu coba stop 1 terlalu cepat (< minStopIntervalMs) -> ditolak
    const okStop0 = localSimulation.submitWorkEvents({
      sessionId: sid,
      events: [
        {
          eventId: 'ok_stop_0',
          type: 'complete_route_stop',
          stationId: stops[0].stopId,
          occurredAtMs: t0 + 16_000,
          coords: { x: stops[0].x, z: stops[0].z, interiorId: null },
          payload: {
            hasValidVehicle: true,
            ruteStop: {
              stopId: stops[0].stopId,
              manifestMatched: stops[0].manifestCode,
              strapSecured: true,
            },
          },
        },
      ],
      playerPos: { x: stops[0].x, z: stops[0].z, interiorId: null },
      nowOverrideMs: t0 + 16_000,
    });
    expect(okStop0.acceptedEventIds).toEqual(['ok_stop_0']);

    const tooFastStop1 = localSimulation.submitWorkEvents({
      sessionId: sid,
      events: [
        {
          eventId: 'bot_stop_1',
          type: 'complete_route_stop',
          stationId: stops[1].stopId,
          occurredAtMs: t0 + 16_500,
          coords: { x: stops[1].x, z: stops[1].z, interiorId: null },
          payload: {
            hasValidVehicle: true,
            ruteStop: {
              stopId: stops[1].stopId,
              manifestMatched: stops[1].manifestCode,
              strapSecured: true,
            },
          },
        },
      ],
      playerPos: { x: stops[1].x, z: stops[1].z, interiorId: null },
      nowOverrideMs: t0 + 16_500,
    });
    expect(tooFastStop1.acceptedEventIds).toHaveLength(0);
    expect(tooFastStop1.rejectedEvents[0].reason).toMatch(/terlalu cepat|terlalu singkat/i);
  });

  it('menangani kejadian tak terduga Kurir (rumah_kosong -> retur, COD uang besar + settle_cod) & bonus Rank 2 (+8%)', () => {
    seedRuteWorker('kurir_rank2');
    localSimulation.applyJob('kurir');

    // Naikkan ke Rank 2 (totalWorkSeconds >= minTotalWorkSec[1])
    let snapRank = 0;
    const unsub = localSimulation.subscribe((s) => {
      if (s.character?.currentJob) {
        s.character.currentJob.rankIndex = 1;
        s.character.currentJob.rankTitle = 'Kurir Motor Tetap';
        s.character.currentJob.totalWorkSeconds = 1000;
        snapRank = s.character.currentJob.rankIndex;
      }
    });
    unsub();
    expect(snapRank).toBe(1);

    const clock = localSimulation.clockIn();
    const sid = clock.session!.sessionId;
    const t0 = Date.now();
    const pick = localSimulation.submitWorkEvents({
      sessionId: sid,
      events: [
        {
          eventId: 'rank2_pick',
          type: 'pickup_parcel_batch',
          stationId: 'loading_bay',
          occurredAtMs: t0 + 2_000,
          coords: { x: 1.8, z: -33.2, interiorId: null },
          payload: { rutePickup: { carryDurationMs: 1_800 } },
        },
      ],
      playerPos: { x: 1.8, z: -33.2, interiorId: null },
      nowOverrideMs: t0 + 2_000,
    });
    const batch = normalizeRuteBatch(pick.session.state?.ruteBatch)!;
    // Rank 2 membuka 4 paket per batch (Rank 1 hanya 3 paket)
    expect(batch.stops.length).toBe(4);
    expect(batch.stops.some((s) => s.unexpectedEvent === 'rumah_kosong')).toBe(true);
    expect(batch.stops.some((s) => s.codAmount > 0)).toBe(true);

    let cursorMs = t0 + 6_000;
    let totalExpectedCod = 0;
    let markedReturnStopId: string | null = null;
    for (let i = 0; i < batch.stops.length; i++) {
      const s = batch.stops[i];
      if (s.unexpectedEvent === 'rumah_kosong' && !markedReturnStopId) {
        markedReturnStopId = s.stopId;
        const retMark = localSimulation.submitWorkEvents({
          sessionId: sid,
          events: [
            {
              eventId: `mark_ret_${i}`,
              type: 'deliver_parcel',
              stationId: s.stopId,
              occurredAtMs: cursorMs,
              coords: { x: s.x, z: s.z, interiorId: null },
              payload: {
                ruteStop: {
                  stopId: s.stopId,
                  actionMode: 'mark_return',
                  rainCoverApplied: true,
                },
              },
            },
          ],
          playerPos: { x: s.x, z: s.z, interiorId: null },
          nowOverrideMs: cursorMs,
        });
        expect(retMark.acceptedEventIds).toEqual([`mark_ret_${i}`]);
        expect(normalizeRuteBatch(retMark.session.state?.ruteBatch)?.stops[i].status).toBe(
          'needs_return'
        );
      } else {
        totalExpectedCod += s.codAmount;
        const deliv = localSimulation.submitWorkEvents({
          sessionId: sid,
          events: [
            {
              eventId: `deliv_${i}`,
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
                  isRaining: true,
                  changeGivenRp: Math.max(0, s.buyerPaidCash - s.codAmount),
                },
              },
            },
          ],
          playerPos: { x: s.x, z: s.z, interiorId: null },
          nowOverrideMs: cursorMs,
        });
        expect(deliv.acceptedEventIds).toEqual([`deliv_${i}`]);
      }
      cursorMs += 4_000;
    }

    // Kembalikan paket rumah_kosong ke loading_bay Pos Kurir
    expect(markedReturnStopId).not.toBeNull();
    const retBay = localSimulation.submitWorkEvents({
      sessionId: sid,
      events: [
        {
          eventId: 'return_to_depot',
          type: 'return_parcel',
          stationId: 'loading_bay',
          occurredAtMs: cursorMs,
          coords: { x: 1.8, z: -33.2, interiorId: null },
          payload: { stopId: markedReturnStopId },
        },
      ],
      playerPos: { x: 1.8, z: -33.2, interiorId: null },
      nowOverrideMs: cursorMs,
    });
    expect(retBay.acceptedEventIds).toEqual(['return_to_depot']);
    expect(retBay.session.counters.unitsDone).toBe(batch.stops.length);
    expect(retBay.session.codCash).toBe(totalExpectedCod);

    // Sensor clock_board kini menawarkan setor COD
    const sensors = buildWorkstationSensors({
      workplaceId: 'pos_kurir',
      locationScope: 'exterior',
      playerJobId: 'kurir',
      playerJobWorkplaceId: 'pos_kurir',
      playerJobWorkMode: 'embodied',
      activeSession: retBay.session,
      carriedObject: null,
      workplace: retBay.workplace,
      rankIndex: 1,
    });
    const cbSensor = sensors.find((s) => s.id === 'workstation:pos_kurir:clock_board')!;
    expect(
      cbSensor.actions.some(
        (a) => a.target.type === 'work_station' && a.target.actionKind === 'settle_drawer'
      )
    ).toBe(true);

    // Setor COD lunas di clock_board
    const settleRes = localSimulation.submitWorkEvents({
      sessionId: sid,
      events: [
        {
          eventId: 'settle_cod_all',
          type: 'settle_cod',
          stationId: 'clock_board',
          codDeposited: totalExpectedCod,
          occurredAtMs: cursorMs + 4_000,
          coords: { x: -1.4, z: -33.2, interiorId: null },
        },
      ],
      playerPos: { x: -1.4, z: -33.2, interiorId: null },
      nowOverrideMs: cursorMs + 4_000,
    });
    expect(settleRes.acceptedEventIds).toEqual(['settle_cod_all']);
    expect(settleRes.session.codCash).toBe(0);
    expect(settleRes.session.wagePreview.qualityBonus).toBeGreaterThan(
      workSystemJson.families.rute_armada.qualityBonusMax
    );

    vi.advanceTimersByTime(32_000);
    const paid = asSettledClaim(
      localSimulation.clockOut({
        sessionId: sid,
        autoClaim: true,
        nowOverrideMs: cursorMs + 8_000,
      })
    );
    expect(paid.payEarned).toBeGreaterThan(0);
  });

  it('menghasilkan batch rute terpisah & unitKey independen untuk dua kurir di depot yang sama', () => {
    const now = Date.now();
    const b0 = generateRuteArmadaBatch({
      workplaceId: 'pos_kurir',
      seed: 98765,
      batchIndex: 0,
      rankIndex: 0,
      nowMs: now,
    });
    const b1 = generateRuteArmadaBatch({
      workplaceId: 'pos_kurir',
      seed: 98765,
      batchIndex: 1,
      rankIndex: 0,
      nowMs: now,
    });
    const keys0 = new Set(b0.stops.map((s) => s.unitKey));
    for (const s of b1.stops) {
      expect(keys0.has(s.unitKey)).toBe(false);
    }
    expect(workSystemJson.families.rute_armada.unitPay.return_parcel).toBe(4500);
  });
});
