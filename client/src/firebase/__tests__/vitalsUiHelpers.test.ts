import { describe, expect, it } from 'vitest';
import balanceConfig from '../../../../functions/src/config/balance.json';
import {
  DEFAULT_GAME_DAY_DURATION_MS,
  DEFAULT_GAME_EPOCH_MS,
  EFFECTIVE_POLICY_VERSION,
  getGameDayAndHour,
} from '../../../../functions/src/helpers/vitals';
import type { CharacterDoc, CharacterStatsDoc, ComputedStats } from '../../types/game';
import {
  computeLivingNeedsStatus,
  formatRemainingSeconds,
  getEffectiveWalkSpeed,
  getVitalWarningTier,
  previewCurrentJobVitals,
} from '../vitalsUiHelpers';

function makeChar(overrides: Partial<CharacterDoc> = {}): CharacterDoc {
  const now = DEFAULT_GAME_EPOCH_MS + 100_000;
  return {
    uid: 'ui_tester',
    name: 'Warga UI',
    nameLower: 'warga ui',
    gender: 'laki-laki',
    skinColor: '#e0ac69',
    hairColor: '#1f2937',
    shirtColor: '#2563eb',
    pantsColor: '#1e293b',
    money: 100_000,
    policyVersion: EFFECTIVE_POLICY_VERSION,
    lastPosition: { x: 0, y: 0, z: 0, rotY: 0 },
    createdAt: DEFAULT_GAME_EPOCH_MS,
    updatedAt: now,
    ...overrides,
  };
}

describe('vitalsUiHelpers (Langkah 6 HUD & Kebutuhan Hidup)', () => {
  it('1. Memetakan 3 tier ambang peringatan (kuning/oranye/merah) langsung dari balance.json', () => {
    const hThresh = balanceConfig.vitalsPolicy.warningThresholds.health;
    expect(getVitalWarningTier('health', hThresh.yellow + 1)).toBe('normal');
    expect(getVitalWarningTier('health', hThresh.yellow)).toBe('yellow');
    expect(getVitalWarningTier('health', hThresh.orange)).toBe('orange');
    expect(getVitalWarningTier('health', hThresh.red)).toBe('red');

    const eThresh = balanceConfig.vitalsPolicy.warningThresholds.energy;
    expect(getVitalWarningTier('energy', eThresh.yellow + 5)).toBe('normal');
    expect(getVitalWarningTier('energy', eThresh.yellow)).toBe('yellow');
    expect(getVitalWarningTier('energy', eThresh.orange)).toBe('orange');
    expect(getVitalWarningTier('energy', eThresh.red)).toBe('red');
  });

  it('2. Menghitung kecepatan jalan 3D mulus berdasarkan kelelahan energi dan status kritis', () => {
    expect(getEffectiveWalkSpeed(5, false, 1)).toBeCloseTo(5, 5);
    expect(getEffectiveWalkSpeed(5, false, 0.85)).toBeCloseTo(4.25, 5);
    expect(getEffectiveWalkSpeed(5, false, 0.7)).toBeCloseTo(3.5, 5);
    expect(getEffectiveWalkSpeed(5, true, 0.7, 0.55)).toBeCloseTo(2.75, 5);
    expect(getEffectiveWalkSpeed(4.4, true, 0.9, 0.6)).toBeCloseTo(2.64, 5);
  });

  it('3. Menghitung status kebutuhan hidup, kuota anti-farming, cooldown, dan tracker mood harian', () => {
    const nowMs = DEFAULT_GAME_EPOCH_MS + 500_000;
    const { dayIndex } = getGameDayAndHour(nowMs, DEFAULT_GAME_DAY_DURATION_MS, DEFAULT_GAME_EPOCH_MS);

    const char = makeChar({
      homeless: true,
      shiftDayIndex: dayIndex,
      shiftsToday: 3,
      lastShiftEndedAtMs: nowMs - 15_000,
      restDayIndex: dayIndex,
      restCountToday: 1,
      bathDayIndex: dayIndex,
      bathCountToday: 2,
      sleepDayIndex: dayIndex,
      sleepCountToday: 1,
      lastSleepAtMs: nowMs - 20_000,
      moodDailyTracker: {
        dayIndex,
        gains: { food: 8, bath: 12 },
      },
    });
    const rawStats: CharacterStatsDoc = {
      uid: char.uid,
      hunger: 20,
      thirst: 0,
      energy: 15,
      health: 28,
      hygiene: 12,
      mood: 20,
      lastCalculatedAt: nowMs,
      lastRestAt: nowMs - 60_000,
      lastBathAt: nowMs - 30_000,
    };
    const stats: ComputedStats = {
      hunger: 20,
      thirst: 0,
      energy: 15,
      health: 28,
      hygiene: 12,
      mood: 20,
      isCritical: true,
      didFaint: false,
      movementSpeedMultiplier: 0.82,
    };

    const living = computeLivingNeedsStatus({
      character: char,
      rawStats,
      stats,
      serverNowMs: nowMs,
    });

    expect(living.isHomeless).toBe(true);
    expect(living.starvationActive).toBe(true);
    expect(living.dirtyHealthActive).toBe(true);
    expect(living.speedPenaltyPct).toBe(18);
    expect(living.workGates.canWorkLight).toBe(true);
    expect(living.workGates.canWorkHeavy).toBe(false);

    // Cooldown & kuota harian
    expect(living.antiFarming.shifts.usedToday).toBe(3);
    expect(living.antiFarming.shifts.isNextOvertime).toBe(true);
    expect(living.antiFarming.shifts.cooldownRemainSec).toBe(
      balanceConfig.antiFarming.shiftCooldownSec - 15
    );
    expect(living.antiFarming.rest.cooldownRemainSec).toBe(
      balanceConfig.antiFarming.restCooldownSec - 60
    );
    expect(living.antiFarming.bath.cooldownRemainSec).toBe(
      balanceConfig.antiFarming.bathCooldownSec - 30
    );

    const foodCap = living.moodCaps.find((c) => c.category === 'food');
    expect(foodCap?.usedToday).toBe(8);
    expect(foodCap?.dailyMaxGain).toBe(balanceConfig.vitalsPolicy.dailyMoodCaps.food.dailyMaxGain);

    // Format countdown
    expect(formatRemainingSeconds(0)).toBe('Siap');
    expect(formatRemainingSeconds(45)).toBe('45d');
    expect(formatRemainingSeconds(125)).toBe('2m 05d');
  });

  it('4. Menampilkan pratinjau gerbang kesehatan kerja berat dan lembur shift ke-4', () => {
    const nowMs = DEFAULT_GAME_EPOCH_MS + 500_000;
    const { dayIndex } = getGameDayAndHour(nowMs, DEFAULT_GAME_DAY_DURATION_MS, DEFAULT_GAME_EPOCH_MS);

    const char = makeChar({ shiftDayIndex: dayIndex, shiftsToday: 3 });
    const stats: ComputedStats = {
      hunger: 80,
      thirst: 80,
      energy: 70,
      health: 30,
      hygiene: 20,
      mood: 60,
      isCritical: false,
      didFaint: false,
    };
    const living = computeLivingNeedsStatus({ character: char, stats, serverNowMs: nowMs });

    const heavyPreview = previewCurrentJobVitals({
      jobId: 'buruh_pabrik',
      energyCost: 24,
      stats,
      livingStatus: living,
    });
    expect(heavyPreview.startCheck.ok).toBe(false);
    expect(heavyPreview.modifiers.isOvertime).toBe(true);
    expect(heavyPreview.modifiers.lowHygieneReputationDelta).toBe(-1);

    const lightPreview = previewCurrentJobVitals({
      jobId: 'kasir_minimarket',
      energyCost: 16,
      stats,
      livingStatus: living,
    });
    expect(lightPreview.startCheck.ok).toBe(true);
    expect(lightPreview.modifiers.isOvertime).toBe(true);
  });
});
