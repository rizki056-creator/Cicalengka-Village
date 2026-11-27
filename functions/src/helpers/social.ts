import socialConfigJson from '../config/social.json';
import { containsProfanity, sanitizeAndFilterMessage } from './profanity';

export type FriendRequestPolicy = 'everyone' | 'none';
export type DmReceivePolicy = 'everyone' | 'friends';

export interface SocialPrivacySettings {
  searchable: boolean;
  allowFriendRequests: FriendRequestPolicy;
  allowDmFrom: DmReceivePolicy;
  showOnlineStatus: boolean;
  showZoneActivity: boolean;
}

export interface SocialConfig {
  usernameMinLength: number;
  usernameMaxLength: number;
  usernameCooldownMs: number;
  reservedUsernames: string[];
  maxFriends: number;
  maxPendingFriendRequests: number;
  maxSearchResults: number;
  friendRequestCooldownMs: number;
  dmMaxMessageLength: number;
  dmCooldownMs: number;
  dmExpireDays: number;
  dmMessagesLimit: number;
  maxGroupsPerPlayer: number;
  maxGroupMembers: number;
  groupNameMinLength: number;
  groupNameMaxLength: number;
  groupMaxMessageLength: number;
  groupCooldownMs: number;
  typingTtlMs: number;
  privacyUpdateCooldownMs: number;
  maxLocalNotificationsReadKeys: number;
  dmEmojiQuickList: string[];
  defaultPrivacy: {
    searchable: boolean;
    allowFriendRequests: string;
    allowDmFrom: string;
    showOnlineStatus: boolean;
    showZoneActivity: boolean;
  };
  notificationCategories: string[];
}

export const DEFAULT_SOCIAL_CONFIG: SocialConfig = socialConfigJson as SocialConfig;

export const DEFAULT_SOCIAL_PRIVACY: SocialPrivacySettings = {
  searchable: Boolean(socialConfigJson.defaultPrivacy.searchable),
  allowFriendRequests:
    socialConfigJson.defaultPrivacy.allowFriendRequests === 'none' ? 'none' : 'everyone',
  allowDmFrom:
    socialConfigJson.defaultPrivacy.allowDmFrom === 'friends' ? 'friends' : 'everyone',
  showOnlineStatus: Boolean(socialConfigJson.defaultPrivacy.showOnlineStatus),
  showZoneActivity: Boolean(socialConfigJson.defaultPrivacy.showZoneActivity),
};

export const USERNAME_BODY_RE = /^[a-z0-9._]+$/;

export function normalizeUsername(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function validateUsernameFormat(
  raw: unknown,
  config: SocialConfig = DEFAULT_SOCIAL_CONFIG
): { ok: true; username: string } | { ok: false; error: string } {
  const username = normalizeUsername(raw);
  if (!username) {
    return { ok: false, error: 'Username wajib diisi.' };
  }
  if (username.length < config.usernameMinLength || username.length > config.usernameMaxLength) {
    return {
      ok: false,
      error: `Username harus ${config.usernameMinLength}–${config.usernameMaxLength} karakter.`,
    };
  }
  if (!USERNAME_BODY_RE.test(username)) {
    return {
      ok: false,
      error: 'Username hanya boleh memakai huruf kecil (a-z), angka (0-9), titik (.), dan garis bawah (_).',
    };
  }
  if (username.startsWith('.') || username.endsWith('.') || username.includes('..')) {
    return {
      ok: false,
      error: 'Username tidak boleh diawali/diakhiri titik atau memiliki dua titik berurutan.',
    };
  }
  if (config.reservedUsernames.includes(username)) {
    return { ok: false, error: 'Username tersebut tidak tersedia untuk digunakan.' };
  }
  if (containsProfanity(username.replace(/[._]/g, ' '))) {
    return { ok: false, error: 'Username mengandung kata yang tidak pantas.' };
  }
  return { ok: true, username };
}

export function buildFriendPairId(uidA: string, uidB: string): string {
  return uidA < uidB ? `${uidA}__${uidB}` : `${uidB}__${uidA}`;
}

export function buildDmThreadId(uidA: string, uidB: string): string {
  return buildFriendPairId(uidA, uidB);
}

export function computeUsernameCooldownRemainingMs(
  lastUpdatedAtMs: number | undefined,
  nowMs: number,
  config: SocialConfig = DEFAULT_SOCIAL_CONFIG
): number {
  const last = Number(lastUpdatedAtMs || 0);
  if (last <= 0) return 0;
  const elapsed = nowMs - last;
  return elapsed >= config.usernameCooldownMs ? 0 : config.usernameCooldownMs - elapsed;
}

export function validateGroupName(
  raw: unknown,
  config: SocialConfig = DEFAULT_SOCIAL_CONFIG
): { ok: true; name: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Nama grup wajib diisi.' };
  }
  const clean = raw
    .replace(/[\u200B-\u200D\uFEFF\x00-\x1F\x7F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (clean.length < config.groupNameMinLength || clean.length > config.groupNameMaxLength) {
    return {
      ok: false,
      error: `Nama grup harus ${config.groupNameMinLength}–${config.groupNameMaxLength} karakter.`,
    };
  }
  if (containsProfanity(clean)) {
    return { ok: false, error: 'Nama grup mengandung kata yang tidak pantas.' };
  }
  return { ok: true, name: clean };
}

export function sanitizeSocialMessage(raw: unknown, maxLength: number): string {
  return sanitizeAndFilterMessage(raw, {
    maxLength,
    blockLinks: true,
    rejectAnyLink: true,
    rejectProfanity: true,
  });
}

export function normalizeSocialPrivacy(
  raw: unknown,
  fallback: SocialPrivacySettings = DEFAULT_SOCIAL_PRIVACY
): SocialPrivacySettings {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    searchable: typeof src.searchable === 'boolean' ? src.searchable : fallback.searchable,
    allowFriendRequests:
      src.allowFriendRequests === 'none' || src.allowFriendRequests === 'everyone'
        ? src.allowFriendRequests
        : fallback.allowFriendRequests,
    allowDmFrom:
      src.allowDmFrom === 'friends' || src.allowDmFrom === 'everyone'
        ? src.allowDmFrom
        : fallback.allowDmFrom,
    showOnlineStatus:
      typeof src.showOnlineStatus === 'boolean' ? src.showOnlineStatus : fallback.showOnlineStatus,
    showZoneActivity:
      typeof src.showZoneActivity === 'boolean' ? src.showZoneActivity : fallback.showZoneActivity,
  };
}

export interface SharedLocationPayload {
  zone: 'cicalengka' | 'rancaekek' | 'bandung' | 'nagreg';
  x: number;
  z: number;
  label: string;
}

const VALID_ZONES = new Set(['cicalengka', 'rancaekek', 'bandung', 'nagreg']);

export function formatLocationShareToken(loc: SharedLocationPayload): string {
  const safeZone = VALID_ZONES.has(loc.zone) ? loc.zone : 'cicalengka';
  const safeX = Number.isFinite(loc.x) ? Number(loc.x.toFixed(1)) : 0;
  const safeZ = Number.isFinite(loc.z) ? Number(loc.z.toFixed(1)) : 0;
  const cleanLabel = (loc.label || 'Titik Lokasi')
    .replace(/[|\[\]\x00-\x1F\x7F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48);
  return `[LOKASI|${safeZone}|${safeX}|${safeZ}|${cleanLabel || 'Titik Lokasi'}]`;
}

export function parseLocationShareToken(text: string): SharedLocationPayload | null {
  if (typeof text !== 'string') return null;
  const match = text.match(/\[LOKASI\|(cicalengka|rancaekek|bandung|nagreg)\|(-?\d+(?:\.\d+)?)\|(-?\d+(?:\.\d+)?)\|([^|\]]{1,60})\]/);
  if (!match) return null;
  const x = Number(match[2]);
  const z = Number(match[3]);
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  return {
    zone: match[1] as SharedLocationPayload['zone'],
    x,
    z,
    label: match[4].trim(),
  };
}
