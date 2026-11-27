import chatConfig from '../../../functions/src/config/chat.json';
import { censorProfanity } from '../../../functions/src/helpers/profanity';
import type {
  Gender,
  RTDBLocalChat,
  RTDBPlayer,
  RTDBPresence,
  ZoneId,
} from '../types/game';
import { distance2D, REMOTE_PLAYER_CULL_RADIUS } from './worldConstants';

export const REMOTE_PLAYER_STALE_MS = 90_000;
export const LOCAL_CHAT_BUBBLE_RADIUS = chatConfig.localChatRadiusMeters;
export const LOCAL_CHAT_BUBBLE_TTL_MS = chatConfig.localBubbleTtlMs;
export const LOCAL_CHAT_HISTORY_TTL_MS = chatConfig.localChatHistoryTtlMs;
export const LOCAL_CHAT_MAX_HISTORY = chatConfig.maxLocalHistoryItems;

export interface RemotePlayerAppearance {
  uid: string;
  name: string;
  gender: Gender;
  skinColor: string;
  hairColor: string;
  shirtColor: string;
  pantsColor: string;
  currentZone?: ZoneId | string;
  activity?: string;
}

export interface ComputeVisibleRemotePlayersInput {
  myUid: string;
  myZone: ZoneId | string;
  myX: number;
  myZ: number;
  interiorRoomId?: string | null;
  inHomeId?: string | null;
  inBusinessId?: string | null;
  nowMs: number;
  rawPlayers: Record<string, RTDBPlayer>;
  rawInteriorPlayers?: Record<string, RTDBPlayer>;
  presenceMap?: Record<string, RTDBPresence>;
  cullRadiusMeters?: number;
}

export interface ComputeVisibleRemotePlayersResult {
  remotePlayers: RTDBPlayer[];
  onlineCount: number;
  appearances: Record<string, RemotePlayerAppearance>;
  appearanceSignature: string;
}

export function computeVisibleRemotePlayers(
  input: ComputeVisibleRemotePlayersInput
): ComputeVisibleRemotePlayersResult {
  const {
    myUid,
    myZone,
    myX,
    myZ,
    interiorRoomId = null,
    inHomeId = null,
    inBusinessId = null,
    nowMs,
    rawPlayers,
    rawInteriorPlayers = {},
    presenceMap = {},
    cullRadiusMeters = REMOTE_PLAYER_CULL_RADIUS,
  } = input;

  const list: RTDBPlayer[] = [];
  let activeOnline = 1;
  const inPrivateInterior = Boolean(inHomeId || inBusinessId);

  for (const [uid, p] of Object.entries(rawPlayers)) {
    if (uid === myUid) continue;
    const pres = presenceMap[uid];
    if (pres && !pres.online) continue;
    if (nowMs - p.updatedAt > REMOTE_PLAYER_STALE_MS) continue;

    activeOnline += 1;

    if (interiorRoomId || inPrivateInterior) continue;

    const otherZone = p.currentZone || 'cicalengka';
    if (
      otherZone === myZone &&
      !pres?.inTrain &&
      !pres?.inHomeId &&
      !pres?.inBusinessId &&
      !pres?.inInteriorId &&
      distance2D(myX, myZ, p.x, p.z) <= cullRadiusMeters
    ) {
      list.push(p);
    }
  }

  if (interiorRoomId) {
    for (const [uid, ip] of Object.entries(rawInteriorPlayers)) {
      if (uid === myUid) continue;
      const pres = presenceMap[uid];
      if (pres && !pres.online) continue;
      if (nowMs - ip.updatedAt > REMOTE_PLAYER_STALE_MS) continue;
      const roomMatch = (ip as RTDBPlayer & { roomId?: string }).roomId;
      if (roomMatch && roomMatch !== interiorRoomId) continue;
      if (pres?.inInteriorId && pres.inInteriorId !== interiorRoomId) continue;
      list.push(ip);
    }
  }

  const describeActivity = (uid: string, anim?: string): string => {
    const pres = presenceMap[uid];
    if (pres?.inTrain) return 'Di Kereta';
    if (pres?.drivingVehicleId) return 'Mengemudi';
    if (pres?.passengerVehicleId) return 'Menumpang';
    if (pres?.inHomeId) return 'Di Rumah';
    if (pres?.inBusinessId) return 'Di Usaha';
    if (pres?.inInteriorId) return 'Di Bangunan';
    if (anim === 'driving') return 'Mengemudi';
    return 'Di Kota';
  };

  const nextAppEntries: Array<[string, RemotePlayerAppearance]> = [];
  for (const [uid, p] of Object.entries(rawPlayers)) {
    const pres = presenceMap[uid];
    nextAppEntries.push([
      uid,
      {
        uid: p.uid,
        name: p.name,
        gender: p.gender,
        skinColor: p.skinColor,
        hairColor: p.hairColor,
        shirtColor: p.shirtColor,
        pantsColor: p.pantsColor,
        currentZone: p.currentZone || pres?.currentZone || 'cicalengka',
        activity: describeActivity(uid, p.anim),
      },
    ]);
  }
  for (const [uid, ip] of Object.entries(rawInteriorPlayers)) {
    if (rawPlayers[uid]) continue;
    const pres = presenceMap[uid];
    nextAppEntries.push([
      uid,
      {
        uid: ip.uid,
        name: ip.name,
        gender: ip.gender,
        skinColor: ip.skinColor,
        hairColor: ip.hairColor,
        shirtColor: ip.shirtColor,
        pantsColor: ip.pantsColor,
        currentZone: ip.currentZone || pres?.currentZone || 'cicalengka',
        activity: describeActivity(uid, ip.anim),
      },
    ]);
  }

  const appearanceSignature = nextAppEntries
    .map(
      ([, a]) =>
        `${a.uid}:${a.name}:${a.gender}:${a.skinColor}:${a.hairColor}:${a.shirtColor}:${a.pantsColor}:${a.currentZone ?? ''}:${a.activity ?? ''}`
    )
    .sort()
    .join('|');

  return {
    remotePlayers: list,
    onlineCount: activeOnline,
    appearances: Object.fromEntries(nextAppEntries),
    appearanceSignature,
  };
}

export interface LocalChatScopeInput {
  messages: RTDBLocalChat[];
  myX: number;
  myZ: number;
  myZone?: ZoneId | string;
  interiorRoomId?: string | null;
  inHomeId?: string | null;
  inBusinessId?: string | null;
  blockedUids?: Set<string> | string[];
  nowMs: number;
  radiusMeters?: number;
  ttlMs?: number;
  maxItems?: number;
}

export type ComputeLocalChatBubblesInput = LocalChatScopeInput;

function isMessageInLocalScope(
  msg: RTDBLocalChat,
  params: {
    myX: number;
    myZ: number;
    myZone?: ZoneId | string;
    interiorRoomId: string | null;
    inHomeId: string | null;
    inBusinessId: string | null;
    radiusMeters: number;
    blockedSet: Set<string> | null;
  }
): boolean {
  if (params.blockedSet && params.blockedSet.has(msg.senderUid)) {
    return false;
  }
  const sameInterior = (msg.interiorId ?? null) === params.interiorRoomId;
  const sameHome = (msg.homeId ?? null) === params.inHomeId;
  const sameBusiness = (msg.businessId ?? null) === params.inBusinessId;
  if (!sameInterior || !sameHome || !sameBusiness) {
    return false;
  }

  const insideAnySpace = Boolean(params.interiorRoomId || params.inHomeId || params.inBusinessId);
  if (insideAnySpace) {
    return true;
  }

  if (params.myZone && msg.zone && msg.zone !== params.myZone) {
    return false;
  }
  return distance2D(params.myX, params.myZ, msg.x, msg.z) <= params.radiusMeters;
}

export function computeLocalChatBubbles(
  input: ComputeLocalChatBubblesInput
): Record<string, string> {
  const {
    messages,
    myX,
    myZ,
    myZone,
    interiorRoomId = null,
    inHomeId = null,
    inBusinessId = null,
    blockedUids,
    nowMs,
    radiusMeters = LOCAL_CHAT_BUBBLE_RADIUS,
    ttlMs = LOCAL_CHAT_BUBBLE_TTL_MS,
  } = input;

  const blockedSet =
    blockedUids instanceof Set
      ? blockedUids
      : Array.isArray(blockedUids) && blockedUids.length > 0
        ? new Set(blockedUids)
        : null;

  const bubbles: Record<string, string> = {};
  const sorted = [...messages].sort((a, b) => a.createdAt - b.createdAt);

  for (const msg of sorted) {
    if (nowMs - msg.createdAt > ttlMs) continue;
    if (
      isMessageInLocalScope(msg, {
        myX,
        myZ,
        myZone,
        interiorRoomId,
        inHomeId,
        inBusinessId,
        radiusMeters,
        blockedSet,
      })
    ) {
      bubbles[msg.senderUid] = censorProfanity(msg.message);
    }
  }

  return bubbles;
}

export function computeVisibleLocalChatHistory(input: LocalChatScopeInput): RTDBLocalChat[] {
  const {
    messages,
    myX,
    myZ,
    myZone,
    interiorRoomId = null,
    inHomeId = null,
    inBusinessId = null,
    blockedUids,
    nowMs,
    radiusMeters = LOCAL_CHAT_BUBBLE_RADIUS,
    ttlMs = LOCAL_CHAT_HISTORY_TTL_MS,
    maxItems = LOCAL_CHAT_MAX_HISTORY,
  } = input;

  const blockedSet =
    blockedUids instanceof Set
      ? blockedUids
      : Array.isArray(blockedUids) && blockedUids.length > 0
        ? new Set(blockedUids)
        : null;

  const sorted = [...messages].sort((a, b) => a.createdAt - b.createdAt);
  const seenKeys = new Set<string>();
  const filtered: RTDBLocalChat[] = [];

  for (const msg of sorted) {
    if (nowMs - msg.createdAt > ttlMs) continue;
    if (
      !isMessageInLocalScope(msg, {
        myX,
        myZ,
        myZone,
        interiorRoomId,
        inHomeId,
        inBusinessId,
        radiusMeters,
        blockedSet,
      })
    ) {
      continue;
    }
    const dedupKey = msg.clientMsgId
      ? `c:${msg.senderUid}:${msg.clientMsgId}`
      : msg.id
        ? `id:${msg.id}`
        : `m:${msg.senderUid}:${msg.createdAt}:${msg.message}`;
    if (seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey);
    filtered.push({ ...msg, message: censorProfanity(msg.message) });
  }

  return filtered.length > maxItems ? filtered.slice(-maxItems) : filtered;
}
