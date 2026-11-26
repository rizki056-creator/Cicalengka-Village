export type CutsceneId = 'opening_cicalengka_v1' | 'arrival_platform_v1';

export type CutsceneLocale = 'id' | 'en';

export type CutsceneEasingName =
  | 'linear'
  | 'easeInOutSine'
  | 'easeInOutCubic'
  | 'easeOutQuad'
  | 'easeOutCubic'
  | 'easeInQuad';

export type CutsceneAudioCueId =
  | 'rail_rumble'
  | 'train_horn'
  | 'door_chime'
  | 'town_ambience'
  | 'evening_chime'
  | 'title_chord';

export type Vec3Tuple = [number, number, number];

export interface CutsceneCameraDef {
  snapOnEnter?: boolean;
  fovStart: number;
  fovEnd: number;
  easing: CutsceneEasingName;
  posKeyframes: Vec3Tuple[];
  lookAtKeyframes: Vec3Tuple[];
}

export interface CutsceneTrainDef {
  visible: boolean;
  z: number;
  fromX: number;
  toX: number;
  easing: CutsceneEasingName;
}

export interface CutsceneTravelerDef {
  visible: boolean;
  fromPos: Vec3Tuple;
  toPos: Vec3Tuple;
  rotY: number;
  anim: 'idle' | 'walk';
  arriveStopFraction?: number;
}

export interface CutsceneSubtitleDef {
  startOffsetSec: number;
  endOffsetSec: number;
  id: string;
  en: string;
}

export interface CutsceneTitleOverlayDef {
  startOffsetSec: number;
  endOffsetSec: number;
  eyebrow: string;
  title: string;
  subtitleId: string;
  subtitleEn: string;
}

export interface CutsceneAudioCueDef {
  atOffsetSec: number;
  cue: CutsceneAudioCueId;
}

export interface CutsceneBeatDef {
  id: string;
  durationSec: number;
  fadeInSec: number;
  fadeOutSec: number;
  timeOfDayStartHour: number;
  timeOfDayEndHour: number;
  camera: CutsceneCameraDef;
  train: CutsceneTrainDef;
  traveler: CutsceneTravelerDef;
  warungSmoke?: boolean;
  titleOverlay?: CutsceneTitleOverlayDef;
  subtitles: CutsceneSubtitleDef[];
  audioCues: CutsceneAudioCueDef[];
}

export interface CutsceneDef {
  id: CutsceneId;
  version: string;
  canSkip: boolean;
  hidePlayerDuringPlayback: boolean;
  pausePhysics: boolean;
  autoAdvance: boolean;
  beats: CutsceneBeatDef[];
}

export interface CutsceneSettingsDef {
  skipUnlockDelaySec: number;
  skipConfirmTimeoutSec: number;
  transitionFadeSec: number;
  letterboxHeightDesktopPx: number;
  letterboxHeightMobilePx: number;
  lowFpsThreshold: number;
  defaultFov: number;
  tapHintDelaySec: number;
}

export interface CutscenesConfigFile {
  version: string;
  settings: CutsceneSettingsDef;
  cutscenes: Record<CutsceneId, CutsceneDef>;
}

export interface CutsceneTitleState {
  eyebrow: string;
  title: string;
  subtitle: string;
  opacity: number;
}

export interface CutsceneEvaluatedFrame {
  cutsceneId: CutsceneId;
  elapsedSec: number;
  totalDurationSec: number;
  progress: number;
  beatIndex: number;
  beatCount: number;
  beatId: string;
  beatElapsedSec: number;
  beatProgress: number;
  prevBeatStartSec: number | null;
  nextBeatStartSec: number | null;
  camPos: { x: number; y: number; z: number };
  lookAt: { x: number; y: number; z: number };
  fov: number;
  snapCamera: boolean;
  timeOfDayHour: number;
  fadeOpacity: number;
  activeSubtitle: string | null;
  titleOverlay: CutsceneTitleState | null;
  trainVisible: boolean;
  trainX: number;
  trainZ: number;
  travelerVisible: boolean;
  travelerPos: { x: number; y: number; z: number };
  travelerRotY: number;
  travelerAnim: 'idle' | 'walk';
  warungSmokeVisible: boolean;
  triggeredAudioCueKeys: string[];
  canSkip: boolean;
  completed: boolean;
}
