import { beforeEach, describe, expect, it } from 'vitest';
import jobsJson from '../../../../../functions/src/config/jobs.json';
import workSystemJson from '../../../../../functions/src/config/workSystem.json';
import {
  generateMinimarketOrder,
  getKasirTokoVariantConfig,
  normalizeMinimarketStationStates,
  type KasirReceiptSubmission,
} from '../../../../../functions/src/helpers/kasirMinimarketRuntime';
import {
  generateLapakOrder,
  getLapakWorkplaceVariant,
  normalizeLapakStationStates,
  type LapakServeSubmission,
} from '../../../../../functions/src/helpers/lapakNiagaRuntime';
import {
  getWorkplaceSlotContext,
  JobRuntime,
  resolveJobWorkConfig,
} from '../../../../../functions/src/helpers/workRuntime';
import { localSimulation } from '../../../firebase/localSimulation';
import type { WorkplaceDoc, WorkSessionDoc } from '../../../types/game';
import { buildWorkQueueVisualSnapshot } from '../workNpcStateMachine';
import { buildWorkstationSensors } from '../workstationRegistry';

function getSimState() {
  let snap!: Parameters<Parameters<typeof localSimulation.subscribe>[0]>[0];
  const unsub = localSimulation.subscribe((s) => {
    snap = s;
  });
  unsub();
  return snap;
}

function setupWorker(
  uid: string,
  zone: 'cicalengka' | 'rancaekek' | 'bandung' | 'nagreg',
  jobId: string,
  rankIndex = 0
) {
  localSimulation.activateNewCharacter(uid, {
    name: `Tester ${jobId}`,
    gender: 'laki-laki',
    skinColor: '#e0ac69',
    hairColor: '#1e1b18',
    shirtColor: '#2563eb',
    pantsColor: '#1e293b',
  });
  const st = getSimState();
  st.character!.currentZone = zone;
  st.character!.skills = { komunikasi: 15, fisik: 15, hitung: 15, teknis: 15 };
  localSimulation.applyJob(jobId);

  const jobDef = jobsJson.jobs.find((j) => j.id === jobId)!;
  if (rankIndex > 0 && st.character?.currentJob) {
    const rank = jobDef.ranks[rankIndex] ?? jobDef.ranks[0];
    st.character.currentJob.rankIndex = rankIndex;
    st.character.currentJob.rankTitle = rank.title;
    st.character.currentJob.totalWorkSeconds = rank.minTotalWorkSec;
  }
}

function buildPerfectKasirReceipt(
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

function buildPerfectLapakSubmission(
  order: ReturnType<typeof generateLapakOrder>,
  durationMs = 5000
): LapakServeSubmission {
  return {
    selectedLotIds: order.crateLots.filter((l) => l.fresh).map((l) => l.lotId),
    discardedBadLotIds: order.crateLots.filter((l) => !l.fresh).map((l) => l.lotId),
    weighedGrams: order.targetTotalGrams,
    negotiationChoice: order.allowsHoldBonus ? 'hold_with_bonus' : 'counter_middle',
    serviceDurationMs: durationMs,
  };
}

describe('Work System Step 6 — Pekerjaan Embodied Ritel, Kafe & Pasar (4 Pekerjaan)', () => {
  beforeEach(() => {
    localSimulation.reset();
  });

  it('1. kasir_dangdeur & barista_braga: siklus lengkap embodied (kafe catalog, scan/racik, restock, insiden, laci, gaji)', () => {
    // A. Kasir Ruko Dangdeur (Rancaekek)
    setupWorker('uid_dangdeur', 'rancaekek', 'kasir_dangdeur', 1);
    expect('startShift' in localSimulation).toBe(false);

    const startMs = 1_750_000_000_000;
    const cInRuko = localSimulation.clockIn(undefined, startMs);
    expect(cInRuko.ok).toBe(true);
    let rukoWp = cInRuko.workplace!;
    let rukoSession = cInRuko.session!;
    const rukoStations = workSystemJson.kasirTokoVariants.ruko_dangdeur.stations;

    let t = startMs + 5_000;
    for (let u = 0; u < 2; u++) {
      const unitKey = `ruko_dangdeur_u${u}`;
      const order = generateMinimarketOrder({
        workplaceId: 'ruko_dangdeur',
        seed: rukoWp.seed,
        unitIndex: u,
        rankIndex: 1,
      });
      const claimRes = localSimulation.submitWorkEvents({
        sessionId: rukoSession.sessionId,
        events: [
          {
            eventId: `rd_claim_${u}`,
            type: 'claim_customer',
            unitKey,
            stationId: 'pos_kasir',
            occurredAtMs: t,
          },
        ],
        playerPos: { x: rukoStations.pos_kasir.x, z: rukoStations.pos_kasir.z, interiorId: 'ruko_dangdeur' },
        nowOverrideMs: t,
      });
      expect(claimRes.acceptedEventIds).toEqual([`rd_claim_${u}`]);
      t += 5_000;
      const serveRes = localSimulation.submitWorkEvents({
        sessionId: rukoSession.sessionId,
        events: [
          {
            eventId: `rd_serve_${u}`,
            type: 'serve_customer',
            unitKey,
            stationId: 'pos_kasir',
            occurredAtMs: t,
            payload: { kasirReceipt: buildPerfectKasirReceipt(order, 5_000) },
          },
        ],
        playerPos: { x: rukoStations.pos_kasir.x, z: rukoStations.pos_kasir.z, interiorId: 'ruko_dangdeur' },
        nowOverrideMs: t,
      });
      expect(serveRes.acceptedEventIds).toEqual([`rd_serve_${u}`]);
      rukoWp = serveRes.workplace;
      rukoSession = serveRes.session;
      t += 5_000;
    }

    expect(rukoSession.counters.unitsDone).toBe(2);
    expect(rukoSession.wagePreview.netPay).toBeGreaterThan(0);

    // B. Barista Braga (Bandung, toko_kecil 8.5m x 7.5m + katalog kopi/pastry)
    setupWorker('uid_braga', 'bandung', 'barista_braga', 2);
    expect('startShift' in localSimulation).toBe(false);

    const bragaStart = startMs + 50_000;
    const cInBraga = localSimulation.clockIn(undefined, bragaStart);
    expect(cInBraga.ok).toBe(true);
    let bragaWp = cInBraga.workplace!;
    let bragaSession = cInBraga.session!;
    const bragaStations = workSystemJson.kasirTokoVariants.koridor_braga.stations;
    const bragaCatalogIds = new Set(
      getKasirTokoVariantConfig('koridor_braga').catalog!.map((c) => c.id)
    );

    let bt = bragaStart + 5_000;
    let sawPriceComplaint = false;
    for (let u = 0; u < 3; u++) {
      const unitKey = `koridor_braga_u${u}`;
      const order = generateMinimarketOrder({
        workplaceId: 'koridor_braga',
        seed: bragaWp.seed,
        unitIndex: u,
        rankIndex: 2,
      });
      expect(order.items.every((it) => bragaCatalogIds.has(it.productId))).toBe(true);
      if (order.hasPriceMismatchComplaint) sawPriceComplaint = true;

      const claimRes = localSimulation.submitWorkEvents({
        sessionId: bragaSession.sessionId,
        events: [
          {
            eventId: `br_claim_${u}`,
            type: 'claim_customer',
            unitKey,
            stationId: 'pos_kasir',
            occurredAtMs: bt,
          },
        ],
        playerPos: { x: bragaStations.pos_kasir.x, z: bragaStations.pos_kasir.z, interiorId: 'koridor_braga' },
        nowOverrideMs: bt,
      });
      expect(claimRes.acceptedEventIds).toEqual([`br_claim_${u}`]);
      bt += 5_000;
      const serveRes = localSimulation.submitWorkEvents({
        sessionId: bragaSession.sessionId,
        events: [
          {
            eventId: `br_serve_${u}`,
            type: 'serve_customer',
            unitKey,
            stationId: 'pos_kasir',
            occurredAtMs: bt,
            payload: { kasirReceipt: buildPerfectKasirReceipt(order, 5_000) },
          },
        ],
        playerPos: { x: bragaStations.pos_kasir.x, z: bragaStations.pos_kasir.z, interiorId: 'koridor_braga' },
        nowOverrideMs: bt,
      });
      expect(serveRes.acceptedEventIds).toEqual([`br_serve_${u}`]);
      bragaWp = serveRes.workplace;
      bragaSession = serveRes.session;
      bt += 5_000;
    }

    expect(
      sawPriceComplaint ||
        Array.from({ length: 24 }, (_, idx) =>
          generateMinimarketOrder({
            workplaceId: 'koridor_braga',
            seed: bragaWp.seed,
            unitIndex: idx,
            rankIndex: 2,
          })
        ).some((o) => o.hasPriceMismatchComplaint)
    ).toBe(true);
    const bragaState = normalizeMinimarketStationStates(bragaWp.stationStates?.koridor_braga);
    expect(bragaState.spillIncident.active).toBe(true);

    // Bersihkan tumpahan espresso + audit brankas (Rank 2) + settle drawer + claim gaji
    const cleanBraga = localSimulation.submitWorkEvents({
      sessionId: bragaSession.sessionId,
      events: [
        {
          eventId: 'br_spill',
          type: 'handle_incident',
          stationId: 'insiden_tumpahan',
          occurredAtMs: bt,
          payload: { incidentKind: 'clean_spill' },
        },
      ],
      playerPos: {
        x: bragaStations.insiden_tumpahan.x,
        z: bragaStations.insiden_tumpahan.z,
        interiorId: 'koridor_braga',
      },
      nowOverrideMs: bt,
    });
    expect(cleanBraga.acceptedEventIds).toEqual(['br_spill']);
    bt += 5_000;

    const auditBraga = localSimulation.submitWorkEvents({
      sessionId: bragaSession.sessionId,
      events: [
        {
          eventId: 'br_audit',
          type: 'handle_incident',
          stationId: 'clock_board',
          occurredAtMs: bt,
          payload: { incidentKind: 'audit_drawer' },
        },
      ],
      playerPos: {
        x: bragaStations.clock_board.x,
        z: bragaStations.clock_board.z,
        interiorId: 'koridor_braga',
      },
      nowOverrideMs: bt,
    });
    expect(auditBraga.acceptedEventIds).toEqual(['br_audit']);
    expect(auditBraga.session.state.drawerAudited).toBe(true);
    bt += 5_000;

    const settleBraga = localSimulation.submitWorkEvents({
      sessionId: bragaSession.sessionId,
      events: [
        {
          eventId: 'br_settle',
          type: 'settle_drawer',
          stationId: 'pos_kasir',
          occurredAtMs: bt,
        },
      ],
      playerPos: {
        x: bragaStations.pos_kasir.x,
        z: bragaStations.pos_kasir.z,
        interiorId: 'koridor_braga',
      },
      nowOverrideMs: bt,
    });
    expect(settleBraga.acceptedEventIds).toEqual(['br_settle']);

    const outBraga = localSimulation.clockOut({
      sessionId: bragaSession.sessionId,
      autoClaim: false,
      nowOverrideMs: bt + 2_000,
    });
    expect(outBraga.session.status).toBe('awaiting_claim');

    const moneyBefore = getSimState().character!.money;
    const claimPay = localSimulation.claimWage({
      sessionId: bragaSession.sessionId,
      nowOverrideMs: bt + 3_000,
    });
    expect(claimPay.payEarned).toBeGreaterThan(0);
    expect(getSimState().character!.money).toBe(moneyBefore + claimPay.payEarned!);
  });

  it('2. pedagang_pasar & pemandu_wisata_nagreg: siklus penuh sortir peti, timbang, tawar-menawar, restock, papan harga & klaim gaji', () => {
    // A. Pedagang Pasar (Cicalengka, Rank 2 Bandar Pasar -> borongan 5-10 kg & beli stok bandar)
    setupWorker('uid_pasar', 'cicalengka', 'pedagang_pasar', 2);
    expect('startShift' in localSimulation).toBe(false);

    const startMs = 1_750_000_000_000;
    const cInPasar = localSimulation.clockIn(undefined, startMs);
    expect(cInPasar.ok).toBe(true);
    let wp = cInPasar.workplace!;
    let session = cInPasar.session!;
    const pasarStations = workSystemJson.lapakNiaga.pasar.stations;

    let t = startMs + 5_000;
    let sawBulkOrder = false;
    let sawPriceSurge = false;
    for (let u = 0; u < 4; u++) {
      const unitKey = `pasar_u${u}`;
      const order = generateLapakOrder({
        workplaceId: 'pasar',
        seed: wp.seed,
        unitIndex: u,
        rankIndex: 2,
      });
      if (order.isBulkOrder && order.targetTotalGrams >= 5000) sawBulkOrder = true;

      const claimRes = localSimulation.submitWorkEvents({
        sessionId: session.sessionId,
        events: [
          {
            eventId: `p_claim_${u}`,
            type: 'claim_buyer',
            unitKey,
            stationId: 'timbangan_lapak',
            occurredAtMs: t,
          },
        ],
        playerPos: { x: pasarStations.timbangan_lapak.x, z: pasarStations.timbangan_lapak.z, interiorId: 'pasar' },
        nowOverrideMs: t,
      });
      expect(claimRes.acceptedEventIds).toEqual([`p_claim_${u}`]);
      t += 5_000;

      const serveRes = localSimulation.submitWorkEvents({
        sessionId: session.sessionId,
        events: [
          {
            eventId: `p_serve_${u}`,
            type: 'serve_buyer',
            unitKey,
            stationId: 'timbangan_lapak',
            occurredAtMs: t,
            payload: { lapakSubmission: buildPerfectLapakSubmission(order, 5_000) },
          },
        ],
        playerPos: { x: pasarStations.timbangan_lapak.x, z: pasarStations.timbangan_lapak.z, interiorId: 'pasar' },
        nowOverrideMs: t,
      });
      expect(serveRes.acceptedEventIds).toEqual([`p_serve_${u}`]);
      wp = serveRes.workplace;
      session = serveRes.session;
      if (normalizeLapakStationStates(wp.stationStates?.pasar).priceSurgeActive) {
        sawPriceSurge = true;
      }
      t += 5_000;
    }

    expect(sawBulkOrder).toBe(true);
    expect(sawPriceSurge).toBe(true);
    expect(session.counters.unitsDone).toBe(4);
    expect(session.drawerCash).toBeGreaterThan(0);

    // Perbarui papan harga cabai + buang limbah sortir busuk + isi ulang stok lapak
    const lapakStateBeforeInc = normalizeLapakStationStates(wp.stationStates?.pasar);
    const priceRes = localSimulation.submitWorkEvents({
      sessionId: session.sessionId,
      events: [
        {
          eventId: 'p_price_board',
          type: 'resolve_incident',
          stationId: 'papan_harga_cabai',
          occurredAtMs: t,
          payload: { incidentKind: 'update_price_board' },
        },
      ],
      playerPos: {
        x: pasarStations.papan_harga_cabai.x,
        z: pasarStations.papan_harga_cabai.z,
        interiorId: 'pasar',
      },
      nowOverrideMs: t,
    });
    expect(priceRes.acceptedEventIds).toEqual(['p_price_board']);
    expect(normalizeLapakStationStates(priceRes.workplace.stationStates?.pasar).priceSurgeActive).toBe(false);
    t += 4_500;

    if (lapakStateBeforeInc.wasteBasketCount > 0) {
      const wasteRes = localSimulation.submitWorkEvents({
        sessionId: session.sessionId,
        events: [
          {
            eventId: 'p_waste',
            type: 'resolve_incident',
            stationId: 'gudang_peti',
            occurredAtMs: t,
            payload: { incidentKind: 'clean_waste_bin' },
          },
        ],
        playerPos: { x: pasarStations.gudang_peti.x, z: pasarStations.gudang_peti.z, interiorId: 'pasar' },
        nowOverrideMs: t,
      });
      expect(wasteRes.acceptedEventIds).toEqual(['p_waste']);
      expect(normalizeLapakStationStates(wasteRes.workplace.stationStates?.pasar).wasteBasketCount).toBe(0);
      t += 4_500;
    }

    const curStalls = normalizeLapakStationStates(priceRes.workplace.stationStates?.pasar).stalls;
    const stallToFill = curStalls.lapak_utama < 6 ? 'timbangan_lapak' : 'lapak_grosir';
    const stallPos = pasarStations[stallToFill];
    const restockRes = localSimulation.submitWorkEvents({
      sessionId: session.sessionId,
      events: [
        {
          eventId: 'p_restock',
          type: 'restock_stall',
          stationId: stallToFill,
          occurredAtMs: t,
          payload: { stallId: stallToFill, carryDurationMs: 2_500 },
        },
      ],
      playerPos: { x: stallPos.x, z: stallPos.z, interiorId: 'pasar' },
      nowOverrideMs: t,
    });
    expect(restockRes.acceptedEventIds).toEqual(['p_restock']);
    t += 4_500;

    // B. Pemandu Wisata & Oleh-Oleh Nagreg (Nagreg, 11m x 9m)
    setupWorker('uid_nagreg', 'nagreg', 'pemandu_wisata_nagreg', 1);
    expect('startShift' in localSimulation).toBe(false);
    const nagregStart = startMs + 90_000;
    const cInNagreg = localSimulation.clockIn(undefined, nagregStart);
    expect(cInNagreg.ok).toBe(true);
    const nagregStations = workSystemJson.lapakNiaga.kios_oleh_oleh_nagreg.stations;
    const nagregOrder0 = generateLapakOrder({
      workplaceId: 'kios_oleh_oleh_nagreg',
      seed: cInNagreg.workplace!.seed,
      unitIndex: 0,
      rankIndex: 1,
    });
    expect(
      getLapakWorkplaceVariant('kios_oleh_oleh_nagreg').commodities.some((c) =>
        nagregOrder0.requests.some((r) => r.commodityId === c.id)
      )
    ).toBe(true);

    const nagregServe = localSimulation.submitWorkEvents({
      sessionId: cInNagreg.session!.sessionId,
      events: [
        {
          eventId: 'n_claim_0',
          type: 'claim_buyer',
          unitKey: 'kios_oleh_oleh_nagreg_u0',
          stationId: 'timbangan_lapak',
          occurredAtMs: nagregStart + 5_000,
        },
        {
          eventId: 'n_serve_0',
          type: 'serve_buyer',
          unitKey: 'kios_oleh_oleh_nagreg_u0',
          stationId: 'timbangan_lapak',
          occurredAtMs: nagregStart + 10_000,
          payload: { lapakSubmission: buildPerfectLapakSubmission(nagregOrder0, 5_000) },
        },
      ],
      playerPos: {
        x: nagregStations.timbangan_lapak.x,
        z: nagregStations.timbangan_lapak.z,
        interiorId: 'kios_oleh_oleh_nagreg',
      },
      nowOverrideMs: nagregStart + 10_000,
    });
    expect(nagregServe.acceptedEventIds).toEqual(['n_claim_0', 'n_serve_0']);
    expect(nagregServe.session.counters.unitsDone).toBe(1);
  });

  it('3. koordinasi multi-pekerja berbagi antrean & stok serta bonus tim +5% untuk kasir_toko & lapak_niaga', () => {
    const now = 1_750_000_000_000;
    const pasarCfg = resolveJobWorkConfig('pedagang_pasar');
    const slot = getWorkplaceSlotContext(pasarCfg.workplaceId, now);
    let wp = JobRuntime.createWorkplaceState(pasarCfg.workplaceId, pasarCfg.zone, slot, now);
    wp = JobRuntime.registerWorkerInWorkplace(wp, 'ped_a', now);
    wp = JobRuntime.registerWorkerInWorkplace(wp, 'ped_b', now);

    const order0 = generateLapakOrder({ workplaceId: 'pasar', seed: wp.seed, unitIndex: 0, rankIndex: 2 });
    const order0B = generateLapakOrder({ workplaceId: 'pasar', seed: wp.seed, unitIndex: 0, rankIndex: 2 });
    expect(order0).toEqual(order0B);

    const sessionSolo = JobRuntime.createInitialSession({
      uid: 'ped_a',
      sessionId: 'ws_p_solo',
      jobConfig: pasarCfg,
      slot,
      rankIndex: 2,
      activeWorkerCount: 1,
      nowMs: now,
    });
    const sessionTeam = JobRuntime.createInitialSession({
      uid: 'ped_a',
      sessionId: 'ws_p_team',
      jobConfig: pasarCfg,
      slot,
      rankIndex: 2,
      activeWorkerCount: 2,
      nowMs: now,
    });
    const sessionB = JobRuntime.createInitialSession({
      uid: 'ped_b',
      sessionId: 'ws_p_b',
      jobConfig: pasarCfg,
      slot,
      rankIndex: 0,
      activeWorkerCount: 2,
      nowMs: now,
    });

    const resA = JobRuntime.processEventBatch({
      session: sessionTeam,
      workplace: wp,
      jobConfig: pasarCfg,
      rankIndex: 2,
      activeWorkerCount: 2,
      events: [
        { eventId: 'pa_claim_0', type: 'claim_buyer', unitKey: 'pasar_u0', occurredAtMs: now + 3_000 },
        {
          eventId: 'pa_serve_0',
          type: 'serve_buyer',
          unitKey: 'pasar_u0',
          occurredAtMs: now + 8_000,
          payload: { lapakSubmission: buildPerfectLapakSubmission(order0, 5_000) },
        },
      ],
      nowMs: now + 8_000,
    });
    expect(resA.acceptedEventIds).toEqual(['pa_claim_0', 'pa_serve_0']);

    const resSolo = JobRuntime.processEventBatch({
      session: sessionSolo,
      workplace: JobRuntime.createWorkplaceState(pasarCfg.workplaceId, pasarCfg.zone, slot, now),
      jobConfig: pasarCfg,
      rankIndex: 2,
      activeWorkerCount: 1,
      events: [
        {
          eventId: 'ps_serve_0',
          type: 'serve_buyer',
          unitKey: 'pasar_u0',
          occurredAtMs: now + 8_000,
          payload: { lapakSubmission: buildPerfectLapakSubmission(order0, 5_000) },
        },
      ],
      nowMs: now + 8_000,
    });
    expect(resA.nextSession.wagePreview.grossTotal).toBeGreaterThan(
      resSolo.nextSession.wagePreview.grossTotal
    );

    const order1 = generateLapakOrder({ workplaceId: 'pasar', seed: wp.seed, unitIndex: 1, rankIndex: 0 });
    const resB = JobRuntime.processEventBatch({
      session: sessionB,
      workplace: resA.nextWorkplace,
      jobConfig: pasarCfg,
      rankIndex: 0,
      activeWorkerCount: 2,
      events: [
        { eventId: 'pb_conflict_0', type: 'claim_buyer', unitKey: 'pasar_u0', occurredAtMs: now + 10_000 },
        {
          eventId: 'pb_serve_1',
          type: 'serve_buyer',
          unitKey: 'pasar_u1',
          occurredAtMs: now + 15_000,
          payload: { lapakSubmission: buildPerfectLapakSubmission(order1, 5_000) },
        },
      ],
      nowMs: now + 15_000,
    });
    expect(resB.rejectedEvents).toHaveLength(1);
    expect(resB.rejectedEvents[0].eventId).toBe('pb_conflict_0');
    expect(resB.acceptedEventIds).toEqual(['pb_serve_1']);
  });

  it('4. menegakkan anti-cheat lapak (barang busuk -> walkAway 0 unit, timbangan curang, spoof cashDelta, jarak stasiun) & sensor/NPC 3D', () => {
    const now = 1_750_000_000_000;
    const cfg = resolveJobWorkConfig('pedagang_pasar');
    const slot = getWorkplaceSlotContext(cfg.workplaceId, now);
    const wp = JobRuntime.createWorkplaceState(cfg.workplaceId, cfg.zone, slot, now);
    const session = JobRuntime.createInitialSession({
      uid: 'u_lapak_cheat',
      sessionId: 'ws_lc',
      jobConfig: cfg,
      slot,
      rankIndex: 0,
      nowMs: now,
    });

    // Cari unit deterministik dengan lot busuk
    let badUnitIndex = 1;
    let badOrder = generateLapakOrder({ workplaceId: 'pasar', seed: wp.seed, unitIndex: 1, rankIndex: 0 });
    for (let idx = 0; idx < 12; idx++) {
      const candidate = generateLapakOrder({ workplaceId: 'pasar', seed: wp.seed, unitIndex: idx, rankIndex: 0 });
      if (candidate.crateLots.some((l) => !l.fresh)) {
        badUnitIndex = idx;
        badOrder = candidate;
        break;
      }
    }
    const badLot = badOrder.crateLots.find((l) => !l.fresh)!;

    // Jika pedagang menjual lot busuk + curang berat (<85%) + spoof cashDelta/quality -> pembeli kabur (walkAway),
    // unitsDone tetap 0, errors bertambah, dan cashDelta spoof diabaikan!
    const badSaleRes = JobRuntime.processEventBatch({
      session,
      workplace: wp,
      jobConfig: cfg,
      rankIndex: 0,
      events: [
        {
          eventId: 'sell_bad',
          type: 'serve_buyer',
          unitKey: `pasar_u${badUnitIndex}`,
          cashDelta: 8_888_888,
          quality: 100,
          occurredAtMs: now + 5_000,
          payload: {
            lapakSubmission: {
              selectedLotIds: [
                ...badOrder.crateLots.filter((l) => l.fresh).map((l) => l.lotId),
                badLot.lotId,
              ],
              discardedBadLotIds: [],
              weighedGrams: Math.round(badOrder.targetTotalGrams * 0.5),
              negotiationChoice: 'counter_middle',
              serviceDurationMs: 5_000,
            },
          },
        },
      ],
      nowMs: now + 5_000,
    });
    expect(badSaleRes.acceptedEventIds).toEqual(['sell_bad']);
    expect(badSaleRes.nextSession.counters.unitsDone).toBe(0);
    expect(badSaleRes.nextSession.counters.errors).toBe(1);
    expect(badSaleRes.nextSession.drawerCash).toBe(0);

    // AFK / 0 unit -> netPay 0
    const wage = JobRuntime.computeWageBreakdown({
      session: badSaleRes.nextSession,
      jobConfig: cfg,
      nowMs: now + 60_000,
    });
    expect(wage.isAfkZeroPay).toBe(true);
    expect(wage.netPay).toBe(0);

    // Tolak aksi jarak terlalu jauh di dalam pasar & koridor_braga
    setupWorker('uid_dist_pasar', 'cicalengka', 'pedagang_pasar', 0);
    const cInP = localSimulation.clockIn(undefined, now);
    expect(() =>
      localSimulation.submitWorkEvents({
        sessionId: cInP.session!.sessionId,
        events: [
          {
            eventId: 'far_pasar',
            type: 'claim_buyer',
            unitKey: 'pasar_u0',
            stationId: 'timbangan_lapak',
            occurredAtMs: now + 3_000,
          },
        ],
        playerPos: { x: 8, z: 8, interiorId: 'pasar' },
        nowOverrideMs: now + 3_000,
      })
    ).toThrow(/Dekati stasiun kerja/i);

    // Verifikasi sensor dinamis lapak_niaga (papan_harga_cabai, buang limbah sortir, restock lapak_utama, stok bandar)
    const wpPasarIncident: WorkplaceDoc = {
      ...(wp as unknown as WorkplaceDoc),
      stationStates: {
        pasar: {
          stalls: { lapak_utama: 3, lapak_grosir: 5 },
          emptySinceMs: {},
          wasteBasketCount: 2,
          priceSurgeActive: true,
          priceSurgeTriggeredAtUnit: 2,
        },
      },
    };
    const pasarSensors = buildWorkstationSensors({
      workplaceId: 'pasar',
      locationScope: 'interior',
      playerJobId: 'pedagang_pasar',
      playerJobWorkplaceId: 'pasar',
      playerJobWorkMode: 'embodied',
      activeSession: session as unknown as WorkSessionDoc,
      carriedObject: {
        id: 'carry_crate_test',
        kind: 'produce_crate',
        label: 'Peti Sayur',
        heldProp: 'produce_crate',
        pickedAtMs: now,
        weightSpeedMultiplier: 0.9,
      },
      workplace: wpPasarIncident,
      rankIndex: 1,
    });
    expect(pasarSensors.some((s) => s.ownerId === 'papan_harga_cabai')).toBe(true);
    expect(
      pasarSensors.find((s) => s.ownerId === 'timbangan_lapak')?.actions.some(
        (a) => a.actionId === 'ws_timbangan_lapak_restock'
      )
    ).toBe(true);
    expect(
      pasarSensors.find((s) => s.ownerId === 'gudang_peti')?.actions.some(
        (a) => a.actionId === 'ws_gudang_peti_limbah'
      )
    ).toBe(true);
    expect(
      pasarSensors.find((s) => s.ownerId === 'clock_board')?.actions.some(
        (a) => a.actionId === 'ws_clock_board_bandar_stock'
      )
    ).toBe(true);

    // Verifikasi NPC boss & koordinat antrean koridor_braga serta kios_oleh_oleh_nagreg berada di dalam ruangan
    const bragaSnap = buildWorkQueueVisualSnapshot({
      workplaceId: 'koridor_braga',
      runtimeFamily: 'kasir_toko',
      workplace: null,
      session: null,
      localUid: 'u1',
      rankIndex: 0,
      nowMs: now,
      dayDurationMs: 3_600_000,
      epochMs: 1_700_000_000_000,
    });
    expect(bragaSnap.boss).not.toBeNull();
    expect(bragaSnap.boss!.name).toContain('Nadia');
    expect(Math.abs(bragaSnap.boss!.x)).toBeLessThan(4.2);
    expect(Math.abs(bragaSnap.boss!.z)).toBeLessThan(3.7);
    for (const qNpc of bragaSnap.queueNpcs) {
      expect(Math.abs(qNpc.x)).toBeLessThan(4.2);
      expect(Math.abs(qNpc.z)).toBeLessThan(3.7);
    }

    const nagregSnap = buildWorkQueueVisualSnapshot({
      workplaceId: 'kios_oleh_oleh_nagreg',
      runtimeFamily: 'lapak_niaga',
      workplace: null,
      session: null,
      localUid: 'u1',
      rankIndex: 0,
      nowMs: now,
      dayDurationMs: 3_600_000,
      epochMs: 1_700_000_000_000,
    });
    expect(nagregSnap.boss).not.toBeNull();
    expect(nagregSnap.boss!.name).toContain('Asep');
    expect(Math.abs(nagregSnap.boss!.x)).toBeLessThan(5.4);
    expect(Math.abs(nagregSnap.boss!.z)).toBeLessThan(4.4);
  });
});
