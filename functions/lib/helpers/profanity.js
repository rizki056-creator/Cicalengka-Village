"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeSpamComparison = normalizeSpamComparison;
exports.sanitizeAndFilterMessage = sanitizeAndFilterMessage;
exports.containsProfanity = containsProfanity;
const chat_json_1 = __importDefault(require("../config/chat.json"));
// Filter kata kasar & spam (Indonesia & Sunda) untuk menjaga chat tetap kondusif
const BLOCKED_WORDS = [
    'anjing',
    'anjir',
    'anjay',
    'bangsat',
    'bajingan',
    'goblok',
    'goblog',
    'tolol',
    'bego',
    'kontol',
    'memek',
    'ngentot',
    'entot',
    'asu',
    'anying',
    'kehed',
    'koplok',
    'sialan',
    'jancok',
    'jancuk',
    'perek',
    'lonte',
    'jablay',
    'pecun',
    'kimak',
    'puki',
    'bangke',
    'bedebah',
];
const URL_OR_DOMAIN_RE = /(?:https?:\/\/[^\s]+|www\.[^\s]+|[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|id|xyz|site|online|info|tk|me|gg|io|ly|co)\b(?:\/[^\s]*)?)/gi;
function normalizeForMatch(input) {
    return input
        .toLowerCase()
        .replace(/0/g, 'o')
        .replace(/1/g, 'i')
        .replace(/3/g, 'e')
        .replace(/4/g, 'a')
        .replace(/5/g, 's')
        .replace(/7/g, 't')
        .replace(/[@]/g, 'a');
}
function buildFlexibleWordRegex(word) {
    const letters = word
        .split('')
        .map((ch) => {
        const sub = {
            a: '[a4@]+',
            e: '[e3]+',
            i: '[i1!]+',
            o: '[o0]+',
            s: '[s5$]+',
            t: '[t7]+',
        };
        return sub[ch] || `${ch}+`;
    })
        .join('[\\s._\\-*]*');
    return new RegExp(`(?<![a-z0-9])${letters}(?![a-z0-9])`, 'gi');
}
const WORD_REGEXES = BLOCKED_WORDS.map((w) => ({
    word: w,
    strict: new RegExp(`\\b${w}\\b`, 'gi'),
    flexible: buildFlexibleWordRegex(w),
}));
function normalizeSpamComparison(message) {
    return normalizeForMatch(message)
        .replace(/[^a-z0-9\s]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}
function sanitizeAndFilterMessage(raw, opts) {
    if (typeof raw !== 'string') {
        throw new Error('Pesan harus berupa teks.');
    }
    const maxLen = opts?.maxLength ?? chat_json_1.default.maxMessageLength;
    const blockLinks = opts?.blockLinks ?? chat_json_1.default.blockLinks;
    // Hilangkan karakter kontrol & spasi berlebih
    const stripped = raw
        .replace(/[\u200B-\u200D\uFEFF\x00-\x1F\x7F]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    if (stripped.length < 1 || stripped.length > maxLen) {
        throw new Error(`Panjang pesan harus 1 hingga ${maxLen} karakter.`);
    }
    let filtered = stripped;
    if (blockLinks) {
        URL_OR_DOMAIN_RE.lastIndex = 0;
        if (URL_OR_DOMAIN_RE.test(filtered)) {
            if (opts?.rejectAnyLink) {
                throw new Error('Tautan atau promosi URL tidak diperbolehkan di chat.');
            }
            URL_OR_DOMAIN_RE.lastIndex = 0;
            const replaced = filtered.replace(URL_OR_DOMAIN_RE, '[tautan]').trim();
            if (!replaced || replaced === '[tautan]') {
                throw new Error('Tautan atau promosi URL tidak diperbolehkan di chat.');
            }
            filtered = replaced;
        }
    }
    // Batasi pengulangan huruf ekstrem seperti "aaaaaaaaaaaaaaa" -> maksimal 4 huruf beruntun
    filtered = filtered.replace(/(.)\1{4,}/gu, '$1$1$1$1');
    for (const { strict, flexible } of WORD_REGEXES) {
        strict.lastIndex = 0;
        filtered = filtered.replace(strict, (match) => '*'.repeat(match.length));
        flexible.lastIndex = 0;
        filtered = filtered.replace(flexible, (match) => '*'.repeat(Math.max(3, match.replace(/\s+/g, '').length)));
    }
    return filtered;
}
function containsProfanity(raw) {
    if (!raw || typeof raw !== 'string')
        return false;
    for (const { strict, flexible } of WORD_REGEXES) {
        strict.lastIndex = 0;
        if (strict.test(raw))
            return true;
        flexible.lastIndex = 0;
        if (flexible.test(raw))
            return true;
    }
    return false;
}
//# sourceMappingURL=profanity.js.map