import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import dialoguesJson from '../../../../functions/src/config/dialogues.json';
import npcsJson from '../../../../functions/src/config/npcs.json';
import questsJson from '../../../../functions/src/config/quests.json';
import {
  type DialogueBundleConfig,
  type DialogueEvalContext,
  evaluateDialogueCondition,
  pickDeterministicVariant,
  renderDialogueNode,
  resolveTreeForNpc,
  validateDialogueBundle,
} from '../../../../functions/src/helpers/dialogueEngine';
import { localSimulation } from '../localSimulation';

const bundle = dialoguesJson as unknown as DialogueBundleConfig;

function buildCtx(overrides: Partial<DialogueEvalContext> = {}): DialogueEvalContext {
  return {
    npcId: 'npc_bripka_asep',
    npcName: 'Bripka Asep',
    npcRole: 'polisi_patroli',
    npcActivity: 'patroli_alun_alun',
    zoneTag: 'alun_alun',
    playerName: 'Kang Uji',
    playerJobId: null,
    playerJobTitle: 'Warga Umum',
    playerReputation: 70,
    playerWantedLevel: 0,
    playerMoney: 500000,
    affinity: 50,
    flags: [],
    questStatuses: {},
    dayIndex: 3,
    timeOfDay: 'pagi',
    weather: 'cerah',
    ...overrides,
  };
}

describe('Dialog NPC Bercabang Non-AI (Skrip JSON & Engine Deterministik)', () => {
  it('memvalidasi seluruh bundle dialogues.json terhadap seluruh NPC dan quest', () => {
    const validQuestIds = new Set(questsJson.quests.map((q) => q.id));
    const report = validateDialogueBundle(bundle, npcsJson.npcs, validQuestIds);
    expect(report.errors).toEqual([]);
    expect(report.valid).toBe(true);
    expect(report.stats.treeCount).toBeGreaterThanOrEqual(8);
    expect(report.stats.nodeCount).toBeGreaterThanOrEqual(20);
    expect(report.stats.choiceCount).toBeGreaterThanOrEqual(30);
  });

  it('mengevaluasi seluruh kondisi dialog (waktu, cuaca, affinity, wanted, job, flag, quest)', () => {
    const base = buildCtx();
    expect(evaluateDialogueCondition({ timeOfDay: ['pagi', 'siang'] }, base)).toBe(true);
    expect(evaluateDialogueCondition({ timeOfDay: ['malam'] }, base)).toBe(false);

    expect(evaluateDialogueCondition({ weather: ['hujan'] }, buildCtx({ weather: 'hujan' }))).toBe(true);
    expect(evaluateDialogueCondition({ weather: ['hujan'] }, base)).toBe(false);

    expect(evaluateDialogueCondition({ minAffinity: 75 }, buildCtx({ affinity: 80 }))).toBe(true);
    expect(evaluateDialogueCondition({ minAffinity: 75 }, base)).toBe(false);

    expect(evaluateDialogueCondition({ minWanted: 1 }, buildCtx({ playerWantedLevel: 2 }))).toBe(true);
    expect(evaluateDialogueCondition({ minWanted: 1 }, base)).toBe(false);

    expect(evaluateDialogueCondition({ requiredJobIds: ['polisi'] }, buildCtx({ playerJobId: 'polisi' }))).toBe(true);
    expect(evaluateDialogueCondition({ requiredJobIds: ['polisi'] }, base)).toBe(false);

    expect(evaluateDialogueCondition({ requiredFlags: ['tahu_prosedur_polsek'] }, buildCtx({ flags: ['tahu_prosedur_polsek'] }))).toBe(true);
    expect(evaluateDialogueCondition({ excludedFlags: ['tahu_prosedur_polsek'] }, buildCtx({ flags: ['tahu_prosedur_polsek'] }))).toBe(false);

    expect(
      evaluateDialogueCondition(
        { requiredQuestStatus: { questId: 'q_antar_kopi_polsek', status: 'active' } },
        buildCtx({ questStatuses: { q_antar_kopi_polsek: 'active' } })
      )
    ).toBe(true);
  });

  it('memilih variasi teks harian secara deterministik per dayIndex, npcId, dan nodeId', () => {
    const variants = ['Variasi 1', 'Variasi 2', 'Variasi 3', 'Variasi 4'];
    const a = pickDeterministicVariant(variants, 'Fallback', 12, 'npc_bripka_asep', 'root');
    const b = pickDeterministicVariant(variants, 'Fallback', 12, 'npc_bripka_asep', 'root');
    expect(a).toBe(b);

    const seen = new Set<string>();
    for (let d = 0; d < 20; d++) {
      seen.add(pickDeterministicVariant(variants, 'Fallback', d, 'npc_bripka_asep', 'root'));
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it('merender node kondisional (misal saat pemain wanted atau affinity tinggi)', () => {
    const tree = resolveTreeForNpc('npc_bripka_asep', 'polisi_patroli', bundle);
    const wantedRender = renderDialogueNode(tree, 'root', buildCtx({ playerWantedLevel: 3 }));
    expect(wantedRender.text).toMatch(/Wanted/i);

    const buddyRender = renderDialogueNode(tree, 'root', buildCtx({ affinity: 85, playerWantedLevel: 0 }));
    expect(buddyRender.text).toMatch(/siskamling andalan/i);
  });

  it('menyimpan flag, affinity cooldown, dan menolak pilihan tidak sah pada localSimulation', () => {
    localSimulation.reset();
    const now = Date.now();
    localSimulation.seedFromFirestore(
      {
        uid: 'uid_dlg_test',
        name: 'Warga Tester',
        nameLower: 'warga tester',
        gender: 'laki-laki',
        skinColor: '#e0ac69',
        hairColor: '#1e1b18',
        shirtColor: '#2563eb',
        pantsColor: '#1e293b',
        money: 200000,
        health: 100,
        hygiene: 100,
        mood: 90,
        currentZone: 'cicalengka',
        skills: { komunikasi: 5, fisik: 5, hitung: 5, teknis: 5 },
        currentJob: null,
        activeShift: null,
        activeTrip: null,
        activeClinic: null,
        activeCourse: null,
        faintedCount: 0,
        lastPosition: { x: 0, y: 0, z: 0, rotY: 0 },
        reputation: 60,
        homeless: false,
        currentHomeId: 'prop_kos_1',
        wantedLevel: 0,
        wantedUpdatedAtMs: now,
        createdAt: now,
        updatedAt: now,
      },
      {
        uid: 'uid_dlg_test',
        hunger: 100,
        thirst: 100,
        energy: 100,
        health: 100,
        hygiene: 100,
        mood: 90,
        lastCalculatedAt: now,
      }
    );

    try {
      const root = localSimulation.talkToNpc('npc_bripka_asep');
      expect(root.nodeId).toBe('root');
      // c_partner_polisi wajib ditolak karena pemain bukan polisi
      expect(root.choices.some((c) => c.id === 'c_partner_polisi')).toBe(false);
      expect(() =>
        localSimulation.advanceNpcDialogue('npc_bripka_asep', 'root', 'c_partner_polisi')
      ).toThrow(/Syarat pilihan/i);

      // Pilih opsi tips hukum yang menetapkan flag 'tahu_prosedur_polsek'
      const step1 = localSimulation.advanceNpcDialogue('npc_bripka_asep', 'root', 'c_tips_hukum');
      expect(step1.nodeId).toBe('info_lapor');
      expect(step1.flags).toContain('tahu_prosedur_polsek');

      // Pilih opsi yang menaikkan affinity (cooldown aktif setelah kenaikan pertama)
      const step2 = localSimulation.advanceNpcDialogue('npc_bripka_asep', 'root', 'c_tanya_keamanan');
      expect(step2.affinity).toBe(51);

      const step3 = localSimulation.advanceNpcDialogue('npc_bripka_asep', 'root', 'c_tanya_keamanan');
      expect(step3.affinity).toBe(51);
    } finally {
      localSimulation.reset();
    }
  });

  it('tidak meninggalkan jejak @google/genai maupun endpoint AI di kode sumber aktif', () => {
    const rootPkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
    const fnPkg = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'functions/package.json'), 'utf8')
    );
    expect(rootPkg.dependencies['@google/genai']).toBeUndefined();
    expect(fnPkg.dependencies['@google/genai']).toBeUndefined();
    expect(fs.existsSync(path.resolve(process.cwd(), 'functions/src/helpers/aiDialog.ts'))).toBe(false);
    expect(fs.existsSync(path.resolve(process.cwd(), 'functions/src/config/ai.json'))).toBe(false);

    const npcModalSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'client/src/ui/NpcDialogModal.tsx'),
      'utf8'
    );
    expect(npcModalSrc).not.toMatch(/Kuota Dialog AI|Gemini AI|report_ai_reply/i);
  });
});
