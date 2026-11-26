import React, { useMemo, useState } from 'react';
import { CheckCircle2, AlertTriangle, RotateCcw, Play } from 'lucide-react';
import dialoguesJson from '../../../functions/src/config/dialogues.json';
import npcsJson from '../../../functions/src/config/npcs.json';
import questsJson from '../../../functions/src/config/quests.json';
import {
  type DialogueBundleConfig,
  type DialogueEvalContext,
  type DialogueTimeOfDay,
  type DialogueWeather,
  renderDialogueNode,
  resolveTreeForNpc,
  validateDialogueBundle,
} from '../../../functions/src/helpers/dialogueEngine';

const bundle = dialoguesJson as unknown as DialogueBundleConfig;

export const DialogueDevPanel: React.FC = () => {
  const [selectedNpcId, setSelectedNpcId] = useState<string>(npcsJson.npcs[0]?.id || 'npc_bripka_asep');
  const [nodeId, setNodeId] = useState<string | undefined>(undefined);
  const [timeOfDay, setTimeOfDay] = useState<DialogueTimeOfDay>('pagi');
  const [weather, setWeather] = useState<DialogueWeather>('cerah');
  const [affinity, setAffinity] = useState<number>(50);
  const [wantedLevel, setWantedLevel] = useState<number>(0);
  const [playerJobId, setPlayerJobId] = useState<string>('none');
  const [flags, setFlags] = useState<string[]>([]);
  const [questStatus, setQuestStatus] = useState<'none' | 'active' | 'completed'>('none');
  const [dayIndex, setDayIndex] = useState<number>(1);
  const [history, setHistory] = useState<string[]>([]);

  const validation = useMemo(() => {
    const validQuestIds = new Set(questsJson.quests.map((q) => q.id));
    return validateDialogueBundle(bundle, npcsJson.npcs, validQuestIds);
  }, []);

  const npc = npcsJson.npcs.find((n) => n.id === selectedNpcId) || npcsJson.npcs[0];
  const tree = resolveTreeForNpc(npc.id, npc.role, bundle);

  const ctx: DialogueEvalContext = {
    npcId: npc.id,
    npcName: npc.name,
    npcRole: npc.role,
    npcActivity: npc.schedule[0]?.activity || 'aktivitas',
    zoneTag: npc.schedule[0]?.zoneTag || 'cicalengka',
    playerName: 'Uji Coba',
    playerJobId: playerJobId === 'none' ? null : playerJobId,
    playerJobTitle: playerJobId === 'none' ? 'Warga Umum' : playerJobId,
    playerReputation: 65,
    playerWantedLevel: wantedLevel,
    playerMoney: 500000,
    affinity,
    flags,
    questStatuses: questStatus === 'none' ? {} : { q_antar_kopi_polsek: questStatus },
    dayIndex,
    timeOfDay,
    weather,
  };

  const rendered = tree ? renderDialogueNode(tree, nodeId, ctx) : null;

  const handleResetTree = (nextNpcId = selectedNpcId) => {
    setSelectedNpcId(nextNpcId);
    setNodeId(undefined);
    setHistory([]);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 sm:p-6">
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <h1 className="text-lg font-bold text-white">
              Alat Uji Dialog NPC Bercabang (/dev/dialogue)
            </h1>
            <p className="text-xs text-slate-400">
              Validasi skrip JSON & simulasi kondisi waktu, cuaca, pekerjaan, wanted, dan kedekatan.
            </p>
          </div>
          <a
            href="/"
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            Kembali ke Game
          </a>
        </div>

        {/* Validator Report */}
        <div
          className={`rounded-xl border p-3.5 text-xs ${
            validation.valid
              ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
              : 'border-rose-500/40 bg-rose-950/40 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2 font-bold">
            {validation.valid ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-rose-400" />
            )}
            <span>
              Status Validator: {validation.valid ? 'LULUS' : 'GAGAL'} ({validation.stats.treeCount}{' '}
              pohon, {validation.stats.nodeCount} node, {validation.stats.choiceCount} pilihan)
            </span>
          </div>
          {validation.errors.length > 0 && (
            <ul className="mt-2 list-disc pl-5 space-y-1 text-rose-200">
              {validation.errors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Simulator Controls */}
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3 text-xs">
            <div className="font-bold text-slate-200 uppercase tracking-wider text-[11px]">
              Parameter Simulasi
            </div>

            <label className="block space-y-1">
              <span className="text-slate-400">Pilih Warga NPC</span>
              <select
                value={selectedNpcId}
                onChange={(e) => handleResetTree(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-100"
              >
                {npcsJson.npcs.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.role})
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-slate-400">Waktu Game</span>
                <select
                  value={timeOfDay}
                  onChange={(e) => setTimeOfDay(e.target.value as DialogueTimeOfDay)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2"
                >
                  <option value="pagi">Pagi</option>
                  <option value="siang">Siang</option>
                  <option value="sore">Sore</option>
                  <option value="malam">Malam</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-slate-400">Cuaca</span>
                <select
                  value={weather}
                  onChange={(e) => setWeather(e.target.value as DialogueWeather)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2"
                >
                  <option value="cerah">Cerah</option>
                  <option value="mendung">Mendung</option>
                  <option value="hujan">Hujan</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-slate-400">Kedekatan (Affinity): {affinity}</span>
              <input
                type="range"
                min={0}
                max={100}
                value={affinity}
                onChange={(e) => setAffinity(Number(e.target.value))}
                className="w-full"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-slate-400">Wanted Level</span>
                <input
                  type="number"
                  min={0}
                  max={5}
                  value={wantedLevel}
                  onChange={(e) => setWantedLevel(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-slate-400">Day Seed Index</span>
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={dayIndex}
                  onChange={(e) => setDayIndex(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-slate-400">Pekerjaan Pemain</span>
              <select
                value={playerJobId}
                onChange={(e) => setPlayerJobId(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2"
              >
                <option value="none">Warga Umum</option>
                <option value="polisi">Polisi</option>
                <option value="kurir">Kurir</option>
                <option value="kasir_warung">Kasir Warung</option>
                <option value="agen_properti">Agen Properti</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-slate-400">Status Quest Kopi Polsek</span>
              <select
                value={questStatus}
                onChange={(e) =>
                  setQuestStatus(e.target.value as 'none' | 'active' | 'completed')
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2"
              >
                <option value="none">Belum Diambil</option>
                <option value="active">Aktif</option>
                <option value="completed">Selesai</option>
              </select>
            </label>

            <div className="text-[11px] text-slate-400">
              Flags aktif: {flags.length > 0 ? flags.join(', ') : '(kosong)'}
            </div>
          </div>

          {/* Interactive Runner */}
          <div className="md:col-span-2 rounded-xl border border-slate-800 bg-slate-900 p-4 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-teal-300">
                  Tree: {tree?.id} · Node: {rendered?.nodeId || '(selesai)'}
                </div>
                <button
                  type="button"
                  onClick={() => handleResetTree()}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs hover:bg-slate-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Node
                </button>
              </div>

              {rendered && (
                <div className="rounded-xl border border-slate-700 bg-slate-950 p-4 text-sm leading-relaxed text-slate-100">
                  {rendered.text}
                </div>
              )}

              {history.length > 0 && (
                <div className="space-y-1 text-[11px] text-slate-400">
                  <div className="font-semibold">Jejak Uji:</div>
                  {history.map((item, idx) => (
                    <div key={idx}>• {item}</div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2 border-t border-slate-800 pt-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Pilihan Tersedia ({rendered?.choices.length || 0})
              </div>
              {rendered?.choices.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    const sourceChoice = tree?.nodes[rendered.nodeId]?.choices.find(
                      (c) => c.id === ch.id
                    );
                    if (sourceChoice?.effects?.affinityDelta) {
                      setAffinity((a) =>
                        Math.max(0, Math.min(100, a + sourceChoice.effects!.affinityDelta!))
                      );
                    }
                    if (sourceChoice?.effects?.setFlags?.length) {
                      setFlags((prev) =>
                        Array.from(new Set([...prev, ...sourceChoice.effects!.setFlags!]))
                      );
                    }
                    setHistory((h) => [
                      ...h,
                      `[${rendered.nodeId}] -> ${ch.label} (${ch.nextNodeId ?? 'tutup'})`,
                    ]);
                    setNodeId(ch.nextNodeId ?? undefined);
                  }}
                  className="w-full min-h-[42px] flex items-center justify-between gap-2 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-left text-xs font-semibold hover:border-teal-400"
                >
                  <span>{ch.label}</span>
                  <Play className="h-3.5 w-3.5 text-teal-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
