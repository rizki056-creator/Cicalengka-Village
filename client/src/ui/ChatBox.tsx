import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  type QueryDocumentSnapshot,
  startAfter,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeftRight,
  Ban,
  ChevronDown,
  ChevronUp,
  Clock,
  MessageCircle,
  RotateCcw,
  Send,
  UserCheck,
  UserPlus,
  VolumeX,
  X,
} from 'lucide-react';
import chatConfig from '../../../functions/src/config/chat.json';
import {
  censorProfanity,
  sanitizeAndFilterMessage,
} from '../../../functions/src/helpers/profanity';
import {
  callChatWithNpc,
  callReportChatMessage,
  callSendChat,
  callSendFriendRequest,
  callToggleBlockPlayer,
} from '../firebase/api';
import { db, handleFirestoreError, OperationType } from '../firebase/config';
import { localSimulation } from '../firebase/localSimulation';
import type { ClientDeterministicNpcPose } from '../firebase/npcDeterminism';
import { getMeetingQuickPhrases, type NearbyPlayerInfo } from '../world3d/nearbyPlayers';
import type {
  BlockedPlayerDoc,
  ChatChannelTab,
  ChatLogDoc,
  RTDBLocalChat,
  ZoneId,
} from '../types/game';
import {
  countUnreadSince,
  createClientMsgId,
  type DisplayChatMessage,
  GLOBAL_CHAT_QUERY_SPEC,
  isMatchingLocalEcho,
  isScrollNearBottom,
  mergeGlobalChatMessages,
  mergeLocalChatMessages,
  toChatMillis,
} from './chatStateHelpers';
import { ActionTileIcon } from './GameIcons';
import { useViewportMode } from './useViewportMode';

interface ChatBoxProps {
  isAuthenticated: boolean;
  characterUid?: string;
  characterName: string;
  drivingMode?: boolean;
  currentZone?: ZoneId;
  interiorRoomId?: string | null;
  inHomeId?: string | null;
  inBusinessId?: string | null;
  localChatMessages?: RTDBLocalChat[];
  nearbyNpc?: ClientDeterministicNpcPose | null;
  nearbyPlayers?: NearbyPlayerInfo[];
  preferredNearbyUid?: string | null;
  focusInputNonce?: number;
  pendingQuickLocalMessage?: { text: string; seq: number } | null;
  onLocalBubble?: (msg: string) => void;
  onNpcBubble?: (npcId: string, msg: string) => void;
  onOpenPhoneTab?: (tab: 'messages' | 'friends') => void;
  onOpenDmWithPlayer?: (target: { uid: string; name: string }) => void;
  onStartP2pAction?: (target: { uid: string; name: string }, tab: 'transfer' | 'trade') => void;
  onNotify: (msg: string) => void;
  open?: boolean;
  onOpenChange?: (nextOpen: boolean) => void;
  hideCollapsedTrigger?: boolean;
  onUnreadChange?: (count: number) => void;
}

export const ChatBox: React.FC<ChatBoxProps> = ({
  isAuthenticated,
  characterUid = 'self',
  characterName,
  drivingMode = false,
  currentZone = 'cicalengka',
  interiorRoomId = null,
  inHomeId = null,
  inBusinessId = null,
  localChatMessages = [],
  nearbyNpc = null,
  nearbyPlayers = [],
  preferredNearbyUid = null,
  focusInputNonce = 0,
  pendingQuickLocalMessage = null,
  onLocalBubble,
  onNpcBubble,
  onOpenPhoneTab,
  onOpenDmWithPlayer,
  onStartP2pAction,
  onNotify,
  open,
  onOpenChange,
  hideCollapsedTrigger = false,
  onUnreadChange,
}) => {
  const { isCompactHud, isMobileLandscape, showTouchControls } = useViewportMode();
  const [internalCollapsed, setInternalCollapsed] = useState(true);
  const collapsed = open !== undefined ? !open : internalCollapsed;
  const setCollapsed = useCallback(
    (nextCollapsed: boolean) => {
      if (open === undefined) {
        setInternalCollapsed(nextCollapsed);
      }
      onOpenChange?.(!nextCollapsed);
    },
    [open, onOpenChange]
  );
  const [channel, setChannel] = useState<ChatChannelTab>('local');
  const [liveGlobalDocs, setLiveGlobalDocs] = useState<ChatLogDoc[]>([]);
  const [olderGlobalDocs, setOlderGlobalDocs] = useState<ChatLogDoc[]>([]);
  const [oldestGlobalCursor, setOldestGlobalCursor] =
    useState<QueryDocumentSnapshot | null>(null);
  const [hasMoreOlder, setHasMoreOlder] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const [optimisticMsgs, setOptimisticMsgs] = useState<DisplayChatMessage[]>([]);
  const [localSimHistory, setLocalSimHistory] = useState<RTDBLocalChat[]>([]);
  const [blockedList, setBlockedList] = useState<BlockedPlayerDoc[]>([]);
  const [mutedUids, setMutedUids] = useState<string[]>([]);
  const [activeModTarget, setActiveModTarget] = useState<DisplayChatMessage | null>(null);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [selectedNearbyUid, setSelectedNearbyUid] = useState<string | null>(null);
  const [showJumpToBottom, setShowJumpToBottom] = useState(false);
  const [keyboardOffsetPx, setKeyboardOffsetPx] = useState(0);

  const [lastSeenAtByTab, setLastSeenAtByTab] = useState<{ local: number; global: number }>({
    local: Date.now(),
    global: Date.now(),
  });

  const scrollBoxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isNearBottomRef = useRef(true);
  const prevRenderedCountRef = useRef(0);
  const lastHandledQuickSeqRef = useRef(0);
  const lastHandledFocusNonceRef = useRef(0);
  const olderGlobalCountRef = useRef(0);
  olderGlobalCountRef.current = olderGlobalDocs.length;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;
  const recentNpcTargetRef = useRef<{ pose: ClientDeterministicNpcPose; seenAtMs: number } | null>(
    null
  );
  if (nearbyNpc && !nearbyNpc.isSleeping && nearbyNpc.distanceToPlayer <= 8.0) {
    recentNpcTargetRef.current = { pose: nearbyNpc, seenAtMs: Date.now() };
  }

  useEffect(() => {
    if (preferredNearbyUid && nearbyPlayers.some((p) => p.uid === preferredNearbyUid)) {
      setSelectedNearbyUid(preferredNearbyUid);
      return;
    }
    if (nearbyPlayers.length === 0) {
      setSelectedNearbyUid(null);
      return;
    }
    setSelectedNearbyUid((prev) =>
      prev && nearbyPlayers.some((p) => p.uid === prev) ? prev : nearbyPlayers[0].uid
    );
  }, [nearbyPlayers, preferredNearbyUid]);

  const activeNearbyPlayer = useMemo(
    () =>
      nearbyPlayers.find((p) => p.uid === selectedNearbyUid) ?? nearbyPlayers[0] ?? null,
    [nearbyPlayers, selectedNearbyUid]
  );

  // Listener chat global yang benar: filter channel == 'global' + orderBy('createdAt', 'desc') + limit(pageSize)
  useEffect(() => {
    if (!isAuthenticated) return;
    const path = 'chat_logs';
    const q = query(
      collection(db, path),
      where('channel', '==', GLOBAL_CHAT_QUERY_SPEC.channel),
      orderBy(GLOBAL_CHAT_QUERY_SPEC.orderByField, GLOBAL_CHAT_QUERY_SPEC.orderDirection),
      limit(GLOBAL_CHAT_QUERY_SPEC.pageSize)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const docsNewestFirst: ChatLogDoc[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatLogDoc, 'id'>),
        }));
        setLiveGlobalDocs(docsNewestFirst);
        setOldestGlobalCursor((prev) => {
          if (prev) return prev;
          return snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
        });
        if (snap.docs.length < GLOBAL_CHAT_QUERY_SPEC.pageSize && olderGlobalCountRef.current === 0) {
          setHasMoreOlder(false);
        }

        // Bersihkan pesan optimistik global yang sudah terkonfirmasi di snapshot server
        const confirmedClientIds = new Set(
          docsNewestFirst
            .filter((d) => d.clientMsgId)
            .map((d) => `${d.senderUid}:${d.clientMsgId}`)
        );
        if (confirmedClientIds.size > 0) {
          setOptimisticMsgs((prev) =>
            prev.filter(
              (m) => !(m.channel === 'global' && m.clientMsgId && confirmedClientIds.has(`${m.senderUid}:${m.clientMsgId}`))
            )
          );
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, path);
        } catch {
          onNotifyRef.current('Gagal memuat obrolan global. Periksa koneksi atau izin akses.');
        }
      }
    );

    return () => unsub();
  }, [isAuthenticated]);

  // Listener daftar pemain yang diblokir
  useEffect(() => {
    if (!isAuthenticated || !characterUid || characterUid === 'self') return;
    const refCol = collection(db, 'blocks', characterUid, 'blocked');
    const unsub = onSnapshot(
      refCol,
      (snap) => {
        setBlockedList(
          snap.docs.map((d) => ({
            ...(d.data() as BlockedPlayerDoc),
            targetUid: d.id,
          }))
        );
      },
      () => {
        // Abaikan bila rules/offline sim belum aktif
      }
    );
    return () => unsub();
  }, [isAuthenticated, characterUid]);

  // Penyesuaian viewport keyboard virtual di ponsel agar bar ketik tidak tertutup
  useEffect(() => {
    if (collapsed || typeof window === 'undefined' || !window.visualViewport) {
      setKeyboardOffsetPx(0);
      return;
    }
    const vv = window.visualViewport;
    const updateOffset = () => {
      const diff = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      setKeyboardOffsetPx(diff > 60 ? Math.round(diff) : 0);
    };
    updateOffset();
    vv.addEventListener('resize', updateOffset);
    vv.addEventListener('scroll', updateOffset);
    return () => {
      vv.removeEventListener('resize', updateOffset);
      vv.removeEventListener('scroll', updateOffset);
    };
  }, [collapsed]);

  const blockedSet = useMemo(
    () => new Set(blockedList.map((b) => b.targetUid)),
    [blockedList]
  );
  const mutedSet = useMemo(() => new Set(mutedUids), [mutedUids]);

  const globalMessages = useMemo(
    () =>
      mergeGlobalChatMessages({
        liveDocs: liveGlobalDocs,
        olderDocs: olderGlobalDocs,
        optimistic: optimisticMsgs,
        blockedUids: blockedSet,
        mutedUids: mutedSet,
        maxItems: chatConfig.maxRenderedMessages,
      }),
    [liveGlobalDocs, olderGlobalDocs, optimisticMsgs, blockedSet, mutedSet]
  );

  const combinedLocalRaw = useMemo(() => {
    if (localSimHistory.length === 0) return localChatMessages;
    return [...localChatMessages, ...localSimHistory];
  }, [localChatMessages, localSimHistory]);

  // Bersihkan pesan optimistik lokal yang sudah muncul di feed lokal (via clientMsgId atau gema world_presence)
  useEffect(() => {
    if (combinedLocalRaw.length === 0) return;
    const confirmed = new Set(
      combinedLocalRaw
        .filter((m) => m.clientMsgId)
        .map((m) => `${m.senderUid}:${m.clientMsgId}`)
    );
    setOptimisticMsgs((prev) =>
      prev.filter((m) => {
        if (m.channel !== 'local') return true;
        if (m.clientMsgId && confirmed.has(`${m.senderUid}:${m.clientMsgId}`)) return false;
        const matchedEcho = combinedLocalRaw.some((raw) =>
          isMatchingLocalEcho(
            { senderUid: raw.senderUid, message: raw.message, createdAtMs: raw.createdAt },
            m
          )
        );
        return !matchedEcho;
      })
    );
  }, [combinedLocalRaw]);

  const localMessages = useMemo(
    () =>
      mergeLocalChatMessages({
        scopedHistory: combinedLocalRaw,
        optimistic: optimisticMsgs,
        blockedUids: blockedSet,
        mutedUids: mutedSet,
        maxItems: chatConfig.maxLocalHistoryItems,
      }),
    [combinedLocalRaw, optimisticMsgs, blockedSet, mutedSet]
  );

  const visibleMessages = channel === 'global' ? globalMessages : channel === 'local' ? localMessages : [];

  // Perbarui stempel waktu terbaca saat panel terbuka di tab aktif
  useEffect(() => {
    if (collapsed) return;
    if (channel === 'local' || channel === 'global') {
      const activeList = channel === 'local' ? localMessages : globalMessages;
      const latestMs =
        activeList.length > 0 ? activeList[activeList.length - 1].createdAtMs : Date.now();
      setLastSeenAtByTab((prev) =>
        latestMs > prev[channel] ? { ...prev, [channel]: latestMs } : prev
      );
    }
  }, [collapsed, channel, localMessages, globalMessages]);

  const unreadLocal =
    !collapsed && channel === 'local'
      ? 0
      : countUnreadSince(localMessages, lastSeenAtByTab.local, characterUid);
  const unreadGlobal =
    !collapsed && channel === 'global'
      ? 0
      : countUnreadSince(globalMessages, lastSeenAtByTab.global, characterUid);
  const totalUnread = unreadLocal + unreadGlobal;

  useEffect(() => {
    onUnreadChange?.(totalUnread);
  }, [totalUnread, onUnreadChange]);

  // Smart autoscroll: scroll otomatis hanya bila pengguna sudah berada dekat bagian bawah
  useEffect(() => {
    if (collapsed || (channel !== 'local' && channel !== 'global')) {
      prevRenderedCountRef.current = 0;
      setShowJumpToBottom(false);
      return;
    }
    const el = scrollBoxRef.current;
    if (!el) return;

    const prevCount = prevRenderedCountRef.current;
    prevRenderedCountRef.current = visibleMessages.length;

    if (isNearBottomRef.current || prevCount === 0) {
      el.scrollTop = el.scrollHeight;
      setShowJumpToBottom(false);
    } else if (visibleMessages.length > prevCount) {
      setShowJumpToBottom(true);
    }
  }, [visibleMessages, collapsed, channel]);

  const handleScroll = useCallback(() => {
    const el = scrollBoxRef.current;
    if (!el) return;
    const nearBottom = isScrollNearBottom(el.scrollTop, el.scrollHeight, el.clientHeight);
    isNearBottomRef.current = nearBottom;
    if (nearBottom) {
      setShowJumpToBottom(false);
    }
  }, []);

  const jumpToBottom = useCallback(() => {
    const el = scrollBoxRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    isNearBottomRef.current = true;
    setShowJumpToBottom(false);
  }, []);

  const handleLoadOlderGlobal = async () => {
    if (!oldestGlobalCursor || loadingOlder || !hasMoreOlder) return;
    setLoadingOlder(true);
    try {
      const olderQ = query(
        collection(db, 'chat_logs'),
        where('channel', '==', GLOBAL_CHAT_QUERY_SPEC.channel),
        orderBy(GLOBAL_CHAT_QUERY_SPEC.orderByField, GLOBAL_CHAT_QUERY_SPEC.orderDirection),
        startAfter(oldestGlobalCursor),
        limit(GLOBAL_CHAT_QUERY_SPEC.pageSize)
      );
      const snap = await getDocs(olderQ);
      if (snap.empty) {
        setHasMoreOlder(false);
        return;
      }
      const nextOlder: ChatLogDoc[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ChatLogDoc, 'id'>),
      }));
      setOlderGlobalDocs((prev) => [...prev, ...nextOlder]);
      setOldestGlobalCursor(snap.docs[snap.docs.length - 1]);
      if (snap.docs.length < GLOBAL_CHAT_QUERY_SPEC.pageSize) {
        setHasMoreOlder(false);
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.LIST, 'chat_logs');
      } catch {
        onNotify('Gagal memuat pesan lama.');
      }
    } finally {
      setLoadingOlder(false);
    }
  };

  const dispatchMessage = async (
    targetChannel: 'local' | 'global',
    rawText: string,
    existingKey?: string,
    existingClientMsgId?: string
  ) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;

    let validatedMessage = trimmed;
    try {
      validatedMessage = sanitizeAndFilterMessage(trimmed, { rejectProfanity: true });
    } catch (err) {
      const errMsg = (err as Error)?.message || 'Pesan tidak diperbolehkan.';
      if (existingKey) {
        setOptimisticMsgs((prev) =>
          prev.map((m) =>
            m.key === existingKey ? { ...m, status: 'failed', errorText: errMsg } : m
          )
        );
      }
      onNotify(errMsg);
      return;
    }

    const clientMsgId = existingClientMsgId || createClientMsgId(characterUid);
    const key = existingKey || `opt:${clientMsgId}`;
    const nowMs = Date.now();

    const pendingItem: DisplayChatMessage = {
      key,
      clientMsgId,
      senderUid: characterUid,
      senderName: characterName,
      message: validatedMessage,
      channel: targetChannel,
      createdAtMs: nowMs,
      status: 'pending',
    };

    isNearBottomRef.current = true;
    setOptimisticMsgs((prev) => [...prev.filter((m) => m.key !== key), pendingItem]);
    if (!existingKey) {
      setInput('');
    }
    setSending(true);

    const activeNpcTarget =
      targetChannel === 'local' &&
      currentZone === 'cicalengka' &&
      !interiorRoomId &&
      !inHomeId &&
      !inBusinessId
        ? nearbyNpc && !nearbyNpc.isSleeping && nearbyNpc.distanceToPlayer <= 8.0
          ? nearbyNpc
          : recentNpcTargetRef.current &&
              Date.now() - recentNpcTargetRef.current.seenAtMs <= 12_000
            ? recentNpcTargetRef.current.pose
            : null
        : null;

    if (targetChannel === 'local') {
      onLocalBubble?.(validatedMessage);
    }

    const triggerNpcReply = (cleanText: string) => {
      if (!activeNpcTarget) return;
      const targetNpc = activeNpcTarget;
      void callChatWithNpc(targetNpc.npcId, cleanText)
        .then((npcRes) => {
          const replyAtMs = Date.now();
          onNpcBubble?.(targetNpc.npcId, npcRes.reply);
          setLocalSimHistory((prev) => [
            ...prev.slice(-(chatConfig.maxLocalHistoryItems - 1)),
            {
              id: `npc_reply_${targetNpc.npcId}_${replyAtMs}`,
              senderUid: `npc:${targetNpc.npcId}`,
              senderName: npcRes.npcName || targetNpc.name,
              message: npcRes.reply,
              x: targetNpc.x,
              z: targetNpc.z,
              zone: currentZone,
              interiorId: null,
              homeId: null,
              businessId: null,
              createdAt: replyAtMs,
            },
          ]);
        })
        .catch((err) => {
          const msg = (err as Error)?.message;
          if (msg) {
            onNotify(msg);
          }
        });
    };

    try {
      const res = await callSendChat(targetChannel, validatedMessage, {
        clientMsgId,
        inBusinessId,
      });
      const safeCleanMessage = censorProfanity(res.cleanMessage || validatedMessage);

      if (targetChannel === 'local') {
        if (safeCleanMessage !== validatedMessage) {
          onLocalBubble?.(safeCleanMessage);
        }
        // Selalu simpan ke riwayat lokal klien saat mode simulasi atau saat ngobrol langsung dengan NPC
        if (localSimulation.isActive() || activeNpcTarget) {
          setLocalSimHistory((prev) => [
            ...prev.slice(-(chatConfig.maxLocalHistoryItems - 1)),
            {
              id: `sim_${clientMsgId}`,
              clientMsgId,
              senderUid: characterUid,
              senderName: characterName,
              message: safeCleanMessage,
              x: 0,
              z: 0,
              zone: currentZone,
              interiorId: interiorRoomId,
              homeId: inHomeId,
              businessId: inBusinessId,
              createdAt: nowMs,
            },
          ]);
          setOptimisticMsgs((prev) => prev.filter((m) => m.key !== key));
        } else {
          // Tandai terkirim hingga snapshot RTDB/Firestore fallback tiba
          setOptimisticMsgs((prev) =>
            prev.map((m) =>
              m.key === key ? { ...m, message: safeCleanMessage, status: 'sent' } : m
            )
          );
        }

        triggerNpcReply(safeCleanMessage);
      } else if (localSimulation.isActive()) {
        setLiveGlobalDocs((prev) => [
          {
            id: `sim_${clientMsgId}`,
            clientMsgId,
            senderUid: characterUid,
            senderName: characterName,
            message: safeCleanMessage,
            channel: 'global',
            createdAt: nowMs,
          },
          ...prev.slice(0, chatConfig.globalPageSize - 1),
        ]);
        setOptimisticMsgs((prev) => prev.filter((m) => m.key !== key));
      } else {
        setOptimisticMsgs((prev) =>
          prev.map((m) =>
            m.key === key ? { ...m, message: safeCleanMessage, status: 'sent' } : m
          )
        );
      }
    } catch (err) {
      const errMsg = (err as Error)?.message || 'Gagal mengirim pesan.';
      const isModerationBlock =
        /(dibisukan|spam|kata kasar|kata kotor|pornografi|tidak diperbolehkan|terlalu cepat)/i.test(
          errMsg
        );
      if (targetChannel === 'local' && activeNpcTarget && !isModerationBlock) {
        // Jika backend localChat mengalami gangguan jaringan/RTDB, tetap lanjutkan chat langsung dengan NPC
        setLocalSimHistory((prev) => [
          ...prev.slice(-(chatConfig.maxLocalHistoryItems - 1)),
          {
            id: `sim_${clientMsgId}`,
            clientMsgId,
            senderUid: characterUid,
            senderName: characterName,
            message: validatedMessage,
            x: 0,
            z: 0,
            zone: currentZone,
            interiorId: interiorRoomId,
            homeId: inHomeId,
            businessId: inBusinessId,
            createdAt: nowMs,
          },
        ]);
        setOptimisticMsgs((prev) => prev.filter((m) => m.key !== key));
        triggerNpcReply(validatedMessage);
      } else {
        setOptimisticMsgs((prev) =>
          prev.map((m) => (m.key === key ? { ...m, status: 'failed', errorText: errMsg } : m))
        );
        onNotify(errMsg);
      }
    } finally {
      setSending(false);
    }
  };

  const dispatchMessageRef = useRef(dispatchMessage);
  dispatchMessageRef.current = dispatchMessage;

  useEffect(() => {
    if (!focusInputNonce || focusInputNonce === lastHandledFocusNonceRef.current) return;
    lastHandledFocusNonceRef.current = focusInputNonce;
    setChannel('local');
    setActiveModTarget(null);
    if (!collapsed) {
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [collapsed, focusInputNonce]);

  useEffect(() => {
    if (!pendingQuickLocalMessage || pendingQuickLocalMessage.seq === lastHandledQuickSeqRef.current) {
      return;
    }
    lastHandledQuickSeqRef.current = pendingQuickLocalMessage.seq;
    void dispatchMessageRef.current('local', pendingQuickLocalMessage.text);
  }, [pendingQuickLocalMessage]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (channel !== 'local' && channel !== 'global') return;
    if (!input.trim() || sending) return;
    await dispatchMessage(channel, input);
  };

  const handleSendQuickPhrase = (phrase: string) => {
    if (sending) return;
    void dispatchMessage('local', phrase);
  };

  const handleAddNearbyFriend = async (player: NearbyPlayerInfo) => {
    try {
      const res = await callSendFriendRequest({
        targetUid: player.uid,
        targetName: player.name,
      });
      onNotify(
        res.status === 'accepted'
          ? `Anda dan ${player.name} sekarang berteman!`
          : `Permintaan teman dikirim ke ${player.name}.`
      );
    } catch (err) {
      onNotify((err as Error)?.message || 'Gagal mengirim permintaan teman.');
    }
  };

  const handleBlockToggle = async (target: DisplayChatMessage) => {
    const currentlyBlocked = blockedSet.has(target.senderUid);
    try {
      await callToggleBlockPlayer(target.senderUid, target.senderName, !currentlyBlocked);
      if (localSimulation.isActive()) {
        setBlockedList((prev) =>
          currentlyBlocked
            ? prev.filter((b) => b.targetUid !== target.senderUid)
            : [
                ...prev,
                {
                  targetUid: target.senderUid,
                  targetName: target.senderName,
                  createdAtMs: Date.now(),
                },
              ]
        );
      }
      onNotify(
        currentlyBlocked
          ? `${target.senderName} dibuka blokirnya.`
          : `${target.senderName} diblokir dari chat.`
      );
      setActiveModTarget(null);
    } catch (err) {
      onNotify((err as Error)?.message || 'Gagal memperbarui blokir.');
    }
  };

  const handleLocalMute = (target: DisplayChatMessage) => {
    setMutedUids((prev) =>
      prev.includes(target.senderUid)
        ? prev.filter((u) => u !== target.senderUid)
        : [...prev, target.senderUid]
    );
    onNotify(`${target.senderName} dibisukan di sesi ini.`);
    setActiveModTarget(null);
  };

  const handleReportMessage = async (target: DisplayChatMessage) => {
    try {
      const res = await callReportChatMessage({
        targetUid: target.senderUid,
        targetName: target.senderName,
        messageId: target.id,
        channel: target.channel,
        excerpt: target.message,
        reason: 'Kata kasar atau spam di chat',
      });
      onNotify(
        res.autoMuted
          ? `Laporan terkirim. ${target.senderName} otomatis dibisukan sementara.`
          : `Laporan terhadap ${target.senderName} telah dikirim.`
      );
      setActiveModTarget(null);
    } catch (err) {
      onNotify((err as Error)?.message || 'Gagal mengirim laporan.');
    }
  };

  const handleAddFriend = async (target: DisplayChatMessage) => {
    try {
      const res = await callSendFriendRequest({
        targetUid: target.senderUid,
        targetName: target.senderName,
      });
      onNotify(
        res.status === 'accepted'
          ? `Anda dan ${target.senderName} sekarang berteman!`
          : `Permintaan teman dikirim ke ${target.senderName}.`
      );
      setActiveModTarget(null);
    } catch (err) {
      onNotify((err as Error)?.message || 'Gagal mengirim permintaan teman.');
    }
  };

  const compactLayout = isCompactHud || showTouchControls;
  const scopeLabel = interiorRoomId
    ? 'Di dalam gedung'
    : inHomeId
      ? 'Di dalam rumah'
      : inBusinessId
        ? 'Di dalam toko/usaha'
        : `Radius ${chatConfig.localChatRadiusMeters}m · ${currentZone.toUpperCase()}`;

  const collapsedWrapperClass = isMobileLandscape
    ? 'fixed top-[52px] left-2.5 z-20'
    : compactLayout
      ? drivingMode
        ? 'fixed bottom-[172px] left-3 z-20'
        : 'fixed bottom-[136px] left-3 z-20'
      : 'fixed bottom-4 left-3 z-20';

  const expandedWrapperClass = isMobileLandscape
    ? 'fixed top-[52px] left-2.5 z-30 w-[min(340px,calc(100vw-1.5rem))]'
    : compactLayout
      ? 'fixed left-2 right-2 mx-auto z-30 max-w-sm'
      : 'fixed bottom-4 left-3 z-30 w-full max-w-sm';

  const expandedBottomStyle: React.CSSProperties | undefined =
    !isMobileLandscape && compactLayout
      ? { bottom: `calc(max(12px, env(safe-area-inset-bottom)) + ${keyboardOffsetPx}px)` }
      : undefined;

  if (collapsed && hideCollapsedTrigger) {
    return null;
  }

  return (
    <>
      {collapsed ? (
        <div className={collapsedWrapperClass}>
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            className={`${
              compactLayout ? 'h-9 px-2.5 rounded-xl' : 'min-h-[42px] px-3 py-2 rounded-2xl'
            } flex items-center gap-1.5 border border-[#F5EFE0]/25 bg-[#161E38]/85 backdrop-blur-md text-xs font-semibold text-[#FFFDF8] hover:bg-[#161E38] shadow-xl active:scale-95 transition-transform cursor-pointer`}
            aria-label="Buka Chat Warga"
          >
            <ActionTileIcon kind="chat" className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" />
            <span>
              {compactLayout
                ? 'Chat'
                : `Chat Warga (${channel === 'local' ? 'Lokal' : channel === 'global' ? 'Umum' : channel === 'dm' ? 'DM' : 'Grup'})`}
            </span>
            {totalUnread > 0 && (
              <span className="ml-0.5 inline-flex items-center justify-center rounded-md bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                {totalUnread > 99 ? '99+' : totalUnread}
              </span>
            )}
            <ChevronUp className="h-3.5 w-3.5 text-slate-300" />
          </button>
        </div>
      ) : (
        <div className={expandedWrapperClass} style={expandedBottomStyle}>
          <div className="rounded-2xl border border-[#F5EFE0]/25 bg-[#141C33]/96 backdrop-blur-md shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]">
            <div className="flex items-center justify-between px-3 py-1.5 bg-white/[0.03]">
              <button
                type="button"
                onClick={() => {
                  setCollapsed(true);
                  setActiveModTarget(null);
                }}
                className="flex-1 min-w-0 flex items-center gap-2 text-left text-xs font-semibold text-[#FFFDF8] py-1 cursor-pointer"
              >
                <ActionTileIcon kind="chat" className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">Chat Warga</span>
                <span className="text-[10px] font-normal text-slate-300 truncate">({scopeLabel})</span>
              </button>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setCollapsed(true);
                    setActiveModTarget(null);
                  }}
                  className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                  aria-label="Tutup Chat"
                >
                  {hideCollapsedTrigger ? (
                    <X className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="border-t border-slate-800 p-2.5 space-y-2">
              <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-950 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setChannel('local');
                    setActiveModTarget(null);
                  }}
                  className={`rounded-md py-1 text-[11px] font-semibold flex items-center justify-center gap-1 ${
                    channel === 'local' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span>Lokal</span>
                  {unreadLocal > 0 && (
                    <span className="rounded bg-rose-500 px-1 text-[9px] font-bold text-white">
                      {unreadLocal}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChannel('global');
                    setActiveModTarget(null);
                  }}
                  className={`rounded-md py-1 text-[11px] font-semibold flex items-center justify-center gap-1 ${
                    channel === 'global' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span>Umum</span>
                  {unreadGlobal > 0 && (
                    <span className="rounded bg-rose-500 px-1 text-[9px] font-bold text-white">
                      {unreadGlobal}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChannel('dm');
                    setActiveModTarget(null);
                  }}
                  className={`rounded-md py-1 text-[11px] font-semibold ${
                    channel === 'dm' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Teman
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChannel('group');
                    setActiveModTarget(null);
                  }}
                  className={`rounded-md py-1 text-[11px] font-semibold ${
                    channel === 'group' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Grup
                </button>
              </div>

              {channel === 'local' || channel === 'global' ? (
                <>
                  {channel === 'local' && activeNearbyPlayer && (
                    <div className="rounded-xl border border-[#86C76D]/40 bg-emerald-950/35 px-2 py-1.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1 min-w-0">
                          <UserCheck className="h-3.5 w-3.5 text-[#86C76D] shrink-0" />
                          <span className="text-[10.5px] font-bold text-emerald-200 truncate">
                            Bertemu di sekitar
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {onOpenDmWithPlayer && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenDmWithPlayer({
                                  uid: activeNearbyPlayer.uid,
                                  name: activeNearbyPlayer.name,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-[#7ECBA1]/45 bg-[#3BA9A4]/25 px-2 py-1 text-[10px] font-bold text-[#E6FAF5] hover:bg-[#3BA9A4]/40 cursor-pointer"
                            >
                              <MessageCircle className="h-3 w-3 shrink-0 text-[#7ECBA1]" />
                              <span>DM</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleAddNearbyFriend(activeNearbyPlayer)}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-900/80 px-2 py-1 text-[10px] font-semibold text-emerald-100 hover:bg-emerald-800 cursor-pointer"
                          >
                            <UserPlus className="h-3 w-3 shrink-0" />
                            <span>Teman</span>
                          </button>
                          {onStartP2pAction && (
                            <button
                              type="button"
                              onClick={() =>
                                onStartP2pAction(
                                  {
                                    uid: activeNearbyPlayer.uid,
                                    name: activeNearbyPlayer.name,
                                  },
                                  'transfer'
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/20 px-2 py-1 text-[10px] font-semibold text-amber-200 hover:bg-amber-500/35 cursor-pointer"
                            >
                              <ArrowLeftRight className="h-3 w-3 shrink-0" />
                              <span>Trade</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {nearbyPlayers.map((np) => {
                          const isSelected = np.uid === activeNearbyPlayer.uid;
                          return (
                            <button
                              key={np.uid}
                              type="button"
                              onClick={() => setSelectedNearbyUid(np.uid)}
                              className={`rounded-md px-2 py-0.5 text-[10.5px] font-semibold transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-[#86C76D] text-slate-950'
                                  : 'bg-slate-900/90 text-slate-200 border border-slate-700 hover:bg-slate-800'
                              }`}
                            >
                              {np.name}{' '}
                              <span className="opacity-75 font-mono text-[9.5px]">
                                ({np.sameVehicle ? 'Boncengan' : `${np.distanceMeters.toFixed(0)}m`})
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="relative">
                    <div
                      ref={scrollBoxRef}
                      onScroll={handleScroll}
                      className={`overflow-y-auto space-y-1.5 pr-1 text-xs ${
                        isMobileLandscape ? 'h-24' : 'h-36 sm:h-40'
                      }`}
                    >
                      {channel === 'global' && hasMoreOlder && oldestGlobalCursor && (
                        <div className="flex justify-center pb-1">
                          <button
                            type="button"
                            onClick={handleLoadOlderGlobal}
                            disabled={loadingOlder}
                            className="rounded-md border border-slate-700 bg-slate-900/90 px-2.5 py-1 text-[10px] font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                          >
                            {loadingOlder ? 'Memuat...' : 'Muat pesan lama'}
                          </button>
                        </div>
                      )}

                      {visibleMessages.length === 0 ? (
                        <p className="text-[11px] text-slate-500 text-center py-6">
                          {channel === 'local'
                            ? 'Belum ada obrolan sekitar (35m / ruangan ini). Pesan lokal juga tampil di atas kepala.'
                            : 'Belum ada obrolan umum. Sapa warga Cicalengka!'}
                        </p>
                      ) : (
                        visibleMessages.map((m) => {
                          const isSelf = m.senderUid === characterUid;
                          const timeStr = new Date(toChatMillis(m.createdAtMs)).toLocaleTimeString(
                            'id-ID',
                            { hour: '2-digit', minute: '2-digit' }
                          );
                          return (
                            <div
                              key={m.key}
                              className={`leading-snug break-words rounded-md px-1.5 py-0.5 ${
                                m.status === 'failed'
                                  ? 'bg-rose-950/50 border border-rose-500/40'
                                  : m.status === 'pending'
                                    ? 'opacity-70'
                                    : ''
                              }`}
                            >
                              <span className="text-[10px] text-slate-500 mr-1">{timeStr}</span>
                              {isSelf ? (
                                <span className="font-semibold text-amber-300">{m.senderName}: </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActiveModTarget((prev) =>
                                      prev?.key === m.key ? null : m
                                    )
                                  }
                                  className="font-semibold text-emerald-300 hover:underline text-left"
                                  title="Opsi blokir, bisukan, atau laporkan"
                                >
                                  {m.senderName}:{' '}
                                </button>
                              )}
                              <span className="text-slate-200">{m.message}</span>
                              {m.status === 'pending' && (
                                <Clock className="inline h-3 w-3 ml-1 text-slate-400" />
                              )}
                              {m.status === 'failed' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    dispatchMessage(
                                      m.channel,
                                      m.message,
                                      m.key,
                                      m.clientMsgId
                                    )
                                  }
                                  className="ml-1.5 inline-flex items-center gap-0.5 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-rose-500"
                                >
                                  <RotateCcw className="h-2.5 w-2.5" />
                                  Coba lagi
                                </button>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>

                    {showJumpToBottom && (
                      <button
                        type="button"
                        onClick={jumpToBottom}
                        className="absolute bottom-1 right-2 flex items-center gap-1 rounded-md border border-emerald-400/50 bg-[#161E38]/95 px-2 py-1 text-[10px] font-semibold text-emerald-300 shadow-lg hover:bg-slate-900"
                      >
                        <span>Pesan baru</span>
                        <ArrowDown className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  {activeModTarget && (
                    <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-slate-700 bg-slate-900/95 px-2 py-1.5 text-[11px]">
                      <span className="font-semibold text-slate-200 truncate max-w-[110px]">
                        {activeModTarget.senderName}
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        {onOpenDmWithPlayer && activeModTarget.senderUid !== characterUid && (
                          <button
                            type="button"
                            onClick={() => {
                              onOpenDmWithPlayer({
                                uid: activeModTarget.senderUid,
                                name: activeModTarget.senderName,
                              });
                              setActiveModTarget(null);
                            }}
                            className="inline-flex items-center gap-1 rounded bg-[#3BA9A4]/30 border border-[#7ECBA1]/45 px-2 py-1 text-[10px] font-semibold text-[#E6FAF5] hover:bg-[#3BA9A4]/45"
                          >
                            <MessageCircle className="h-3 w-3" />
                            Chat Pribadi
                          </button>
                        )}
                        {onStartP2pAction && activeModTarget.senderUid !== characterUid && (
                          <button
                            type="button"
                            onClick={() => {
                              onStartP2pAction(
                                {
                                  uid: activeModTarget.senderUid,
                                  name: activeModTarget.senderName,
                                },
                                'transfer'
                              );
                              setActiveModTarget(null);
                            }}
                            className="inline-flex items-center gap-1 rounded bg-amber-500/25 border border-amber-400/40 px-2 py-1 text-[10px] font-semibold text-amber-200 hover:bg-amber-500/40"
                          >
                            <ArrowLeftRight className="h-3 w-3" />
                            Transfer / Trade
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleAddFriend(activeModTarget)}
                          className="inline-flex items-center gap-1 rounded bg-emerald-900/70 px-2 py-1 text-[10px] text-emerald-200 hover:bg-emerald-800"
                        >
                          <UserPlus className="h-3 w-3" />
                          Tambah Teman
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLocalMute(activeModTarget)}
                          className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-700"
                        >
                          <VolumeX className="h-3 w-3" />
                          Bisukan
                        </button>
                        <button
                          type="button"
                          onClick={() => handleBlockToggle(activeModTarget)}
                          className="inline-flex items-center gap-1 rounded bg-rose-900/70 px-2 py-1 text-[10px] text-rose-200 hover:bg-rose-800"
                        >
                          <Ban className="h-3 w-3" />
                          Blokir
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReportMessage(activeModTarget)}
                          className="inline-flex items-center gap-1 rounded bg-amber-900/70 px-2 py-1 text-[10px] text-amber-200 hover:bg-amber-800"
                        >
                          <AlertTriangle className="h-3 w-3" />
                          Laporkan
                        </button>
                      </div>
                    </div>
                  )}

                  {channel === 'local' && activeNearbyPlayer && (
                    <div className="flex flex-wrap gap-1">
                      {getMeetingQuickPhrases(activeNearbyPlayer.sameVehicle).map((phrase) => (
                        <button
                          key={phrase}
                          type="button"
                          disabled={sending}
                          onClick={() => handleSendQuickPhrase(phrase)}
                          className="rounded-lg border border-slate-700 bg-slate-900/90 px-2 py-1 text-[10.5px] font-medium text-slate-200 hover:border-emerald-400/60 hover:bg-slate-800 hover:text-white disabled:opacity-50 cursor-pointer"
                        >
                          {phrase}
                        </button>
                      ))}
                    </div>
                  )}

                  <form onSubmit={handleSend} className="flex gap-1.5">
                    <input
                      ref={inputRef}
                      type="text"
                      maxLength={chatConfig.maxMessageLength}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder={
                        channel === 'local'
                          ? activeNearbyPlayer
                            ? `Ngobrol dengan ${activeNearbyPlayer.name}...`
                            : nearbyNpc && !nearbyNpc.isSleeping && nearbyNpc.distanceToPlayer <= 8.0
                              ? `Ngobrol ke ${nearbyNpc.name} / warga sekitar...`
                              : 'Ngobrol ka warga deukeut...'
                          : 'Tulis chat umum...'
                      }
                      className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={sending || !input.trim()}
                      className="rounded-lg bg-emerald-500 px-2.5 py-1.5 text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                      aria-label="Kirim pesan"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  </form>
                </>
              ) : (
                <div className="rounded-lg bg-slate-950/80 p-3 text-center space-y-2">
                  <p className="text-[11px] text-slate-300">
                    {channel === 'dm'
                      ? 'Pesan Pribadi (DM) & daftar teman diakses lewat aplikasi Pesan di HP dalam game.'
                      : 'Obrolan Grup kecil (patungan, kerja sama usaha, & warga) dikelola melalui aplikasi Pesan di HP.'}
                  </p>
                  {onOpenPhoneTab && (
                    <button
                      type="button"
                      onClick={() => onOpenPhoneTab('messages')}
                      className="rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-emerald-400"
                    >
                      Buka Aplikasi Pesan
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
