import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  Compass,
  Heart,
  Loader2,
  MessageCircle,
  RotateCcw,
  Send,
  ShoppingBag,
  Sparkles,
  UserRound,
} from 'lucide-react';
import {
  callAcceptQuest,
  callAdvanceNpcDialogue,
  callChatWithNpc,
  callCompleteQuest,
  callExecuteNpcAction,
  callGetNpcOptions,
  callTalkToNpc,
  type BranchingDialogueChoiceItem,
  type NpcOptionItem,
} from '../firebase/api';
import { formatRupiah, getGameClockInfo } from '../firebase/gameTime';
import {
  computeClientNpcPose,
  DEFAULT_NPCS_CONFIG,
  formatNpcActivityLabel,
  type NpcsConfigBundle,
} from '../firebase/npcDeterminism';
import {
  type DialogueBundleConfig,
  getDeterministicWeather,
  getDialogueTimeOfDay,
  renderDialogueNode,
  resolveTreeForNpc,
} from '../../../functions/src/helpers/dialogueEngine';
import type {
  CharacterDoc,
  DialogueBundleConfigDoc,
  PlayerQuestLogDoc,
} from '../types/game';
import { ModalShell } from './ModalShell';

interface ChatLine {
  id: string;
  sender: 'player' | 'npc' | 'system';
  text: string;
}

interface NpcDialogModalProps {
  open: boolean;
  npcId: string | null;
  character: CharacterDoc;
  npcsConfig?: NpcsConfigBundle;
  dialoguesConfig: DialogueBundleConfigDoc;
  questLogs: PlayerQuestLogDoc[];
  playerPos: { x: number; z: number };
  serverNowMs: number;
  onNavigateHint?: (uiHint: string) => void;
  onPlayerBubble?: (text: string) => void;
  onNpcBubble?: (npcId: string, text: string) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const NpcDialogModal: React.FC<NpcDialogModalProps> = ({
  open,
  npcId,
  character,
  npcsConfig = DEFAULT_NPCS_CONFIG,
  dialoguesConfig,
  questLogs,
  playerPos,
  serverNowMs,
  onNavigateHint,
  onPlayerBubble,
  onNpcBubble,
  onClose,
  onNotify,
}) => {
  const [loading, setLoading] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [sendingChat, setSendingChat] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'dialogue' | 'services'>('dialogue');
  const [npcMeta, setNpcMeta] = useState<{
    name: string;
    role: string;
    personality: string;
    activity: string;
    zoneTag: string;
    isSleeping: boolean;
    affinity: number;
    flags: string[];
    summary: string;
    mood: string;
    options: NpcOptionItem[];
  } | null>(null);
  const [messages, setMessages] = useState<ChatLine[]>([]);
  const [currentNodeId, setCurrentNodeId] = useState<string | null>(null);
  const [choices, setChoices] = useState<BranchingDialogueChoiceItem[]>([]);
  const [dialogueEnded, setDialogueEnded] = useState(false);
  const [contextLabel, setContextLabel] = useState<string>('');
  const logEndRef = useRef<HTMLDivElement | null>(null);

  const serverNowMsRef = useRef(serverNowMs);
  serverNowMsRef.current = serverNowMs;
  const playerPosRef = useRef(playerPos);
  playerPosRef.current = playerPos;
  const questLogsRef = useRef(questLogs);
  questLogsRef.current = questLogs;
  const characterRef = useRef(character);
  characterRef.current = character;
  const dialoguesConfigRef = useRef(dialoguesConfig);
  dialoguesConfigRef.current = dialoguesConfig;
  const npcsConfigRef = useRef(npcsConfig);
  npcsConfigRef.current = npcsConfig;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;
  const onNpcBubbleRef = useRef(onNpcBubble);
  onNpcBubbleRef.current = onNpcBubble;
  const onPlayerBubbleRef = useRef(onPlayerBubble);
  onPlayerBubbleRef.current = onPlayerBubble;
  const openedSessionRef = useRef<string | null>(null);

  const loadNpcContext = useCallback(
    async (opts?: { preserveMessages?: boolean }) => {
      if (!npcId) return;
      const preserveMessages = Boolean(opts?.preserveMessages);
      if (!preserveMessages) {
        setLoading(true);
      }
      try {
        const cfg = npcsConfigRef.current;
        const nowMs = serverNowMsRef.current;
        const pPos = playerPosRef.current;
        const qLogs = questLogsRef.current;
        const charData = characterRef.current;
        const dlgBundle = dialoguesConfigRef.current;

        const def = cfg.npcs.find((n) => n.id === npcId);
        const localPose = def
          ? computeClientNpcPose(def, nowMs, pPos, cfg.lodActiveRadiusMeters)
          : null;

        const [optRes, dlgRes] = await Promise.all([
          callGetNpcOptions(npcId).catch(() => null),
          preserveMessages ? Promise.resolve(null) : callTalkToNpc(npcId).catch(() => null),
        ]);

        const resolvedName = optRes?.name || dlgRes?.npcName || localPose?.name || 'Warga Cicalengka';
        const resolvedRole = optRes?.role || dlgRes?.npcRole || localPose?.role || 'warga';
        const resolvedActivity = optRes?.activity || dlgRes?.activity || localPose?.activity || 'kerja';
        const resolvedZone = optRes?.zoneTag || dlgRes?.zoneTag || localPose?.zoneTag || 'alun_alun';

        setNpcMeta({
          name: resolvedName,
          role: resolvedRole,
          personality: optRes?.personality || localPose?.personality || 'Ramah dan suka membantu',
          activity: resolvedActivity,
          zoneTag: resolvedZone,
          isSleeping: optRes?.isSleeping ?? localPose?.isSleeping ?? false,
          affinity: dlgRes?.affinity ?? optRes?.affinity ?? 50,
          flags: dlgRes?.flags ?? optRes?.flags ?? [],
          summary: dlgRes?.summary ?? optRes?.summary ?? '',
          mood: optRes?.mood || 'ramah',
          options: Array.isArray(optRes?.options)
            ? optRes.options
            : [
                { actionId: 'greet', label: 'Sapa Ramah (+Keakraban)', category: 'social' },
                { actionId: 'ask_rumor', label: 'Tanya Situasi & Kabar Pasar', category: 'social' },
              ],
        });

        if (preserveMessages) return;

        if (dlgRes) {
          setCurrentNodeId(dlgRes.nodeId);
          setChoices(dlgRes.choices || []);
          setDialogueEnded(Boolean(dlgRes.endDialogue));
          setContextLabel([dlgRes.timeOfDay, dlgRes.weather].filter(Boolean).join(' · '));
          setMessages([{ id: `n_root_${Date.now()}`, sender: 'npc', text: dlgRes.reply }]);
          onNpcBubbleRef.current?.(npcId, dlgRes.reply);
        } else if (def) {
          const clock = getGameClockInfo(nowMs);
          const dayIndex = Math.max(0, clock.dayNumber - 1);
          const daySeed = (dayIndex * 9301 + 49297) % 233280;
          const timeOfDay = getDialogueTimeOfDay(clock.hour);
          const weather = getDeterministicWeather(daySeed, clock.hour);
          const questStatuses: Record<string, 'active' | 'completed'> = {};
          for (const q of qLogs) {
            if (q.status === 'active') questStatuses[q.questId] = 'active';
            else if (q.status === 'completed' && !questStatuses[q.questId]) {
              questStatuses[q.questId] = 'completed';
            }
          }
          const tree = resolveTreeForNpc(
            npcId,
            def.role,
            dlgBundle as unknown as DialogueBundleConfig
          );
          if (tree) {
            const rendered = renderDialogueNode(tree, undefined, {
              npcId,
              npcName: def.name,
              npcRole: def.role,
              npcActivity: resolvedActivity,
              zoneTag: resolvedZone,
              playerName: charData.name,
              playerJobId: charData.currentJob?.jobId || null,
              playerJobTitle: charData.currentJob?.title || 'Warga Umum',
              playerReputation: charData.reputation ?? 50,
              playerWantedLevel: charData.wantedLevel ?? 0,
              playerMoney: charData.money ?? 0,
              affinity: optRes?.affinity ?? 50,
              flags: optRes?.flags ?? [],
              questStatuses,
              dayIndex,
              timeOfDay,
              weather,
            });
            setCurrentNodeId(rendered.nodeId);
            setChoices(rendered.choices);
            setDialogueEnded(rendered.endDialogue);
            setContextLabel(`${timeOfDay} · ${weather}`);
            setMessages([{ id: `n_root_${Date.now()}`, sender: 'npc', text: rendered.text }]);
            onNpcBubbleRef.current?.(npcId, rendered.text);
          }
        }
      } catch (err) {
        onNotifyRef.current((err as Error)?.message || 'Gagal menyapa warga NPC.');
      } finally {
        if (!preserveMessages) {
          setLoading(false);
        }
      }
    },
    [npcId]
  );

  useEffect(() => {
    if (!open || !npcId) {
      openedSessionRef.current = null;
      return;
    }
    const sessionKey = `open:${npcId}`;
    if (openedSessionRef.current === sessionKey) return;
    openedSessionRef.current = sessionKey;

    setMessages([]);
    setChoices([]);
    setCurrentNodeId(null);
    setDialogueEnded(false);
    setChatInput('');
    setActiveTab('dialogue');
    void loadNpcContext();
  }, [open, npcId, loadNpcContext]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  if (!open || !npcId) return null;

  const activeQuestWithNpc = questLogs.find(
    (q) => q.npcId === npcId && q.status === 'active'
  );

  const handleSelectChoice = async (choice: BranchingDialogueChoiceItem) => {
    if (advancing || npcMeta?.isSleeping) return;
    setAdvancing(true);
    setMessages((prev) => [
      ...prev,
      { id: `p_${Date.now()}`, sender: 'player', text: choice.label },
    ]);
    onPlayerBubbleRef.current?.(choice.label);
    try {
      const res = await callAdvanceNpcDialogue({
        npcId,
        nodeId: currentNodeId || undefined,
        choiceId: choice.id,
      });

      setNpcMeta((prev) =>
        prev
          ? {
              ...prev,
              affinity: res.affinity,
              flags: res.flags ?? prev.flags,
              summary: res.summary ?? prev.summary,
            }
          : prev
      );

      if (res.uiHint && onNavigateHint) {
        onClose();
        onNavigateHint(res.uiHint);
        return;
      }

      if (res.actionTrigger === 'open_quests_hint') {
        setMessages((prev) => [
          ...prev,
          { id: `n_${Date.now()}`, sender: 'npc', text: res.reply },
          {
            id: `sys_${Date.now() + 1}`,
            sender: 'system',
            text: 'Anda bisa mengambil atau menyelesaikan tugas warga di tab Layanan & Dagang.',
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          { id: `n_${Date.now()}`, sender: 'npc', text: res.reply },
        ]);
      }
      onNpcBubbleRef.current?.(npcId, res.reply);

      setCurrentNodeId(res.nodeId);
      setChoices(res.choices || []);
      setDialogueEnded(Boolean(res.endDialogue));
    } catch (err) {
      onNotify((err as Error)?.message || 'Pilihan dialog belum dapat diproses.');
    } finally {
      setAdvancing(false);
    }
  };

  const handleSendFreeChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text || sendingChat || npcMeta?.isSleeping) return;
    setChatInput('');
    setSendingChat(true);
    setMessages((prev) => [
      ...prev,
      { id: `p_free_${Date.now()}`, sender: 'player', text },
    ]);
    onPlayerBubbleRef.current?.(text);
    try {
      const res = await callChatWithNpc(npcId, text);
      setNpcMeta((prev) =>
        prev
          ? {
              ...prev,
              affinity: res.affinity,
              summary: res.summary ?? prev.summary,
            }
          : prev
      );
      setMessages((prev) => [
        ...prev,
        { id: `n_free_${Date.now()}`, sender: 'npc', text: res.reply },
      ]);
      onNpcBubbleRef.current?.(npcId, res.reply);
    } catch (err) {
      onNotify((err as Error)?.message || 'Gagal mengirim pesan ke warga.');
    } finally {
      setSendingChat(false);
    }
  };

  const handleRestartDialogue = async () => {
    if (advancing) return;
    setAdvancing(true);
    try {
      const res = await callTalkToNpc(npcId);
      setCurrentNodeId(res.nodeId);
      setChoices(res.choices || []);
      setDialogueEnded(Boolean(res.endDialogue));
      setMessages((prev) => [
        ...prev,
        { id: `n_re_${Date.now()}`, sender: 'npc', text: res.reply },
      ]);
      onNpcBubbleRef.current?.(npcId, res.reply);
    } catch (err) {
      onNotify((err as Error)?.message || 'Gagal memulai ulang topik.');
    } finally {
      setAdvancing(false);
    }
  };

  const handleQuickOption = async (opt: NpcOptionItem) => {
    if (opt.uiHint && onNavigateHint) {
      onClose();
      onNavigateHint(opt.uiHint);
      return;
    }

    setBusyActionId(opt.actionId + (opt.questId || opt.itemId || ''));
    try {
      if (opt.actionId === 'accept_quest' && opt.questId) {
        const res = await callAcceptQuest(opt.questId);
        setMessages((prev) => [
          ...prev,
          { id: `sys_${Date.now()}`, sender: 'system', text: `Tugas diterima: ${res.title}` },
        ]);
        onNotify(`Tugas diterima: ${res.title}`);
        setActiveTab('dialogue');
        await loadNpcContext({ preserveMessages: true });
        return;
      }

      if (opt.actionId === 'complete_quest' && (opt.questId || activeQuestWithNpc)) {
        const res = await callCompleteQuest({
          logId: activeQuestWithNpc?.id,
          questId: opt.questId || activeQuestWithNpc?.questId,
        });
        const rewardMsg = `Tugas selesai! +${formatRupiah(res.rewardMoney)} & +${res.rewardRep} Reputasi.`;
        setMessages((prev) => [
          ...prev,
          { id: `sys_${Date.now()}`, sender: 'system', text: rewardMsg },
        ]);
        onNotify(rewardMsg);
        setActiveTab('dialogue');
        await loadNpcContext({ preserveMessages: true });
        return;
      }

      const res = await callExecuteNpcAction({
        npcId,
        actionId: opt.actionId,
        itemId: opt.itemId,
      });

      if (res.uiHint && onNavigateHint) {
        onClose();
        onNavigateHint(res.uiHint);
        return;
      }

      if (typeof res.affinity === 'number') {
        setNpcMeta((prev) => (prev ? { ...prev, affinity: res.affinity! } : prev));
      }
      if (res.message) {
        setMessages((prev) => [
          ...prev,
          { id: `npc_${Date.now()}`, sender: 'npc', text: res.message! },
        ]);
        onNpcBubbleRef.current?.(npcId, res.message!);
        setActiveTab('dialogue');
      } else if (res.itemName) {
        const buyMsg = `Membeli ${res.itemName} seharga ${formatRupiah(res.pricePaid || 0)}.`;
        setMessages((prev) => [
          ...prev,
          { id: `sys_${Date.now()}`, sender: 'system', text: buyMsg },
        ]);
        onNotify(buyMsg);
      }
    } catch (err) {
      onNotify((err as Error)?.message || 'Interaksi NPC gagal.');
    } finally {
      setBusyActionId(null);
    }
  };

  const actionOptionsCount = npcMeta?.options?.length || 0;

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={npcMeta?.name || 'Memuat Warga...'}
      subtitle={
        npcMeta
          ? `${npcMeta.role.replace(/_/g, ' ')} · ${formatNpcActivityLabel(npcMeta.activity)}`
          : 'Interaksi Warga Cicalengka'
      }
      icon={<UserRound className="h-5 w-5" />}
      iconBgClass="bg-teal-500/15 border-teal-500/30 text-teal-300"
      maxWidthClass="sm:max-w-xl"
      bodyClassName="flex flex-col overflow-hidden"
    >
      {/* Affinity & Situasi Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#10172B] px-4 py-2 text-[11px] shrink-0">
        <div className="flex items-center gap-2">
          <Heart className="h-3.5 w-3.5 text-rose-400" />
          <span className="text-slate-300">Kedekatan:</span>
          <span className="font-mono tabular-nums font-bold text-rose-300">
            {npcMeta?.affinity ?? 50}/100
          </span>
          <span className="text-slate-500">({npcMeta?.mood || 'ramah'})</span>
        </div>
        <div className="flex items-center gap-1.5 text-slate-400 capitalize">
          <Compass className="h-3.5 w-3.5 text-teal-400" />
          <span>{contextLabel || npcMeta?.zoneTag?.replace(/_/g, ' ') || 'cicalengka'}</span>
        </div>
      </div>

      {/* Switch Tab (1-handed reach) */}
      <div className="grid grid-cols-2 gap-2 border-b border-white/10 bg-[#10172B]/70 px-4 py-2 shrink-0">
        <button
          type="button"
          onClick={() => setActiveTab('dialogue')}
          className={`min-h-[40px] rounded-xl text-xs font-bold transition ${
            activeTab === 'dialogue'
              ? 'bg-teal-500 text-slate-950'
              : 'border border-white/10 bg-slate-800/80 text-slate-300 hover:bg-slate-800'
          }`}
        >
          Obrolan Warga
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('services')}
          className={`min-h-[40px] rounded-xl text-xs font-bold transition ${
            activeTab === 'services'
              ? 'bg-teal-500 text-slate-950'
              : 'border border-white/10 bg-slate-800/80 text-slate-300 hover:bg-slate-800'
          }`}
        >
          Layanan &amp; Dagang ({actionOptionsCount})
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-3">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-teal-400" />
              <span>Menyapa warga Cicalengka...</span>
            </div>
          ) : activeTab === 'dialogue' ? (
            <>
              {npcMeta?.isSleeping && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-950/40 px-3 py-2.5 text-xs text-amber-200">
                  {npcMeta.name} sedang beristirahat tidur sesuai jadwal hariannya. Kembali lagi nanti.
                </div>
              )}

              <div className="space-y-2.5">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${
                      m.sender === 'player'
                        ? 'items-end'
                        : m.sender === 'system'
                          ? 'items-center'
                          : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        m.sender === 'player'
                          ? 'bg-teal-600 text-white'
                          : m.sender === 'system'
                            ? 'bg-emerald-950/60 border border-emerald-500/30 text-emerald-200 text-center'
                            : 'bg-slate-800 text-slate-100 border border-slate-700'
                      }`}
                    >
                      {m.text}
                    </div>
                  </div>
                ))}
                <div ref={logEndRef} />
              </div>
            </>
          ) : (
            <div className="space-y-3">
              {npcMeta && (
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs space-y-1.5">
                  <div className="text-slate-200 font-medium">{npcMeta.personality}</div>
                  {npcMeta.summary && (
                    <div className="text-[11px] text-teal-300">
                      Catatan interaksi: {npcMeta.summary}
                    </div>
                  )}
                </div>
              )}

              {npcMeta && npcMeta.options.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Pilihan Layanan, Misi & Dagang
                  </div>
                  <div className="flex flex-col gap-2">
                    {npcMeta.options.map((opt) => {
                      const key = opt.actionId + (opt.questId || opt.itemId || '');
                      return (
                        <button
                          key={key}
                          type="button"
                          disabled={busyActionId !== null || npcMeta.isSleeping}
                          onClick={() => void handleQuickOption(opt)}
                          className="min-h-[46px] flex items-center justify-between gap-2 rounded-xl border border-slate-700 bg-slate-800/85 px-3.5 py-2.5 text-left text-xs font-semibold text-slate-100 hover:border-teal-400/70 hover:bg-slate-800 active:scale-[0.99] disabled:opacity-45"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            {opt.category === 'trade' ? (
                              <ShoppingBag className="h-4 w-4 text-amber-300 shrink-0" />
                            ) : opt.category === 'quest' ? (
                              <Sparkles className="h-4 w-4 text-emerald-300 shrink-0" />
                            ) : (
                              <MessageCircle className="h-4 w-4 text-sky-300 shrink-0" />
                            )}
                            <span className="leading-snug">{opt.label}</span>
                          </span>
                          {typeof opt.price === 'number' && opt.price > 0 && (
                            <span className="font-mono tabular-nums text-[11px] text-amber-300 shrink-0">
                              {formatRupiah(opt.price)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom Free Chat Input & Branching Choices */}
        {activeTab === 'dialogue' && !loading && (
          <div className="border-t border-slate-800 bg-slate-950/90 p-3 space-y-2.5 shrink-0">
            <form onSubmit={handleSendFreeChat} className="flex gap-2">
              <input
                type="text"
                maxLength={200}
                disabled={sendingChat || Boolean(npcMeta?.isSleeping)}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={
                  npcMeta?.isSleeping
                    ? `${npcMeta.name} sedang tidur...`
                    : `Ketik pesan ke ${npcMeta?.name || 'warga'}...`
                }
                className="flex-1 min-h-[42px] rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-teal-400 focus:outline-none disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={sendingChat || !chatInput.trim() || Boolean(npcMeta?.isSleeping)}
                className="min-h-[42px] px-3.5 rounded-xl bg-teal-500 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-teal-400 disabled:opacity-45"
                aria-label="Kirim pesan ke NPC"
              >
                {sendingChat ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">Kirim</span>
              </button>
            </form>

            {dialogueEnded || choices.length === 0 ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={advancing || Boolean(npcMeta?.isSleeping)}
                  onClick={() => void handleRestartDialogue()}
                  className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-100 hover:bg-slate-700 disabled:opacity-45"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Topik Lain</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] flex items-center justify-center rounded-xl bg-slate-700 px-3 py-2 text-xs font-bold text-white hover:bg-slate-600"
                >
                  Selesai
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5 max-h-[28dvh] overflow-y-auto">
                {choices.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    disabled={advancing || Boolean(npcMeta?.isSleeping)}
                    onClick={() => void handleSelectChoice(ch)}
                    className="min-h-[42px] w-full flex items-center justify-between gap-2 rounded-xl border border-slate-700/90 bg-slate-800/90 px-3.5 py-2 text-left text-xs font-semibold text-slate-100 hover:border-teal-400 hover:bg-slate-800 active:scale-[0.99] disabled:opacity-45"
                  >
                    <span className="leading-snug">{ch.label}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-teal-400" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
    </ModalShell>
  );
};
