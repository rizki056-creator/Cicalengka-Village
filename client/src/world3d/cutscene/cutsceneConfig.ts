import rawCutscenes from '../../../../functions/src/config/cutscenes.json';
import type { CutsceneDef, CutsceneId, CutscenesConfigFile, CutsceneSettingsDef } from './cutsceneTypes';

export const CUTSCENES_CONFIG = rawCutscenes as CutscenesConfigFile;

export const CUTSCENE_SETTINGS: CutsceneSettingsDef = CUTSCENES_CONFIG.settings;

export function getCutsceneDef(id: CutsceneId): CutsceneDef {
  return CUTSCENES_CONFIG.cutscenes[id];
}

export function getCutsceneTotalDurationSec(def: CutsceneDef): number {
  return def.beats.reduce((sum, b) => sum + Math.max(0.1, b.durationSec), 0);
}
