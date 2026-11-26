import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import balanceJson from '../../../../../functions/src/config/balance.json';
import jobsJson from '../../../../../functions/src/config/jobs.json';
import workSystemJson from '../../../../../functions/src/config/workSystem.json';
import {
  normalizePolisiSpktCase,
  normalizePolisiStationStates,
  normalizePolisiTkpTask,
  normalizePolisiTrafficTask,
} from '../../../../../functions/src/helpers/polisiPatroliRuntime';
import {
  normalizeGedungSateArchive,
  normalizePropertiClientBrief,
  normalizePropertiTour,
} from '../../../../../functions/src/helpers/administrasiPropertiRuntime';
import {
  JobRuntime,
  resolveJobWorkConfig,
} from '../../../../../functions/src/helpers/workRuntime';
import { localSimulation } from '../../../firebase/localSimulation';
import { buildWorkQueueVisualSnapshot } from '../workNpcStateMachine';
import { buildWorkstationSensors, getWorkstationsForWorkplace } from '../workstationRegistry';

function getSimState() {
  let snap!: Parameters<Parameters<typeof localSimulation.subscribe>[0]>[0];
  const unsub = localSimulation.subscribe((s) => {
    snap = s;
  });
  unsub();
  return snap;
}

function getActiveWorkSession() {
  const st = getSimState();
  const uid = st.character?.uid ?? '';
  return st.workSessions?.[uid] ?? null;
}

function asSettledClaim(res: ReturnType<typeof localSimulation.clockOut>) {
  if (!('payEarned' in res)) {
    throw new Error('Expected settled clockOut payload with payEarned');
  }
  return res;
}

function seedWorker(uid: string, rankSkills = 18) {
  localSimulation.reset();
  localSimulation.activateNewCharacter(uid, {
    name: `Tester ${uid}`,
    gender: 'laki-laki',
    skinColor: '#e0ac69',
    hairColor: '#1e1b18',
    shirtColor: '#2563eb',
    pantsColor: '#1e293b',
  });
  const snapshot = getSimState();
  if (snapshot.character) {
    snapshot.character.currentZone = 'cicalengka';
    snapshot.character.money = 5_000_000;
    snapshot.character.skills = {
      komunikasi: rankSkills,
      fisik: rankSkills,
      hitung: rankSkills,
      teknis: rankSkills,
    };
    snapshot.character.reputation = 92;
  }
  return snapshot;
}

describe('Step 8B — Polisi Patroli, Agen Properti & Staf Gedung Sate Embodied', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-05T09:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('memverifikasi konfigurasi jobs.json embodied, stasiun kerja, sensor, dan NPC atasan', () => {
    for (const jobId of ['polisi', 'agen_properti', 'staf_gedung_sate'] as const) {
      const def = jobsJson.jobs.find((j) => j.id === jobId);
      expect(def?.workMode).toBe('embodied');
    }

    expect(getWorkstationsForWorkplace('polsek', 'interior').map((s) => s.id)).toEqual([
      'clock_board',
      'lemari_berkas',
      'meja_penyidik',
      'sel_tahanan',
    ]);
    expect(getWorkstationsForWorkplace('kantor_agen', 'interior').map((s) => s.id)).toEqual([
      'clock_board',
      'rak_arsip_1',
      'meja_konsultasi',
    ]);
    expect(getWorkstationsForWorkplace('gedung_sate', 'interior').map((s) => s.id)).toEqual([
      'clock_board',
      'rak_arsip_1',
      'meja_konsultasi',
    ]);

    const t0 = Date.now();
    const polSnap = buildWorkQueueVisualSnapshot({
      workplaceId: 'polsek',
      runtimeFamily: 'polisi_patroli',
      localUid: 'u_check',
      nowMs: t0,
    });
    expect(polSnap.boss?.name).toContain('Aiptu Wawan');

    const agenSnap = buildWorkQueueVisualSnapshot({
      workplaceId: 'kantor_agen',
      runtimeFamily: 'administrasi_properti',
      localUid: 'u_check',
      nowMs: t0,
    });
    expect(agenSnap.boss?.name).toContain('Bu Siska');

    const gsSnap = buildWorkQueueVisualSnapshot({
      workplaceId: 'gedung_sate',
      runtimeFamily: 'administrasi_properti',
      localUid: 'u_check',
      nowMs: t0,
    });
    expect(gsSnap.boss?.name).toContain('Pak Irwan');
  });

  it('menjalankan alur kerja lengkap Polisi Patroli (perlengkapan, SPKT, sel tahanan, razia radar, TKP, dan klaim gaji)', () => {
    seedWorker('polisi_patrol_1');
    localSimulation.applyJob('polisi');

    const polCfg = workSystemJson.polisiPatroli;
    const t0 = Date.now();
    const clock = localSimulation.clockIn();
    const sessionId = clock.session!.sessionId;

    // 1. Belum ambil perlengkapan -> SPKT harus ditolak
    const noGearRes = localSimulation.submitWorkEvents({
      sessionId,
      events: [
        {
          eventId: 'pol_nogear_1',
          type: 'process_polsek_service',
          stationId: 'meja_penyidik',
          occurredAtMs: t0 + 2_000,
          coords: { x: polCfg.stations.meja_penyidik.x, z: polCfg.stations.meja_penyidik.z, interiorId: 'polsek' },
          payload: { polisiSpkt: { optionId: 'verify_skck', durationMs: 2_000 } },
        },
      ],
      playerPos: { x: polCfg.stations.meja_penyidik.x, z: polCfg.stations.meja_penyidik.z, interiorId: 'polsek' },
      nowOverrideMs: t0 + 2_000,
    });
    expect(noGearRes.acceptedEventIds).toHaveLength(0);
    expect(noGearRes.rejectedEvents[0].reason).toContain('Lemari Berkas');

    // 2. Ambil perlengkapan patroli di lemari_berkas
    const equipRes = localSimulation.submitWorkEvents({
      sessionId,
      events: [
        {
          eventId: 'pol_equip_1',
          type: 'equip_patrol_gear',
          stationId: 'lemari_berkas',
          occurredAtMs: t0 + 5_000,
          coords: { x: polCfg.stations.lemari_berkas.x, z: polCfg.stations.lemari_berkas.z, interiorId: 'polsek' },
          payload: { carryDurationMs: 800 },
        },
      ],
      playerPos: { x: polCfg.stations.lemari_berkas.x, z: polCfg.stations.lemari_berkas.z, interiorId: 'polsek' },
      nowOverrideMs: t0 + 5_000,
    });
    expect(equipRes.acceptedEventIds).toEqual(['pol_equip_1']);
    expect(equipRes.session.state?.gearEquipped).toBe(true);

    // Sensor eksterior aktif untuk razia radar & TKP
    const extSensors = buildWorkstationSensors({
      workplaceId: 'polsek',
      locationScope: 'exterior',
      playerJobId: 'polisi',
      playerJobWorkplaceId: 'polsek',
      playerJobWorkMode: 'embodied',
      activeSession: equipRes.session,
      carriedObject: null,
      workplace: equipRes.workplace,
      rankIndex: 0,
    });
    expect(extSensors.some((s) => s.id.startsWith('workstation:polsek:patrol_spot_'))).toBe(true);
    expect(extSensors.some((s) => s.id.startsWith('workstation:polsek:tkp_'))).toBe(true);

    // 3. Proses SPKT dengan opsi benar -> memicu cellInspectionNeeded
    const spkt1 = normalizePolisiSpktCase(equipRes.session.state?.spktCase)!;
    const correctSpktOpt = spkt1.options.find((o) => o.isCorrect)!;
    const spktRes = localSimulation.submitWorkEvents({
      sessionId,
      events: [
        {
          eventId: 'pol_spkt_1',
          type: 'process_polsek_service',
          unitKey: spkt1.unitKey,
          stationId: 'meja_penyidik',
          occurredAtMs: t0 + 9_000,
          coords: { x: polCfg.stations.meja_penyidik.x, z: polCfg.stations.meja_penyidik.z, interiorId: 'polsek' },
          payload: { polisiSpkt: { optionId: correctSpktOpt.id, durationMs: 2_000 } },
        },
      ],
      playerPos: { x: polCfg.stations.meja_penyidik.x, z: polCfg.stations.meja_penyidik.z, interiorId: 'polsek' },
      nowOverrideMs: t0 + 9_000,
    });
    expect(spktRes.acceptedEventIds).toEqual(['pol_spkt_1']);
    expect(normalizePolisiStationStates(spktRes.workplace.stationStates?.polsek).cellInspectionNeeded).toBe(true);

    // 4. Periksa ruang sel tahanan
    const cellRes = localSimulation.submitWorkEvents({
      sessionId,
      events: [
        {
          eventId: 'pol_cell_1',
          type: 'check_cell_zone',
          stationId: 'sel_tahanan',
          occurredAtMs: t0 + 13_000,
          coords: { x: polCfg.stations.sel_tahanan.x, z: polCfg.stations.sel_tahanan.z, interiorId: 'polsek' },
        },
      ],
      playerPos: { x: polCfg.stations.sel_tahanan.x, z: polCfg.stations.sel_tahanan.z, interiorId: 'polsek' },
      nowOverrideMs: t0 + 13_000,
    });
    expect(cellRes.acceptedEventIds).toEqual(['pol_cell_1']);
    expect(normalizePolisiStationStates(cellRes.workplace.stationStates?.polsek).cellInspectionNeeded).toBe(false);

    // 5. Patroli lalu lintas: tolak jika jarak terlalu jauh (anti-teleport)
    const tr1 = normalizePolisiTrafficTask(cellRes.session.state?.trafficTask)!;
    const farRes = localSimulation.submitWorkEvents({
      sessionId,
      events: [
        {
          eventId: 'pol_traffic_far',
          type: 'resolve_traffic_stop',
          unitKey: tr1.unitKey,
          stationId: `patrol_spot_${tr1.spotId}`,
          occurredAtMs: t0 + 18_000,
          coords: { x: tr1.x + 120, z: tr1.z + 120, interiorId: null },
          payload: { polisiTraffic: { decision: 'tilang_resmi', radarMeasured: true } },
        },
      ],
      playerPos: { x: tr1.x + 120, z: tr1.z + 120, interiorId: null },
      nowOverrideMs: t0 + 18_000,
    });
    expect(farRes.acceptedEventIds).toHaveLength(0);

    // Keputusan sesuai profil kendaraan saat sudah di titik patroli
    const hasViolation = tr1.measuredSpeedKmh > tr1.speedLimitKmh || !tr1.stnkValid || !tr1.simValid;
    const lawfulDecision = tr1.hasBribe
      ? 'tolak_suap_tilang'
      : hasViolation
        ? 'tilang_resmi'
        : 'bebaskan';

    const trRes = localSimulation.submitWorkEvents({
      sessionId,
      events: [
        {
          eventId: 'pol_traffic_ok',
          type: 'resolve_traffic_stop',
          unitKey: tr1.unitKey,
          stationId: `patrol_spot_${tr1.spotId}`,
          occurredAtMs: t0 + 21_000,
          coords: { x: tr1.x, z: tr1.z, interiorId: null },
          payload: { polisiTraffic: { decision: lawfulDecision, radarMeasured: true } },
        },
      ],
      playerPos: { x: tr1.x, z: tr1.z, interiorId: null },
      nowOverrideMs: t0 + 21_000,
    });
    expect(trRes.acceptedEventIds).toEqual(['pol_traffic_ok']);

    // 6. Penanganan TKP di jalan
    const tkp1 = normalizePolisiTkpTask(trRes.session.state?.tkpTask)!;
    const tkpRes = localSimulation.submitWorkEvents({
      sessionId,
      events: [
        {
          eventId: 'pol_tkp_ok',
          type: 'resolve_field_incident',
          unitKey: tkp1.unitKey,
          stationId: `tkp_${tkp1.tkpId}`,
          occurredAtMs: t0 + 26_000,
          coords: { x: tkp1.x, z: tkp1.z, interiorId: null },
          payload: { polisiTkp: { choice: tkp1.recommendedChoice } },
        },
      ],
      playerPos: { x: tkp1.x, z: tkp1.z, interiorId: null },
      nowOverrideMs: t0 + 26_000,
    });
    expect(tkpRes.acceptedEventIds).toEqual(['pol_tkp_ok']);

    // 7. Absen pulang & klaim gaji di Meja Piket Polsek
    const claim = asSettledClaim(
      localSimulation.clockOut({
        sessionId,
        autoClaim: true,
        nowOverrideMs: t0 + 35_000,
      })
    );
    expect(claim.payEarned).toBeGreaterThan(0);
    expect(claim.score).toBeGreaterThanOrEqual(85);
    expect(getSimState().character?.policeStats?.suspendedUntilMs).toBeFalsy();
  });

  it('memberikan skorsing Propam polisi & penalti reputasi saat menerima suap >= 2 kali serta bonus integritas Rank 2', () => {
    seedWorker('polisi_bribe');
    localSimulation.applyJob('polisi');
    const polCfg = workSystemJson.polisiPatroli;
    const t0 = Date.now();
    const clock = localSimulation.clockIn();
    const sessionId = clock.session!.sessionId;

    localSimulation.submitWorkEvents({
      sessionId,
      events: [
        {
          eventId: 'pb_equip',
          type: 'equip_patrol_gear',
          stationId: 'lemari_berkas',
          occurredAtMs: t0 + 3_000,
          coords: { x: polCfg.stations.lemari_berkas.x, z: polCfg.stations.lemari_berkas.z, interiorId: 'polsek' },
          payload: { carryDurationMs: 700 },
        },
      ],
      playerPos: { x: polCfg.stations.lemari_berkas.x, z: polCfg.stations.lemari_berkas.z, interiorId: 'polsek' },
      nowOverrideMs: t0 + 3_000,
    });

    // Terima suap 2 kali
    for (let i = 0; i < 2; i++) {
      const snapSession = getActiveWorkSession()!;
      const task = normalizePolisiTrafficTask(snapSession.state?.trafficTask)!;
      const evTime = t0 + 8_000 + i * 5_000;
      const r = localSimulation.submitWorkEvents({
        sessionId,
        events: [
          {
            eventId: `pb_bribe_${i}`,
            type: 'resolve_traffic_stop',
            unitKey: task.unitKey,
            stationId: `patrol_spot_${task.spotId}`,
            occurredAtMs: evTime,
            coords: { x: task.x, z: task.z, interiorId: null },
            payload: { polisiTraffic: { decision: 'terima_suap', radarMeasured: true } },
          },
        ],
        playerPos: { x: task.x, z: task.z, interiorId: null },
        nowOverrideMs: evTime,
      });
      expect(r.acceptedEventIds).toHaveLength(1);
    }

    const beforeRep = getSimState().character!.reputation ?? 92;
    const settled = asSettledClaim(
      localSimulation.clockOut({
        sessionId,
        autoClaim: true,
        nowOverrideMs: t0 + 25_000,
      })
    );
    expect(settled.reputation).toBeLessThan(beforeRep);
    const susUntil = getSimState().character?.policeStats?.suspendedUntilMs ?? 0;
    expect(susUntil).toBeGreaterThan(t0 + 25_000);

    // Tidak bisa langsung clockIn lagi selama skorsing Propam aktif
    expect(() => localSimulation.clockIn()).toThrow(/Propam|skorsing|dinas/i);

    // Cek bonus integritas Rank 2 di computeWageBreakdown
    const cfg = resolveJobWorkConfig('polisi')!;
    const slotR2 = { slotKey: 's1', seed: 99, dayIndex: 0, slotIndex: 0, startHour: 8, endHour: 12, gameHour: 9 };
    const baseSess = JobRuntime.createInitialSession({
      uid: 'u_r2',
      sessionId: 'sess_r2',
      jobConfig: cfg,
      slot: slotR2,
      rankIndex: 2,
      nowMs: t0,
    });
    const r2NoBribe = JobRuntime.computeWageBreakdown({
      session: {
        ...baseSess,
        activeWorkMs: 60_000,
        counters: { unitsDone: 3, qualitySum: 288, qualityCount: 3, errors: 0, incidentsResolved: 1, unitBreakdown: {} },
        state: { ...baseSess.state, rankIndex: 2, integrityScore: 95, bribesAccepted: 0 },
      },
      jobConfig: cfg,
      nowMs: t0,
      rankIndex: 2,
      rankMultiplier: 1.5,
      vehicleBonusRate: 0,
      vitalsPayMultiplier: 1,
    });
    const r2LowInt = JobRuntime.computeWageBreakdown({
      session: {
        ...baseSess,
        activeWorkMs: 60_000,
        counters: { unitsDone: 3, qualitySum: 288, qualityCount: 3, errors: 0, incidentsResolved: 1, unitBreakdown: {} },
        state: { ...baseSess.state, rankIndex: 2, integrityScore: 70, bribesAccepted: 0 },
      },
      jobConfig: cfg,
      nowMs: t0,
      rankIndex: 2,
      rankMultiplier: 1.5,
      vehicleBonusRate: 0,
      vitalsPayMultiplier: 1,
    });
    expect(r2NoBribe.qualityBonus).toBeGreaterThan(r2LowInt.qualityBonus);
  });

  it('menjalankan alur lengkap Agen Properti (Rak Arsip -> Survei Fisik semua titik -> Taksiran Wajar & Closing AJB + penalti mark-up/sembunyikan cacat)', () => {
    seedWorker('agen_properti_1');
    // Set Rank 1 (Agen Properti) agar menguji juga checkpoint listrik + KPR saat beli
    localSimulation.applyJob('agen_properti');
    const stSnap = getSimState();
    if (stSnap.character?.currentJob) {
      stSnap.character.currentJob.rankIndex = 1;
      stSnap.character.currentJob.rankTitle = 'Agen Properti';
    }

    const propCfg = workSystemJson.administrasiProperti;
    const t0 = Date.now();
    const clock = localSimulation.clockIn();
    const sessionId = clock.session!.sessionId;

    const brief1 = normalizePropertiClientBrief(clock.session!.state?.propertiClientBrief)!;
    const matchedProp =
      propCfg.properties.find(
        (p) =>
          brief1.candidatePropertyIds.includes(p.id) &&
          p.type === brief1.desiredType &&
          (brief1.desiredListingKind === 'sale' ? p.baseValue : p.baseRent) <= brief1.budgetMaxRp
      ) || propCfg.properties.find((p) => p.id === brief1.candidatePropertyIds[0])!;

    // 1. Ambil map unit di Rak Arsip Kantor Agen
    const pickRes = localSimulation.submitWorkEvents({
      sessionId,
      events: [
        {
          eventId: 'prop_pick_1',
          type: 'brief_client_and_pick_file',
          stationId: 'rak_arsip_1',
          occurredAtMs: t0 + 3_000,
          coords: { x: propCfg.stations.kantor_agen.rak_arsip_1.x, z: propCfg.stations.kantor_agen.rak_arsip_1.z, interiorId: 'kantor_agen' },
          payload: { propertiPick: { pickedPropertyId: matchedProp.id, durationMs: 1_500 } },
        },
      ],
      playerPos: { x: propCfg.stations.kantor_agen.rak_arsip_1.x, z: propCfg.stations.kantor_agen.rak_arsip_1.z, interiorId: 'kantor_agen' },
      nowOverrideMs: t0 + 3_000,
    });
    expect(pickRes.acceptedEventIds).toEqual(['prop_pick_1']);
    const tour1 = normalizePropertiTour(pickRes.session.state?.propertiTour)!;
    expect(tour1.readyToClose).toBe(false);

    // Pastikan sensor survei eksterior muncul di pintu unit
    const extSensors = buildWorkstationSensors({
      workplaceId: 'kantor_agen',
      locationScope: 'exterior',
      playerJobId: 'agen_properti',
      playerJobWorkplaceId: 'kantor_agen',
      playerJobWorkMode: 'embodied',
      activeSession: pickRes.session,
      carriedObject: null,
      workplace: pickRes.workplace,
      rankIndex: 1,
    });
    expect(extSensors.some((s) => s.id === `workstation:kantor_agen:tour_${tour1.pickedPropertyId}`)).toBe(true);

    // 2. Tolak closing prematur sebelum survei fisik di lokasi
    const prematureClose = localSimulation.submitWorkEvents({
      sessionId,
      events: [
        {
          eventId: 'prop_premature_1',
          type: 'propose_valuation_and_close',
          unitKey: tour1.unitKey,
          stationId: 'meja_konsultasi',
          occurredAtMs: t0 + 5_000,
          coords: { x: propCfg.stations.kantor_agen.meja_konsultasi.x, z: propCfg.stations.kantor_agen.meja_konsultasi.z, interiorId: 'kantor_agen' },
          payload: {
            propertiClose: {
              proposedValueRp: tour1.actualFairValueRp,
              disclosedDefect: true,
              kprPlanSelected: true,
            },
          },
        },
      ],
      playerPos: { x: propCfg.stations.kantor_agen.meja_konsultasi.x, z: propCfg.stations.kantor_agen.meja_konsultasi.z, interiorId: 'kantor_agen' },
      nowOverrideMs: t0 + 5_000,
    });
    expect(prematureClose.acceptedEventIds).toHaveLength(0);

    // 3. Tolak survei dari jarak jauh (anti-teleport)
    const farInspect = localSimulation.submitWorkEvents({
      sessionId,
      events: [
        {
          eventId: 'prop_far_insp',
          type: 'inspect_property_point',
          unitKey: tour1.unitKey,
          stationId: `tour_${tour1.pickedPropertyId}`,
          occurredAtMs: t0 + 7_000,
          coords: { x: tour1.doorX + 120, z: tour1.doorZ + 120, interiorId: null },
          payload: { propertiInspect: { checkpointId: tour1.checkpoints[0].id } },
        },
      ],
      playerPos: { x: tour1.doorX + 120, z: tour1.doorZ + 120, interiorId: null },
      nowOverrideMs: t0 + 7_000,
    });
    expect(farInspect.acceptedEventIds).toHaveLength(0);

    // 4. Periksa seluruh titik survei di pintu properti
    let curTime = t0 + 10_000;
    for (const cp of tour1.checkpoints) {
      const inspRes = localSimulation.submitWorkEvents({
        sessionId,
        events: [
          {
            eventId: `prop_insp_${cp.id}`,
            type: 'inspect_property_point',
            unitKey: tour1.unitKey,
            stationId: `tour_${tour1.pickedPropertyId}`,
            occurredAtMs: curTime,
            coords: { x: tour1.doorX, z: tour1.doorZ, interiorId: null },
            payload: { propertiInspect: { checkpointId: cp.id } },
          },
        ],
        playerPos: { x: tour1.doorX, z: tour1.doorZ, interiorId: null },
        nowOverrideMs: curTime,
      });
      expect(inspRes.acceptedEventIds).toHaveLength(1);
      curTime += 2_500;
    }
    expect(normalizePropertiTour(getActiveWorkSession()?.state?.propertiTour)?.readyToClose).toBe(true);

    // 5. Closing jujur dengan taksiran wajar di Meja Konsultasi
    const closeOk = localSimulation.submitWorkEvents({
      sessionId,
      events: [
        {
          eventId: 'prop_close_ok',
          type: 'propose_valuation_and_close',
          unitKey: tour1.unitKey,
          stationId: 'meja_konsultasi',
          occurredAtMs: curTime + 2_500,
          coords: { x: propCfg.stations.kantor_agen.meja_konsultasi.x, z: propCfg.stations.kantor_agen.meja_konsultasi.z, interiorId: 'kantor_agen' },
          payload: {
            propertiClose: {
              proposedValueRp: tour1.actualFairValueRp,
              disclosedDefect: true,
              kprPlanSelected: true,
            },
          },
        },
      ],
      playerPos: { x: propCfg.stations.kantor_agen.meja_konsultasi.x, z: propCfg.stations.kantor_agen.meja_konsultasi.z, interiorId: 'kantor_agen' },
      nowOverrideMs: curTime + 2_500,
    });
    expect(closeOk.acceptedEventIds).toEqual(['prop_close_ok']);
    expect(closeOk.session.counters.errors).toBe(0);
    expect(closeOk.session.wagePreview.qualityScore).toBeGreaterThanOrEqual(90);

    // 6. Klien kedua: mark-up > 50% memicu error kualitas
    const brief2 = normalizePropertiClientBrief(closeOk.session.state?.propertiClientBrief)!;
    const pick2 = localSimulation.submitWorkEvents({
      sessionId,
      events: [
        {
          eventId: 'prop_pick_2',
          type: 'brief_client_and_pick_file',
          stationId: 'rak_arsip_1',
          occurredAtMs: curTime + 6_000,
          coords: { x: propCfg.stations.kantor_agen.rak_arsip_1.x, z: propCfg.stations.kantor_agen.rak_arsip_1.z, interiorId: 'kantor_agen' },
          payload: { propertiPick: { pickedPropertyId: brief2.candidatePropertyIds[0], durationMs: 1_500 } },
        },
      ],
      playerPos: { x: propCfg.stations.kantor_agen.rak_arsip_1.x, z: propCfg.stations.kantor_agen.rak_arsip_1.z, interiorId: 'kantor_agen' },
      nowOverrideMs: curTime + 6_000,
    });
    const tour2 = normalizePropertiTour(pick2.session.state?.propertiTour)!;
    let t2 = curTime + 9_000;
    for (const cp of tour2.checkpoints) {
      localSimulation.submitWorkEvents({
        sessionId,
        events: [
          {
            eventId: `prop_insp2_${cp.id}`,
            type: 'inspect_property_point',
            unitKey: tour2.unitKey,
            stationId: `tour_${tour2.pickedPropertyId}`,
            occurredAtMs: t2,
            coords: { x: tour2.doorX, z: tour2.doorZ, interiorId: null },
            payload: { propertiInspect: { checkpointId: cp.id } },
          },
        ],
        playerPos: { x: tour2.doorX, z: tour2.doorZ, interiorId: null },
        nowOverrideMs: t2,
      });
      t2 += 2_500;
    }
    const badClose = localSimulation.submitWorkEvents({
      sessionId,
      events: [
        {
          eventId: 'prop_close_markup',
          type: 'propose_valuation_and_close',
          unitKey: tour2.unitKey,
          stationId: 'meja_konsultasi',
          occurredAtMs: t2 + 2_500,
          coords: { x: propCfg.stations.kantor_agen.meja_konsultasi.x, z: propCfg.stations.kantor_agen.meja_konsultasi.z, interiorId: 'kantor_agen' },
          payload: {
            propertiClose: {
              proposedValueRp: Math.round(tour2.actualFairValueRp * 1.65),
              disclosedDefect: false,
              kprPlanSelected: false,
            },
          },
        },
      ],
      playerPos: { x: propCfg.stations.kantor_agen.meja_konsultasi.x, z: propCfg.stations.kantor_agen.meja_konsultasi.z, interiorId: 'kantor_agen' },
      nowOverrideMs: t2 + 2_000,
    });
    expect(badClose.session.counters.errors).toBeGreaterThanOrEqual(1);
  });

  it('menjalankan alur Staf Gedung Sate (ambil berkas arsip -> verifikasi & sahkan/revisi), anti-AFK Rp 0, dan anti-tabrakan multi-pekerja', () => {
    seedWorker('gs_worker');
    getSimState().character!.currentZone = 'bandung';
    localSimulation.applyJob('staf_gedung_sate');
    const propCfg = workSystemJson.administrasiProperti;
    const t0 = Date.now();

    // 1. AFK tanpa unit -> Rp 0
    const afk = localSimulation.clockIn();
    vi.advanceTimersByTime(15_000);
    const afkClaim = asSettledClaim(
      localSimulation.clockOut({
        sessionId: afk.session!.sessionId,
        autoClaim: true,
        nowOverrideMs: Date.now(),
      })
    );
    expect(afkClaim.payEarned).toBe(0);
    expect(afkClaim.wageBreakdown?.isAfkZeroPay).toBe(true);

    // 2. Shift aktif Gedung Sate (tunggu cooldown antar shift)
    vi.advanceTimersByTime(balanceJson.antiFarming.shiftCooldownSec * 1000 + 1_000);
    const t1 = Date.now();
    const clock = localSimulation.clockIn();
    const sessionId = clock.session!.sessionId;

    const pickRes = localSimulation.submitWorkEvents({
      sessionId,
      events: [
        {
          eventId: 'gs_pick_1',
          type: 'brief_client_and_pick_file',
          stationId: 'rak_arsip_1',
          occurredAtMs: t1 + 3_000,
          coords: { x: propCfg.stations.gedung_sate.rak_arsip_1.x, z: propCfg.stations.gedung_sate.rak_arsip_1.z, interiorId: 'gedung_sate' },
          payload: { propertiPick: { durationMs: 1_400 } },
        },
      ],
      playerPos: { x: propCfg.stations.gedung_sate.rak_arsip_1.x, z: propCfg.stations.gedung_sate.rak_arsip_1.z, interiorId: 'gedung_sate' },
      nowOverrideMs: t1 + 3_000,
    });
    expect(pickRes.acceptedEventIds).toEqual(['gs_pick_1']);
    const arc = normalizeGedungSateArchive(pickRes.session.state?.gedungSateArchive)!;
    expect(arc.pickedFromRack).toBe(true);

    const expectedDecision = arc.isValid ? 'approve' : 'revisi_berkas';
    const verifRes = localSimulation.submitWorkEvents({
      sessionId,
      events: [
        {
          eventId: 'gs_verif_1',
          type: 'process_archive_request',
          unitKey: arc.unitKey,
          stationId: 'meja_konsultasi',
          occurredAtMs: t1 + 7_000,
          coords: { x: propCfg.stations.gedung_sate.meja_konsultasi.x, z: propCfg.stations.gedung_sate.meja_konsultasi.z, interiorId: 'gedung_sate' },
          payload: {
            gedungSateArchive: {
              dossierCodeInput: arc.dossierCode,
              decision: expectedDecision,
              durationMs: 1_500,
            },
          },
        },
      ],
      playerPos: { x: propCfg.stations.gedung_sate.meja_konsultasi.x, z: propCfg.stations.gedung_sate.meja_konsultasi.z, interiorId: 'gedung_sate' },
      nowOverrideMs: t1 + 7_000,
    });
    expect(verifRes.acceptedEventIds).toEqual(['gs_verif_1']);
    expect(verifRes.session.counters.unitsDone).toBe(1);

    const claim = asSettledClaim(
      localSimulation.clockOut({
        sessionId,
        autoClaim: true,
        nowOverrideMs: t1 + 15_000,
      })
    );
    expect(claim.payEarned).toBeGreaterThan(0);

    // 3. Anti-tabrakan multi-pekerja di Polsek (dua petugas berbagi workplace yang sama)
    const cfgPol = resolveJobWorkConfig('polisi')!;
    const sharedSlot = { slotKey: 'slot_shared', seed: 777, dayIndex: 0, slotIndex: 0, startHour: 8, endHour: 12, gameHour: 9 };
    let wp = JobRuntime.createWorkplaceState('polsek', 'cicalengka', sharedSlot, t1);
    const sA = JobRuntime.createInitialSession({
      uid: 'pol_a',
      sessionId: 'sess_pol_a',
      jobConfig: cfgPol,
      slot: sharedSlot,
      rankIndex: 0,
      nowMs: t1,
    });
    const sB = JobRuntime.createInitialSession({
      uid: 'pol_b',
      sessionId: 'sess_pol_b',
      jobConfig: cfgPol,
      slot: sharedSlot,
      rankIndex: 0,
      nowMs: t1,
    });

    // Kedua petugas ambil perlengkapan lalu A memproses kasus SPKT pertama
    const resEquipA = JobRuntime.processEventBatch({
      session: sA,
      workplace: wp,
      jobConfig: cfgPol,
      events: [{ eventId: 'ea', type: 'equip_patrol_gear', occurredAtMs: t1 + 2_000, payload: { carryDurationMs: 600 } }],
      nowMs: t1 + 2_000,
    });
    wp = resEquipA.nextWorkplace;
    const resEquipB = JobRuntime.processEventBatch({
      session: sB,
      workplace: wp,
      jobConfig: cfgPol,
      events: [{ eventId: 'eb', type: 'equip_patrol_gear', occurredAtMs: t1 + 2_500, payload: { carryDurationMs: 600 } }],
      nowMs: t1 + 2_500,
    });
    wp = resEquipB.nextWorkplace;

    const spktShared = normalizePolisiSpktCase(resEquipA.nextSession.state?.spktCase)!;
    const spktA = JobRuntime.processEventBatch({
      session: resEquipA.nextSession,
      workplace: wp,
      jobConfig: cfgPol,
      events: [
        {
          eventId: 'spkt_a',
          type: 'process_polsek_service',
          occurredAtMs: t1 + 6_000,
          payload: { polisiSpkt: { optionId: spktShared.options.find((o) => o.isCorrect)!.id } },
        },
      ],
      nowMs: t1 + 6_000,
    });
    expect(spktA.acceptedEventIds).toEqual(['spkt_a']);
    expect(normalizePolisiSpktCase(spktA.nextSession.state?.spktCase)!.unitKey).not.toBe(spktShared.unitKey);

    // Petugas B tidak boleh klaim ulang unitKey yang sudah diselesaikan A
    const spktB = JobRuntime.processEventBatch({
      session: resEquipB.nextSession,
      workplace: spktA.nextWorkplace,
      jobConfig: cfgPol,
      events: [
        {
          eventId: 'spkt_b_dup',
          type: 'process_polsek_service',
          occurredAtMs: t1 + 6_500,
          payload: { polisiSpkt: { optionId: spktShared.options.find((o) => o.isCorrect)!.id } },
        },
      ],
      nowMs: t1 + 6_500,
    });
    expect(spktB.acceptedEventIds).toHaveLength(0);
    expect(spktB.rejectedEvents[0].reason).toContain('petugas piket lain');
  });
});
