"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.USERNAME_BODY_RE = exports.DEFAULT_SOCIAL_PRIVACY = exports.DEFAULT_SOCIAL_CONFIG = void 0;
exports.normalizeUsername = normalizeUsername;
exports.validateUsernameFormat = validateUsernameFormat;
exports.buildFriendPairId = buildFriendPairId;
exports.buildDmThreadId = buildDmThreadId;
exports.computeUsernameCooldownRemainingMs = computeUsernameCooldownRemainingMs;
exports.validateGroupName = validateGroupName;
exports.sanitizeSocialMessage = sanitizeSocialMessage;
exports.normalizeSocialPrivacy = normalizeSocialPrivacy;
exports.formatLocationShareToken = formatLocationShareToken;
exports.parseLocationShareToken = parseLocationShareToken;
const social_json_1 = __importDefault(require("../config/social.json"));
const profanity_1 = require("./profanity");
exports.DEFAULT_SOCIAL_CONFIG = social_json_1.default;
exports.DEFAULT_SOCIAL_PRIVACY = {
    searchable: Boolean(social_json_1.default.defaultPrivacy.searchable),
    allowFriendRequests: social_json_1.default.defaultPrivacy.allowFriendRequests === 'none' ? 'none' : 'everyone',
    allowDmFrom: social_json_1.default.defaultPrivacy.allowDmFrom === 'friends' ? 'friends' : 'everyone',
    showOnlineStatus: Boolean(social_json_1.default.defaultPrivacy.showOnlineStatus),
    showZoneActivity: Boolean(social_json_1.default.defaultPrivacy.showZoneActivity),
};
exports.USERNAME_BODY_RE = /^[a-z0-9._]+$/;
function normalizeUsername(raw) {
    if (typeof raw !== 'string')
        return '';
    return raw.trim().replace(/^@+/, '').toLowerCase();
}
function validateUsernameFormat(raw, config = exports.DEFAULT_SOCIAL_CONFIG) {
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
    if (!exports.USERNAME_BODY_RE.test(username)) {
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
    if ((0, profanity_1.containsProfanity)(username.replace(/[._]/g, ' '))) {
        return { ok: false, error: 'Username mengandung kata yang tidak pantas.' };
    }
    return { ok: true, username };
}
function buildFriendPairId(uidA, uidB) {
    return uidA < uidB ? `${uidA}__${uidB}` : `${uidB}__${uidA}`;
}
function buildDmThreadId(uidA, uidB) {
    return buildFriendPairId(uidA, uidB);
}
function computeUsernameCooldownRemainingMs(lastUpdatedAtMs, nowMs, config = exports.DEFAULT_SOCIAL_CONFIG) {
    const last = Number(lastUpdatedAtMs || 0);
    if (last <= 0)
        return 0;
    const elapsed = nowMs - last;
    return elapsed >= config.usernameCooldownMs ? 0 : config.usernameCooldownMs - elapsed;
}
function validateGroupName(raw, config = exports.DEFAULT_SOCIAL_CONFIG) {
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
    if ((0, profanity_1.containsProfanity)(clean)) {
        return { ok: false, error: 'Nama grup mengandung kata yang tidak pantas.' };
    }
    return { ok: true, name: clean };
}
function sanitizeSocialMessage(raw, maxLength) {
    return (0, profanity_1.sanitizeAndFilterMessage)(raw, { maxLength, blockLinks: true, rejectAnyLink: true });
}
function normalizeSocialPrivacy(raw, fallback = exports.DEFAULT_SOCIAL_PRIVACY) {
    const src = (raw && typeof raw === 'object' ? raw : {});
    return {
        searchable: typeof src.searchable === 'boolean' ? src.searchable : fallback.searchable,
        allowFriendRequests: src.allowFriendRequests === 'none' || src.allowFriendRequests === 'everyone'
            ? src.allowFriendRequests
            : fallback.allowFriendRequests,
        allowDmFrom: src.allowDmFrom === 'friends' || src.allowDmFrom === 'everyone'
            ? src.allowDmFrom
            : fallback.allowDmFrom,
        showOnlineStatus: typeof src.showOnlineStatus === 'boolean' ? src.showOnlineStatus : fallback.showOnlineStatus,
        showZoneActivity: typeof src.showZoneActivity === 'boolean' ? src.showZoneActivity : fallback.showZoneActivity,
    };
}
const VALID_ZONES = new Set(['cicalengka', 'rancaekek', 'bandung', 'nagreg']);
function formatLocationShareToken(loc) {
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
function parseLocationShareToken(text) {
    if (typeof text !== 'string')
        return null;
    const match = text.match(/\[LOKASI\|(cicalengka|rancaekek|bandung|nagreg)\|(-?\d+(?:\.\d+)?)\|(-?\d+(?:\.\d+)?)\|([^|\]]{1,60})\]/);
    if (!match)
        return null;
    const x = Number(match[2]);
    const z = Number(match[3]);
    if (!Number.isFinite(x) || !Number.isFinite(z))
        return null;
    return {
        zone: match[1],
        x,
        z,
        label: match[4].trim(),
    };
}
//# sourceMappingURL=social.js.map