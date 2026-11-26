import { describe, expect, it } from 'vitest';
import {
  CUTSCENES_CONFIG,
  CUTSCENE_SETTINGS,
  getCutsceneDef,
  getCutsceneTotalDurationSec,
} from '../cutsceneConfig';
import {
  applyEasing,
  clamp01,
  computeBeatStartTimes,
  evaluateCutsceneFrame,
  sampleVec3Spline,
  shouldPlayOpeningIntro,
} from '../cutsceneEngine';

describe('cutscenes.json config integrity', () => {
  it('defines both opening_cicalengka_v1 and arrival_platform_v1 with bilingual subtitles', () => {
    const opening = getCutsceneDef('opening_cicalengka_v1');
    const arrival = getCutsceneDef('arrival_platform_v1');

    expect(opening.beats.length).toBeGreaterThanOrEqual(5);
    expect(getCutsceneTotalDurationSec(opening)).toBeGreaterThanOrEqual(45);
    expect(getCutsceneTotalDurationSec(opening)).toBeLessThanOrEqual(65);
    expect(arrival.beats.length).toBeGreaterThanOrEqual(1);
    expect(getCutsceneTotalDurationSec(arrival)).toBeGreaterThanOrEqual(4);

    for (const def of [opening, arrival]) {
      for (const beat of def.beats) {
        expect(beat.durationSec).toBeGreaterThan(0);
        expect(beat.camera.posKeyframes.length).toBeGreaterThanOrEqual(1);
        expect(beat.camera.lookAtKeyframes.length).toBeGreaterThanOrEqual(1);
        for (const sub of beat.subtitles) {
          expect(sub.id.trim().length).toBeGreaterThan(0);
          expect(sub.en.trim().length).toBeGreaterThan(0);
          expect(sub.endOffsetSec).toBeGreaterThan(sub.startOffsetSec);
        }
      }
    }
  });

  it('has valid global skip and performance thresholds', () => {
    expect(CUTSCENE_SETTINGS.skipUnlockDelaySec).toBeGreaterThanOrEqual(1.5);
    expect(CUTSCENE_SETTINGS.skipConfirmTimeoutSec).toBeGreaterThanOrEqual(2);
    expect(CUTSCENE_SETTINGS.lowFpsThreshold).toBeGreaterThanOrEqual(18);
    expect(CUTSCENES_CONFIG.version).toBeTruthy();
  });
});

describe('cutsceneEngine math and keyframe evaluation', () => {
  it('clamps progress, easing, and Catmull-Rom splines cleanly', () => {
    expect(clamp01(-0.5)).toBe(0);
    expect(clamp01(1.5)).toBe(1);
    expect(applyEasing(0, 'easeInOutCubic')).toBe(0);
    expect(applyEasing(1, 'easeInOutCubic')).toBe(1);
    expect(applyEasing(0.5, 'easeInOutSine')).toBeCloseTo(0.5, 5);

    const start = sampleVec3Spline(
      [
        [0, 10, 0],
        [10, 20, 10],
        [20, 30, 20],
      ],
      0
    );
    const end = sampleVec3Spline(
      [
        [0, 10, 0],
        [10, 20, 10],
        [20, 30, 20],
      ],
      1
    );
    expect(start).toEqual({ x: 0, y: 10, z: 0 });
    expect(end).toEqual({ x: 20, y: 30, z: 20 });
  });

  it('unlocks skip after skipUnlockDelaySec and transitions across beats accurately', () => {
    const def = getCutsceneDef('opening_cicalengka_v1');
    const starts = computeBeatStartTimes(def);
    expect(starts[0]).toBe(0);
    expect(starts[1]).toBe(def.beats[0].durationSec);

    const frameStart = evaluateCutsceneFrame(def, 0.5, 'id');
    expect(frameStart.canSkip).toBe(false);
    expect(frameStart.beatIndex).toBe(0);
    expect(frameStart.completed).toBe(false);
    expect(frameStart.activeSubtitle).toBeNull(); // subtitle starts at 0.8s

    const frameSub = evaluateCutsceneFrame(def, 2.5, 'id');
    expect(frameSub.canSkip).toBe(true);
    expect(frameSub.activeSubtitle).toContain('KA Komuter');
    expect(frameSub.triggeredAudioCueKeys.some((k) => k.endsWith('train_horn'))).toBe(true);

    const frameEn = evaluateCutsceneFrame(def, starts[1] + 2.0, 'en');
    expect(frameEn.beatIndex).toBe(1);
    expect(frameEn.travelerVisible).toBe(true);
    expect(frameEn.activeSubtitle).toContain('Rp 100,000');

    const total = getCutsceneTotalDurationSec(def);
    const frameEnd = evaluateCutsceneFrame(def, total + 0.5, 'id');
    expect(frameEnd.completed).toBe(true);
    expect(frameEnd.progress).toBe(1);
  });

  it('holds steady camera midpoint under prefers-reduced-motion', () => {
    const def = getCutsceneDef('opening_cicalengka_v1');
    const a = evaluateCutsceneFrame(def, 1.0, 'id', { reducedMotion: true });
    const b = evaluateCutsceneFrame(def, 8.0, 'id', { reducedMotion: true });
    expect(a.camPos).toEqual(b.camPos);
    expect(a.lookAt).toEqual(b.lookAt);
  });

  it('enforces once-per-account opening gating and spares legacy players', () => {
    expect(shouldPlayOpeningIntro({ hasCharacter: false, introSeen: false })).toBe(true);
    expect(shouldPlayOpeningIntro({ hasCharacter: false, introSeen: true })).toBe(false);
    expect(shouldPlayOpeningIntro({ hasCharacter: true, introSeen: false })).toBe(false);
    expect(shouldPlayOpeningIntro({ hasCharacter: true, introSeen: true })).toBe(false);
  });
});
