import { DEFAULT_NPCS_CONFIG, type NpcDefinition } from '../../firebase/npcDeterminism';
import type { Gender, ZoneId } from '../../types/game';
import type { NpcWorldPositionEntry } from '../NpcCrowd';
import { resolveNpcVisualProfile } from '../assets/CharacterNpcVariants';
import type { HairStyleId, OutfitPresetId } from '../assets/CharacterLowPoly';

export interface MotorCompanionRider {
  id: string;
  name: string;
  role: string;
  gender: Gender;
  skinColor: string;
  hairColor: string;
  shirtColor: string;
  pantsColor: string;
  outfitPreset?: OutfitPresetId;
  hairStyle?: HairStyleId;
  hijabColor?: string;
  hasApron?: boolean;
  hasGlasses?: boolean;
  seatScaleMultiplier: number;
  fromNearbyNpc: boolean;
}

const DEFAULT_FALLBACK_COMPANION_IDS = [
  'npc_teh_neng',
  'npc_kang_ujang',
  'npc_mang_oding',
  'npc_bripka_asep',
] as const;

export const MOTOR_COMPANION_PICKUP_RADIUS_METERS = 14;

export function buildMotorCompanionFromNpcDef(
  def: NpcDefinition,
  fromNearbyNpc: boolean
): MotorCompanionRider {
  const profile = resolveNpcVisualProfile(
    def.role,
    def.gender,
    def.appearance.shirtColor,
    def.appearance.pantsColor
  );
  const cleanName = def.name.replace(/\s*\([^)]*\)\s*$/, '').trim() || def.name;
  return {
    id: def.id,
    name: cleanName,
    role: def.role,
    gender: def.gender,
    skinColor: def.appearance.skinColor,
    hairColor: def.appearance.hairColor,
    shirtColor:
      def.id === 'npc_bu_kokom'
        ? '#4CAF6E'
        : def.id === 'npc_teh_neng'
          ? '#F3C09E'
          : profile.shirtColor,
    pantsColor: profile.pantsColor,
    outfitPreset: profile.outfitPreset,
    hairStyle: profile.hairStyle,
    hijabColor: profile.hijabColor,
    hasApron: profile.hasApron,
    hasGlasses: profile.hasGlasses,
    seatScaleMultiplier: Math.max(0.77, Math.min(1.03, profile.scale || 1)),
    fromNearbyNpc,
  };
}

function getEligibleZoneNpcs(zone: ZoneId): NpcDefinition[] {
  const matching = DEFAULT_NPCS_CONFIG.npcs.filter(
    (n) => (n.zone ?? 'cicalengka') === zone && n.role !== 'anak_sekolah'
  );
  if (matching.length > 0) return matching;
  return DEFAULT_NPCS_CONFIG.npcs.filter((n) => n.role !== 'anak_sekolah');
}

export function pickMotorCompanionPartner(params: {
  zone: ZoneId;
  playerX: number;
  playerZ: number;
  npcWorldPosMap?: Record<string, NpcWorldPositionEntry>;
  excludeCompanionId?: string | null;
}): MotorCompanionRider {
  const { zone, playerX, playerZ, npcWorldPosMap = {}, excludeCompanionId } = params;
  const candidates = getEligibleZoneNpcs(zone);

  let nearestDef: NpcDefinition | null = null;
  let nearestDist = MOTOR_COMPANION_PICKUP_RADIUS_METERS;

  for (const def of candidates) {
    if (excludeCompanionId && def.id === excludeCompanionId) continue;
    const pos = npcWorldPosMap[def.id];
    if (!pos) continue;
    const d = Math.hypot(pos.x - playerX, pos.z - playerZ);
    if (d <= nearestDist) {
      nearestDist = d;
      nearestDef = def;
    }
  }

  if (nearestDef) {
    return buildMotorCompanionFromNpcDef(nearestDef, true);
  }

  const orderedPool: NpcDefinition[] = [];
  for (const id of DEFAULT_FALLBACK_COMPANION_IDS) {
    const found = DEFAULT_NPCS_CONFIG.npcs.find((n) => n.id === id);
    if (found) orderedPool.push(found);
  }
  for (const def of candidates) {
    if (!orderedPool.some((item) => item.id === def.id)) {
      orderedPool.push(def);
    }
  }
  const filteredPool = orderedPool.filter((n) => n.id !== excludeCompanionId);
  const chosen = filteredPool[0] ?? orderedPool[0] ?? DEFAULT_NPCS_CONFIG.npcs[0];
  return buildMotorCompanionFromNpcDef(chosen, false);
}

const BOARD_PHRASES = [
  'Siap! Gas pelan-pelan ya, Kang!',
  'Asik boncengan berdua keliling kota!',
  'Helm aman! Ayo jalan!',
  'Hayu meluncur bareng!',
] as const;

const ALIGHT_PHRASES = [
  'Nuhun pisan tumpangannya!',
  'Makasih ya udah diboncengin!',
  'Hati-hati di jalan lanjutannya!',
] as const;

export function getCompanionBoardPhrase(companionId: string): string {
  let hash = 0;
  for (let i = 0; i < companionId.length; i++) {
    hash = (hash * 31 + companionId.charCodeAt(i)) >>> 0;
  }
  return BOARD_PHRASES[hash % BOARD_PHRASES.length];
}

export function getCompanionAlightPhrase(companionId: string): string {
  let hash = 0;
  for (let i = 0; i < companionId.length; i++) {
    hash = (hash * 17 + companionId.charCodeAt(i)) >>> 0;
  }
  return ALIGHT_PHRASES[hash % ALIGHT_PHRASES.length];
}
