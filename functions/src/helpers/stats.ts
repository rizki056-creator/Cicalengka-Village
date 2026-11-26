import {
  calculateUnifiedVitals,
  DEFAULT_DECAY_RATES,
  EFFECTIVE_POLICY_VERSION,
  type ComputedSurvivalStats,
  type DecayRates,
  type LazyStatsOptions,
  type StatsSnapshot,
} from './vitals';

export {
  DEFAULT_DECAY_RATES,
  EFFECTIVE_POLICY_VERSION,
  type ComputedSurvivalStats,
  type DecayRates,
  type LazyStatsOptions,
  type StatsSnapshot,
};

/**
 * Menghitung penurunan seluruh status secara lazy per JAM GAME
 * melalui mesin satu pintu di vitals.ts.
 */
export function calculateLazyStats(
  snapshot: StatsSnapshot,
  nowMs: number,
  rates: DecayRates = DEFAULT_DECAY_RATES,
  options: LazyStatsOptions = {}
): ComputedSurvivalStats {
  return calculateUnifiedVitals(snapshot, nowMs, rates, options);
}

export function computeSurvivalStats(
  rawData: Record<string, unknown>,
  nowMs: number,
  options: { homeless?: boolean; isHomeless?: boolean; protectLegacyFaint?: boolean } = {}
): ComputedSurvivalStats {
  const lastCalcRaw = rawData.lastCalculatedAt as { toMillis?: () => number } | number | undefined;
  const lastCalculatedAtMs =
    typeof lastCalcRaw === 'object' && lastCalcRaw !== null && typeof lastCalcRaw.toMillis === 'function'
      ? lastCalcRaw.toMillis()
      : typeof rawData.lastCalculatedAtMs === 'number'
      ? rawData.lastCalculatedAtMs
      : nowMs;

  const policyVersion =
    typeof rawData.policyVersion === 'number' ? rawData.policyVersion : undefined;

  return calculateUnifiedVitals(
    {
      hunger: Number(rawData.hunger ?? 100),
      thirst: Number(rawData.thirst ?? 100),
      energy: Number(rawData.energy ?? 100),
      health: typeof rawData.health === 'number' ? rawData.health : 100,
      hygiene: typeof rawData.hygiene === 'number' ? rawData.hygiene : 100,
      mood: typeof rawData.mood === 'number' ? rawData.mood : 80,
      lastCalculatedAtMs,
      policyVersion,
    },
    nowMs,
    DEFAULT_DECAY_RATES,
    {
      isHomeless: Boolean(options.isHomeless ?? options.homeless),
      protectLegacyFaint:
        options.protectLegacyFaint ?? typeof rawData.policyVersion !== 'number',
    }
  );
}
