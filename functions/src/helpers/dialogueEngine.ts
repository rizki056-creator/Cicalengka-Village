import dialoguesConfigJson from '../config/dialogues.json';

export type DialogueTimeOfDay = 'pagi' | 'siang' | 'sore' | 'malam';
export type DialogueWeather = 'cerah' | 'mendung' | 'hujan';

export interface DialogueQuestRequirement {
  questId: string;
  status: 'active' | 'completed' | 'none';
}

export interface DialogueCondition {
  timeOfDay?: DialogueTimeOfDay[];
  weather?: DialogueWeather[];
  minAffinity?: number;
  maxAffinity?: number;
  minReputation?: number;
  maxReputation?: number;
  minWanted?: number;
  maxWanted?: number;
  minMoney?: number;
  requiredJobIds?: string[];
  excludedJobIds?: string[];
  requiredFlags?: string[];
  excludedFlags?: string[];
  requiredQuestStatus?: DialogueQuestRequirement;
}

export interface DialogueEffects {
  affinityDelta?: number;
  setFlags?: string[];
  clearFlags?: string[];
  uiHint?: string;
  actionTrigger?: string;
  summaryNote?: string;
}

export interface DialogueChoice {
  id: string;
  label: string;
  nextNodeId: string | null;
  condition?: DialogueCondition;
  effects?: DialogueEffects;
}

export interface ConditionalNodeText {
  condition: DialogueCondition;
  text: string;
  textVariants?: string[];
}

export interface DialogueNode {
  id: string;
  text: string;
  textVariants?: string[];
  conditionalTexts?: ConditionalNodeText[];
  choices: DialogueChoice[];
  endDialogue?: boolean;
}

export interface DialogueTree {
  id: string;
  rootNodeId: string;
  nodes: Record<string, DialogueNode>;
}

export interface DialogueBundleConfig {
  affinityGainCooldownMs: number;
  maxAffinityDeltaPerChoice: number;
  memoryRetentionDays: number;
  maxFlagsPerNpcMemory: number;
  maxSummaryChars: number;
  roleTrees: Record<string, DialogueTree>;
  npcTrees: Record<string, DialogueTree>;
}

export interface DialogueEvalContext {
  npcId?: string;
  npcName: string;
  npcRole: string;
  npcActivity?: string;
  activity?: string;
  personality?: string;
  zoneTag?: string;
  playerName: string;
  playerJobId?: string | null;
  playerJobTitle?: string;
  playerReputation?: number;
  playerWantedLevel: number;
  playerMoney?: number;
  playerHealth?: number;
  isJailed?: boolean;
  affinity: number;
  flags?: string[];
  questStatuses?: Record<string, 'active' | 'completed'>;
  dayIndex?: number;
  timeOfDay: DialogueTimeOfDay;
  weather: DialogueWeather;
}

export interface RenderedDialogueChoice {
  id: string;
  label: string;
  nextNodeId: string | null;
  uiHint?: string;
  actionTrigger?: string;
}

export interface RenderedDialogueNode {
  treeId: string;
  nodeId: string;
  text: string;
  choices: RenderedDialogueChoice[];
  endDialogue: boolean;
}

export const DEFAULT_DIALOGUES_CONFIG: DialogueBundleConfig =
  dialoguesConfigJson as unknown as DialogueBundleConfig;

export function getDialogueTimeOfDay(gameHour: number): DialogueTimeOfDay {
  const h = ((Math.floor(gameHour) % 24) + 24) % 24;
  if (h >= 5 && h < 11) return 'pagi';
  if (h >= 11 && h < 15) return 'siang';
  if (h >= 15 && h < 18) return 'sore';
  return 'malam';
}

export function getDeterministicWeather(daySeed: number, gameHour: number): DialogueWeather {
  const block = Math.floor((((gameHour % 24) + 24) % 24) / 6);
  const slotHash = Math.abs((daySeed * 31 + block * 17) % 10);
  if (slotHash <= 1) return 'hujan';
  if (slotHash <= 4) return 'mendung';
  return 'cerah';
}

export function formatWeatherLabel(weather: DialogueWeather): string {
  if (weather === 'hujan') return 'hujan rintik';
  if (weather === 'mendung') return 'mendung sejuk';
  return 'cerah bersahabat';
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function resolveTreeForNpc(
  npcId: string,
  role: string,
  bundle: DialogueBundleConfig = DEFAULT_DIALOGUES_CONFIG
): DialogueTree {
  return (
    bundle.npcTrees?.[npcId] ||
    bundle.roleTrees?.[role] ||
    bundle.roleTrees?.default
  );
}

export function evaluateDialogueCondition(
  cond: DialogueCondition | undefined,
  ctx: DialogueEvalContext
): boolean {
  if (!cond) return true;
  if (cond.timeOfDay && cond.timeOfDay.length > 0 && !cond.timeOfDay.includes(ctx.timeOfDay)) {
    return false;
  }
  if (cond.weather && cond.weather.length > 0 && !cond.weather.includes(ctx.weather)) {
    return false;
  }
  if (typeof cond.minAffinity === 'number' && ctx.affinity < cond.minAffinity) return false;
  if (typeof cond.maxAffinity === 'number' && ctx.affinity > cond.maxAffinity) return false;
  const rep = ctx.playerReputation ?? 50;
  const money = ctx.playerMoney ?? 0;
  if (typeof cond.minReputation === 'number' && rep < cond.minReputation) {
    return false;
  }
  if (typeof cond.maxReputation === 'number' && rep > cond.maxReputation) {
    return false;
  }
  if (typeof cond.minWanted === 'number' && ctx.playerWantedLevel < cond.minWanted) return false;
  if (typeof cond.maxWanted === 'number' && ctx.playerWantedLevel > cond.maxWanted) return false;
  if (typeof cond.minMoney === 'number' && money < cond.minMoney) return false;

  if (cond.requiredJobIds && cond.requiredJobIds.length > 0) {
    if (!ctx.playerJobId || !cond.requiredJobIds.includes(ctx.playerJobId)) return false;
  }
  if (cond.excludedJobIds && cond.excludedJobIds.length > 0) {
    if (ctx.playerJobId && cond.excludedJobIds.includes(ctx.playerJobId)) return false;
  }

  const flagSet = new Set(ctx.flags ?? []);
  if (cond.requiredFlags && cond.requiredFlags.some((f) => !flagSet.has(f))) return false;
  if (cond.excludedFlags && cond.excludedFlags.some((f) => flagSet.has(f))) return false;

  if (cond.requiredQuestStatus) {
    const actual = ctx.questStatuses?.[cond.requiredQuestStatus.questId] ?? 'none';
    if (actual !== cond.requiredQuestStatus.status) return false;
  }

  return true;
}

export function pickDeterministicVariant(
  variants: string[] | undefined,
  fallbackText: string,
  dayIndex: number,
  npcId: string,
  nodeId: string
): string {
  if (!variants || variants.length === 0) return fallbackText;
  const idx = hashString(`${dayIndex}:${npcId}:${nodeId}`) % variants.length;
  return variants[idx] || fallbackText;
}

export function interpolateDialogueTemplate(
  template: string,
  ctx: DialogueEvalContext
): string {
  const rawAct = ctx.npcActivity || ctx.activity || 'aktivitas';
  const rawZone = ctx.zoneTag || 'cicalengka';
  const vars: Record<string, string> = {
    playerName: ctx.playerName || 'Warga',
    npcName: ctx.npcName || 'Warga',
    npcActivity: rawAct.replace(/_/g, ' '),
    zoneTag: rawZone.replace(/_/g, ' '),
    weatherLabel: formatWeatherLabel(ctx.weather),
    timeOfDay: ctx.timeOfDay,
    affinity: String(ctx.affinity ?? 50),
    playerJob: ctx.playerJobTitle || 'Warga Umum',
  };
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, key: string) => vars[key] ?? '');
}

export function renderDialogueNode(
  tree: DialogueTree,
  nodeId: string | undefined,
  ctx: DialogueEvalContext
): RenderedDialogueNode {
  const targetId = nodeId && tree.nodes[nodeId] ? nodeId : tree.rootNodeId;
  const node = tree.nodes[targetId] || tree.nodes[tree.rootNodeId];
  const dayIndex = ctx.dayIndex ?? 0;
  const safeNpcId = ctx.npcId || ctx.npcName || 'npc';

  let rawText = pickDeterministicVariant(
    node.textVariants,
    node.text,
    dayIndex,
    safeNpcId,
    node.id
  );

  if (node.conditionalTexts && node.conditionalTexts.length > 0) {
    for (const ct of node.conditionalTexts) {
      if (evaluateDialogueCondition(ct.condition, ctx)) {
        rawText = pickDeterministicVariant(
          ct.textVariants,
          ct.text,
          dayIndex,
          safeNpcId,
          `${node.id}_cond`
        );
        break;
      }
    }
  }

  const availableChoices: RenderedDialogueChoice[] = (node.choices || [])
    .filter((ch) => evaluateDialogueCondition(ch.condition, ctx))
    .map((ch) => ({
      id: ch.id,
      label: interpolateDialogueTemplate(ch.label, ctx),
      nextNodeId: ch.nextNodeId,
      ...(ch.effects?.uiHint ? { uiHint: ch.effects.uiHint } : {}),
      ...(ch.effects?.actionTrigger ? { actionTrigger: ch.effects.actionTrigger } : {}),
    }));

  return {
    treeId: tree.id,
    nodeId: node.id,
    text: interpolateDialogueTemplate(rawText, ctx),
    choices: availableChoices,
    endDialogue: Boolean(node.endDialogue) || (availableChoices.length === 0 && node.choices.length === 0),
  };
}

export function generateNpcFreeChatReply(
  ctx: DialogueEvalContext,
  rawMessage: string
): {
  reply: string;
  affinityDelta: number;
  summaryNote: string;
} {
  const msg = rawMessage.trim();
  const low = msg.toLowerCase();
  const zoneLabel = (ctx.zoneTag || 'cicalengka').replace(/_/g, ' ');
  const actLabel = (ctx.npcActivity || ctx.activity || 'aktivitas').replace(/_/g, ' ');
  const weatherText = formatWeatherLabel(ctx.weather);

  if (/(halo|hai|hei|assalam|selamat|pagi|siang|sore|malam|permisi|punten|sampurasun)/i.test(low)) {
    const greetPrefix = /assalam/i.test(low)
      ? `Wa'alaikumsalam, ${ctx.playerName}!`
      : /punten|sampurasun/i.test(low)
        ? `Rampes, ${ctx.playerName}!`
        : `Halo juga, ${ctx.playerName}!`;
    return {
      reply: `${greetPrefix} Cuaca ${ctx.timeOfDay} ini ${weatherText}. Saya lagi ${actLabel} di sekitar ${zoneLabel}. Ada yang mau ditanyakan?`,
      affinityDelta: 1,
      summaryNote: `Menyapa ramah (${ctx.timeOfDay})`,
    };
  }

  if (/(sakit|puskesmas|klinik|obat|sehat|luka|tabrak|kecelakaan|pingsan|rumah sakit)/i.test(low)) {
    return {
      reply: `Kalau badan terasa kurang fit atau habis tertabrak kendaraan, langsung saja ke Puskesmas Cicalengka atau Klinik Medika ya, ${ctx.playerName}. Jangan lupa jaga makan & istirahat!`,
      affinityDelta: 1,
      summaryNote: 'Membahas kesehatan & Puskesmas',
    };
  }

  if (/(kerja|lowongan|gaji|uang|duit|cari kerja|shift|ojek|kurir|pabrik)/i.test(low)) {
    return {
      reply: `Untuk cari penghasilan di Cicalengka, ${ctx.playerName} bisa ambil shift kerja di menu Kerja (seperti Kasir, Kurir, Pabrik, atau Ojek), atau cek misi warga dari saya di tab Layanan.`,
      affinityDelta: 1,
      summaryNote: 'Diskusi soal pekerjaan',
    };
  }

  if (/(beli|jual|warung|makan|minum|lapar|haus|harga|pasar|dagang)/i.test(low)) {
    const shopHint = ['pedagang', 'pedagang_grosir', 'petani'].includes(ctx.npcRole)
      ? 'Kebetulan saya bawa stok dagangan, cek saja tab Layanan & Dagang!'
      : 'Kalau lapar atau haus, Warung Teh Neng dan Pasar Sehat selalu ramai di pusat Cicalengka.';
    return {
      reply: `${shopHint} Harga kebutuhan pokok hari ini cukup stabil kok, ${ctx.playerName}.`,
      affinityDelta: 1,
      summaryNote: 'Tanya dagangan & kebutuhan',
    };
  }

  if (/(rumah|kos|kontrak|sewa|kavling|tanah|kpr|properti|bangun)/i.test(low)) {
    return {
      reply: `Kalau urusan kos, kontrakan, atau beli tanah kavling, cek Bursa Properti, Kantor Desa untuk IMB, dan Bank Priangan untuk simulasi KPR ya, ${ctx.playerName}.`,
      affinityDelta: 1,
      summaryNote: 'Bertanya soal hunian/properti',
    };
  }

  if (/(polisi|aman|tilang|maling|jahat|hukum|penjara|lalu lintas|macet|motor|mobil)/i.test(low)) {
    return {
      reply: `Lalu lintas Cicalengka ${ctx.timeOfDay} ini lumayan ramai, hati-hati saat menyeberang jalan! Kalau ada pelanggaran atau laporan darurat, Polsek Cicalengka selalu siap.`,
      affinityDelta: 1,
      summaryNote: 'Membahas keamanan & lalu lintas',
    };
  }

  if (/(quest|misi|tugas|bantu|tolong)/i.test(low)) {
    return {
      reply: `Kalau mau bantu warga atau ambil tugas harian, buka saja tab Layanan & Dagang di atas obrolan ini ya, ${ctx.playerName}!`,
      affinityDelta: 1,
      summaryNote: 'Menanyakan tugas warga',
    };
  }

  if (/(kabar|apa kabar|gimana|sibuk|lagi ngapain)/i.test(low)) {
    return {
      reply: `Alhamdulillah baik, ${ctx.playerName}. Sekarang lagi fokus ${actLabel}. ${ctx.playerJobTitle && ctx.playerJobTitle !== 'Warga Umum' ? `Semangat juga ya kerjanya sebagai ${ctx.playerJobTitle}!` : 'Semoga harimu lancar!'}`,
      affinityDelta: 1,
      summaryNote: 'Bertanya kabar harian',
    };
  }

  const roleFlavor =
    ctx.npcRole === 'polisi_patroli' || ctx.npcRole === 'polisi_atasan'
      ? 'Tetap patuhi rambu dan hati-hati di jalan raya ya.'
      : ctx.npcRole === 'pedagang' || ctx.npcRole === 'pedagang_grosir'
        ? 'Kalau butuh bahan atau camilan, mampir saja ke lapak.'
        : ctx.npcRole === 'petani'
          ? 'Hasil kebun hari ini lumayan segar berkat cuaca sekitar.'
          : 'Senang bisa ngobrol langsung dengan warga sekitar.';

  const shortEcho = msg.length > 48 ? `${msg.slice(0, 45)}...` : msg;
  return {
    reply: `Oh soal "${shortEcho}", saya dengar kok, ${ctx.playerName}. Di sekitar ${zoneLabel} ${ctx.timeOfDay} ini suasananya ${weatherText}. ${roleFlavor}`,
    affinityDelta: 1,
    summaryNote: `Ngobrol: ${shortEcho.slice(0, 36)}`,
  };
}

export interface DialogueValidationReport {
  valid: boolean;
  errors: string[];
  warnings: string[];
  stats: {
    treeCount: number;
    nodeCount: number;
    choiceCount: number;
  };
}

export function validateDialogueBundle(
  bundle: DialogueBundleConfig,
  npcs: Array<{ id: string; role: string }>,
  validQuestIds: Set<string>
): DialogueValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const allTrees: DialogueTree[] = [
    ...Object.values(bundle.roleTrees || {}),
    ...Object.values(bundle.npcTrees || {}),
  ];

  let nodeCount = 0;
  let choiceCount = 0;

  if (!bundle.roleTrees?.default) {
    errors.push('roleTrees.default wajib tersedia sebagai fallback pohon dialog.');
  }

  for (const npc of npcs) {
    const resolved = resolveTreeForNpc(npc.id, npc.role, bundle);
    if (!resolved) {
      errors.push(`NPC ${npc.id} (role=${npc.role}) tidak memiliki pohon dialog.`);
    }
  }

  for (const tree of allTrees) {
    if (!tree.id || !tree.rootNodeId || !tree.nodes) {
      errors.push(`Pohon dialog tidak lengkap: ${JSON.stringify(tree?.id)}`);
      continue;
    }
    if (!tree.nodes[tree.rootNodeId]) {
      errors.push(`Tree ${tree.id}: rootNodeId "${tree.rootNodeId}" tidak ditemukan.`);
      continue;
    }

    const visited = new Set<string>();
    const queue = [tree.rootNodeId];
    while (queue.length > 0) {
      const curId = queue.shift()!;
      if (visited.has(curId)) continue;
      visited.add(curId);
      const curNode = tree.nodes[curId];
      if (!curNode) continue;
      for (const ch of curNode.choices || []) {
        if (ch.nextNodeId && tree.nodes[ch.nextNodeId] && !visited.has(ch.nextNodeId)) {
          queue.push(ch.nextNodeId);
        }
      }
    }

    for (const [nId, node] of Object.entries(tree.nodes)) {
      nodeCount += 1;
      if (nId !== node.id) {
        errors.push(`Tree ${tree.id}: key node "${nId}" berbeda dengan node.id "${node.id}".`);
      }
      if (!visited.has(nId)) {
        errors.push(`Tree ${tree.id}: node "${nId}" tidak dapat dijangkau dari root "${tree.rootNodeId}".`);
      }
      if (!node.text || !node.text.trim()) {
        errors.push(`Tree ${tree.id} node "${nId}": teks dialog kosong.`);
      }
      if (/\bgemini\b|kuota dialog ai|@google\/genai/i.test(node.text)) {
        errors.push(`Tree ${tree.id} node "${nId}": masih mengandung istilah AI/Gemini.`);
      }

      const choices = node.choices || [];
      if (!node.endDialogue && choices.length === 0) {
        errors.push(`Tree ${tree.id} node "${nId}": bukan endDialogue tetapi tidak memiliki pilihan.`);
      }

      const seenChoiceIds = new Set<string>();
      for (const ch of choices) {
        choiceCount += 1;
        if (!ch.id || !ch.label) {
          errors.push(`Tree ${tree.id} node "${nId}": choice tanpa id atau label.`);
        }
        if (seenChoiceIds.has(ch.id)) {
          errors.push(`Tree ${tree.id} node "${nId}": duplikat choice.id "${ch.id}".`);
        }
        seenChoiceIds.add(ch.id);

        if (ch.nextNodeId !== null && !tree.nodes[ch.nextNodeId]) {
          errors.push(
            `Tree ${tree.id} node "${nId}" choice "${ch.id}": target nextNodeId "${ch.nextNodeId}" tidak ditemukan.`
          );
        }

        const qReq = ch.condition?.requiredQuestStatus;
        if (qReq && !validQuestIds.has(qReq.questId)) {
          errors.push(
            `Tree ${tree.id} node "${nId}" choice "${ch.id}": questId "${qReq.questId}" tidak ditemukan di quests.json.`
          );
        }

        if (
          ch.effects?.affinityDelta !== undefined &&
          Math.abs(ch.effects.affinityDelta) > bundle.maxAffinityDeltaPerChoice
        ) {
          warnings.push(
            `Tree ${tree.id} node "${nId}" choice "${ch.id}": affinityDelta melebihi batas config.`
          );
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stats: {
      treeCount: allTrees.length,
      nodeCount,
      choiceCount,
    },
  };
}
