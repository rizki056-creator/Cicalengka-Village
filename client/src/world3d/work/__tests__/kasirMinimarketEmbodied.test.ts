import { beforeEach, describe, expect, it } from 'vitest';
import jobsJson from '../../../../../functions/src/config/jobs.json';
import workSystemJson from '../../../../../functions/src/config/workSystem.json';
import {
  generateMinimarketOrder,
  normalizeMinimarketStationStates,
  type KasirReceiptSubmission,
} from '../../../../../functions/src/helpers/kasirMinimarketRuntime';
import {
  getWorkplaceSlotContext,
  JobRuntime,
  resolveJobWorkConfig,
} from '../../../../../functions/src/helpers/workRuntime';
import { localSimulation } from '../../../firebase/localSimulation';
import type { WorkplaceDoc, WorkSessionDoc } from '../../../types/game';
import { buildWorkstationSensors } from '../workstationRegistry';

function getSimState(): ReturnType<typeof localSimulation['subscribe']> extends never
  ? never
  : Parameters<Parameters<typeof localSimulation.subscribe>[0]>[0] {
  let snap!: Parameters<Parameters<typeof localSimulation.subscribe>[0]>[0];
  const unsub = localSimulation.subscribe((s) => {
    snap = s;
  });
  unsub();
  return snap;
}

function buildPerfectReceipt(
  order: ReturnType<typeof generateMinimarketOrder>,
  durationMs = 5000
): KasirReceiptSubmission {
  return {
    scannedLineIds: order.items.filter((i) => !i.isDefective).map((i) => i.lineId),
    rejectedLineIds: order.items.filter((i) => i.isDefective).map((i) => i.lineId),
    priceAdjusted: order.hasPriceMismatchComplaint,
    counterfeitRejected: order.isCounterfeitIncident,
    paymentMethodSubmitted: order.finalPaymentMethod,
    changeGiven: order.expectedChange,
    serviceDurationMs: durationMs,
  };
}

describe('Work System Step 5 — Pekerjaan Percontohan Lengkap kasir_minimarket', () => {
  const mkStations = workSystemJson.kasirMinimarket.stations;

  beforeEach(() => {
    localSimulation.reset();
  });

  it('1. menjalankan siklus penuh kasir_minimarket di localSimulation (absen, scan/retur, restock, insiden, laci, slip gaji)', () => {
    localSimulation.activateNewCharacter('uid_kasir_mk', {
      name: 'Sari Minimarket',
      gender: 'perempuan',
      skinColor: '#e0ac69',
      hairColor: '#1e1b18',
      shirtColor: '#2563eb',
      pantsColor: '#1e293b',
    });
    // Set Rank 2 (Kepala Toko) agar fitur promo harga, QRIS/Debit, dan audit brankas aktif
    localSimulation.applyJob('kasir_minimarket');
    const charBefore = getSimState().character!;
    const rank2Sec = jobsJson.jobs.find((j) => j.id === 'kasir_minimarket')!.ranks[2].minTotalWorkSec;
    charBefore.currentJob!.totalWorkSeconds = rank2Sec;
    charBefore.currentJob!.rankIndex = 2;
    charBefore.currentJob!.rankTitle = 'Kepala Toko';

    // Method legacy startShift telah dihapus setelah migrasi penuh ke WorkSystem
    expect('startShift' in localSimulation).toBe(false);

    const startMs = 1_750_000_000_000;
    const clockInRes = localSimulation.clockIn(undefined, startMs);
    expect(clockInRes.ok).toBe(true);
    expect(clockInRes.session?.drawerCash).toBe(workSystemJson.kasirMinimarket.startingDrawerCash);

    const wp = clockInRes.workplace!;
    const session = clockInRes.session!;

    // Layani 4 pelanggan berurutan (u0..u3): mencakup u1 yang memicu insiden botol tumpah (unitIndex % 3 === 1)
    let curTime = startMs + 5_000;
    let sawDefectiveOrCounterfeitOrPromo = false;
    let latestWp = wp;
    let latestSession = session;

    for (let u = 0; u < 4; u++) {
      const unitKey = `minimarket_u${u}`;
      const order = generateMinimarketOrder({
        workplaceId: 'minimarket',
        seed: latestWp.seed,
        unitIndex: u,
        rankIndex: 2,
      });
      if (
        order.items.some((i) => i.isDefective) ||
        order.isCounterfeitIncident ||
        order.hasPriceMismatchComplaint ||
        order.initialPaymentMethod === 'qris'
      ) {
        sawDefectiveOrCounterfeitOrPromo = true;
      }

      const claimRes = localSimulation.submitWorkEvents({
        sessionId: latestSession.sessionId,
        events: [
          {
            eventId: `claim_u${u}`,
            type: 'claim_customer',
            unitKey,
            stationId: 'pos_kasir',
            occurredAtMs: curTime,
          },
        ],
        playerPos: { x: mkStations.pos_kasir.x, z: mkStations.pos_kasir.z, interiorId: 'minimarket' },
        nowOverrideMs: curTime,
      });
      expect(claimRes.acceptedEventIds).toEqual([`claim_u${u}`]);

      curTime += 5_000;
      const serveRes = localSimulation.submitWorkEvents({
        sessionId: latestSession.sessionId,
        events: [
          {
            eventId: `serve_u${u}`,
            type: 'serve_customer',
            unitKey,
            stationId: 'pos_kasir',
            occurredAtMs: curTime,
            payload: { kasirReceipt: buildPerfectReceipt(order, 5_000) },
          },
        ],
        playerPos: { x: mkStations.pos_kasir.x, z: mkStations.pos_kasir.z, interiorId: 'minimarket' },
        nowOverrideMs: curTime,
      });
      expect(serveRes.acceptedEventIds).toEqual([`serve_u${u}`]);
      latestWp = serveRes.workplace;
      latestSession = serveRes.session;
      curTime += 5_000;
    }

    expect(sawDefectiveOrCounterfeitOrPromo).toBe(true);
    expect(latestSession.counters.unitsDone).toBe(4);
    expect(latestSession.wagePreview.qualityScore).toBe(100);

    const mkStateAfterServe = normalizeMinimarketStationStates(latestWp.stationStates?.minimarket);
    expect(mkStateAfterServe.spillIncident.active).toBe(true);

    // Cari rak yang stoknya < 6 untuk diisi ulang (termasuk memicu sensor & bonus sigap)
    const shelfToRestock = (['lorong_rak_1', 'lorong_rak_2', 'rak_pendingin'] as const).find(
      (sId) => mkStateAfterServe.racks[sId] < 6
    )!;
    const shelfPos = mkStations[shelfToRestock];

    const restockRes = localSimulation.submitWorkEvents({
      sessionId: latestSession.sessionId,
      events: [
        {
          eventId: 'restock_shelf_1',
          type: 'restock_shelf',
          stationId: shelfToRestock,
          occurredAtMs: curTime,
          payload: { shelfId: shelfToRestock, carryDurationMs: 3_000 },
        },
      ],
      playerPos: { x: shelfPos.x, z: shelfPos.z, interiorId: 'minimarket' },
      nowOverrideMs: curTime,
    });
    expect(restockRes.acceptedEventIds).toEqual(['restock_shelf_1']);
    expect(
      normalizeMinimarketStationStates(restockRes.workplace.stationStates?.minimarket).racks[shelfToRestock]
    ).toBe(6);
    curTime += 4_500;

    // Bersihkan botol tumpah di lorong_rak_2 & audit brankas (Rank 2)
    const spillRes = localSimulation.submitWorkEvents({
      sessionId: latestSession.sessionId,
      events: [
        {
          eventId: 'clean_spill_1',
          type: 'handle_incident',
          stationId: 'insiden_tumpahan',
          occurredAtMs: curTime,
          payload: { incidentKind: 'clean_spill' },
        },
      ],
      playerPos: {
        x: mkStations.insiden_tumpahan.x,
        z: mkStations.insiden_tumpahan.z,
        interiorId: 'minimarket',
      },
      nowOverrideMs: curTime,
    });
    expect(spillRes.acceptedEventIds).toEqual(['clean_spill_1']);
    expect(
      normalizeMinimarketStationStates(spillRes.workplace.stationStates?.minimarket).spillIncident.active
    ).toBe(false);
    curTime += 4_500;

    const auditRes = localSimulation.submitWorkEvents({
      sessionId: latestSession.sessionId,
      events: [
        {
          eventId: 'audit_drawer_1',
          type: 'handle_incident',
          stationId: 'clock_board',
          occurredAtMs: curTime,
          payload: { incidentKind: 'audit_drawer' },
        },
      ],
      playerPos: { x: mkStations.clock_board.x, z: mkStations.clock_board.z, interiorId: 'minimarket' },
      nowOverrideMs: curTime,
    });
    expect(auditRes.acceptedEventIds).toEqual(['audit_drawer_1']);
    expect(auditRes.session.state.drawerAudited).toBe(true);
    curTime += 4_500;

    // Setor laci kasir lalu absen pulang -> klaim gaji 1x saja (idempotent)
    const settleRes = localSimulation.submitWorkEvents({
      sessionId: latestSession.sessionId,
      events: [
        {
          eventId: 'settle_drawer_1',
          type: 'settle_drawer',
          stationId: 'pos_kasir',
          occurredAtMs: curTime,
        },
      ],
      playerPos: { x: mkStations.pos_kasir.x, z: mkStations.pos_kasir.z, interiorId: 'minimarket' },
      nowOverrideMs: curTime,
    });
    expect(settleRes.acceptedEventIds).toEqual(['settle_drawer_1']);
    expect(settleRes.session.drawerCash).toBe(workSystemJson.kasirMinimarket.startingDrawerCash);
    expect(settleRes.session.state.drawerSettled).toBe(true);

    const outRes = localSimulation.clockOut({
      sessionId: latestSession.sessionId,
      autoClaim: false,
      nowOverrideMs: curTime + 2_000,
    });
    expect(outRes.session.status).toBe('awaiting_claim');

    const moneyBefore = getSimState().character!.money;
    const claimPay = localSimulation.claimWage({
      sessionId: latestSession.sessionId,
      nowOverrideMs: curTime + 3_000,
    });
    expect(claimPay.alreadyClaimed).toBe(false);
    expect(claimPay.payEarned).toBeGreaterThan(0);
    expect(getSimState().character!.money).toBe(moneyBefore + claimPay.payEarned!);

    // Klaim ulang harus idempotent dan tidak menambah saldo dua kali
    const dupClaim = localSimulation.claimWage({
      sessionId: latestSession.sessionId,
      nowOverrideMs: curTime + 4_000,
    });
    expect(dupClaim.alreadyClaimed).toBe(true);
    expect(getSimState().character!.money).toBe(moneyBefore + claimPay.payEarned!);
  });

  it('2. sinkronisasi dua pekerja berbagi antrean & rak serta bonus supervisi Rank 2+', () => {
    const now = 1_750_000_000_000;
    const cfg = resolveJobWorkConfig('kasir_minimarket');
    const slot = getWorkplaceSlotContext(cfg.workplaceId, now);
    let wp = JobRuntime.createWorkplaceState(cfg.workplaceId, cfg.zone, slot, now);
    wp = JobRuntime.registerWorkerInWorkplace(wp, 'worker_a', now);
    wp = JobRuntime.registerWorkerInWorkplace(wp, 'worker_b', now);

    // Order deterministik identik untuk worker A dan worker B pada seed yang sama
    const orderA = generateMinimarketOrder({
      workplaceId: 'minimarket',
      seed: wp.seed,
      unitIndex: 0,
      rankIndex: 2,
    });
    const orderB = generateMinimarketOrder({
      workplaceId: 'minimarket',
      seed: wp.seed,
      unitIndex: 0,
      rankIndex: 2,
    });
    expect(orderA).toEqual(orderB);

    const sessionSolo = JobRuntime.createInitialSession({
      uid: 'worker_a',
      sessionId: 'ws_solo',
      jobConfig: cfg,
      slot,
      rankIndex: 2,
      activeWorkerCount: 1,
      nowMs: now,
    });
    const sessionTeam = JobRuntime.createInitialSession({
      uid: 'worker_a',
      sessionId: 'ws_a',
      jobConfig: cfg,
      slot,
      rankIndex: 2,
      activeWorkerCount: 2,
      nowMs: now,
    });
    const sessionB = JobRuntime.createInitialSession({
      uid: 'worker_b',
      sessionId: 'ws_b',
      jobConfig: cfg,
      slot,
      rankIndex: 0,
      activeWorkerCount: 2,
      nowMs: now,
    });

    // Worker A klaim dan layani minimarket_u0
    const resA = JobRuntime.processEventBatch({
      session: sessionTeam,
      workplace: wp,
      jobConfig: cfg,
      rankIndex: 2,
      activeWorkerCount: 2,
      events: [
        {
          eventId: 'a_claim_0',
          type: 'claim_customer',
          unitKey: 'minimarket_u0',
          occurredAtMs: now + 3_000,
        },
        {
          eventId: 'a_serve_0',
          type: 'serve_customer',
          unitKey: 'minimarket_u0',
          occurredAtMs: now + 8_000,
          payload: { kasirReceipt: buildPerfectReceipt(orderA, 5_000) },
        },
      ],
      nowMs: now + 8_000,
    });
    expect(resA.acceptedEventIds).toEqual(['a_claim_0', 'a_serve_0']);

    // Cek bonus supervisi +5% saat activeWorkerCount >= 2 untuk Rank 2+
    const resSolo = JobRuntime.processEventBatch({
      session: sessionSolo,
      workplace: JobRuntime.createWorkplaceState(cfg.workplaceId, cfg.zone, slot, now),
      jobConfig: cfg,
      rankIndex: 2,
      activeWorkerCount: 1,
      events: [
        {
          eventId: 'solo_serve_0',
          type: 'serve_customer',
          unitKey: 'minimarket_u0',
          occurredAtMs: now + 8_000,
          payload: { kasirReceipt: buildPerfectReceipt(orderA, 5_000) },
        },
      ],
      nowMs: now + 8_000,
    });
    expect(resA.nextSession.wagePreview.grossTotal).toBeGreaterThan(resSolo.nextSession.wagePreview.grossTotal);

    // Worker B mencoba klaim minimarket_u0 (konflik!) lalu melayani minimarket_u1
    const orderU1 = generateMinimarketOrder({
      workplaceId: 'minimarket',
      seed: wp.seed,
      unitIndex: 1,
      rankIndex: 0,
    });
    const resB = JobRuntime.processEventBatch({
      session: sessionB,
      workplace: resA.nextWorkplace,
      jobConfig: cfg,
      rankIndex: 0,
      activeWorkerCount: 2,
      events: [
        {
          eventId: 'b_conflict_0',
          type: 'claim_customer',
          unitKey: 'minimarket_u0',
          occurredAtMs: now + 10_000,
        },
        {
          eventId: 'b_serve_1',
          type: 'serve_customer',
          unitKey: 'minimarket_u1',
          occurredAtMs: now + 15_000,
          payload: { kasirReceipt: buildPerfectReceipt(orderU1, 5_000) },
        },
      ],
      nowMs: now + 15_000,
    });
    expect(resB.rejectedEvents).toHaveLength(1);
    expect(resB.rejectedEvents[0].eventId).toBe('b_conflict_0');
    expect(resB.acceptedEventIds).toEqual(['b_serve_1']);

    // Worker B mengisi ulang lorong_rak_2 (atau rak mana pun yang berkurang) dan worker A melihat perubahan stok bersama
    const sharedMk = normalizeMinimarketStationStates(resB.nextWorkplace.stationStates.minimarket);
    expect(sharedMk.spillIncident.active).toBe(true);
    const depletedShelf = (['lorong_rak_1', 'lorong_rak_2', 'rak_pendingin'] as const).find(
      (sId) => sharedMk.racks[sId] < 6
    )!;
    const restockB = JobRuntime.processEventBatch({
      session: resB.nextSession,
      workplace: resB.nextWorkplace,
      jobConfig: cfg,
      rankIndex: 0,
      activeWorkerCount: 2,
      events: [
        {
          eventId: 'b_restock',
          type: 'restock_shelf',
          stationId: depletedShelf,
          occurredAtMs: now + 19_000,
          payload: { shelfId: depletedShelf, carryDurationMs: 2_500 },
        },
      ],
      nowMs: now + 19_000,
    });
    expect(restockB.acceptedEventIds).toEqual(['b_restock']);
    expect(
      normalizeMinimarketStationStates(restockB.nextWorkplace.stationStates.minimarket).racks[depletedShelf]
    ).toBe(6);
  });

  it('3. menegakkan anti-cheat server, validasi struk, batas rank QRIS, selisih laci, jarak stasiun, AFK Rp 0 & sensor dinamis', () => {
    const now = 1_750_000_000_000;
    const cfg = resolveJobWorkConfig('kasir_minimarket');
    const slot = getWorkplaceSlotContext(cfg.workplaceId, now);
    const wp = JobRuntime.createWorkplaceState(cfg.workplaceId, cfg.zone, slot, now);
    const sessionRank0 = JobRuntime.createInitialSession({
      uid: 'u_cheat',
      sessionId: 'ws_cheat',
      jobConfig: cfg,
      slot,
      rankIndex: 0,
      nowMs: now,
    });

    // AFK 0 unit -> netPay 0
    const afkWage = JobRuntime.computeWageBreakdown({
      session: sessionRank0,
      jobConfig: cfg,
      nowMs: now + 180_000,
    });
    expect(afkWage.isAfkZeroPay).toBe(true);
    expect(afkWage.netPay).toBe(0);

    const order0 = generateMinimarketOrder({
      workplaceId: 'minimarket',
      seed: wp.seed,
      unitIndex: 0,
      rankIndex: 0,
    });

    // Tolak serve_customer tanpa kasirReceipt, dan tolak QRIS pada Rank 0
    const badReceiptRes = JobRuntime.processEventBatch({
      session: sessionRank0,
      workplace: wp,
      jobConfig: cfg,
      rankIndex: 0,
      events: [
        {
          eventId: 'missing_receipt',
          type: 'serve_customer',
          unitKey: 'minimarket_u0',
          cashDelta: 9_999_999,
          quality: 100,
          occurredAtMs: now + 5_000,
        },
        {
          eventId: 'qris_rank0_blocked',
          type: 'serve_customer',
          unitKey: 'minimarket_u1',
          occurredAtMs: now + 10_000,
          payload: {
            kasirReceipt: {
              ...buildPerfectReceipt(order0, 5_000),
              paymentMethodSubmitted: 'qris',
            },
          },
        },
      ],
      nowMs: now + 10_000,
    });
    expect(badReceiptRes.acceptedEventIds).toHaveLength(0);
    expect(badReceiptRes.rejectedEvents).toHaveLength(2);

    // Kembalian salah mengurangi mutu & menambah drawerDiscrepancy (penalti laci),
    // sekaligus mengabaikan spoof cashDelta / quality dari klien
    const wrongChangeRes = JobRuntime.processEventBatch({
      session: sessionRank0,
      workplace: wp,
      jobConfig: cfg,
      rankIndex: 0,
      events: [
        {
          eventId: 'wrong_change_0',
          type: 'serve_customer',
          unitKey: 'minimarket_u0',
          cashDelta: 9_999_999,
          quality: 100,
          occurredAtMs: now + 15_000,
          payload: {
            kasirReceipt: {
              ...buildPerfectReceipt(order0, 5_000),
              changeGiven: order0.expectedChange + 10_000,
            },
          },
        },
      ],
      nowMs: now + 15_000,
    });
    expect(wrongChangeRes.acceptedEventIds).toEqual(['wrong_change_0']);
    expect(Number(wrongChangeRes.nextSession.state.drawerDiscrepancy)).toBe(10_000);
    expect(wrongChangeRes.nextSession.counters.errors).toBe(1);
    expect(wrongChangeRes.nextSession.wagePreview.errorPenalty).toBeGreaterThan(0);
    expect(wrongChangeRes.nextSession.drawerCash).not.toBe(9_999_999);

    // Tolak aksi terlampau cepat (< minCustomerDurationMs) pada unit berikutnya
    const order1 = generateMinimarketOrder({
      workplaceId: 'minimarket',
      seed: wp.seed,
      unitIndex: 1,
      rankIndex: 0,
    });
    const tooFastRes = JobRuntime.processEventBatch({
      session: wrongChangeRes.nextSession,
      workplace: wrongChangeRes.nextWorkplace,
      jobConfig: cfg,
      rankIndex: 0,
      events: [
        {
          eventId: 'too_fast_1',
          type: 'serve_customer',
          unitKey: 'minimarket_u1',
          occurredAtMs: now + 16_000,
          payload: {
            kasirReceipt: buildPerfectReceipt(order1, 500),
          },
        },
      ],
      nowMs: now + 16_000,
    });
    expect(tooFastRes.rejectedEvents).toHaveLength(1);

    // Cek localSimulation menolak jarak stasiun terlalu jauh di dalam minimarket
    localSimulation.activateNewCharacter('uid_dist', {
      name: 'Budi Jarak',
      gender: 'laki-laki',
      skinColor: '#e0ac69',
      hairColor: '#1e1b18',
      shirtColor: '#2563eb',
      pantsColor: '#1e293b',
    });
    localSimulation.applyJob('kasir_minimarket');
    const cIn = localSimulation.clockIn(undefined, now);
    expect(() =>
      localSimulation.submitWorkEvents({
        sessionId: cIn.session!.sessionId,
        events: [
          {
            eventId: 'far_claim',
            type: 'claim_customer',
            unitKey: 'minimarket_u0',
            stationId: 'pos_kasir',
            occurredAtMs: now + 3_000,
          },
        ],
        playerPos: { x: 8.5, z: -8.5, interiorId: 'minimarket' },
        nowOverrideMs: now + 3_000,
      })
    ).toThrow(/Dekati stasiun kerja/i);

    // Cek sensor registry dinamis (insiden_tumpahan, return basket, dan audit Rank 2)
    const wpWithIncidents: WorkplaceDoc = {
      ...(wp as unknown as WorkplaceDoc),
      stationStates: {
        minimarket: {
          racks: { lorong_rak_1: 2, lorong_rak_2: 6, rak_pendingin: 4 },
          emptySinceMs: {},
          spillIncident: { active: true, triggeredAtUnit: 1 },
          returnBasketCount: 2,
        },
      },
    };
    const sensorsRank0 = buildWorkstationSensors({
      workplaceId: 'minimarket',
      locationScope: 'interior',
      playerJobId: 'kasir_minimarket',
      playerJobWorkplaceId: 'minimarket',
      playerJobWorkMode: 'embodied',
      activeSession: sessionRank0 as unknown as WorkSessionDoc,
      carriedObject: null,
      workplace: wpWithIncidents,
      rankIndex: 0,
    });
    expect(sensorsRank0.some((s) => s.ownerId === 'insiden_tumpahan')).toBe(true);
    expect(
      sensorsRank0.find((s) => s.ownerId === 'rak_stok')?.actions.some((a) => a.actionId === 'ws_rak_stok_retur')
    ).toBe(true);
    expect(
      sensorsRank0.find((s) => s.ownerId === 'clock_board')?.actions.some((a) => a.actionId === 'ws_clock_board_audit')
    ).toBe(false);

    const sensorsRank2 = buildWorkstationSensors({
      workplaceId: 'minimarket',
      locationScope: 'interior',
      playerJobId: 'kasir_minimarket',
      playerJobWorkplaceId: 'minimarket',
      playerJobWorkMode: 'embodied',
      activeSession: sessionRank0 as unknown as WorkSessionDoc,
      carriedObject: null,
      workplace: wpWithIncidents,
      rankIndex: 2,
    });
    expect(
      sensorsRank2.find((s) => s.ownerId === 'clock_board')?.actions.some((a) => a.actionId === 'ws_clock_board_audit')
    ).toBe(true);
  });
});
