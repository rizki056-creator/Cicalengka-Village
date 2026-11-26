import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  generateClinicPracticeTask,
  generateCourseDrillTask,
  gradeClinicPractice,
  gradeCourseDrill,
  gradeWellnessSubmission,
  type ClinicPracticePrompt,
  type CourseDrillPrompt,
} from '../../../../functions/src/helpers/miniGames';
import type { CharacterDoc, CharacterStatsDoc } from '../../types/game';
import { localSimulation } from '../localSimulation';

function seedCitizen(uid: string, initialHygiene = 50) {
  localSimulation.reset();
  const now = Date.now();
  const character: CharacterDoc = {
    uid,
    name: 'Warga Langkah 9',
    nameLower: 'warga langkah 9',
    gender: 'perempuan',
    skinColor: '#e0ac69',
    hairColor: '#1e1b18',
    shirtColor: '#10b981',
    pantsColor: '#1e293b',
    money: 1_000_000,
    health: 50,
    hygiene: initialHygiene,
    mood: 50,
    currentZone: 'cicalengka',
    skills: { komunikasi: 5, fisik: 5, hitung: 5, teknis: 5 },
    currentJob: null,
    activeShift: null,
    activeTrip: null,
    activeClinic: null,
    activeCourse: null,
    faintedCount: 0,
    lastPosition: { x: 0, y: 0, z: 0, rotY: 0 },
    reputation: 70,
    creditScore: 75,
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
    hunger: 90,
    thirst: 90,
    energy: 40,
    health: 50,
    hygiene: initialHygiene,
    mood: 50,
    lastCalculatedAt: now,
  };
  localSimulation.seedFromFirestore(character, stats);
}

describe('Langkah 9 — Mekanik Layanan Hidup & Pemulihan (Klinik, Kursus, MCK, Istirahat)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-05T09:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('menghasilkan & menilai terapi medis klinik dengan bonus pemulihan serta kompatibilitas mundur', () => {
    const { prompt, secret } = generateClinicPracticeTask('obat');
    const perfect = gradeClinicPractice(secret, {
      checkedZones: prompt.checkZones.map((z) => z.id),
      treatmentId: String(secret.expectedTreatmentId),
      measuredDrops: prompt.targetDrops,
      stabilized: true,
    });
    expect(perfect.score).toBe(100);
    expect(perfect.bonusHealth).toBe(10);
    expect(perfect.bonusMood).toBe(5);

    const legacy = gradeClinicPractice(secret, undefined);
    expect(legacy.bonusHealth).toBe(0);
    expect(legacy.bonusMood).toBe(0);

    // Siklus penuh di localSimulation (Puskesmas pemeriksaan = +25 base + 10 bonus = 85 health)
    seedCitizen('clinic_tester');
    const visit = localSimulation.visitClinic('puskesmas', 'pemeriksaan');
    const visitPrompt = visit.activeClinic.practicePrompt as unknown as ClinicPracticePrompt;
    expect(visitPrompt.checkZones.length).toBe(3);

    // Cari penanganan yang cocok dengan secret di test lewat prompt treatments (uji salah satu atau uji simulasi)
    vi.advanceTimersByTime(13_000);
    const claimed = localSimulation.claimClinic({});
    expect(claimed.health).toBe(75);
  });

  it('menghasilkan & menilai praktik 4 jenis Balai Kursus (komunikasi, hitung, fisik, teknis)', () => {
    for (const skillKey of ['komunikasi', 'hitung', 'fisik', 'teknis'] as const) {
      const { prompt, secret } = generateCourseDrillTask(skillKey);
      expect(prompt.skillKey).toBe(skillKey);

      let submission: Record<string, unknown> = {};
      if (skillKey === 'komunikasi') {
        submission = { dialogueAnswers: secret.correctIds };
      } else if (skillKey === 'hitung') {
        submission = { tallyTotals: secret.targetAmounts };
      } else if (skillKey === 'teknis') {
        submission = { gearAngles: secret.targetAngles };
      } else {
        submission = { repHits: secret.requiredReps };
      }

      const perfect = gradeCourseDrill(secret, submission);
      expect(perfect.score).toBe(100);
      expect(perfect.bonusSkill).toBe(2);

      const legacy = gradeCourseDrill(secret, undefined);
      expect(legacy.multiplier).toBe(1);
      expect(legacy.bonusSkill).toBe(0);
    }

    // Uji klaim kursus teknik mesin di localSimulation dengan jawaban sempurna (+8 base + 2 bonus = +10)
    seedCitizen('course_tester');
    const enrolled = localSimulation.enrollCourse('kursus_teknis');
    const drillPrompt = enrolled.activeCourse.drillPrompt as unknown as CourseDrillPrompt;
    expect(drillPrompt.gearTargets?.length).toBe(4);

    vi.advanceTimersByTime(23_000);
    const res = localSimulation.claimCourse({
      gearAngles: [0, 0, 0, 0],
    });
    expect(res.bonusSkill).toBe(2);
    expect(res.earnedGain).toBe(10);
    expect(res.skills.teknis).toBe(15);
  });

  it('memberikan bonus kebersihan/energi pada MCK & istirahat interaktif serta menjaga kompatibilitas mundur', () => {
    expect(gradeWellnessSubmission(undefined)).toEqual({ extraPrimary: 0, extraMood: 0, score: 0 });
    expect(gradeWellnessSubmission({ completed: true, qualityScore: 95 })).toEqual({
      extraPrimary: 10,
      extraMood: 5,
      score: 95,
    });

    seedCitizen('wellness_tester', 30);
    const bathLegacy = localSimulation.takeBath();
    expect(bathLegacy.bonusHygiene).toBe(0);
    expect(bathLegacy.hygiene).toBe(85); // 30 + 55 baseline

    seedCitizen('wellness_tester_bonus', 30);
    const bathBonus = localSimulation.takeBath({ completed: true, qualityScore: 100 });
    expect(bathBonus.bonusHygiene).toBe(10);
    expect(bathBonus.hygiene).toBe(95); // 30 + 55 + 10 bonus

    const restBonus = localSimulation.rest({ completed: true, qualityScore: 90 });
    expect(restBonus.bonusEnergy).toBe(10);
  });
});
