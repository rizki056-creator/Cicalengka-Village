import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import workSystemJson from '../../../../functions/src/config/workSystem.json';
import {
  normalizePropertiClientBrief,
  normalizePropertiTour,
  validatePropertiBriefAndPickFile,
  validatePropertiInspectPoint,
  validatePropertiValuationAndClose,
} from '../../../../functions/src/helpers/administrasiPropertiRuntime';
import {
  normalizePolisiSpktCase,
  normalizePolisiTrafficTask,
  validatePolisiEquipGear,
  validatePolisiSpktService,
  validatePolisiTrafficStop,
} from '../../../../functions/src/helpers/polisiPatroliRuntime';
import {
  createInitialProduksiStationStates,
  validateProduksiCompleteUnit,
  validateProduksiLoadMachine,
  validateProduksiMaintenanceFix,
} from '../../../../functions/src/helpers/produksiTeknisRuntime';
import type { CharacterDoc, CharacterStatsDoc } from '../../types/game';
import { localSimulation } from '../localSimulation';

function seedSimUser(
  uid: string,
  zone: 'cicalengka' | 'rancaekek' | 'bandung' | 'nagreg' = 'cicalengka',
  skills = { komunikasi: 18, fisik: 18, hitung: 18, teknis: 18 }
) {
  localSimulation.reset();
  const now = Date.now();
  const character: CharacterDoc = {
    uid,
    name: 'Tester Langkah 7',
    nameLower: 'tester langkah 7',
    gender: 'laki-laki',
    skinColor: '#e0ac69',
    hairColor: '#1e1b18',
    shirtColor: '#2563eb',
    pantsColor: '#1e293b',
    money: 500_000,
    health: 100,
    hygiene: 100,
    mood: 90,
    currentZone: zone,
    skills,
    currentJob: null,
    activeShift: null,
    activeTrip: null,
    activeClinic: null,
    activeCourse: null,
    faintedCount: 0,
    lastPosition: { x: 0, y: 0, z: 0, rotY: 0 },
    reputation: 90,
    creditScore: 85,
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
}

describe('Langkah 7 — Pekerjaan Embodied 3D Buruh Pabrik, Polisi Patroli & Agen Properti', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-03T10:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('memvalidasi siklus produksi tekstil nyata (muat bahan -> tangani overheat/macet -> inspeksi QC)', () => {
    const now = Date.now();
    let st = createInitialProduksiStationStates('factory_rancaekek');

    const loadRes = validateProduksiLoadMachine({
      workplaceId: 'factory_rancaekek',
      seed: 112233,
      unitIndex: 0,
      rankIndex: 0,
      stationId: 'mesin_press_1',
      stationStates: st,
      uid: 'pabrik_tester',
      carryDurationMs: 2_000,
      elapsedSinceLastEventMs: 2_000,
      nowMs: now + 2_000,
    });
    expect(loadRes.ok).toBe(true);
    if (!loadRes.ok) return;
    st = loadRes.nextStationStates;

    if (st.machines.mesin_press_1.status === 'overheat' || st.machines.mesin_press_1.status === 'jammed') {
      const fixRes = validateProduksiMaintenanceFix({
        workplaceId: 'factory_rancaekek',
        stationId: 'mesin_press_1',
        stationStates: st,
      });
      expect(fixRes.ok).toBe(true);
      if (fixRes.ok) st = fixRes.nextStationStates;
    }

    const expectedQc = loadRes.batch.isDefective || st.machines.mesin_press_1.hasMoldyPenalty ? 'reject' : 'pass';
    const okUnit = validateProduksiCompleteUnit({
      workplaceId: 'factory_rancaekek',
      seed: 112233,
      rankIndex: 0,
      stationStates: st,
      submissionRaw: {
        machineId: 'mesin_press_1',
        qcDecision: expectedQc,
        durationMs: 7_000,
      },
      priorUnitCount: 0,
      elapsedSinceLastEventMs: 7_000,
      nowMs: now + 10_000,
    });
    expect(okUnit.ok).toBe(true);
    if (okUnit.ok) {
      expect(okUnit.qualityScore).toBeGreaterThanOrEqual(90);
      expect(okUnit.isError).toBe(false);
    }

    // Salah pilih keputusan QC menurunkan skor kualitas
    const wrongUnit = validateProduksiCompleteUnit({
      workplaceId: 'factory_rancaekek',
      seed: 112233,
      rankIndex: 0,
      stationStates: st,
      submissionRaw: {
        machineId: 'mesin_press_1',
        qcDecision: expectedQc === 'pass' ? 'reject' : 'pass',
        durationMs: 7_000,
      },
      priorUnitCount: 0,
      elapsedSinceLastEventMs: 7_000,
      nowMs: now + 10_000,
    });
    expect(wrongUnit.ok).toBe(true);
    if (wrongUnit.ok) {
      expect(wrongUnit.qualityScore).toBeLessThan(80);
      expect(wrongUnit.isError).toBe(true);
    }
  });

  it('menolak SPKT/patroli Polisi sebelum ambil perlengkapan & mencatat pelanggaran suap Propam', () => {
    const now = Date.now();
    seedSimUser('pol_unit', 'cicalengka');
    localSimulation.applyJob('polisi');
    const clock = localSimulation.clockIn(undefined, now);
    const spkt = normalizePolisiSpktCase(clock.session!.state!.spktCase)!;
    const traffic = normalizePolisiTrafficTask(clock.session!.state!.trafficTask)!;

    // Tanpa equip_patrol_gear -> ditolak
    const noGear = validatePolisiSpktService({
      gearEquipped: false,
      activeCase: spkt,
      rankIndex: 0,
      submissionRaw: { optionId: spkt.options[0].id },
      priorCount: 0,
      elapsedSinceLastEventMs: 2_000,
    });
    expect(noGear.ok).toBe(false);

    expect(validatePolisiEquipGear({ gearEquipped: false, carryDurationMs: 800 }).ok).toBe(true);

    const bribeStop = validatePolisiTrafficStop({
      gearEquipped: true,
      activeTask: traffic,
      rankIndex: 0,
      submissionRaw: { decision: 'terima_suap' },
      coords: { x: traffic.x, z: traffic.z },
      priorCount: 0,
      elapsedSinceLastEventMs: 3_000,
    });
    expect(bribeStop.ok).toBe(true);
    if (bribeStop.ok) {
      expect(bribeStop.bribeAccepted).toBe(true);
      expect(bribeStop.qualityScore).toBeLessThan(30);
    }
  });

  it('memvalidasi survei fisik properti 3D & appraisal closing Agen Properti (±15%)', () => {
    seedSimUser('agen_unit', 'cicalengka');
    localSimulation.applyJob('agen_properti');
    const clock = localSimulation.clockIn();
    const brief = normalizePropertiClientBrief(clock.session!.state!.propertiClientBrief)!;
    const pickedId = brief.candidatePropertyIds[0];

    const pickRes = validatePropertiBriefAndPickFile({
      workplaceId: 'kantor_agen',
      seed: clock.session!.seed,
      rankIndex: 0,
      brief,
      activeTour: null,
      activeArchive: null,
      submissionRaw: { pickedPropertyId: pickedId, durationMs: 1_500 },
      elapsedSinceLastEventMs: 2_000,
    });
    expect(pickRes.ok).toBe(true);
    if (!pickRes.ok || !pickRes.tour) return;

    let tour = pickRes.tour;
    for (const cp of tour.checkpoints) {
      const insp = validatePropertiInspectPoint({
        tour,
        submissionRaw: { checkpointId: cp.id },
        coords: { x: tour.doorX, z: tour.doorZ },
        priorCount: 0,
        elapsedSinceLastEventMs: 2_000,
      });
      expect(insp.ok).toBe(true);
      if (insp.ok) tour = insp.nextTour;
    }
    expect(tour.readyToClose).toBe(true);

    const fairClose = validatePropertiValuationAndClose({
      tour,
      submissionRaw: {
        proposedValueRp: tour.actualFairValueRp,
        disclosedDefect: Boolean(tour.hiddenDefect),
        kprPlanSelected: tour.requiresKprPlan,
      },
    });
    expect(fairClose.ok).toBe(true);
    if (fairClose.ok) {
      expect(fairClose.isError).toBe(false);
      expect(fairClose.qualityScore).toBeGreaterThanOrEqual(85);
    }

    const markupClose = validatePropertiValuationAndClose({
      tour,
      submissionRaw: {
        proposedValueRp: tour.actualFairValueRp * 3,
        disclosedDefect: false,
      },
    });
    expect(markupClose.ok).toBe(true);
    if (markupClose.ok) {
      expect(markupClose.isError).toBe(true);
      expect(markupClose.qualityScore).toBeLessThanOrEqual(65);
    }
  });

  it('menjalankan siklus embodied penuh di localSimulation untuk buruh_pabrik, polisi & agen_properti', () => {
    // 1. Buruh Pabrik di Rancaekek
    seedSimUser('pabrik_1', 'rancaekek');
    localSimulation.applyJob('buruh_pabrik');
    const pbClock = localSimulation.clockIn();
    const pbSid = pbClock.session!.sessionId;
    const pbT0 = Date.now();
    const mesin1Pos = workSystemJson.produksiTeknis.factory_rancaekek.stations.mesin_press_1;
    const qcPos = workSystemJson.produksiTeknis.factory_rancaekek.stations.konveyor_qc;

    const loadRes = localSimulation.submitWorkEvents({
      sessionId: pbSid,
      events: [
        {
          eventId: 'pb_load_1',
          type: 'load_machine',
          stationId: 'mesin_press_1',
          occurredAtMs: pbT0 + 2_000,
          payload: { carryDurationMs: 1_800 },
        },
      ],
      playerPos: { ...mesin1Pos, interiorId: 'factory_rancaekek' },
      nowOverrideMs: pbT0 + 2_000,
    });
    expect(loadRes.acceptedEventIds).toEqual(['pb_load_1']);

    const machine1 = (loadRes.workplace.stationStates.factory_rancaekek as {
      machines: { mesin_press_1: { status: string } };
    }).machines.mesin_press_1;
    if (machine1.status === 'overheat' || machine1.status === 'jammed') {
      const fixRes = localSimulation.submitWorkEvents({
        sessionId: pbSid,
        events: [
          {
            eventId: 'pb_fix_1',
            type: 'maintenance_fix',
            stationId: 'mesin_press_1',
            occurredAtMs: pbT0 + 5_000,
          },
        ],
        playerPos: { ...mesin1Pos, interiorId: 'factory_rancaekek' },
        nowOverrideMs: pbT0 + 5_000,
      });
      expect(fixRes.acceptedEventIds).toEqual(['pb_fix_1']);
    }

    const qcRes = localSimulation.submitWorkEvents({
      sessionId: pbSid,
      events: [
        {
          eventId: 'pb_qc_1',
          type: 'produce_textile_unit',
          stationId: 'konveyor_qc',
          occurredAtMs: pbT0 + 10_000,
          payload: {
            produksiSubmission: {
              machineId: 'mesin_press_1',
              qcDecision: 'pass',
              durationMs: 7_000,
            },
          },
        },
      ],
      playerPos: { ...qcPos, interiorId: 'factory_rancaekek' },
      nowOverrideMs: pbT0 + 10_000,
    });
    expect(qcRes.acceptedEventIds).toEqual(['pb_qc_1']);
    vi.advanceTimersByTime(30_000);
    const pbDone = localSimulation.clockOut({ sessionId: pbSid, autoClaim: true });
    expect(pbDone.payEarned).toBeGreaterThan(0);

    // 2. Polisi Patroli di Cicalengka
    seedSimUser('polisi_1', 'cicalengka');
    localSimulation.applyJob('polisi');
    const polClock = localSimulation.clockIn();
    const polSid = polClock.session!.sessionId;
    const polT0 = Date.now();
    const lemariPos = workSystemJson.polisiPatroli.stations.lemari_berkas;
    const mejaPenyidikPos = workSystemJson.polisiPatroli.stations.meja_penyidik;
    const spkt = normalizePolisiSpktCase(polClock.session!.state!.spktCase)!;
    const correctSpkt = spkt.options.find((o) => o.isCorrect)!;
    const traffic = normalizePolisiTrafficTask(polClock.session!.state!.trafficTask)!;
    const hasViolation =
      traffic.measuredSpeedKmh > traffic.speedLimitKmh || !traffic.stnkValid || !traffic.simValid;

    expect(
      localSimulation.submitWorkEvents({
        sessionId: polSid,
        events: [
          {
            eventId: 'pol_gear',
            type: 'equip_patrol_gear',
            stationId: 'lemari_berkas',
            occurredAtMs: polT0 + 2_000,
            payload: { carryDurationMs: 1_200 },
          },
        ],
        playerPos: { ...lemariPos, interiorId: 'polsek' },
        nowOverrideMs: polT0 + 2_000,
      }).acceptedEventIds
    ).toEqual(['pol_gear']);

    expect(
      localSimulation.submitWorkEvents({
        sessionId: polSid,
        events: [
          {
            eventId: 'pol_spkt',
            type: 'process_polsek_service',
            unitKey: spkt.unitKey,
            stationId: 'meja_penyidik',
            occurredAtMs: polT0 + 5_500,
            payload: { polisiSpkt: { optionId: correctSpkt.id } },
          },
        ],
        playerPos: { ...mejaPenyidikPos, interiorId: 'polsek' },
        nowOverrideMs: polT0 + 5_500,
      }).acceptedEventIds
    ).toEqual(['pol_spkt']);

    expect(
      localSimulation.submitWorkEvents({
        sessionId: polSid,
        events: [
          {
            eventId: 'pol_traffic',
            type: 'resolve_traffic_stop',
            unitKey: traffic.unitKey,
            stationId: traffic.spotId,
            occurredAtMs: polT0 + 9_500,
            coords: { x: traffic.x, z: traffic.z, interiorId: null },
            payload: { polisiTraffic: { decision: hasViolation ? 'tilang_resmi' : 'bebaskan' } },
          },
        ],
        playerPos: { x: traffic.x, z: traffic.z, interiorId: null },
        nowOverrideMs: polT0 + 9_500,
      }).acceptedEventIds
    ).toEqual(['pol_traffic']);

    vi.advanceTimersByTime(30_000);
    const polDone = localSimulation.clockOut({ sessionId: polSid, autoClaim: true });
    expect(polDone.score).toBeGreaterThanOrEqual(85);
    expect(polDone.payEarned).toBeGreaterThan(0);

    // 3. Agen Properti di Cicalengka
    vi.advanceTimersByTime(workSystemJson.sessionRules.idleTimeoutSec * 1000);
    localSimulation.resignJob();
    localSimulation.applyJob('agen_properti');
    const agClock = localSimulation.clockIn();
    const agSid = agClock.session!.sessionId;
    const agT0 = Date.now();
    const agBrief = normalizePropertiClientBrief(agClock.session!.state!.propertiClientBrief)!;
    const rakArsipPos = workSystemJson.administrasiProperti.stations.kantor_agen.rak_arsip_1;
    const mejaKonsulPos = workSystemJson.administrasiProperti.stations.kantor_agen.meja_konsultasi;

    const pickEv = localSimulation.submitWorkEvents({
      sessionId: agSid,
      events: [
        {
          eventId: 'ag_pick',
          type: 'brief_client_and_pick_file',
          stationId: 'rak_arsip_1',
          occurredAtMs: agT0 + 2_000,
          payload: { propertiPick: { pickedPropertyId: agBrief.candidatePropertyIds[0], durationMs: 1_400 } },
        },
      ],
      playerPos: { ...rakArsipPos, interiorId: 'kantor_agen' },
      nowOverrideMs: agT0 + 2_000,
    });
    expect(pickEv.acceptedEventIds).toEqual(['ag_pick']);
    const tour = normalizePropertiTour(pickEv.session.state!.propertiTour)!;

    let agCursor = agT0 + 5_000;
    for (let i = 0; i < tour.checkpoints.length; i++) {
      const cp = tour.checkpoints[i];
      const inspEv = localSimulation.submitWorkEvents({
        sessionId: agSid,
        events: [
          {
            eventId: `ag_insp_${i}`,
            type: 'inspect_property_point',
            stationId: tour.pickedPropertyId,
            occurredAtMs: agCursor,
            coords: { x: tour.doorX, z: tour.doorZ, interiorId: null },
            payload: { propertiInspect: { checkpointId: cp.id } },
          },
        ],
        playerPos: { x: tour.doorX, z: tour.doorZ, interiorId: null },
        nowOverrideMs: agCursor,
      });
      expect(inspEv.acceptedEventIds).toEqual([`ag_insp_${i}`]);
      agCursor += 3_000;
    }

    const closeEv = localSimulation.submitWorkEvents({
      sessionId: agSid,
      events: [
        {
          eventId: 'ag_close',
          type: 'propose_valuation_and_close',
          stationId: 'meja_konsultasi',
          occurredAtMs: agCursor,
          payload: {
            propertiClose: {
              proposedValueRp: tour.actualFairValueRp,
              disclosedDefect: Boolean(tour.hiddenDefect),
              kprPlanSelected: tour.requiresKprPlan,
            },
          },
        },
      ],
      playerPos: { ...mejaKonsulPos, interiorId: 'kantor_agen' },
      nowOverrideMs: agCursor,
    });
    expect(closeEv.acceptedEventIds).toEqual(['ag_close']);
    vi.advanceTimersByTime(30_000);
    const agDone = localSimulation.clockOut({ sessionId: agSid, autoClaim: true });
    expect(agDone.score).toBeGreaterThanOrEqual(80);
    expect(agDone.payEarned).toBeGreaterThan(0);
  });
});
