import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import workSystemJson from '../../../../functions/src/config/workSystem.json';
import {
  generateGuruClassSession,
  normalizeGuruStationStates,
  validateGuruAssistDesk,
  validateGuruGradeBooks,
  validateGuruTeachBoard,
} from '../../../../functions/src/helpers/guruKelasRuntime';
import {
  generateMinimarketOrder,
  validateMinimarketServe,
} from '../../../../functions/src/helpers/kasirMinimarketRuntime';
import {
  generateLapakOrder,
  validateLapakServe,
} from '../../../../functions/src/helpers/lapakNiagaRuntime';
import type { CharacterDoc, CharacterStatsDoc } from '../../types/game';
import { localSimulation } from '../localSimulation';

function seedSimUser(
  uid: string,
  zone: 'cicalengka' | 'rancaekek' | 'bandung' | 'nagreg' = 'cicalengka',
  skills = { komunikasi: 18, fisik: 15, hitung: 18, teknis: 15 }
) {
  localSimulation.reset();
  const now = Date.now();
  const character: CharacterDoc = {
    uid,
    name: 'Tester Langkah 6',
    nameLower: 'tester langkah 6',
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
    reputation: 85,
    creditScore: 80,
    completedShifts: 0,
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

describe('Langkah 6 — Pekerjaan Embodied 3D Kasir Toko, Lapak Niaga & Guru Kelas', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-02T09:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('memvalidasi alur nyata Kasir Minimarket (scan barang valid, retur cacat, & kembalian tepat)', () => {
    const now = Date.now();
    const order = generateMinimarketOrder({
      workplaceId: 'minimarket',
      seed: 123456,
      unitIndex: 1,
      rankIndex: 0,
    });
    expect(order.items.length).toBeGreaterThanOrEqual(2);

    const okServe = validateMinimarketServe({
      workplaceId: 'minimarket',
      seed: 123456,
      unitKey: order.unitKey,
      rankIndex: 0,
      receiptRaw: {
        scannedLineIds: order.items.filter((i) => !i.isDefective).map((i) => i.lineId),
        rejectedLineIds: order.items.filter((i) => i.isDefective).map((i) => i.lineId),
        paymentMethodSubmitted: order.finalPaymentMethod,
        changeGiven: order.expectedChange,
        priceAdjusted: order.hasPriceMismatchComplaint,
        counterfeitRejected: order.isCounterfeitIncident,
        serviceDurationMs: 4_500,
      },
      priorServeCount: 0,
      elapsedSinceLastEventMs: 5_000,
      nowMs: now,
    });
    expect(okServe.ok).toBe(true);
    if (okServe.ok) {
      expect(okServe.qualityScore).toBe(100);
      expect(okServe.isError).toBe(false);
    }

    // Sloppy: scan semua termasuk barang rusak & salah kembalian
    const badServe = validateMinimarketServe({
      workplaceId: 'minimarket',
      seed: 123456,
      unitKey: order.unitKey,
      rankIndex: 0,
      receiptRaw: {
        scannedLineIds: [],
        rejectedLineIds: [],
        paymentMethodSubmitted: 'cash',
        changeGiven: order.expectedChange + 10_000,
        priceAdjusted: false,
        counterfeitRejected: false,
        serviceDurationMs: 4_500,
      },
      priorServeCount: 0,
      elapsedSinceLastEventMs: 5_000,
      nowMs: now,
    });
    expect(badServe.ok).toBe(true);
    if (badServe.ok) {
      expect(badServe.qualityScore).toBeLessThan(70);
      expect(badServe.isError).toBe(true);
    }
  });

  it('memvalidasi alur nyata Pedagang Pasar (sortir lot busuk, timbang akurat & negosiasi harga)', () => {
    const now = Date.now();
    const order = generateLapakOrder({
      workplaceId: 'pasar',
      seed: 654321,
      unitIndex: 1,
      rankIndex: 1,
    });
    expect(order.crateLots.some((l) => !l.fresh)).toBe(true);

    const okServe = validateLapakServe({
      workplaceId: 'pasar',
      seed: 654321,
      unitKey: order.unitKey,
      rankIndex: 1,
      submissionRaw: {
        selectedLotIds: order.crateLots.filter((l) => l.fresh).map((l) => l.lotId),
        discardedBadLotIds: order.crateLots.filter((l) => !l.fresh).map((l) => l.lotId),
        weighedGrams: order.targetTotalGrams,
        negotiationChoice: 'counter_middle',
        serviceDurationMs: 4_800,
      },
      priorServeCount: 0,
      elapsedSinceLastEventMs: 5_000,
      nowMs: now,
    });
    expect(okServe.ok).toBe(true);
    if (okServe.ok) {
      expect(okServe.walkedAway).toBe(false);
      expect(okServe.qualityScore).toBe(100);
    }

    const rottenServe = validateLapakServe({
      workplaceId: 'pasar',
      seed: 654321,
      unitKey: order.unitKey,
      rankIndex: 1,
      submissionRaw: {
        selectedLotIds: order.crateLots.map((l) => l.lotId),
        discardedBadLotIds: [],
        weighedGrams: 100,
        negotiationChoice: 'hold_with_bonus',
        serviceDurationMs: 4_800,
      },
      priorServeCount: 0,
      elapsedSinceLastEventMs: 5_000,
      nowMs: now,
    });
    expect(rottenServe.ok).toBe(true);
    if (rottenServe.ok) {
      expect(rottenServe.walkedAway).toBe(true);
      expect(rottenServe.agreedPrice).toBe(0);
    }
  });

  it('memvalidasi siklus Guru Kelas nyata (papan tulis -> bimbing 2 meja murid -> koreksi LKS)', () => {
    const now = Date.now();
    const seed = 778899;
    let st = normalizeGuruStationStates(undefined, 'school_bandung', seed, 0);
    const prompt = generateGuruClassSession({
      workplaceId: 'school_bandung',
      seed,
      lessonIndex: 0,
      rankIndex: 0,
    });

    const boardRes = validateGuruTeachBoard({
      workplaceId: 'school_bandung',
      seed,
      rankIndex: 0,
      stationStates: st,
      submissionRaw: {
        matchedPointIds: prompt.boardPoints.map((p) => p.id),
        usedTeachingAid: false,
      },
      carryDurationMs: 1_500,
      elapsedSinceLastEventMs: 2_000,
      nowMs: now + 2_000,
    });
    expect(boardRes.ok).toBe(true);
    if (!boardRes.ok) return;
    st = boardRes.nextStationStates;

    const activeDesks = Object.values(st.desks).filter(
      (d) => d.attendance === 'hadir' && d.status !== 'ready_to_collect'
    );
    expect(activeDesks.length).toBeGreaterThanOrEqual(2);

    for (let i = 0; i < 2; i++) {
      const d = activeDesks[i];
      const correctOpt = d.options.find((o) => o.isCorrect);
      const assistRes = validateGuruAssistDesk({
        stationId: d.deskId,
        stationStates: st,
        submissionRaw: {
          deskId: d.deskId,
          selectedOptionId: correctOpt?.id,
        },
        uid: 'guru_test_1',
      });
      expect(assistRes.ok).toBe(true);
      if (assistRes.ok) st = assistRes.nextStationStates;
    }

    const gradeRes = validateGuruGradeBooks({
      workplaceId: 'school_bandung',
      seed,
      rankIndex: 0,
      stationStates: st,
      submissionRaw: {
        grades: prompt.homeworkSheets.map((s) => ({
          sheetId: s.sheetId,
          markedCorrect: s.isCorrectAnswer,
        })),
        durationMs: 11_000,
      },
      nowMs: now + 15_000,
    });
    expect(gradeRes.ok).toBe(true);
    if (gradeRes.ok) {
      expect(gradeRes.qualityScore).toBeGreaterThanOrEqual(80);
      expect(gradeRes.errorCount).toBe(0);
    }
  });

  it('menjalankan siklus embodied penuh di localSimulation untuk kasir_minimarket, pedagang_pasar & guru_honorer', () => {
    // 1. Kasir Minimarket di Cicalengka
    seedSimUser('worker_kasir', 'cicalengka');
    localSimulation.applyJob('kasir_minimarket');
    const mkClock = localSimulation.clockIn();
    const mkSid = mkClock.session!.sessionId;
    const mkT0 = Date.now();
    const mkPos = workSystemJson.kasirMinimarket.stations.pos_kasir;
    const mkOrder = generateMinimarketOrder({
      workplaceId: mkClock.session!.workplaceId,
      seed: mkClock.session!.seed,
      unitIndex: 0,
      rankIndex: 0,
    });
    const mkSub = localSimulation.submitWorkEvents({
      sessionId: mkSid,
      events: [
        {
          eventId: 'mk_serve_0',
          type: 'serve_customer',
          unitKey: mkOrder.unitKey,
          stationId: 'pos_kasir',
          occurredAtMs: mkT0 + 5_000,
          payload: {
            kasirReceipt: {
              scannedLineIds: mkOrder.items.filter((i) => !i.isDefective).map((i) => i.lineId),
              rejectedLineIds: mkOrder.items.filter((i) => i.isDefective).map((i) => i.lineId),
              paymentMethodSubmitted: mkOrder.finalPaymentMethod,
              changeGiven: mkOrder.expectedChange,
              priceAdjusted: mkOrder.hasPriceMismatchComplaint,
              counterfeitRejected: mkOrder.isCounterfeitIncident,
              serviceDurationMs: 4_500,
            },
          },
        },
      ],
      playerPos: { ...mkPos, interiorId: 'minimarket' },
      nowOverrideMs: mkT0 + 5_000,
    });
    expect(mkSub.acceptedEventIds).toEqual(['mk_serve_0']);
    vi.advanceTimersByTime(30_000);
    const mkDone = localSimulation.clockOut({ sessionId: mkSid, autoClaim: true });
    expect(mkDone.score).toBe(100);
    expect(mkDone.payEarned).toBeGreaterThan(0);

    // 2. Pedagang Pasar di Cicalengka
    seedSimUser('worker_pasar', 'cicalengka');
    localSimulation.applyJob('pedagang_pasar');
    const psClock = localSimulation.clockIn();
    const psSid = psClock.session!.sessionId;
    const psT0 = Date.now();
    const psPos = workSystemJson.lapakNiaga.pasar.stations.timbangan_lapak;
    const psOrder = generateLapakOrder({
      workplaceId: psClock.session!.workplaceId,
      seed: psClock.session!.seed,
      unitIndex: 0,
      rankIndex: 0,
    });
    const psSub = localSimulation.submitWorkEvents({
      sessionId: psSid,
      events: [
        {
          eventId: 'ps_serve_0',
          type: 'serve_buyer',
          unitKey: psOrder.unitKey,
          stationId: 'timbangan_lapak',
          occurredAtMs: psT0 + 5_000,
          payload: {
            lapakSubmission: {
              selectedLotIds: psOrder.crateLots.filter((l) => l.fresh).map((l) => l.lotId),
              discardedBadLotIds: psOrder.crateLots.filter((l) => !l.fresh).map((l) => l.lotId),
              weighedGrams: psOrder.targetTotalGrams,
              negotiationChoice: 'counter_middle',
              serviceDurationMs: 4_500,
            },
          },
        },
      ],
      playerPos: { ...psPos, interiorId: 'pasar' },
      nowOverrideMs: psT0 + 5_000,
    });
    expect(psSub.acceptedEventIds).toEqual(['ps_serve_0']);
    vi.advanceTimersByTime(30_000);
    const psDone = localSimulation.clockOut({ sessionId: psSid, autoClaim: true });
    expect(psDone.score).toBe(100);
    expect(psDone.payEarned).toBeGreaterThan(0);

    // 3. Guru Honorer di zona Bandung
    seedSimUser('worker_bdg', 'bandung');
    localSimulation.applyJob('guru_honorer');
    const grClock = localSimulation.clockIn();
    const grSid = grClock.session!.sessionId;
    const grT0 = Date.now();
    const grPrompt = generateGuruClassSession({
      workplaceId: 'school_bandung',
      seed: grClock.session!.seed,
      lessonIndex: 0,
      rankIndex: 0,
    });
    const papanPos = workSystemJson.guruKelas.stations.papan_tulis;
    const grBoard = localSimulation.submitWorkEvents({
      sessionId: grSid,
      events: [
        {
          eventId: 'gr_board',
          type: 'teach_board_lesson',
          stationId: 'papan_tulis',
          occurredAtMs: grT0 + 3_000,
          payload: {
            guruBoard: {
              matchedPointIds: grPrompt.boardPoints.map((p) => p.id),
              usedTeachingAid: false,
            },
            carryDurationMs: 1_500,
          },
        },
      ],
      playerPos: { ...papanPos, interiorId: 'school_bandung' },
      nowOverrideMs: grT0 + 3_000,
    });
    expect(grBoard.acceptedEventIds).toEqual(['gr_board']);

    const desksMap = (grBoard.workplace.stationStates.school_bandung as {
      desks: Record<string, { deskId: string; attendance: string; status: string; options: Array<{ id: string; isCorrect: boolean }> }>;
    }).desks;
    const targetDesks = Object.values(desksMap)
      .filter((d) => d.attendance === 'hadir' && d.status !== 'ready_to_collect')
      .slice(0, 2);

    for (let i = 0; i < targetDesks.length; i++) {
      const d = targetDesks[i];
      const deskCoord = workSystemJson.guruKelas.stations[d.deskId as keyof typeof workSystemJson.guruKelas.stations];
      const correctOpt = d.options.find((o) => o.isCorrect);
      const assist = localSimulation.submitWorkEvents({
        sessionId: grSid,
        events: [
          {
            eventId: `gr_desk_${i}`,
            type: 'assist_student_desk',
            stationId: d.deskId,
            occurredAtMs: grT0 + 7_000 + i * 3_000,
            payload: {
              guruDesk: {
                deskId: d.deskId,
                selectedOptionId: correctOpt?.id,
              },
            },
          },
        ],
        playerPos: { ...deskCoord, interiorId: 'school_bandung' },
        nowOverrideMs: grT0 + 7_000 + i * 3_000,
      });
      expect(assist.acceptedEventIds).toEqual([`gr_desk_${i}`]);
    }

    const mejaGuruPos = workSystemJson.guruKelas.stations.meja_guru;
    const grGrade = localSimulation.submitWorkEvents({
      sessionId: grSid,
      events: [
        {
          eventId: 'gr_grade',
          type: 'grade_student_books',
          stationId: 'meja_guru',
          occurredAtMs: grT0 + 16_000,
          payload: {
            guruGrading: {
              grades: grPrompt.homeworkSheets.map((s) => ({
                sheetId: s.sheetId,
                markedCorrect: s.isCorrectAnswer,
              })),
              durationMs: 12_000,
            },
          },
        },
      ],
      playerPos: { ...mejaGuruPos, interiorId: 'school_bandung' },
      nowOverrideMs: grT0 + 16_000,
    });
    expect(grGrade.acceptedEventIds).toEqual(['gr_grade']);
    vi.advanceTimersByTime(30_000);
    const grDone = localSimulation.clockOut({ sessionId: grSid, autoClaim: true });
    expect(grDone.score).toBeGreaterThanOrEqual(80);
    expect(grDone.payEarned).toBeGreaterThan(0);
  });
});
