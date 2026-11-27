import { censorProfanity } from '../../../functions/src/helpers/profanity';
import type { PlayerAnimState, RTDBPlayer } from '../types/game';
import { distance2D } from './worldConstants';

export const NEARBY_PLAYER_MEET_RADIUS_M = 8.0;
export const NEARBY_PLAYER_HYSTERESIS_M = 1.5;
export const MAX_NEARBY_PLAYER_TARGETS = 6;

export interface NearbyPlayerInfo {
  uid: string;
  name: string;
  distanceMeters: number;
  anim: PlayerAnimState;
  sameVehicle: boolean;
  inSameInterior: boolean;
  latestBubble: string | null;
}

export interface ComputeNearbyPlayersInput {
  myUid: string;
  myX: number;
  myZ: number;
  remotePlayers: RTDBPlayer[];
  interiorRoomId?: string | null;
  blockedUids?: Set<string> | string[];
  sameVehicleUids?: Set<string> | string[];
  previousNearbyUids?: Set<string> | string[];
  localBubbles?: Record<string, string>;
  radiusMeters?: number;
  hysteresisMeters?: number;
  maxTargets?: number;
}

function toSet(val?: Set<string> | string[]): Set<string> | null {
  if (!val) return null;
  if (val instanceof Set) return val.size > 0 ? val : null;
  return val.length > 0 ? new Set(val) : null;
}

export function computeNearbyPlayers(input: ComputeNearbyPlayersInput): NearbyPlayerInfo[] {
  const {
    myUid,
    myX,
    myZ,
    remotePlayers,
    interiorRoomId = null,
    blockedUids,
    sameVehicleUids,
    previousNearbyUids,
    localBubbles = {},
    radiusMeters = NEARBY_PLAYER_MEET_RADIUS_M,
    hysteresisMeters = NEARBY_PLAYER_HYSTERESIS_M,
    maxTargets = MAX_NEARBY_PLAYER_TARGETS,
  } = input;

  const blockedSet = toSet(blockedUids);
  const vehicleSet = toSet(sameVehicleUids);
  const prevSet = toSet(previousNearbyUids);

  const list: NearbyPlayerInfo[] = [];

  for (const p of remotePlayers) {
    if (!p?.uid || p.uid === myUid) continue;
    if (blockedSet?.has(p.uid)) continue;

    const sameVehicle = Boolean(vehicleSet?.has(p.uid));
    const dist = sameVehicle ? 0.8 : distance2D(myX, myZ, p.x, p.z);
    const limit = prevSet?.has(p.uid) ? radiusMeters + hysteresisMeters : radiusMeters;

    if (!sameVehicle && dist > limit) {
      continue;
    }

    const rawBubble = localBubbles[p.uid];
    const latestBubble =
      typeof rawBubble === 'string' && rawBubble.trim().length > 0
        ? censorProfanity(rawBubble.trim())
        : null;

    list.push({
      uid: p.uid,
      name: p.name || 'Warga',
      distanceMeters: Number(dist.toFixed(1)),
      anim: p.anim || 'idle',
      sameVehicle,
      inSameInterior: Boolean(interiorRoomId),
      latestBubble,
    });
  }

  list.sort((a, b) => {
    if (a.sameVehicle !== b.sameVehicle) return a.sameVehicle ? -1 : 1;
    if (Math.abs(a.distanceMeters - b.distanceMeters) > 0.25) {
      return a.distanceMeters - b.distanceMeters;
    }
    return a.name.localeCompare(b.name, 'id');
  });

  return list.length > maxTargets ? list.slice(0, maxTargets) : list;
}

export function buildNearbyPlayersSignature(players: NearbyPlayerInfo[]): string {
  return players
    .map(
      (p) =>
        `${p.uid}:${Math.round(p.distanceMeters)}:${p.sameVehicle ? 1 : 0}:${p.inSameInterior ? 1 : 0}:${p.latestBubble ?? ''}`
    )
    .join('|');
}

export function getMeetingGreetingText(target: NearbyPlayerInfo): string {
  if (target.sameVehicle) {
    return 'Pegangan ya, kita meluncur!';
  }
  const firstWord = (target.name || 'kak').trim().split(/\s+/)[0]?.slice(0, 18) || 'kak';
  return `Halo ${firstWord}!`;
}

export function getMeetingQuickPhrases(sameVehicle: boolean): string[] {
  if (sameVehicle) {
    return ['Pegangan ya!', 'Mau turun di mana?', 'Gas terus!', 'Makasih tumpangannya!'];
  }
  return ['Halo!', 'Lagi ngapain?', 'Mau bareng?', 'Ayo mabar!'];
}
