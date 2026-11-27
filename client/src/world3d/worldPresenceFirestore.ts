import { censorProfanity } from '../../../functions/src/helpers/profanity';
import type {
  CharacterDoc,
  Gender,
  PlayerAnimState,
  RTDBLocalChat,
  RTDBPlayer,
  RTDBPresence,
  ZoneId,
} from '../types/game';
import { normalizeAngleRad } from './vehicles/vehicleMultiplayer';
import { getZoneId } from './worldConstants';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const SAFE_ID_RE = /^[a-zA-Z0-9_-]+$/;
const VALID_ZONES: readonly ZoneId[] = ['cicalengka', 'rancaekek', 'bandung', 'nagreg'];
const VALID_ANIMS: readonly PlayerAnimState[] = ['idle', 'walk', 'driving', 'passenger'];

function safeHex(val: string | undefined, fallback: string): string {
  return val && HEX_COLOR_RE.test(val) ? val : fallback;
}

function safeOptionalId(val: string | null | undefined, maxLen: number): string | undefined {
  if (!val) return undefined;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > maxLen || !SAFE_ID_RE.test(trimmed)) return undefined;
  return trimmed;
}

function safeZone(val: string | undefined): ZoneId {
  return val && (VALID_ZONES as readonly string[]).includes(val)
    ? (val as ZoneId)
    : 'cicalengka';
}

function safeGender(val: string | undefined): Gender {
  return val === 'perempuan' ? 'perempuan' : 'laki-laki';
}

function safeAnim(val: PlayerAnimState | undefined): PlayerAnimState {
  return val && (VALID_ANIMS as readonly string[]).includes(val) ? val : 'idle';
}

export interface BuildWorldPresenceInput {
  character: CharacterDoc;
  x: number;
  y: number;
  z: number;
  rotY: number;
  anim: PlayerAnimState;
  online: boolean;
  inTrain: boolean;
  interiorRoomId?: string | null;
  inHomeId?: string | null;
  inBusinessId?: string | null;
  drivingVehicleId?: string | null;
  passengerVehicleId?: string | null;
  seatIndex?: number;
  chatText?: string | null;
  chatAtMs?: number | null;
  updatedAtValue: unknown;
}

export type WorldPresenceWritePayload = {
  uid: string;
  name: string;
  gender: Gender;
  skinColor: string;
  hairColor: string;
  shirtColor: string;
  pantsColor: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  anim: PlayerAnimState;
  zone: string;
  currentZone: ZoneId;
  online: boolean;
  inTrain: boolean;
  updatedAt: unknown;
  interiorRoomId?: string;
  inHomeId?: string;
  inBusinessId?: string;
  drivingVehicleId?: string;
  passengerVehicleId?: string;
  seatIndex?: number;
  chatText?: string;
  chatAtMs?: number;
};

export function buildWorldPresenceWritePayload(
  input: BuildWorldPresenceInput
): WorldPresenceWritePayload {
  const { character } = input;
  const clampedX = Number(Math.max(-124, Math.min(124, input.x)).toFixed(2));
  const clampedY = Number(Math.max(-5, Math.min(45, input.y)).toFixed(2));
  const clampedZ = Number(Math.max(-124, Math.min(124, input.z)).toFixed(2));
  const normRotY = Number(
    Math.max(-7, Math.min(7, normalizeAngleRad(input.rotY))).toFixed(3)
  );
  const currentZone = safeZone(character.currentZone);
  const rawName = (character.name || 'Warga').trim().slice(0, 32);
  const safeName = rawName.length >= 1 ? rawName : 'Warga';
  const rawZoneLabel = getZoneId(clampedX, clampedZ).slice(0, 32);
  const safeZoneLabel = rawZoneLabel.length >= 1 ? rawZoneLabel : 'stasiun';

  const payload: WorldPresenceWritePayload = {
    uid: character.uid,
    name: safeName,
    gender: safeGender(character.gender),
    skinColor: safeHex(character.skinColor, '#E8B898'),
    hairColor: safeHex(character.hairColor, '#261C15'),
    shirtColor: safeHex(character.shirtColor, '#3B82F6'),
    pantsColor: safeHex(character.pantsColor, '#1E293B'),
    x: clampedX,
    y: clampedY,
    z: clampedZ,
    rotY: normRotY,
    anim: safeAnim(input.anim),
    zone: safeZoneLabel,
    currentZone,
    online: Boolean(input.online),
    inTrain: Boolean(input.inTrain),
    updatedAt: input.updatedAtValue,
  };

  const safeRoom = safeOptionalId(input.interiorRoomId, 80);
  if (safeRoom) payload.interiorRoomId = safeRoom;

  const safeHome = safeOptionalId(input.inHomeId, 64);
  if (safeHome) payload.inHomeId = safeHome;

  const safeBiz = safeOptionalId(input.inBusinessId, 64);
  if (safeBiz) payload.inBusinessId = safeBiz;

  const safeDrive = safeOptionalId(input.drivingVehicleId, 64);
  if (safeDrive) payload.drivingVehicleId = safeDrive;

  const safePass = safeOptionalId(input.passengerVehicleId, 64);
  if (safePass) payload.passengerVehicleId = safePass;

  if (
    typeof input.seatIndex === 'number' &&
    Number.isFinite(input.seatIndex) &&
    input.seatIndex >= 0 &&
    input.seatIndex <= 12
  ) {
    payload.seatIndex = Math.round(input.seatIndex);
  }

  const rawChat = input.chatText?.trim().slice(0, 160);
  const trimmedChat = rawChat ? censorProfanity(rawChat).slice(0, 160) : '';
  if (trimmedChat && typeof input.chatAtMs === 'number' && Number.isFinite(input.chatAtMs) && input.chatAtMs >= 0) {
    payload.chatText = trimmedChat;
    payload.chatAtMs = Math.round(input.chatAtMs);
  }

  return payload;
}

export function extractTimestampMillis(val: unknown, fallbackMs: number): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return fallbackMs;
}

export function mapWorldPresenceDoc(
  docId: string,
  data: Record<string, unknown>,
  fallbackNowMs: number
): {
  uid: string;
  player: RTDBPlayer & { roomId?: string };
  presence: RTDBPresence;
  interiorRoomId: string | null;
  chatMsg: RTDBLocalChat | null;
} | null {
  const uid = typeof data.uid === 'string' && data.uid ? data.uid : docId;
  if (!uid) return null;

  const updatedAtMs = extractTimestampMillis(data.updatedAt, fallbackNowMs);
  const interiorRoomId =
    typeof data.interiorRoomId === 'string' && data.interiorRoomId ? data.interiorRoomId : null;

  const player: RTDBPlayer & { roomId?: string } = {
    uid,
    name: typeof data.name === 'string' ? data.name : 'Warga',
    gender: safeGender(typeof data.gender === 'string' ? data.gender : undefined),
    skinColor: safeHex(typeof data.skinColor === 'string' ? data.skinColor : undefined, '#E8B898'),
    hairColor: safeHex(typeof data.hairColor === 'string' ? data.hairColor : undefined, '#261C15'),
    shirtColor: safeHex(typeof data.shirtColor === 'string' ? data.shirtColor : undefined, '#3B82F6'),
    pantsColor: safeHex(typeof data.pantsColor === 'string' ? data.pantsColor : undefined, '#1E293B'),
    x: typeof data.x === 'number' ? data.x : 0,
    y: typeof data.y === 'number' ? data.y : 0,
    z: typeof data.z === 'number' ? data.z : 0,
    rotY: typeof data.rotY === 'number' ? data.rotY : 0,
    anim: safeAnim(typeof data.anim === 'string' ? (data.anim as PlayerAnimState) : undefined),
    zone: typeof data.zone === 'string' ? data.zone : 'stasiun',
    currentZone: safeZone(typeof data.currentZone === 'string' ? data.currentZone : undefined),
    updatedAt: updatedAtMs,
  };

  if (interiorRoomId) {
    player.roomId = interiorRoomId;
  }
  if (typeof data.seatIndex === 'number') {
    player.seatIndex = data.seatIndex;
  }

  const presence: RTDBPresence = {
    online: data.online !== false,
    lastSeen: updatedAtMs,
    inTrain: Boolean(data.inTrain),
    currentZone: player.currentZone,
    inHomeId: typeof data.inHomeId === 'string' ? data.inHomeId : null,
    inBusinessId: typeof data.inBusinessId === 'string' ? data.inBusinessId : null,
    inInteriorId: interiorRoomId,
    drivingVehicleId: typeof data.drivingVehicleId === 'string' ? data.drivingVehicleId : null,
    passengerVehicleId: typeof data.passengerVehicleId === 'string' ? data.passengerVehicleId : null,
  };

  let chatMsg: RTDBLocalChat | null = null;
  if (typeof data.chatText === 'string' && data.chatText && typeof data.chatAtMs === 'number') {
    chatMsg = {
      senderUid: uid,
      senderName: player.name,
      message: censorProfanity(data.chatText),
      x: player.x,
      z: player.z,
      zone: player.currentZone,
      interiorId: interiorRoomId,
      homeId: typeof data.inHomeId === 'string' && !interiorRoomId ? data.inHomeId : null,
      businessId:
        typeof data.inBusinessId === 'string' && !interiorRoomId && !data.inHomeId
          ? data.inBusinessId
          : null,
      createdAt: data.chatAtMs,
    };
  }

  return { uid, player, presence, interiorRoomId, chatMsg };
}
