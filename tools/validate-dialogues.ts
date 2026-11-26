import dialoguesJson from '../functions/src/config/dialogues.json';
import npcsJson from '../functions/src/config/npcs.json';
import questsJson from '../functions/src/config/quests.json';
import {
  type DialogueBundleConfig,
  validateDialogueBundle,
} from '../functions/src/helpers/dialogueEngine';

const bundle = dialoguesJson as unknown as DialogueBundleConfig;
const validQuestIds = new Set(questsJson.quests.map((q) => q.id));
const report = validateDialogueBundle(bundle, npcsJson.npcs, validQuestIds);

console.log(
  `Validasi dialog NPC: ${report.stats.treeCount} pohon, ${report.stats.nodeCount} node, ${report.stats.choiceCount} pilihan.`
);

if (report.warnings.length > 0) {
  console.warn('Peringatan:');
  for (const w of report.warnings) {
    console.warn(`  - ${w}`);
  }
}

if (!report.valid) {
  console.error('Validasi dialog GAGAL:');
  for (const err of report.errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log('Semua skrip dialog NPC tervalidasi bersih (100% deterministik non-AI).');
