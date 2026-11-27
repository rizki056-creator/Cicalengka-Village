import chatConfig from '../config/chat.json';

export const PROFANITY_REJECTION_MESSAGE =
  'Pesan mengandung kata kotor atau konten pornografi yang tidak diperbolehkan.';

// Akar kata berat yang aman dicocokkan lintas-spasi walau disisipi spasi/simbol/emoji acak antar huruf
const COLLAPSED_PORN_AND_PROFANITY_ROOTS = [
  // Pornografi & situs dewasa (bebas tabrakan kata normal lintas spasi)
  'bokep',
  'porno',
  'pornografi',
  'pornography',
  'pornhub',
  'xvideos',
  'xhamster',
  'redtube',
  'youporn',
  'onlyfans',
  'hentai',
  'colmek',
  'masturbasi',
  'masturbate',
  'klitoris',
  'dildo',
  'vibrator',
  'blowjob',
  'handjob',
  'titjob',
  'footjob',
  'gangbang',
  'threesome',
  'creampie',
  'cumshot',
  'fapping',
  'pedofil',
  'pedofilia',
  'pedophile',
  'lolicon',
  'shotacon',
  'sodomi',
  'vagina',
  'sperma',
  'kondom',
  'kelentit',
  'kontol',
  'memek',
  'ngentot',
  'ngentod',
  'kentot',
  'ngaceng',
  'ngocok',
  'pelacur',
  'pelacuran',
  'jablay',
  'bispak',
  'mucikari',
  'perkosa',
  'pemerkosa',
  'telanjang',
  'pussy',
  'motherfucker',
  'fucking',
  'fucker',
  'asshole',
  'dickhead',
  'bullshit',
  // Makian & kata kotor berat (Indonesia, Sunda, Jawa, Daerah)
  'jancok',
  'jancuk',
  'dancok',
  'pukimak',
  'pukima',
  'kimak',
  'bangsat',
  'bajingan',
  'goblok',
  'goblog',
  'kampret',
  'brengsek',
  'keparat',
  'bedebah',
  'koplok',
  'belegug',
  'geblek',
  'gebleg',
  'tolol',
  'congor',
  'cangkem',
  'sundala',
  'telaso',
  'pantek',
  'jahanam',
  'laknat',
  'biadab',
  'bencong',
  'gigolo',
  'xnxx',
  'bdsm',
  'jizz',
];

// Kata kotor / pornografi yang dicocokkan pada batas kata (mendukung spasi, titik, leetspeak, imbuhan, & token beremoji)
const BOUNDARY_BLOCKED_WORDS = [
  ...COLLAPSED_PORN_AND_PROFANITY_ROOTS,
  // Pornografi & seksual
  'porn',
  'xxx',
  'nsfw',
  'jav',
  'nude',
  'nudes',
  'naked',
  'horny',
  'seks',
  'seksual',
  'sex',
  'sexy',
  'seksi',
  'anal',
  'orgy',
  'fetish',
  'incest',
  'milf',
  'fap',
  'cum',
  'cock',
  'dick',
  'tits',
  'titties',
  'tit',
  'boobs',
  'boob',
  'clit',
  'rape',
  'rapist',
  'whore',
  'slut',
  'cunt',
  'bitch',
  'fuck',
  'fucked',
  'fuk',
  'fck',
  'shit',
  'ass',
  'penis',
  'bugil',
  'mesum',
  'cabul',
  'pencabulan',
  'cabuli',
  'sange',
  'sangean',
  'sangek',
  'konak',
  'ngewe',
  'ewe',
  'entot',
  'peler',
  'pelir',
  'zakar',
  'peju',
  'mani',
  'itil',
  'tempik',
  'tetek',
  'tete',
  'toket',
  'pentil',
  'nenen',
  'coli',
  'onani',
  'openbo',
  'vcs',
  'psk',
  'lonte',
  'lontay',
  'perek',
  'pecun',
  'germo',
  'bejat',
  'bejad',
  'loli',
  'pantat',
  'bokong',
  // Makian & singkatan kotor
  'anjing',
  'anying',
  'anyink',
  'asu',
  'asw',
  'anjir',
  'anjay',
  'anjrit',
  'anjg',
  'njing',
  'njir',
  'njay',
  'bngst',
  'bgst',
  'bjgn',
  'gblk',
  'kntl',
  'ktl',
  'mmk',
  'ngtd',
  'jnck',
  'bangke',
  'kehed',
  'bacot',
  'bacod',
  'cocot',
  'bego',
  'dongo',
  'bloon',
  'oon',
  'tai',
  'taik',
  'taek',
  'tahi',
  'berak',
  'puki',
  'pante',
  'cuk',
  'cok',
  'coeg',
  'setan',
  'iblis',
  'sialan',
  'kunyuk',
  'banci',
  'maho',
  'homo',
  'lesbi',
];

const PHRASE_BLOCKED_PATTERNS = [
  'open\\s*[._\\-*~]*b[o0]',
  'v[._\\-*~]*c[._\\-*~]*s\\s*(?:yuk|open|murah|bayar|cek|slot|bo)',
  'pap\\s*(?:tt|tete|toket|bugil|naked|nude|susu|nenen)',
  '(?:isap|hisap|remas|pegang)\\s*(?:susu|tete|tetek|toket|nenen)',
  '(?:link|video|vidio|film|foto|gambar|cerita|nonton|download|koleksi)\\s*(?:bokep|porno|porn|mesum|bugil|telanjang|seks|sex|dewasa|18\\+|xxx)',
  '(?:bokep|porno|porn)\\s*(?:indo|jepang|barat|viral|terbaru|anak|sma|smp)',
];

const URL_OR_DOMAIN_RE =
  /(?:https?:\/\/[^\s]+|www\.[^\s]+|[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|id|xyz|site|online|info|tk|me|gg|io|ly|co|porn|xxx|adult|sex|cam)\b(?:\/[^\s]*)?)/gi;

const INVISIBLE_CHARS_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u00AD\u034F\u061C\x00-\x1F\x7F]/g;

const CYRILLIC_OR_HOMOGLYPH_MAP: Record<string, string> = {
  '\u0430': 'a',
  '\u0410': 'a',
  '\u0432': 'b',
  '\u0412': 'b',
  '\u0435': 'e',
  '\u0415': 'e',
  '\u0437': '3',
  '\u0417': '3',
  '\u043a': 'k',
  '\u041a': 'k',
  '\u043c': 'm',
  '\u041c': 'm',
  '\u043d': 'h',
  '\u041d': 'h',
  '\u043e': 'o',
  '\u041e': 'o',
  '\u0440': 'p',
  '\u0420': 'p',
  '\u0441': 'c',
  '\u0421': 'c',
  '\u0442': 't',
  '\u0422': 't',
  '\u0443': 'y',
  '\u0423': 'y',
  '\u0445': 'x',
  '\u0425': 'x',
  '\u0456': 'i',
  '\u0406': 'i',
  '\u0458': 'j',
  '\u0408': 'j',
  '\u04bb': 'h',
  '\u04ba': 'h',
};

function foldSingleChar(ch: string): string {
  const code = ch.charCodeAt(0);
  let normalized = ch;
  if (code >= 0xff01 && code <= 0xff5e) {
    normalized = String.fromCharCode(code - 0xfee0);
  }
  const homoglyph = CYRILLIC_OR_HOMOGLYPH_MAP[normalized];
  if (homoglyph) return homoglyph;
  const nfkd = normalized.normalize('NFKD').replace(/[\u0300-\u036F]/g, '');
  return nfkd.toLowerCase();
}

interface FoldedTextMapping {
  folded: string;
  rawStarts: number[];
  rawEnds: number[];
}

function buildFoldedMapping(input: string): FoldedTextMapping {
  let folded = '';
  const rawStarts: number[] = [];
  const rawEnds: number[] = [];
  let i = 0;

  while (i < input.length) {
    const cp = input.codePointAt(i)!;
    const step = cp > 0xffff ? 2 : 1;
    const slice = input.slice(i, i + step);
    const out = foldSingleChar(slice);
    if (out.length === 0) {
      if (rawEnds.length > 0) {
        rawEnds[rawEnds.length - 1] = i + step;
      }
    } else {
      for (let k = 0; k < out.length; k++) {
        folded += out[k];
        rawStarts.push(i);
        rawEnds.push(i + step);
      }
    }
    i += step;
  }

  return { folded, rawStarts, rawEnds };
}

function normalizeForSpam(input: string): string {
  return buildFoldedMapping(input).folded
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/[@]/g, 'a');
}

function toLeetToken(ch: string, repeat = true): string {
  const q = repeat ? '+' : '';
  const sub: Record<string, string> = {
    a: `[a4@]${q}`,
    b: `[b8]${q}`,
    e: `[e3]${q}`,
    g: `[g96]${q}`,
    i: `[i1!|]${q}`,
    o: `[o0]${q}`,
    s: `[s5$]${q}`,
    t: `[t7+]${q}`,
    z: `[z2]${q}`,
  };
  return sub[ch] || `${ch}${q}`;
}

const SEP_PATTERN = '[\\s._\\-*~+/,|\\\\\':;`^"]*';

function buildFlexibleWordRegex(word: string, allowIndonesianSuffix: boolean): RegExp {
  const letters = word
    .split('')
    .map((ch) => toLeetToken(ch, true))
    .join(SEP_PATTERN);
  const suffix = allowIndonesianSuffix ? '(?:nya|mu|ku|in|an|kan|lah|kah|s|es)?' : '';
  return new RegExp(`(?<![a-z0-9])${letters}${suffix}(?![a-z0-9])`, 'gi');
}

const SHORT_NO_SUFFIX_WORDS = new Set([
  'ass',
  'asu',
  'asw',
  'bh',
  'cok',
  'cuk',
  'cum',
  'ewe',
  'fap',
  'fck',
  'fuk',
  'jav',
  'mani',
  'nsfw',
  'oon',
  'porn',
  'psk',
  'rape',
  'seks',
  'sex',
  'tai',
  'tete',
  'tit',
  'vcs',
  'xxx',
]);

const BOUNDARY_WORD_SET = new Set(BOUNDARY_BLOCKED_WORDS);

const BOUNDARY_REGEXES = Array.from(BOUNDARY_WORD_SET).map((w) => ({
  word: w,
  strict: new RegExp(`\\b${w}\\b`, 'gi'),
  flexible: buildFlexibleWordRegex(w, w.length >= 4 && !SHORT_NO_SUFFIX_WORDS.has(w)),
}));

const PHRASE_REGEXES = PHRASE_BLOCKED_PATTERNS.map(
  (pat) => new RegExp(`(?<![a-z0-9])${pat}(?![a-z0-9])`, 'gi')
);

const COLLAPSED_ROOT_REGEXES = Array.from(new Set(COLLAPSED_PORN_AND_PROFANITY_ROOTS)).map(
  (w) => new RegExp(w, 'g')
);

function findProfanityRawSpans(input: string): Array<[number, number]> {
  if (!input) return [];
  const { folded, rawStarts, rawEnds } = buildFoldedMapping(input);
  if (!folded) return [];

  const spans: Array<[number, number]> = [];
  const pushFoldedSpan = (fStart: number, fEnd: number) => {
    if (fStart >= fEnd || fStart < 0 || fEnd > rawEnds.length) return;
    const rawStart = rawStarts[fStart];
    const rawEnd = rawEnds[fEnd - 1];
    if (rawStart < rawEnd) {
      spans.push([rawStart, rawEnd]);
    }
  };

  for (const { strict, flexible } of BOUNDARY_REGEXES) {
    strict.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = strict.exec(folded)) !== null) {
      pushFoldedSpan(m.index, m.index + m[0].length);
    }
    flexible.lastIndex = 0;
    while ((m = flexible.exec(folded)) !== null) {
      pushFoldedSpan(m.index, m.index + m[0].length);
    }
  }

  for (const phraseRe of PHRASE_REGEXES) {
    phraseRe.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = phraseRe.exec(folded)) !== null) {
      pushFoldedSpan(m.index, m.index + m[0].length);
    }
  }

  // Collapsed scan: tangkap penyisipan emoji/simbol acak seperti k😂o😂n😂t😂o😂l atau b(o)k[e]p
  let collapsed = '';
  const collapsedToFoldedIdx: number[] = [];
  for (let idx = 0; idx < folded.length; idx++) {
    const ch = folded[idx];
    if (/[a-z0-9@!$+|]/.test(ch)) {
      const mapped =
        ch === '0'
          ? 'o'
          : ch === '1' || ch === '!' || ch === '|'
            ? 'i'
            : ch === '3'
              ? 'e'
              : ch === '4' || ch === '@'
                ? 'a'
                : ch === '5' || ch === '$'
                  ? 's'
                  : ch === '7' || ch === '+'
                    ? 't'
                    : ch === '8'
                      ? 'b'
                      : ch === '9' || ch === '6'
                        ? 'g'
                        : ch === '2'
                          ? 'z'
                          : ch;
      if (/[a-z]/.test(mapped)) {
        collapsed += mapped;
        collapsedToFoldedIdx.push(idx);
      }
    }
  }

  if (collapsed.length >= 4) {
    // Kompresi huruf berulang ekstrem di collapsed buffer (mis. "koooontooool" -> tetap bisa kena kalau 2+ huruf,
    // namun pertahankan duplikat ganda valid seperti "xx", "tt", "ll", "oo")
    for (const rootRe of COLLAPSED_ROOT_REGEXES) {
      rootRe.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = rootRe.exec(collapsed)) !== null) {
        const fStart = collapsedToFoldedIdx[m.index];
        const fEnd = collapsedToFoldedIdx[m.index + m[0].length - 1] + 1;
        pushFoldedSpan(fStart, fEnd);
      }
    }

    // Scan ulang versi deduplikasi huruf beruntun (3+ huruf jadi 1, lalu 2+ huruf jadi 1) untuk bypass "k.o.o.n.t.o.l"
    let squashed = '';
    const squashedStartMap: number[] = [];
    const squashedEndMap: number[] = [];
    for (let i = 0; i < collapsed.length; i++) {
      const c = collapsed[i];
      if (squashed.length === 0 || squashed[squashed.length - 1] !== c) {
        squashed += c;
        squashedStartMap.push(collapsedToFoldedIdx[i]);
        squashedEndMap.push(collapsedToFoldedIdx[i] + 1);
      } else {
        squashedEndMap[squashedEndMap.length - 1] = collapsedToFoldedIdx[i] + 1;
      }
    }
    for (const rootRe of COLLAPSED_ROOT_REGEXES) {
      rootRe.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = rootRe.exec(squashed)) !== null) {
        const fStart = squashedStartMap[m.index];
        const fEnd = squashedEndMap[m.index + m[0].length - 1];
        pushFoldedSpan(fStart, fEnd);
      }
    }
  }

  // Per-token collapsed scan (tanpa risiko tabrakan lintas kata, menangkap a😂n😂j😂i😂n😂g / p(e)n[i]s)
  const tokenRe = /\S+/g;
  let tokMatch: RegExpExecArray | null;
  while ((tokMatch = tokenRe.exec(folded)) !== null) {
    const tokStart = tokMatch.index;
    const tokStr = tokMatch[0];
    let tokCollapsed = '';
    let tokSquashed = '';
    for (let i = 0; i < tokStr.length; i++) {
      const ch = tokStr[i];
      const mapped =
        ch === '0'
          ? 'o'
          : ch === '1' || ch === '!' || ch === '|'
            ? 'i'
            : ch === '3'
              ? 'e'
              : ch === '4' || ch === '@'
                ? 'a'
                : ch === '5' || ch === '$'
                  ? 's'
                  : ch === '7' || ch === '+'
                    ? 't'
                    : ch === '8'
                      ? 'b'
                      : ch === '9' || ch === '6'
                        ? 'g'
                        : ch === '2'
                          ? 'z'
                          : ch;
      if (/[a-z]/.test(mapped)) {
        tokCollapsed += mapped;
        if (tokSquashed.length === 0 || tokSquashed[tokSquashed.length - 1] !== mapped) {
          tokSquashed += mapped;
        }
      }
    }
    if (
      (tokCollapsed.length >= 3 && BOUNDARY_WORD_SET.has(tokCollapsed)) ||
      (tokSquashed.length >= 3 && BOUNDARY_WORD_SET.has(tokSquashed))
    ) {
      pushFoldedSpan(tokStart, tokStart + tokStr.length);
    }
  }

  if (spans.length <= 1) return spans;
  spans.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: Array<[number, number]> = [spans[0]];
  for (let i = 1; i < spans.length; i++) {
    const prev = merged[merged.length - 1];
    const cur = spans[i];
    if (cur[0] <= prev[1]) {
      prev[1] = Math.max(prev[1], cur[1]);
    } else {
      merged.push([...cur]);
    }
  }
  return merged;
}

export function censorProfanity(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';
  const stripped = raw.replace(INVISIBLE_CHARS_RE, '');
  const spans = findProfanityRawSpans(stripped);
  if (spans.length === 0) return stripped;

  let out = '';
  let cursor = 0;
  for (const [start, end] of spans) {
    out += stripped.slice(cursor, start);
    const segment = stripped.slice(start, end).replace(/\s+/g, '');
    out += '*'.repeat(Math.max(3, Math.min(16, segment.length)));
    cursor = end;
  }
  out += stripped.slice(cursor);
  return out;
}

export interface SanitizeChatOptions {
  maxLength?: number;
  blockLinks?: boolean;
  rejectAnyLink?: boolean;
  rejectProfanity?: boolean;
}

export function normalizeSpamComparison(message: string): string {
  return normalizeForSpam(message)
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeAndFilterMessage(raw: unknown, opts?: SanitizeChatOptions): string {
  if (typeof raw !== 'string') {
    throw new Error('Pesan harus berupa teks.');
  }

  const maxLen = opts?.maxLength ?? chatConfig.maxMessageLength;
  const blockLinks = opts?.blockLinks ?? chatConfig.blockLinks;

  // Hilangkan karakter kontrol/tak terlihat & spasi berlebih
  const stripped = raw
    .replace(INVISIBLE_CHARS_RE, '')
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
      if (opts?.rejectProfanity && containsProfanity(filtered)) {
        throw new Error(PROFANITY_REJECTION_MESSAGE);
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

  const hadProfanity = containsProfanity(stripped) || containsProfanity(filtered);
  if (opts?.rejectProfanity && hadProfanity) {
    throw new Error(PROFANITY_REJECTION_MESSAGE);
  }

  return censorProfanity(filtered);
}

export function containsProfanity(raw: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const stripped = raw.replace(INVISIBLE_CHARS_RE, '');
  return findProfanityRawSpans(stripped).length > 0;
}
