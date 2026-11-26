import { describe, expect, it } from 'vitest';
import {
  PERFORMANCE_THRESHOLDS,
  QUALITY_PRESETS,
  detectDefaultGraphicsQuality,
  quantizeServerNowMs,
  resolveEffectiveGraphicsProfile,
} from '../performanceConfig';

describe('performanceConfig — presets, adaptive quality & throttling', () => {
  it('maintains monotonic GPU/CPU budgets from low -> medium -> high', () => {
    const { low, medium, high } = QUALITY_PRESETS;

    expect(low.dpr[1]).toBeLessThanOrEqual(medium.dpr[1]);
    expect(medium.dpr[1]).toBeLessThanOrEqual(high.dpr[1]);

    expect(low.shadowMapSize).toBeLessThanOrEqual(medium.shadowMapSize);
    expect(medium.shadowMapSize).toBeLessThanOrEqual(high.shadowMapSize);

    expect(low.shadowFrustumHalf).toBeLessThanOrEqual(medium.shadowFrustumHalf);
    expect(medium.shadowFrustumHalf).toBeLessThanOrEqual(high.shadowFrustumHalf);

    expect(low.maxActivePointLights).toBeLessThanOrEqual(medium.maxActivePointLights);
    expect(medium.maxActivePointLights).toBeLessThanOrEqual(high.maxActivePointLights);
    expect(low.maxActivePointLights).toBe(0);
    expect(medium.maxActivePointLights).toBeLessThanOrEqual(2);

    expect(low.buildingLodCullMultiplier).toBeLessThanOrEqual(medium.buildingLodCullMultiplier);
    expect(medium.buildingLodCullMultiplier).toBeLessThanOrEqual(high.buildingLodCullMultiplier);

    expect(low.labelCullRadiusMeters).toBeLessThanOrEqual(medium.labelCullRadiusMeters);
    expect(medium.labelCullRadiusMeters).toBeLessThanOrEqual(high.labelCullRadiusMeters);

    expect(low.floatingTagRadiusMeters).toBeLessThanOrEqual(medium.floatingTagRadiusMeters);
    expect(medium.floatingTagRadiusMeters).toBeLessThanOrEqual(high.floatingTagRadiusMeters);

    expect(low.maxFloatingTags).toBeLessThanOrEqual(medium.maxFloatingTags);
    expect(medium.maxFloatingTags).toBeLessThanOrEqual(high.maxFloatingTags);

    expect(low.npcMidLodTickIntervalSec).toBeGreaterThanOrEqual(medium.npcMidLodTickIntervalSec);
    expect(medium.npcMidLodTickIntervalSec).toBeGreaterThanOrEqual(high.npcMidLodTickIntervalSec);

    expect(low.trafficSimpleLodTickIntervalSec).toBeGreaterThanOrEqual(
      medium.trafficSimpleLodTickIntervalSec
    );
    expect(medium.trafficSimpleLodTickIntervalSec).toBeGreaterThanOrEqual(
      high.trafficSimpleLodTickIntervalSec
    );

    expect(low.rainStreakMultiplier).toBeLessThanOrEqual(medium.rainStreakMultiplier);
    expect(medium.rainStreakMultiplier).toBeLessThanOrEqual(high.rainStreakMultiplier);
    expect(low.rippleCount).toBeLessThanOrEqual(medium.rippleCount);
    expect(medium.rippleCount).toBeLessThanOrEqual(high.rippleCount);
  });

  it('defines valid threshold constants for frame-skip, quantization, and hardware detection', () => {
    expect(PERFORMANCE_THRESHOLDS.distanceLodSkipFrames).toBeGreaterThanOrEqual(2);
    expect(PERFORMANCE_THRESHOLDS.buildingLodSkipFrames).toBeGreaterThanOrEqual(2);
    expect(PERFORMANCE_THRESHOLDS.idleAnimTickIntervalSec).toBeGreaterThan(0);
    expect(PERFORMANCE_THRESHOLDS.trafficLightEvalIntervalSec).toBeGreaterThan(0);
    expect(PERFORMANCE_THRESHOLDS.serverNowQuantizeMs).toBeGreaterThanOrEqual(1000);
    expect(PERFORMANCE_THRESHOLDS.softwareGlDpr[1]).toBeLessThanOrEqual(1.0);
  });

  it('selects low quality on software WebGL and entry-level mobile devices, medium on mid-range mobile', () => {
    expect(
      detectDefaultGraphicsQuality({
        isMobile: false,
        hardwareConcurrency: 12,
        deviceMemory: 16,
        isSoftwareGl: true,
      })
    ).toBe('low');

    expect(
      detectDefaultGraphicsQuality({
        isMobile: true,
        hardwareConcurrency: 4,
        deviceMemory: 4,
        isSoftwareGl: false,
      })
    ).toBe('low');

    expect(
      detectDefaultGraphicsQuality({
        isMobile: true,
        hardwareConcurrency: 8,
        deviceMemory: 2,
        isSoftwareGl: false,
      })
    ).toBe('low');

    expect(
      detectDefaultGraphicsQuality({
        isMobile: true,
        hardwareConcurrency: 8,
        deviceMemory: 6,
        isSoftwareGl: false,
      })
    ).toBe('medium');

    expect(
      detectDefaultGraphicsQuality({
        isMobile: false,
        hardwareConcurrency: 8,
        deviceMemory: 8,
        isSoftwareGl: false,
      })
    ).toBe('medium');
  });

  it('downgrades GPU-heavy effects safely when software WebGL rasterizer is active', () => {
    const highNormal = resolveEffectiveGraphicsProfile('high', false);
    expect(highNormal.shadowsEnabled).toBe(true);
    expect(highNormal.maxActivePointLights).toBe(6);

    const highSw = resolveEffectiveGraphicsProfile('high', true);
    expect(highSw.dpr).toEqual(PERFORMANCE_THRESHOLDS.softwareGlDpr);
    expect(highSw.antialias).toBe(false);
    expect(highSw.shadowsEnabled).toBe(false);
    expect(highSw.detailShadowsEnabled).toBe(false);
    expect(highSw.maxActivePointLights).toBe(0);
    expect(highSw.enableNightPorchLights).toBe(false);
    expect(highSw.noPointLightNightAmbientBoost).toBeGreaterThan(0);
  });

  it('quantizes serverNowMs into stable buckets so 1s HUD ticks do not thrash 3D world props', () => {
    const base = 1_700_000_000_000;
    const step = PERFORMANCE_THRESHOLDS.serverNowQuantizeMs;

    const first = quantizeServerNowMs(base + 123);
    expect(quantizeServerNowMs(base + 1_123)).toBe(first);
    expect(quantizeServerNowMs(base + 5_900)).toBe(first);
    expect(quantizeServerNowMs(base + step + 50)).toBe(first + step);
  });
});
