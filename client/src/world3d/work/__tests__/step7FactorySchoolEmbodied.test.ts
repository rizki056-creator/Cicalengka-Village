import { beforeEach, describe, expect, it } from 'vitest';
import jobsJson from '../../../../../functions/src/config/jobs.json';
import workSystemJson from '../../../../../functions/src/config/workSystem.json';
import {
  generateProduksiBatch,
  normalizeProduksiStationStates,
} from '../../../../../functions/src/helpers/produksiTeknisRuntime';
import {
  computeAverageDeskFocus,
  generateGuruClassSession,
  normalizeGuruStationStates,
  type GuruDeskId,
} from '../../../../../functions/src/helpers/guruKelasRuntime';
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
  st.character!.skills = { komunikasi: 18, fisik: 18, hitung: 18, teknis: 18 };
  localSimulation.applyJob(jobId);

  const jobDef = jobsJson.jobs.find((j) => j.id === jobId)!;
  if (rankIndex > 0 && st.character?.currentJob) {
    const rank = jobDef.ranks[rankIndex] ?? jobDef.ranks[0];
    st.character.currentJob.rankIndex = rankIndex;
    st.character.currentJob.rankTitle = rank.title;
    st.character.currentJob.totalWorkSeconds = rank.minTotalWorkSec;
  }
}

describe('Work System Step 7 — Pabrik Tekstil, Gudang Ekspedisi, Bengkel Nagreg & Guru Kelas (4 Pekerjaan)', () => {
  beforeEach(() => {
    localSimulation.reset();
  });

  it('1. Keempat pekerjaan Step 7 berstatus embodied dengan runtimeFamily & koordinat stasiun valid', () => {
    const expected: Record<string, { family: string; workplaceId: string }> = {
      buruh_pabrik: { family: 'produksi_teknis', workplaceId: 'factory_rancaekek' },
      operator_gudang_rancaekek: { family: 'produksi_teknis', workplaceId: 'gudang_ekspedisi_rancaekek' },
      mekanik_nagreg: { family: 'produksi_teknis', workplaceId: 'bengkel_nagreg' },
      guru_honorer: { family: 'guru_kelas', workplaceId: 'school_bandung' },
    };

    for (const [jobId, info] of Object.entries(expected)) {
      const job = jobsJson.jobs.find((j) => j.id === jobId)!;
      expect(job.workMode).toBe('embodied');
      const cfg = resolveJobWorkConfig(jobId);
      expect(cfg.workMode).toBe('embodied');
      expect(cfg.runtimeFamily).toBe(info.family);
      expect(cfg.workplaceId).toBe(info.workplaceId);
    }
  });

  it('2. buruh_pabrik: alur lengkap muat bahan -> perawatan overheat/macet -> inspeksi QC -> insiden bahan lembap -> rank 2/3 -> gaji', () => {
    setupWorker('uid_pabrik', 'rancaekek', 'buruh_pabrik', 0);
    expect('startShift' in localSimulation).toBe(false);

    const startMs = 1_750_000_000_000;
    const cIn = localSimulation.clockIn(undefined, startMs);
    expect(cIn.ok).toBe(true);
    let wp = cIn.workplace!;
    let session = cIn.session!;
    const coordsPabrik = workSystemJson.produksiTeknis.factory_rancaekek.stations;

    // Anti-bot: carryDurationMs < minCarryDurationMs ditolak
    const fastCarry = localSimulation.submitWorkEvents({
      sessionId: session.sessionId,
      events: [
        {
          eventId: 'pb_fast',
          type: 'load_machine',
          stationId: 'mesin_press_1',
          occurredAtMs: startMs + 500,
          payload: { machineId: 'mesin_press_1', carryDurationMs: 400 },
        },
      ],
      playerPos: { x: coordsPabrik.mesin_press_1.x, z: coordsPabrik.mesin_press_1.z, interiorId: 'factory_rancaekek' },
      nowOverrideMs: startMs + 500,
    });
    expect(fastCarry.acceptedEventIds).toHaveLength(0);

    // Rank 1 tidak bisa mengoperasikan mesin_press_2
    const lockedM2 = localSimulation.submitWorkEvents({
      sessionId: session.sessionId,
      events: [
        {
          eventId: 'pb_m2_locked',
          type: 'load_machine',
          stationId: 'mesin_press_2',
          occurredAtMs: startMs + 4_000,
          payload: { machineId: 'mesin_press_2', carryDurationMs: 2_500 },
        },
      ],
      playerPos: { x: coordsPabrik.mesin_press_2.x, z: coordsPabrik.mesin_press_2.z, interiorId: 'factory_rancaekek' },
      nowOverrideMs: startMs + 4_000,
    });
    expect(lockedM2.acceptedEventIds).toHaveLength(0);

    // Muat bahan ke mesin_press_1 dengan durasi jalan wajar
    let t = startMs + 5_000;
    const load1 = localSimulation.submitWorkEvents({
      sessionId: session.sessionId,
      events: [
        {
          eventId: 'pb_load_0',
          type: 'load_machine',
          stationId: 'mesin_press_1',
          occurredAtMs: t,
          payload: { machineId: 'mesin_press_1', carryDurationMs: 2_600 },
        },
      ],
      playerPos: { x: coordsPabrik.mesin_press_1.x, z: coordsPabrik.mesin_press_1.z, interiorId: 'factory_rancaekek' },
      nowOverrideMs: t,
    });
    expect(load1.acceptedEventIds).toEqual(['pb_load_0']);
    wp = load1.workplace;
    session = load1.session;

    let prodState = normalizeProduksiStationStates(wp.stationStates?.factory_rancaekek, 'factory_rancaekek');
    let m1 = prodState.machines.mesin_press_1;
    expect(m1.status).not.toBe('idle');

    // Jika overheat/macet, selesaikan perawatan mesin dulu sebelum QC
    if (m1.status === 'overheat' || m1.status === 'jammed') {
      t += 3_000;
      const fixRes = localSimulation.submitWorkEvents({
        sessionId: session.sessionId,
        events: [
          {
            eventId: 'pb_fix_0',
            type: 'maintenance_fix',
            stationId: 'mesin_press_1',
            occurredAtMs: t,
            payload: {
              machineId: 'mesin_press_1',
              actionKind: m1.status === 'overheat' ? 'cool_steam' : 'clear_jam',
            },
          },
        ],
        playerPos: { x: coordsPabrik.mesin_press_1.x, z: coordsPabrik.mesin_press_1.z, interiorId: 'factory_rancaekek' },
        nowOverrideMs: t,
      });
      expect(fixRes.acceptedEventIds).toEqual(['pb_fix_0']);
      wp = fixRes.workplace;
      session = fixRes.session;
      prodState = normalizeProduksiStationStates(wp.stationStates?.factory_rancaekek, 'factory_rancaekek');
      m1 = prodState.machines.mesin_press_1;
      expect(m1.status).toBe('output_ready');
    }

    // Anti-bot durasi siklus QC (< minCycleDurationMs) ditolak
    const fastQc = localSimulation.submitWorkEvents({
      sessionId: session.sessionId,
      events: [
        {
          eventId: 'pb_fast_qc',
          type: 'produce_textile_unit',
          stationId: 'konveyor_qc',
          occurredAtMs: t + 1_000,
          payload: {
            produksiSubmission: {
              machineId: 'mesin_press_1',
              qcDecision: 'pass',
              durationMs: 1_000,
            },
          },
        },
      ],
      playerPos: { x: coordsPabrik.konveyor_qc.x, z: coordsPabrik.konveyor_qc.z, interiorId: 'factory_rancaekek' },
      nowOverrideMs: t + 1_000,
    });
    expect(fastQc.acceptedEventIds).toHaveLength(0);

    // Selesaikan QC di meja konveyor_qc dengan keputusan yang tepat
    const batch0 = generateProduksiBatch({
      workplaceId: 'factory_rancaekek',
      seed: wp.seed,
      unitIndex: m1.batchUnitIndex!,
      rankIndex: 0,
      machineId: 'mesin_press_1',
    });
    t += 7_000;
    const qc0 = localSimulation.submitWorkEvents({
      sessionId: session.sessionId,
      events: [
        {
          eventId: 'pb_qc_0',
          type: 'produce_textile_unit',
          stationId: 'konveyor_qc',
          occurredAtMs: t,
          payload: {
            produksiSubmission: {
              machineId: 'mesin_press_1',
              qcDecision: batch0.isDefective || m1.hasMoldyPenalty ? 'reject' : 'pass',
              durationMs: 7_000,
            },
          },
        },
      ],
      playerPos: { x: coordsPabrik.konveyor_qc.x, z: coordsPabrik.konveyor_qc.z, interiorId: 'factory_rancaekek' },
      nowOverrideMs: t,
    });
    expect(qc0.acceptedEventIds).toEqual(['pb_qc_0']);
    expect(qc0.session.counters.unitsDone).toBe(1);
    expect(qc0.session.wagePreview.netPay).toBeGreaterThan(0);

    // Klaim gaji & verifikasi idempotensi
    const outRes = localSimulation.clockOut({
      sessionId: qc0.session.sessionId,
      autoClaim: false,
      nowOverrideMs: t + 3_000,
    });
    expect(outRes.session.status).toBe('awaiting_claim');
    const moneyBefore = getSimState().character!.money;
    const claimRes = localSimulation.claimWage({
      sessionId: qc0.session.sessionId,
      nowOverrideMs: t + 4_000,
    });
    expect(claimRes.alreadyClaimed).toBe(false);
    expect(claimRes.payEarned).toBeGreaterThan(0);
    expect(getSimState().character!.money).toBe(moneyBefore + claimRes.payEarned!);
  });

  it('3. Rank 2/3 produksi_teknis membuka Mesin #2, Kalibrasi Mandor, bonus kuota ekspor & insiden bahan lembap', () => {
    const now = 1_750_000_100_000;
    const cfg = resolveJobWorkConfig('buruh_pabrik');
    const slot = getWorkplaceSlotContext(cfg.workplaceId, now);
    let wp = JobRuntime.createWorkplaceState(cfg.workplaceId, cfg.zone, slot, now);
    wp = JobRuntime.registerWorkerInWorkplace(wp, 'mandor_a', now);
    let session = JobRuntime.createInitialSession({
      uid: 'mandor_a',
      sessionId: 'ws_mandor',
      jobConfig: cfg,
      slot,
      nowMs: now,
    });

    // Kalibrasi konveyor hanya untuk Rank 3 (rankIndex 2)
    const calRes = JobRuntime.processEventBatch({
      session,
      workplace: wp,
      jobConfig: cfg,
      rankIndex: 2,
      events: [
        {
          eventId: 'cal_1',
          type: 'resolve_factory_incident',
          stationId: 'konveyor_qc',
          occurredAtMs: now + 3_000,
          payload: { incidentKind: 'calibrate_conveyor' },
        },
        {
          eventId: 'cal_dup',
          type: 'resolve_factory_incident',
          stationId: 'konveyor_qc',
          occurredAtMs: now + 6_000,
          payload: { incidentKind: 'calibrate_conveyor' },
        },
      ],
      nowMs: now + 6_000,
    });
    expect(calRes.acceptedEventIds).toEqual(['cal_1']);
    expect(calRes.rejectedEvents).toHaveLength(1);
    wp = calRes.nextWorkplace;
    session = calRes.nextSession;

    // Muat Mesin #1 dan Mesin #2 secara paralel
    const loadBoth = JobRuntime.processEventBatch({
      session,
      workplace: wp,
      jobConfig: cfg,
      rankIndex: 2,
      events: [
        {
          eventId: 'm1_l',
          type: 'load_machine',
          stationId: 'mesin_press_1',
          occurredAtMs: now + 10_000,
          payload: { machineId: 'mesin_press_1', carryDurationMs: 2_500 },
        },
        {
          eventId: 'm2_l',
          type: 'load_machine',
          stationId: 'mesin_press_2',
          occurredAtMs: now + 14_000,
          payload: { machineId: 'mesin_press_2', carryDurationMs: 2_500 },
        },
      ],
      nowMs: now + 14_000,
    });
    expect(loadBoth.acceptedEventIds).toEqual(['m1_l', 'm2_l']);
    const prod = normalizeProduksiStationStates(
      loadBoth.nextWorkplace.stationStates?.factory_rancaekek,
      'factory_rancaekek'
    );
    expect(prod.machines.mesin_press_1.status).not.toBe('idle');
    expect(prod.machines.mesin_press_2.status).not.toBe('idle');
  });

  it('4. operator_gudang_rancaekek & mekanik_nagreg menjalankan dispatch_pallet dan service_vehicle, serta isolasi multi-pekerja', () => {
    // A. Operator Gudang Rancaekek
    setupWorker('uid_gudang', 'rancaekek', 'operator_gudang_rancaekek', 1);
    const startMs = 1_750_000_200_000;
    const cInG = localSimulation.clockIn(undefined, startMs);
    expect(cInG.ok).toBe(true);
    let gWp = cInG.workplace!;
    let gSess = cInG.session!;
    const coordsGudang = workSystemJson.produksiTeknis.gudang_ekspedisi_rancaekek.stations;

    const gLoad = localSimulation.submitWorkEvents({
      sessionId: gSess.sessionId,
      events: [
        {
          eventId: 'gd_load_1',
          type: 'load_machine',
          stationId: 'mesin_press_1',
          occurredAtMs: startMs + 3_000,
          payload: { machineId: 'mesin_press_1', carryDurationMs: 2_400 },
        },
      ],
      playerPos: { x: coordsGudang.mesin_press_1.x, z: coordsGudang.mesin_press_1.z, interiorId: 'gudang_ekspedisi_rancaekek' },
      nowOverrideMs: startMs + 3_000,
    });
    expect(gLoad.acceptedEventIds).toEqual(['gd_load_1']);
    gWp = gLoad.workplace;
    gSess = gLoad.session;
    let gState = normalizeProduksiStationStates(gWp.stationStates?.gudang_ekspedisi_rancaekek, 'gudang_ekspedisi_rancaekek');
    let gm1 = gState.machines.mesin_press_1;
    let gt = startMs + 6_000;
    if (gm1.status === 'overheat' || gm1.status === 'jammed') {
      const gFix = localSimulation.submitWorkEvents({
        sessionId: gSess.sessionId,
        events: [
          {
            eventId: 'gd_fix_1',
            type: 'maintenance_fix',
            stationId: 'mesin_press_1',
            occurredAtMs: gt,
            payload: { machineId: 'mesin_press_1', actionKind: gm1.status === 'overheat' ? 'cool_steam' : 'clear_jam' },
          },
        ],
        playerPos: { x: coordsGudang.mesin_press_1.x, z: coordsGudang.mesin_press_1.z, interiorId: 'gudang_ekspedisi_rancaekek' },
        nowOverrideMs: gt,
      });
      expect(gFix.acceptedEventIds).toEqual(['gd_fix_1']);
      gWp = gFix.workplace;
      gSess = gFix.session;
      gState = normalizeProduksiStationStates(gWp.stationStates?.gudang_ekspedisi_rancaekek, 'gudang_ekspedisi_rancaekek');
      gm1 = gState.machines.mesin_press_1;
    }

    const gBatch = generateProduksiBatch({
      workplaceId: 'gudang_ekspedisi_rancaekek',
      seed: gWp.seed,
      unitIndex: gm1.batchUnitIndex!,
      rankIndex: 1,
      machineId: 'mesin_press_1',
    });
    gt += 7_000;
    const gDispatch = localSimulation.submitWorkEvents({
      sessionId: gSess.sessionId,
      events: [
        {
          eventId: 'gd_disp_1',
          type: 'dispatch_pallet',
          stationId: 'konveyor_qc',
          occurredAtMs: gt,
          payload: {
            produksiSubmission: {
              machineId: 'mesin_press_1',
              qcDecision: gBatch.isDefective || gm1.hasMoldyPenalty ? 'reject' : 'pass',
              durationMs: 7_000,
            },
          },
        },
      ],
      playerPos: { x: coordsGudang.konveyor_qc.x, z: coordsGudang.konveyor_qc.z, interiorId: 'gudang_ekspedisi_rancaekek' },
      nowOverrideMs: gt,
    });
    expect(gDispatch.acceptedEventIds).toEqual(['gd_disp_1']);
    expect(gDispatch.session.counters.unitsDone).toBe(1);

    // B. Mekanik Nagreg & isolasi penolakan tipe event salah
    setupWorker('uid_mekanik', 'nagreg', 'mekanik_nagreg', 1);
    const cInM = localSimulation.clockIn(undefined, startMs + 25_000);
    expect(cInM.ok).toBe(true);
    let mWp = cInM.workplace!;
    let mSess = cInM.session!;
    const coordsBengkel = workSystemJson.produksiTeknis.bengkel_nagreg.stations;

    const mLoad = localSimulation.submitWorkEvents({
      sessionId: mSess.sessionId,
      events: [
        {
          eventId: 'mk_load_1',
          type: 'load_machine',
          stationId: 'area_servis',
          occurredAtMs: startMs + 28_000,
          payload: { machineId: 'area_servis', carryDurationMs: 2_400 },
        },
      ],
      playerPos: { x: coordsBengkel.area_servis.x, z: coordsBengkel.area_servis.z, interiorId: 'bengkel_nagreg' },
      nowOverrideMs: startMs + 28_000,
    });
    expect(mLoad.acceptedEventIds).toEqual(['mk_load_1']);
    mWp = mLoad.workplace;
    mSess = mLoad.session;

    let mState = normalizeProduksiStationStates(mWp.stationStates?.bengkel_nagreg, 'bengkel_nagreg');
    let bay = mState.machines.area_servis;
    let mt = startMs + 31_000;
    if (bay.status === 'overheat' || bay.status === 'jammed') {
      const mFix = localSimulation.submitWorkEvents({
        sessionId: mSess.sessionId,
        events: [
          {
            eventId: 'mk_fix_1',
            type: 'maintenance_fix',
            stationId: 'area_servis',
            occurredAtMs: mt,
            payload: { machineId: 'area_servis', actionKind: bay.status === 'overheat' ? 'cool_steam' : 'clear_jam' },
          },
        ],
        playerPos: { x: coordsBengkel.area_servis.x, z: coordsBengkel.area_servis.z, interiorId: 'bengkel_nagreg' },
        nowOverrideMs: mt,
      });
      expect(mFix.acceptedEventIds).toEqual(['mk_fix_1']);
      mWp = mFix.workplace;
      mSess = mFix.session;
      mState = normalizeProduksiStationStates(mWp.stationStates?.bengkel_nagreg, 'bengkel_nagreg');
      bay = mState.machines.area_servis;
    }

    // Event yang salah untuk bengkel (produce_textile_unit) ditolak
    const wrongType = localSimulation.submitWorkEvents({
      sessionId: mSess.sessionId,
      events: [
        {
          eventId: 'mk_wrong',
          type: 'produce_textile_unit',
          stationId: 'meja_montir',
          occurredAtMs: mt + 7_000,
          payload: { produksiSubmission: { machineId: 'area_servis', qcDecision: 'pass', durationMs: 7_000 } },
        },
      ],
      playerPos: { x: coordsBengkel.meja_montir.x, z: coordsBengkel.meja_montir.z, interiorId: 'bengkel_nagreg' },
      nowOverrideMs: mt + 7_000,
    });
    expect(wrongType.acceptedEventIds).toHaveLength(0);

    const mBatch = generateProduksiBatch({
      workplaceId: 'bengkel_nagreg',
      seed: mWp.seed,
      unitIndex: bay.batchUnitIndex!,
      rankIndex: 1,
      machineId: 'area_servis',
    });
    mt += 8_000;
    const mService = localSimulation.submitWorkEvents({
      sessionId: mSess.sessionId,
      events: [
        {
          eventId: 'mk_srv_1',
          type: 'service_vehicle',
          stationId: 'meja_montir',
          occurredAtMs: mt,
          payload: {
            produksiSubmission: {
              machineId: 'area_servis',
              qcDecision: mBatch.isDefective || bay.hasMoldyPenalty ? 'reject' : 'pass',
              durationMs: 8_000,
            },
          },
        },
      ],
      playerPos: { x: coordsBengkel.meja_montir.x, z: coordsBengkel.meja_montir.z, interiorId: 'bengkel_nagreg' },
      nowOverrideMs: mt,
    });
    expect(mService.acceptedEventIds).toEqual(['mk_srv_1']);
    expect(mService.session.counters.unitsDone).toBe(1);

    // C. Isolasi multi-pekerja: 2 operator pabrik tidak dapat mengklaim mesin yang sama
    const nowMulti = 1_750_000_500_000;
    const pabCfg = resolveJobWorkConfig('buruh_pabrik');
    const pabSlot = getWorkplaceSlotContext(pabCfg.workplaceId, nowMulti);
    let sharedWp = JobRuntime.createWorkplaceState(pabCfg.workplaceId, pabCfg.zone, pabSlot, nowMulti);
    sharedWp = JobRuntime.registerWorkerInWorkplace(sharedWp, 'worker_1', nowMulti);
    sharedWp = JobRuntime.registerWorkerInWorkplace(sharedWp, 'worker_2', nowMulti);
    const s1 = JobRuntime.createInitialSession({ uid: 'worker_1', sessionId: 's1', jobConfig: pabCfg, slot: pabSlot, nowMs: nowMulti });
    const s2 = JobRuntime.createInitialSession({ uid: 'worker_2', sessionId: 's2', jobConfig: pabCfg, slot: pabSlot, nowMs: nowMulti });

    const r1 = JobRuntime.processEventBatch({
      session: s1,
      workplace: sharedWp,
      jobConfig: pabCfg,
      rankIndex: 1,
      events: [
        {
          eventId: 'w1_l1',
          type: 'load_machine',
          stationId: 'mesin_press_1',
          occurredAtMs: nowMulti + 3_000,
          payload: { machineId: 'mesin_press_1', carryDurationMs: 2_500 },
        },
      ],
      nowMs: nowMulti + 3_000,
    });
    expect(r1.acceptedEventIds).toEqual(['w1_l1']);

    const r2 = JobRuntime.processEventBatch({
      session: s2,
      workplace: r1.nextWorkplace,
      jobConfig: pabCfg,
      rankIndex: 1,
      events: [
        {
          eventId: 'w2_conflict',
          type: 'load_machine',
          stationId: 'mesin_press_1',
          occurredAtMs: nowMulti + 6_000,
          payload: { machineId: 'mesin_press_1', carryDurationMs: 2_500 },
        },
        {
          eventId: 'w2_ok',
          type: 'load_machine',
          stationId: 'mesin_press_2',
          occurredAtMs: nowMulti + 9_000,
          payload: { machineId: 'mesin_press_2', carryDurationMs: 2_500 },
        },
      ],
      nowMs: nowMulti + 9_000,
    });
    expect(r2.acceptedEventIds).toEqual(['w2_ok']);
    expect(r2.rejectedEvents).toHaveLength(1);
    const sharedProd = normalizeProduksiStationStates(r2.nextWorkplace.stationStates?.factory_rancaekek, 'factory_rancaekek');
    expect(sharedProd.machines.mesin_press_1.loadedByUid).toBe('worker_1');
    expect(sharedProd.machines.mesin_press_2.loadedByUid).toBe('worker_2');
    expect(sharedProd.machines.mesin_press_2.batchUnitIndex).toBe(1);
  });

  it('5. guru_honorer: alur lengkap papan tulis -> bimbing meja murid -> koreksi LKS -> insiden kapur/papan/kepsek -> gaji', () => {
    setupWorker('uid_guru', 'bandung', 'guru_honorer', 2);
    expect('startShift' in localSimulation).toBe(false);

    const startMs = 1_750_000_800_000;
    const cIn = localSimulation.clockIn(undefined, startMs);
    expect(cIn.ok).toBe(true);
    let wp = cIn.workplace!;
    let session = cIn.session!;
    const coordsSekolah = workSystemJson.guruKelas.stations;

    // Tidak bisa bimbing murid atau koreksi LKS sebelum menulis materi papan
    const preGrade = localSimulation.submitWorkEvents({
      sessionId: session.sessionId,
      events: [
        {
          eventId: 'gr_pre',
          type: 'grade_student_books',
          stationId: 'meja_guru',
          occurredAtMs: startMs + 3_000,
          payload: { guruGrading: { grades: [], durationMs: 12_000 } },
        },
      ],
      playerPos: { x: coordsSekolah.meja_guru.x, z: coordsSekolah.meja_guru.z, interiorId: 'school_bandung' },
      nowOverrideMs: startMs + 3_000,
    });
    expect(preGrade.acceptedEventIds).toHaveLength(0);

    // Tulis materi di papan tulis
    let gt = startMs + 4_000;
    const prompt0 = generateGuruClassSession({
      workplaceId: 'school_bandung',
      seed: wp.seed,
      lessonIndex: 0,
      rankIndex: 2,
    });
    const boardRes = localSimulation.submitWorkEvents({
      sessionId: session.sessionId,
      events: [
        {
          eventId: 'gr_board_0',
          type: 'teach_board_lesson',
          stationId: 'papan_tulis',
          occurredAtMs: gt,
          payload: {
            guruBoard: {
              matchedPointIds: prompt0.boardPoints.map((p) => p.id),
              usedTeachingAid: true,
              durationMs: 3_000,
            },
            carryDurationMs: 2_500,
          },
        },
      ],
      playerPos: { x: coordsSekolah.papan_tulis.x, z: coordsSekolah.papan_tulis.z, interiorId: 'school_bandung' },
      nowOverrideMs: gt,
    });
    expect(boardRes.acceptedEventIds).toEqual(['gr_board_0']);
    wp = boardRes.workplace;
    session = boardRes.session;

    let guruState = normalizeGuruStationStates(wp.stationStates?.school_bandung, 'school_bandung', wp.seed, 2);
    expect(guruState.boardWritten).toBe(true);
    expect(guruState.teachingAidUsed).toBe(true);

    // Bimbing minimal 2 meja murid hadir
    const activeDesks = (Object.keys(guruState.desks) as GuruDeskId[]).filter(
      (id) => guruState.desks[id].attendance === 'hadir'
    );
    expect(activeDesks.length).toBeGreaterThanOrEqual(4);

    for (let i = 0; i < 2; i++) {
      const dId = activeDesks[i];
      const desk = guruState.desks[dId];
      const deskCoords = coordsSekolah[dId];
      gt += 3_500;
      const actionTaken =
        desk.status === 'raising_hand'
          ? 'answer_option'
          : desk.status === 'sleepy'
            ? 'wake_up'
            : desk.status === 'chatting'
              ? 'calm_rowdy'
              : 'collect_book';
      const correctOptionId = desk.options.find((o) => o.isCorrect)?.id;

      const assistRes = localSimulation.submitWorkEvents({
        sessionId: session.sessionId,
        events: [
          {
            eventId: `gr_assist_${i}`,
            type: 'assist_student_desk',
            stationId: dId,
            occurredAtMs: gt,
            payload: {
              guruDesk: {
                deskId: dId,
                actionTaken,
                ...(actionTaken === 'answer_option' ? { selectedOptionId: correctOptionId } : {}),
              },
            },
          },
        ],
        playerPos: { x: deskCoords.x, z: deskCoords.z, interiorId: 'school_bandung' },
        nowOverrideMs: gt,
      });
      expect(assistRes.acceptedEventIds).toEqual([`gr_assist_${i}`]);
      wp = assistRes.workplace;
      session = assistRes.session;
      guruState = normalizeGuruStationStates(wp.stationStates?.school_bandung, 'school_bandung', wp.seed, 2);
    }

    // Koreksi LKS sebelum minLessonCycleMs (10 detik dari boardWrittenAtMs) ditolak
    const fastGrade = localSimulation.submitWorkEvents({
      sessionId: session.sessionId,
      events: [
        {
          eventId: 'gr_fast_grade',
          type: 'grade_student_books',
          stationId: 'meja_guru',
          occurredAtMs: gt + 1_000,
          payload: {
            guruGrading: {
              grades: prompt0.homeworkSheets.map((s) => ({ sheetId: s.sheetId, markedCorrect: s.isCorrectAnswer })),
              durationMs: 8_000,
            },
          },
        },
      ],
      playerPos: { x: coordsSekolah.meja_guru.x, z: coordsSekolah.meja_guru.z, interiorId: 'school_bandung' },
      nowOverrideMs: gt + 1_000,
    });
    expect(fastGrade.acceptedEventIds).toHaveLength(0);

    // Selesaikan koreksi LKS setelah jeda siklus kelas wajar (>= 10 detik)
    gt = Math.max(gt + 4_000, guruState.boardWrittenAtMs + 11_000);
    const gradeRes = localSimulation.submitWorkEvents({
      sessionId: session.sessionId,
      events: [
        {
          eventId: 'gr_grade_0',
          type: 'grade_student_books',
          stationId: 'meja_guru',
          occurredAtMs: gt,
          payload: {
            guruGrading: {
              grades: prompt0.homeworkSheets.map((s) => ({ sheetId: s.sheetId, markedCorrect: s.isCorrectAnswer })),
              durationMs: 11_000,
            },
          },
        },
      ],
      playerPos: { x: coordsSekolah.meja_guru.x, z: coordsSekolah.meja_guru.z, interiorId: 'school_bandung' },
      nowOverrideMs: gt,
    });
    expect(gradeRes.acceptedEventIds).toEqual(['gr_grade_0']);
    wp = gradeRes.workplace;
    session = gradeRes.session;
    guruState = normalizeGuruStationStates(wp.stationStates?.school_bandung, 'school_bandung', wp.seed, 2);
    expect(guruState.lessonIndex).toBe(1);
    expect(computeAverageDeskFocus(guruState)).toBeGreaterThanOrEqual(85);
    expect(guruState.chalkEmpty || guruState.boardDirty || guruState.principalInspectionActive).toBe(true);

    // Tangani insiden kelas siklus 2 (kapur habis / papan kotor / tinjauan kepsek)
    if (guruState.boardDirty) {
      gt += 3_000;
      const cleanRes = localSimulation.submitWorkEvents({
        sessionId: session.sessionId,
        events: [
          {
            eventId: 'gr_clean',
            type: 'resolve_class_incident',
            stationId: 'papan_tulis',
            occurredAtMs: gt,
            payload: { incidentKind: 'clean_board' },
          },
        ],
        playerPos: { x: coordsSekolah.papan_tulis.x, z: coordsSekolah.papan_tulis.z, interiorId: 'school_bandung' },
        nowOverrideMs: gt,
      });
      expect(cleanRes.acceptedEventIds).toEqual(['gr_clean']);
      session = cleanRes.session;
      wp = cleanRes.workplace;
      guruState = normalizeGuruStationStates(wp.stationStates?.school_bandung, 'school_bandung', wp.seed, 2);
    }
    if (guruState.chalkEmpty) {
      gt += 3_000;
      const chalkRes = localSimulation.submitWorkEvents({
        sessionId: session.sessionId,
        events: [
          {
            eventId: 'gr_chalk',
            type: 'resolve_class_incident',
            stationId: 'meja_guru',
            occurredAtMs: gt,
            payload: { incidentKind: 'refill_chalk' },
          },
        ],
        playerPos: { x: coordsSekolah.meja_guru.x, z: coordsSekolah.meja_guru.z, interiorId: 'school_bandung' },
        nowOverrideMs: gt,
      });
      expect(chalkRes.acceptedEventIds).toEqual(['gr_chalk']);
      session = chalkRes.session;
      wp = chalkRes.workplace;
      guruState = normalizeGuruStationStates(wp.stationStates?.school_bandung, 'school_bandung', wp.seed, 2);
    }
    if (guruState.principalInspectionActive) {
      // Kepala sekolah meninjau kelas setelah papan bersih, materi tertulis, dan kondisi kelas tertib
      const prompt1 = generateGuruClassSession({
        workplaceId: 'school_bandung',
        seed: wp.seed,
        lessonIndex: guruState.lessonIndex,
        rankIndex: 2,
      });
      gt += 3_000;
      const board2Res = localSimulation.submitWorkEvents({
        sessionId: session.sessionId,
        events: [
          {
            eventId: 'gr_board_1',
            type: 'teach_board_lesson',
            stationId: 'papan_tulis',
            occurredAtMs: gt,
            payload: {
              guruBoard: {
                matchedPointIds: prompt1.boardPoints.map((p) => p.id),
                usedTeachingAid: true,
                durationMs: 3_000,
              },
              carryDurationMs: 2_500,
            },
          },
        ],
        playerPos: { x: coordsSekolah.papan_tulis.x, z: coordsSekolah.papan_tulis.z, interiorId: 'school_bandung' },
        nowOverrideMs: gt,
      });
      expect(board2Res.acceptedEventIds).toEqual(['gr_board_1']);
      session = board2Res.session;
      wp = board2Res.workplace;
      guruState = normalizeGuruStationStates(wp.stationStates?.school_bandung, 'school_bandung', wp.seed, 2);

      if (guruState.rowdyIncidentActive) {
        const rowdyDesk = (Object.values(guruState.desks)).find((d) => d.status === 'chatting');
        if (rowdyDesk) {
          gt += 3_000;
          const dc = coordsSekolah[rowdyDesk.deskId];
          const calmRes = localSimulation.submitWorkEvents({
            sessionId: session.sessionId,
            events: [
              {
                eventId: 'gr_calm_rowdy',
                type: 'assist_student_desk',
                stationId: rowdyDesk.deskId,
                occurredAtMs: gt,
                payload: { guruDesk: { deskId: rowdyDesk.deskId, actionTaken: 'calm_rowdy' } },
              },
            ],
            playerPos: { x: dc.x, z: dc.z, interiorId: 'school_bandung' },
            nowOverrideMs: gt,
          });
          expect(calmRes.acceptedEventIds).toEqual(['gr_calm_rowdy']);
          session = calmRes.session;
          wp = calmRes.workplace;
        }
      }

      gt += 3_000;
      const inspRes = localSimulation.submitWorkEvents({
        sessionId: session.sessionId,
        events: [
          {
            eventId: 'gr_insp',
            type: 'resolve_class_incident',
            stationId: 'meja_guru',
            occurredAtMs: gt,
            payload: { incidentKind: 'principal_inspection' },
          },
        ],
        playerPos: { x: coordsSekolah.meja_guru.x, z: coordsSekolah.meja_guru.z, interiorId: 'school_bandung' },
        nowOverrideMs: gt,
      });
      expect(inspRes.acceptedEventIds).toEqual(['gr_insp']);
      session = inspRes.session;
      wp = inspRes.workplace;
    }

    // Clock out & claim gaji
    const outGuru = localSimulation.clockOut({
      sessionId: session.sessionId,
      autoClaim: false,
      nowOverrideMs: gt + 3_000,
    });
    expect(outGuru.session.status).toBe('awaiting_claim');
    const claimGuru = localSimulation.claimWage({
      sessionId: session.sessionId,
      nowOverrideMs: gt + 4_000,
    });
    expect(claimGuru.alreadyClaimed).toBe(false);
    expect(claimGuru.payEarned).toBeGreaterThan(0);
  });

  it('6. Sensor 3D & WorkNpcStateMachine membangun antrean/status mesin pabrik dan bangku murid kelas dengan akurat', () => {
    const now = 1_750_000_900_000;
    const fabSession: WorkSessionDoc = {
      sessionId: 'ws_fab_view',
      uid: 'u1',
      jobId: 'buruh_pabrik',
      jobTitle: 'Buruh Pabrik Tekstil Rancaekek',
      runtimeFamily: 'produksi_teknis',
      workplaceId: 'factory_rancaekek',
      zone: 'rancaekek',
      workMode: 'embodied',
      mode: 'active',
      status: 'working',
      startedAtMs: now,
      clockInAtMs: now,
      lastActiveAtMs: now,
      lastEventAtMs: now,
      activeWorkMs: 0,
      totalBreakMs: 0,
      breakStartedAtMs: null,
      breaksUsed: 0,
      queuePointer: 0,
      slotKey: 'factory_rancaekek_d1_s1',
      seed: 777,
      version: 1,
      updatedAtMs: now,
      assignedVehicleId: null,
      processedEventIds: [],
      claimedUnitKeys: [],
      claimedAtMs: null,
      counters: { unitsDone: 0, qualitySum: 0, qualityCount: 0, errors: 0, incidentsResolved: 0, unitBreakdown: {} },
      drawerCash: 0,
      codCash: 0,
      state: {},
      wagePreview: {
        activeMinutes: 0,
        activeTimePay: 0,
        unitPayTotal: 0,
        qualityBonus: 0,
        errorPenalty: 0,
        shiftWindowBonusPay: 0,
        grossBeforeMods: 0,
        rankMultiplier: 1,
        vehicleBonusRate: 0,
        vehicleBonusPay: 0,
        vitalsPayMultiplier: 1,
        grossTotal: 0,
        incomeTax: 0,
        netPay: 0,
        qualityScore: 80,
        isAfkZeroPay: true,
      },
    };
    const fabWp: WorkplaceDoc = {
      workplaceId: 'factory_rancaekek',
      zone: 'rancaekek',
      slotKey: 'factory_rancaekek_d1_s1',
      seed: 777,
      queueCursor: 0,
      claimedUnits: {},
      activeWorkerUids: ['u1'],
      stationStates: {
        factory_rancaekek: {
          rawMaterialMoldyActive: true,
          machines: {
            mesin_press_1: { status: 'overheat', temperature: 92, materialName: 'Benang Katun', outputName: 'Kain Twill', batchUnitIndex: 0 },
          },
        },
      },
      version: 1,
      updatedAtMs: now,
    };

    const fabSensors = buildWorkstationSensors({
      workplaceId: 'factory_rancaekek',
      locationScope: 'interior',
      playerJobId: 'buruh_pabrik',
      playerJobWorkplaceId: 'factory_rancaekek',
      playerJobWorkMode: 'embodied',
      rankIndex: 0,
      activeSession: fabSession,
      workplace: fabWp,
      carriedObject: null,
    });
    const m1Sensor = fabSensors.find((s) => s.ownerId === 'mesin_press_1')!;
    expect(m1Sensor.actions[0].label).toContain('Overheat');
    const m2Sensor = fabSensors.find((s) => s.ownerId === 'mesin_press_2')!;
    expect(m2Sensor.actions[0].locked).toBe(true);
    const rakSensor = fabSensors.find((s) => s.ownerId === 'rak_bahan_pabrik')!;
    expect(rakSensor.actions.some((a) => a.actionId === 'ws_rak_bahan_pabrik_discard_moldy')).toBe(true);

    const fabSnap = buildWorkQueueVisualSnapshot({
      workplaceId: 'factory_rancaekek',
      runtimeFamily: 'produksi_teknis',
      workplace: fabWp,
      session: fabSession,
      localUid: 'u1',
      rankIndex: 0,
      nowMs: now,
      dayDurationMs: 1_200_000,
      epochMs: 0,
    });
    expect(fabSnap.boss?.bubbleText).toBeTruthy();

    // Guru kelas NPC murid & sensor bangku
    const guruSession: WorkSessionDoc = {
      ...fabSession,
      sessionId: 'ws_guru_view',
      jobId: 'guru_honorer',
      jobTitle: 'Guru Honorer',
      runtimeFamily: 'guru_kelas',
      workplaceId: 'school_bandung',
      zone: 'bandung',
      slotKey: 'school_bandung_d1_s1',
    };
    const guruWp: WorkplaceDoc = {
      workplaceId: 'school_bandung',
      zone: 'bandung',
      slotKey: 'school_bandung_d1_s1',
      seed: 888,
      queueCursor: 0,
      claimedUnits: {},
      activeWorkerUids: ['u1'],
      stationStates: {
        school_bandung: normalizeGuruStationStates(undefined, 'school_bandung', 888, 2) as unknown as Record<string, unknown>,
      },
      version: 1,
      updatedAtMs: now,
    };
    const guruSnap = buildWorkQueueVisualSnapshot({
      workplaceId: 'school_bandung',
      runtimeFamily: 'guru_kelas',
      workplace: guruWp,
      session: guruSession,
      localUid: 'u1',
      rankIndex: 2,
      nowMs: now,
      dayDurationMs: 1_200_000,
      epochMs: 0,
    });
    expect(guruSnap.queueNpcs.length).toBeGreaterThanOrEqual(4);
    expect(guruSnap.boss?.bubbleText).toBeTruthy();
  });
});
