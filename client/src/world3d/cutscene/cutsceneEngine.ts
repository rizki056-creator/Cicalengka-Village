import { getCutsceneTotalDurationSec, CUTSCENE_SETTINGS } from './cutsceneConfig';
import type {
  CutsceneDef,
  CutsceneEasingName,
  CutsceneEvaluatedFrame,
  CutsceneLocale,
  Vec3Tuple,
} from './cutsceneTypes';

export function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  if (v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

export function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function applyEasing(t: number, name: CutsceneEasingName): number {
  const x = clamp01(t);
  switch (name) {
    case 'easeInOutSine':
      return -(Math.cos(Math.PI * x) - 1) / 2;
    case 'easeInOutCubic':
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    case 'easeOutQuad':
      return 1 - (1 - x) * (1 - x);
    case 'easeOutCubic':
      return 1 - Math.pow(1 - x, 3);
    case 'easeInQuad':
      return x * x;
    case 'linear':
    default:
      return x;
  }
}

/**
 * Evaluates a smooth Catmull-Rom spline over an ordered list of 3D keyframes.
 * Falls back cleanly to linear interpolation for 2 points or constant for 1 point.
 */
export function sampleVec3Spline(
  points: Vec3Tuple[],
  rawT: number
): { x: number; y: number; z: number } {
  if (!points || points.length === 0) {
    return { x: 0, y: 5, z: -40 };
  }
  if (points.length === 1) {
    return { x: points[0][0], y: points[0][1], z: points[0][2] };
  }
  const t = clamp01(rawT);
  if (points.length === 2) {
    return {
      x: lerpNum(points[0][0], points[1][0], t),
      y: lerpNum(points[0][1], points[1][1], t),
      z: lerpNum(points[0][2], points[1][2], t),
    };
  }

  const segCount = points.length - 1;
  const scaled = t * segCount;
  const idx = Math.min(segCount - 1, Math.floor(scaled));
  const u = scaled - idx;

  const p0 = points[Math.max(0, idx - 1)];
  const p1 = points[idx];
  const p2 = points[Math.min(points.length - 1, idx + 1)];
  const p3 = points[Math.min(points.length - 1, idx + 2)];

  const u2 = u * u;
  const u3 = u2 * u;

  const catmull = (v0: number, v1: number, v2: number, v3: number) =>
    0.5 *
    (2 * v1 +
      (-v0 + v2) * u +
      (2 * v0 - 5 * v1 + 4 * v2 - v3) * u2 +
      (-v0 + 3 * v1 - 3 * v2 + v3) * u3);

  return {
    x: catmull(p0[0], p1[0], p2[0], p3[0]),
    y: catmull(p0[1], p1[1], p2[1], p3[1]),
    z: catmull(p0[2], p1[2], p2[2], p3[2]),
  };
}

/**
 * Pure policy check for whether the opening cinematic should automatically play.
 * Legacy players (who already have a character) are never forced into the intro,
 * though they can still replay it voluntarily via Settings.
 */
export function shouldPlayOpeningIntro(params: {
  hasCharacter: boolean;
  introSeen: boolean;
}): boolean {
  if (params.hasCharacter) return false;
  return !params.introSeen;
}

export function computeBeatStartTimes(def: CutsceneDef): number[] {
  const starts: number[] = [];
  let accum = 0;
  for (const beat of def.beats) {
    starts.push(accum);
    accum += Math.max(0.1, beat.durationSec);
  }
  return starts;
}

export function evaluateCutsceneFrame(
  def: CutsceneDef,
  rawElapsedSec: number,
  locale: CutsceneLocale,
  options?: { reducedMotion?: boolean; skipUnlockDelaySec?: number }
): CutsceneEvaluatedFrame {
  const totalDurationSec = getCutsceneTotalDurationSec(def);
  const elapsedSec = Math.max(0, Math.min(totalDurationSec, rawElapsedSec));
  const completed = rawElapsedSec >= totalDurationSec;
  const starts = computeBeatStartTimes(def);

  let beatIndex = def.beats.length - 1;
  for (let i = 0; i < def.beats.length; i++) {
    const start = starts[i];
    const end = start + Math.max(0.1, def.beats[i].durationSec);
    if (elapsedSec < end || i === def.beats.length - 1) {
      beatIndex = i;
      break;
    }
  }

  const beat = def.beats[beatIndex];
  const beatStart = starts[beatIndex];
  const beatDur = Math.max(0.1, beat.durationSec);
  const beatElapsedSec = Math.max(0, Math.min(beatDur, elapsedSec - beatStart));
  const rawBeatProgress = clamp01(beatElapsedSec / beatDur);
  const reducedMotion = Boolean(options?.reducedMotion);

  // When reduced-motion is active, hold steady midpoint framing per beat rather than sweeping camera motion.
  const camProgress = reducedMotion ? 0.5 : applyEasing(rawBeatProgress, beat.camera.easing);
  const camPos = sampleVec3Spline(beat.camera.posKeyframes, camProgress);
  const lookAt = sampleVec3Spline(beat.camera.lookAtKeyframes, camProgress);
  const fov = lerpNum(beat.camera.fovStart, beat.camera.fovEnd, camProgress);

  let fadeOpacity = 0;
  if (beat.fadeInSec > 0 && beatElapsedSec < beat.fadeInSec) {
    fadeOpacity = Math.max(fadeOpacity, 1 - beatElapsedSec / beat.fadeInSec);
  }
  const timeToBeatEnd = beatDur - beatElapsedSec;
  if (beat.fadeOutSec > 0 && timeToBeatEnd < beat.fadeOutSec) {
    fadeOpacity = Math.max(fadeOpacity, 1 - timeToBeatEnd / beat.fadeOutSec);
  }
  fadeOpacity = clamp01(fadeOpacity);

  const timeOfDayHour = lerpNum(
    beat.timeOfDayStartHour,
    beat.timeOfDayEndHour,
    rawBeatProgress
  );

  let activeSubtitle: string | null = null;
  for (const sub of beat.subtitles) {
    if (beatElapsedSec >= sub.startOffsetSec && beatElapsedSec <= sub.endOffsetSec) {
      activeSubtitle = locale === 'en' ? sub.en : sub.id;
      break;
    }
  }

  let titleOverlay: CutsceneEvaluatedFrame['titleOverlay'] = null;
  if (beat.titleOverlay) {
    const to = beat.titleOverlay;
    if (beatElapsedSec >= to.startOffsetSec && beatElapsedSec <= to.endOffsetSec) {
      const span = Math.max(0.2, to.endOffsetSec - to.startOffsetSec);
      const localT = beatElapsedSec - to.startOffsetSec;
      const inAlpha = clamp01(localT / Math.min(0.65, span * 0.35));
      const outAlpha = clamp01((to.endOffsetSec - beatElapsedSec) / Math.min(0.45, span * 0.25));
      titleOverlay = {
        eyebrow: to.eyebrow,
        title: to.title,
        subtitle: locale === 'en' ? to.subtitleEn : to.subtitleId,
        opacity: Math.min(inAlpha, outAlpha),
      };
    }
  }

  const trainT = applyEasing(rawBeatProgress, beat.train.easing);
  const trainX = lerpNum(beat.train.fromX, beat.train.toX, trainT);

  const stopFrac = Math.max(0.05, Math.min(1, beat.traveler.arriveStopFraction ?? 1));
  const travelerMoveT = clamp01(rawBeatProgress / stopFrac);
  const travelerPos = {
    x: lerpNum(beat.traveler.fromPos[0], beat.traveler.toPos[0], travelerMoveT),
    y: lerpNum(beat.traveler.fromPos[1], beat.traveler.toPos[1], travelerMoveT),
    z: lerpNum(beat.traveler.fromPos[2], beat.traveler.toPos[2], travelerMoveT),
  };
  const travelerStillMoving =
    beat.traveler.anim === 'walk' && travelerMoveT < 0.995;

  const triggeredAudioCueKeys: string[] = [];
  for (let bIdx = 0; bIdx <= beatIndex; bIdx++) {
    const b = def.beats[bIdx];
    const bStart = starts[bIdx];
    for (let cIdx = 0; cIdx < b.audioCues.length; cIdx++) {
      const cue = b.audioCues[cIdx];
      if (elapsedSec >= bStart + cue.atOffsetSec) {
        triggeredAudioCueKeys.push(`${b.id}:${cIdx}:${cue.cue}`);
      }
    }
  }

  const skipUnlockDelaySec =
    options?.skipUnlockDelaySec ?? CUTSCENE_SETTINGS.skipUnlockDelaySec;
  const canSkip = def.canSkip && elapsedSec >= skipUnlockDelaySec;

  const prevBeatStartSec = beatIndex > 0 ? starts[beatIndex - 1] : null;
  const nextBeatStartSec =
    beatIndex + 1 < def.beats.length ? starts[beatIndex + 1] : null;

  return {
    cutsceneId: def.id,
    elapsedSec,
    totalDurationSec,
    progress: clamp01(elapsedSec / Math.max(0.1, totalDurationSec)),
    beatIndex,
    beatCount: def.beats.length,
    beatId: beat.id,
    beatElapsedSec,
    beatProgress: rawBeatProgress,
    prevBeatStartSec,
    nextBeatStartSec,
    camPos,
    lookAt,
    fov,
    snapCamera: Boolean(beat.camera.snapOnEnter && beatElapsedSec < 0.08),
    timeOfDayHour,
    fadeOpacity,
    activeSubtitle,
    titleOverlay,
    trainVisible: beat.train.visible,
    trainX,
    trainZ: beat.train.z,
    travelerVisible: beat.traveler.visible,
    travelerPos,
    travelerRotY: beat.traveler.rotY,
    travelerAnim: travelerStillMoving ? 'walk' : 'idle',
    warungSmokeVisible: Boolean(beat.warungSmoke),
    triggeredAudioCueKeys,
    canSkip,
    completed,
  };
}
