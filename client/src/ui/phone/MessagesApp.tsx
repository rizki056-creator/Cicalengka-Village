import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onDisconnect, onValue, ref, remove, set } from 'firebase/database';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  ArrowLeft,
  ArrowLeftRight,
  Ban,
  Check,
  CheckCheck,
  Crown,
  Home,
  LogOut,
  MapPin,
  MessageSquarePlus,
  Navigation,
  Plus,
  Send,
  Smile,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import socialJson from '../../../../functions/src/config/social.json';
import {
  buildDmThreadId,
  formatLocationShareToken,
  parseLocationShareToken,
  validateGroupName,
} from '../../../../functions/src/helpers/social';
import { censorProfanity } from '../../../../functions/src/helpers/profanity';
import {
  callCreateGroup,
  callManageGroupMember,
  callMarkChatRead,
  callSearchPlayers,
  callSendDirectMessage,
  callSendGroupMessage,
  callToggleBlockPlayer,
} from '../../firebase/api';
import { db, rtdb } from '../../firebase/config';
import { localSimulation } from '../../firebase/localSimulation';
import type {
  ActivePhoneP2pTarget,
  BlockedPlayerDoc,
  CharacterDoc,
  DmMessageDoc,
  DmThreadDoc,
  FriendDoc,
  GroupMemberDoc,
  GroupMessageDoc,
  PropertyDoc,
  TypingEntry,
  UsernameLookupResult,
  ZoneId,
} from '../../types/game';
import { createClientMsgId } from '../chatStateHelpers';

export interface ActivePhoneChatTarget {
  kind: 'dm' | 'group';
  targetId: string; // peerUid for DM or groupId for group
  peerName?: string;
  peerUsername?: string;
}

interface MessagesAppProps {
  character: CharacterDoc;
  friends: FriendDoc[];
  blockedPlayers: BlockedPlayerDoc[];
  dmThreads: DmThreadDoc[];
  myGroupMemberships: GroupMemberDoc[];
  onlineUidSet: Record<string, boolean>;
  onlinePlayers?: Array<{ uid: string; name: string; currentZone?: string }>;
  readOnly?: boolean;
  playerPos?: { x: number; z: number };
  properties?: PropertyDoc[];
  simActive: boolean;
  simDmMessages: Record<string, DmMessageDoc[]>;
  simGroupMembers: Record<string, GroupMemberDoc[]>;
  simGroupMessages: Record<string, GroupMessageDoc[]>;
  simTypingByRoom: Record<string, Record<string, TypingEntry>>;
  initialTarget: ActivePhoneChatTarget | null;
  onConsumeTarget: () => void;
  onOpenContacts: () => void;
  onOpenP2p?: (target: ActivePhoneP2pTarget) => void;
  onGuideToPoint?: (target: {
    id: string;
    label: string;
    subtitle?: string;
    x: number;
    z: number;
    zone?: ZoneId;
  }) => void;
  onClosePhone?: () => void;
  onNotify: (msg: string) => void;
}

function formatClockTime(ms: number): string {
  if (!ms) return '';
  try {
    return new Date(ms).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const MessagesApp: React.FC<MessagesAppProps> = ({
  character,
  friends,
  blockedPlayers,
  dmThreads,
  myGroupMemberships,
  onlineUidSet,
  onlinePlayers = [],
  readOnly = false,
  playerPos,
  properties = [],
  simActive,
  simDmMessages,
  simGroupMembers,
  simGroupMessages,
  simTypingByRoom,
  initialTarget,
  onConsumeTarget,
  onOpenContacts,
  onOpenP2p,
  onGuideToPoint,
  onClosePhone,
  onNotify,
}) => {
  const [tab, setTab] = useState<'dm' | 'group'>('dm');
  const [activeDmPeer, setActiveDmPeer] = useState<{
    uid: string;
    name: string;
    username?: string;
  } | null>(null);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);

  const [newDmPickerOpen, setNewDmPickerOpen] = useState(false);
  const [dmSearchText, setDmSearchText] = useState('');
  const [dmSearchResults, setDmSearchResults] = useState<UsernameLookupResult[] | null>(null);
  const [dmSearching, setDmSearching] = useState(false);

  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [groupNameDraft, setGroupNameDraft] = useState('');
  const [selectedFriendUids, setSelectedFriendUids] = useState<string[]>([]);
  const [creatingGroup, setCreatingGroup] = useState(false);

  const [showGroupMembersSheet, setShowGroupMembersSheet] = useState(false);
  const [memberActionBusy, setMemberActionBusy] = useState<string | null>(null);

  const [fsDmMessages, setFsDmMessages] = useState<DmMessageDoc[]>([]);
  const [fsGroupMessages, setFsGroupMessages] = useState<GroupMessageDoc[]>([]);
  const [fsGroupMembers, setFsGroupMembers] = useState<GroupMemberDoc[]>([]);
  const [dmFetchLimit, setDmFetchLimit] = useState<number>(socialJson.dmMessagesLimit);
  const [groupFetchLimit, setGroupFetchLimit] = useState<number>(socialJson.dmMessagesLimit);

  const [rtdbTypingMap, setRtdbTypingMap] = useState<Record<string, TypingEntry>>({});
  const [typingNowMs, setTypingNowMs] = useState(() => Date.now());

  const [composerText, setComposerText] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [sending, setSending] = useState(false);

  const lastTypingWriteAtRef = useRef(0);
  const idleTypingTimerRef = useRef<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Konsumsi target langsung (misal dari aplikasi Kontak atau ChatBox)
  useEffect(() => {
    if (!initialTarget) return;
    if (initialTarget.kind === 'dm') {
      setTab('dm');
      setActiveGroupId(null);
      setNewDmPickerOpen(false);
      setCreateGroupOpen(false);
      setActiveDmPeer({
        uid: initialTarget.targetId,
        name: initialTarget.peerName || 'Warga',
        username: initialTarget.peerUsername,
      });
    } else {
      setTab('group');
      setActiveDmPeer(null);
      setNewDmPickerOpen(false);
      setCreateGroupOpen(false);
      setActiveGroupId(initialTarget.targetId);
    }
    onConsumeTarget();
  }, [initialTarget, onConsumeTarget]);

  const activeThreadId = useMemo(
    () => (activeDmPeer ? buildDmThreadId(character.uid, activeDmPeer.uid) : null),
    [activeDmPeer, character.uid]
  );

  const activeTypingRoomId = activeThreadId
    ? `dm_${activeThreadId}`
    : activeGroupId
      ? `grp_${activeGroupId}`
      : null;

  const dmUnreadTotal = useMemo(
    () =>
      dmThreads.reduce(
        (acc, t) => acc + Math.max(0, Number(t.unreadCounts?.[character.uid] || 0)),
        0
      ),
    [dmThreads, character.uid]
  );

  const groupUnreadTotal = useMemo(
    () =>
      myGroupMemberships.reduce(
        (acc, m) => acc + Math.max(0, Number(m.unreadCount || 0)),
        0
      ),
    [myGroupMemberships]
  );

  const sortedDmThreads = useMemo(
    () => [...dmThreads].sort((a, b) => (b.lastMessageAtMs || 0) - (a.lastMessageAtMs || 0)),
    [dmThreads]
  );

  const sortedGroups = useMemo(
    () =>
      [...myGroupMemberships].sort((a, b) => (b.lastMessageAtMs || 0) - (a.lastMessageAtMs || 0)),
    [myGroupMemberships]
  );

  const blockedSet = useMemo(
    () => new Set(blockedPlayers.map((b) => b.targetUid)),
    [blockedPlayers]
  );

  const activeThreadDoc = useMemo(
    () => (activeThreadId ? dmThreads.find((t) => t.id === activeThreadId) ?? null : null),
    [activeThreadId, dmThreads]
  );

  const activeGroupSummary = useMemo(
    () => (activeGroupId ? myGroupMemberships.find((g) => g.groupId === activeGroupId) ?? null : null),
    [activeGroupId, myGroupMemberships]
  );

  // Tutup room grup otomatis jika user sudah keluar atau dikeluarkan
  useEffect(() => {
    if (activeGroupId && !myGroupMemberships.some((m) => m.groupId === activeGroupId)) {
      setActiveGroupId(null);
      setShowGroupMembersSheet(false);
    }
  }, [activeGroupId, myGroupMemberships]);

  useEffect(() => {
    setDmFetchLimit(socialJson.dmMessagesLimit);
    setEmojiOpen(false);
  }, [activeThreadId]);

  useEffect(() => {
    setGroupFetchLimit(socialJson.dmMessagesLimit);
    setEmojiOpen(false);
  }, [activeGroupId]);

  // Listener pesan DM aktif
  useEffect(() => {
    if (!activeThreadId || simActive) {
      setFsDmMessages([]);
      return;
    }
    const q = query(
      collection(db, 'dm_threads', activeThreadId, 'messages'),
      orderBy('createdAtMs', 'desc'),
      limit(dmFetchLimit)
    );
    return onSnapshot(
      q,
      (snap) => {
        const docs = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<DmMessageDoc, 'id'>) }))
          .reverse();
        setFsDmMessages(docs);
      },
      () => setFsDmMessages([])
    );
  }, [activeThreadId, simActive, dmFetchLimit]);

  // Listener pesan & anggota grup aktif
  useEffect(() => {
    if (!activeGroupId || simActive) {
      setFsGroupMessages([]);
      setFsGroupMembers([]);
      return;
    }
    const uMsgs = onSnapshot(
      query(
        collection(db, 'groups', activeGroupId, 'messages'),
        orderBy('createdAtMs', 'desc'),
        limit(groupFetchLimit)
      ),
      (snap) => {
        setFsGroupMessages(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<GroupMessageDoc, 'id'>) }))
            .reverse()
        );
      },
      () => setFsGroupMessages([])
    );

    const uMembers = onSnapshot(
      query(collection(db, 'groups', activeGroupId, 'group_members'), limit(socialJson.maxGroupMembers + 2)),
      (snap) => {
        setFsGroupMembers(snap.docs.map((d) => d.data() as GroupMemberDoc));
      },
      () => setFsGroupMembers([])
    );

    return () => {
      uMsgs();
      uMembers();
    };
  }, [activeGroupId, simActive, groupFetchLimit]);

  // Tandai sudah dibaca saat membuka atau menerima pesan baru di thread/grup yang sedang dibuka
  const currentDmUnread = activeThreadDoc
    ? Number(activeThreadDoc.unreadCounts?.[character.uid] || 0)
    : 0;
  useEffect(() => {
    if (!activeThreadId || !activeThreadDoc) return;
    if (currentDmUnread > 0) {
      void callMarkChatRead('dm', activeThreadId).catch(() => {});
    }
  }, [activeThreadId, activeThreadDoc, currentDmUnread]);

  const currentGroupUnread = activeGroupSummary ? Number(activeGroupSummary.unreadCount || 0) : 0;
  useEffect(() => {
    if (!activeGroupId || !activeGroupSummary) return;
    if (currentGroupUnread > 0) {
      void callMarkChatRead('group', activeGroupId).catch(() => {});
    }
  }, [activeGroupId, activeGroupSummary, currentGroupUnread]);

  // RTDB Typing listener + auto-prune timer
  useEffect(() => {
    if (!activeTypingRoomId || simActive || !rtdb) {
      setRtdbTypingMap({});
      return;
    }
    const roomRef = ref(rtdb, `typing/${activeTypingRoomId}`);
    const unsub = onValue(
      roomRef,
      (snap) => {
        const val = (snap.val() || {}) as Record<string, { name?: string; atMs?: number }>;
        const mapped: Record<string, TypingEntry> = {};
        for (const [uid, entry] of Object.entries(val)) {
          if (entry && typeof entry.name === 'string' && typeof entry.atMs === 'number') {
            mapped[uid] = { uid, name: entry.name, atMs: entry.atMs };
          }
        }
        setRtdbTypingMap(mapped);
      },
      () => setRtdbTypingMap({})
    );

    const selfTypingRef = ref(rtdb, `typing/${activeTypingRoomId}/${character.uid}`);
    void onDisconnect(selfTypingRef).remove().catch(() => {});

    return () => {
      unsub();
      void remove(selfTypingRef).catch(() => {});
    };
  }, [activeTypingRoomId, simActive, character.uid]);

  // Tick tiap 1 detik saat berada di room chat agar indikator mengetik otomatis hilang setelah typingTtlMs
  useEffect(() => {
    if (!activeTypingRoomId) return;
    const id = window.setInterval(() => setTypingNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeTypingRoomId]);

  const publishTyping = useCallback(
    (active: boolean) => {
      if (!activeTypingRoomId) return;
      if (simActive) {
        localSimulation.setTypingState(activeTypingRoomId, active);
        return;
      }
      if (!rtdb) return;
      const selfRef = ref(rtdb, `typing/${activeTypingRoomId}/${character.uid}`);
      if (!active) {
        lastTypingWriteAtRef.current = 0;
        void remove(selfRef).catch(() => {});
        return;
      }
      const now = Date.now();
      if (now - lastTypingWriteAtRef.current < 2200) return;
      lastTypingWriteAtRef.current = now;
      void set(selfRef, { name: character.name.slice(0, 32), atMs: now }).catch(() => {});
    },
    [activeTypingRoomId, simActive, character.uid, character.name]
  );

  useEffect(() => {
    return () => {
      if (idleTypingTimerRef.current !== null) {
        window.clearTimeout(idleTypingTimerRef.current);
      }
    };
  }, []);

  const displayedDmMessages = useMemo(
    () => (activeThreadId ? (simActive ? simDmMessages[activeThreadId] || [] : fsDmMessages) : []),
    [activeThreadId, simActive, simDmMessages, fsDmMessages]
  );

  const displayedGroupMessages = useMemo(
    () =>
      activeGroupId ? (simActive ? simGroupMessages[activeGroupId] || [] : fsGroupMessages) : [],
    [activeGroupId, simActive, simGroupMessages, fsGroupMessages]
  );

  const displayedGroupMembers = useMemo(
    () =>
      activeGroupId ? (simActive ? simGroupMembers[activeGroupId] || [] : fsGroupMembers) : [],
    [activeGroupId, simActive, simGroupMembers, fsGroupMembers]
  );

  const activeTypers = useMemo(() => {
    if (!activeTypingRoomId) return [];
    const source = simActive ? simTypingByRoom[activeTypingRoomId] || {} : rtdbTypingMap;
    return Object.values(source).filter(
      (entry) =>
        entry.uid !== character.uid && typingNowMs - entry.atMs <= socialJson.typingTtlMs
    );
  }, [activeTypingRoomId, simActive, simTypingByRoom, rtdbTypingMap, character.uid, typingNowMs]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [displayedDmMessages.length, displayedGroupMessages.length, activeTypers.length]);

  const handleComposerChange = (value: string) => {
    if (readOnly) return;
    setComposerText(value);
    if (!activeTypingRoomId) return;
    if (idleTypingTimerRef.current !== null) {
      window.clearTimeout(idleTypingTimerRef.current);
    }
    if (value.trim().length > 0) {
      publishTyping(true);
      idleTypingTimerRef.current = window.setTimeout(() => {
        publishTyping(false);
      }, Math.max(2500, socialJson.typingTtlMs - 1500));
    } else {
      publishTyping(false);
    }
  };

  const sendTextToActiveRoom = async (rawText: string, clearComposer: boolean) => {
    if (readOnly) {
      onNotify('Hentikan kendaraan dahulu sebelum mengirim pesan.');
      return;
    }
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;

    setSending(true);
    publishTyping(false);
    try {
      const clientMsgId = createClientMsgId(character.uid);
      if (activeDmPeer) {
        await callSendDirectMessage({
          targetUid: activeDmPeer.uid,
          targetName: activeDmPeer.name,
          text: trimmed,
          clientMsgId,
        });
      } else if (activeGroupId) {
        await callSendGroupMessage({
          groupId: activeGroupId,
          text: trimmed,
          clientMsgId,
        });
      }
      if (clearComposer) {
        setComposerText('');
        setEmojiOpen(false);
      }
    } catch (err) {
      onNotify((err as Error).message || 'Gagal mengirim pesan.');
    } finally {
      setSending(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendTextToActiveRoom(composerText, true);
  };

  const handleShareLocation = async () => {
    if (readOnly) {
      onNotify('Hentikan kendaraan dahulu sebelum membagikan lokasi.');
      return;
    }
    const token = formatLocationShareToken({
      zone: (character.currentZone || 'cicalengka') as ZoneId,
      x: playerPos?.x ?? 0,
      z: playerPos?.z ?? 0,
      label: 'Posisi Saya',
    });
    await sendTextToActiveRoom(token, false);
  };

  const shareableProperty = useMemo(() => {
    if (!properties.length) return null;
    if (character.currentHomeId) {
      const home = properties.find((p) => p.id === character.currentHomeId);
      if (home) return home;
    }
    return properties.find((p) => p.ownerId === character.uid) ?? null;
  }, [properties, character.currentHomeId, character.uid]);

  const handleShareProperty = async () => {
    if (readOnly) {
      onNotify('Hentikan kendaraan dahulu sebelum membagikan lokasi properti.');
      return;
    }
    if (!shareableProperty) {
      onNotify('Anda belum memiliki atau menyewa properti untuk dibagikan.');
      return;
    }
    const token = formatLocationShareToken({
      zone: (shareableProperty.zone || 'cicalengka') as ZoneId,
      x: shareableProperty.position.x,
      z: shareableProperty.position.z,
      label: shareableProperty.name,
    });
    await sendTextToActiveRoom(token, false);
  };

  const renderMessageContent = (text: string, isSelf: boolean) => {
    const loc = parseLocationShareToken(text);
    if (!loc) return censorProfanity(text);
    return (
      <div className="space-y-1.5">
        <div
          className={`flex items-start gap-2 rounded-xl px-2.5 py-2 border ${
            isSelf
              ? 'border-[#0E162B]/25 bg-[#0E162B]/15 text-[#0E162B]'
              : 'border-[#7BC4EB]/35 bg-[#121931] text-[#FFFDF8]'
          }`}
        >
          <MapPin className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="text-[11px] font-extrabold truncate">{loc.label}</div>
            <div className="text-[10px] opacity-80">
              Zona {loc.zone} · ({loc.x.toFixed(0)}, {loc.z.toFixed(0)})
            </div>
          </div>
        </div>
        {onGuideToPoint && (
          <button
            type="button"
            onClick={() => {
              onGuideToPoint({
                id: `chat_loc_${loc.zone}_${loc.x}_${loc.z}`,
                label: loc.label,
                subtitle: `Lokasi dari Pesan · ${loc.zone}`,
                x: loc.x,
                z: loc.z,
                zone: loc.zone,
              });
              onNotify(`GPS diarahkan ke ${loc.label}.`);
              onClosePhone?.();
            }}
            className={`w-full min-h-[30px] rounded-lg px-2 text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
              isSelf
                ? 'bg-[#0E162B] text-[#FFFDF8] hover:bg-[#192647]'
                : 'bg-[#3BA9A4] text-[#0E162B] hover:bg-[#4ec0ba]'
            }`}
          >
            <Navigation className="h-3 w-3" />
            Arahkan GPS
          </button>
        )}
      </div>
    );
  };

  const blockedUidSet = useMemo(
    () => new Set(blockedPlayers.map((b) => b.targetUid)),
    [blockedPlayers]
  );

  const findLocalDmCandidates = (rawQuery: string): UsernameLookupResult[] => {
    const rawLower = rawQuery.trim().replace(/^@+/, '').toLowerCase();
    const compact = rawLower.replace(/\s+/g, '');
    if (compact.length < 2) return [];

    const map = new Map<string, UsernameLookupResult>();
    const addIfMatch = (uid: string, name: string, username = '') => {
      if (!uid || uid === character.uid || blockedUidSet.has(uid)) return;
      const unameLower = username.toLowerCase();
      const nameLower = name.toLowerCase();
      if (
        unameLower.includes(compact) ||
        unameLower.includes(rawLower) ||
        nameLower.includes(rawLower) ||
        uid.toLowerCase().includes(rawLower)
      ) {
        const prev = map.get(uid);
        map.set(uid, {
          uid,
          username: prev?.username || username,
          characterName: prev?.characterName && prev.characterName !== 'Warga' ? prev.characterName : name || 'Warga',
        });
      }
    };

    for (const fr of friends) {
      addIfMatch(fr.friendUid, fr.friendName, fr.friendUsername || '');
    }
    for (const op of onlinePlayers) {
      addIfMatch(op.uid, op.name, '');
    }
    for (const t of dmThreads) {
      const peerUid = t.memberUids.find((u) => u !== character.uid);
      if (!peerUid) continue;
      const meta = t.memberMeta?.[peerUid];
      addIfMatch(peerUid, meta?.name || 'Warga', meta?.username || '');
    }
    return Array.from(map.values());
  };

  const handleSearchDmPeer = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = dmSearchText.trim().replace(/^@+/, '');
    if (clean.replace(/\s+/g, '').length < 2) {
      onNotify('Ketik minimal 2 huruf @username atau nama warga.');
      return;
    }
    setDmSearching(true);
    try {
      const localMatches = findLocalDmCandidates(clean);
      const res = await callSearchPlayers(clean);
      const merged = new Map<string, UsernameLookupResult>();
      for (const item of [...(res.results || []), ...localMatches]) {
        if (!item.uid || item.uid === character.uid || blockedUidSet.has(item.uid)) continue;
        const prev = merged.get(item.uid);
        merged.set(item.uid, {
          uid: item.uid,
          username: prev?.username || item.username,
          characterName:
            prev?.characterName && prev.characterName !== 'Warga'
              ? prev.characterName
              : item.characterName,
        });
      }
      setDmSearchResults(Array.from(merged.values()));
    } catch (err) {
      const localMatches = findLocalDmCandidates(clean);
      if (localMatches.length > 0) {
        setDmSearchResults(localMatches);
      } else {
        setDmSearchResults([]);
        onNotify((err as Error).message || 'Pencarian gagal.');
      }
    } finally {
      setDmSearching(false);
    }
  };

  const handleCreateGroupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onNotify('Hentikan kendaraan dahulu sebelum membuat grup.');
      return;
    }
    const check = validateGroupName(groupNameDraft, socialJson);
    if (!check.ok) {
      onNotify(check.error);
      return;
    }
    setCreatingGroup(true);
    try {
      const res = await callCreateGroup({
        name: check.name,
        memberUids: selectedFriendUids,
      });
      setCreateGroupOpen(false);
      setGroupNameDraft('');
      setSelectedFriendUids([]);
      setActiveGroupId(res.groupId);
      onNotify(`Grup "${res.name}" berhasil dibuat.`);
    } catch (err) {
      onNotify((err as Error).message || 'Gagal membuat grup.');
    } finally {
      setCreatingGroup(false);
    }
  };

  const handleGroupMemberAction = async (
    action: 'add' | 'remove' | 'leave',
    targetUid?: string
  ) => {
    if (!activeGroupId) return;
    if (readOnly) {
      onNotify('Hentikan kendaraan dahulu sebelum mengelola anggota grup.');
      return;
    }
    setMemberActionBusy(`${action}_${targetUid || 'self'}`);
    try {
      const res = await callManageGroupMember({
        groupId: activeGroupId,
        action,
        targetUid,
      });
      if (action === 'leave') {
        setShowGroupMembersSheet(false);
        setActiveGroupId(null);
        onNotify(res.disbanded ? 'Anda keluar dan grup dibubarkan.' : 'Anda keluar dari grup.');
      } else if (action === 'add') {
        onNotify('Teman ditambahkan ke grup.');
      } else {
        onNotify('Anggota dikeluarkan dari grup.');
      }
    } catch (err) {
      onNotify((err as Error).message || 'Gagal mengelola anggota grup.');
    } finally {
      setMemberActionBusy(null);
    }
  };

  // --- VIEW: CONVERSATION DM ---
  if (activeDmPeer && activeThreadId) {
    const isBlocked = blockedSet.has(activeDmPeer.uid);
    const peerOnline = Boolean(onlineUidSet[activeDmPeer.uid]);
    const meta = activeThreadDoc?.memberMeta?.[activeDmPeer.uid];
    const displayName = meta?.name || activeDmPeer.name;
    const displayUsername = meta?.username || activeDmPeer.username;

    const peerUnread = Math.max(0, Number(activeThreadDoc?.unreadCounts?.[activeDmPeer.uid] || 0));
    const selfMsgIds = displayedDmMessages
      .filter((m) => m.senderUid === character.uid)
      .map((m) => m.id);
    const unreadSelfIdSet = new Set(
      peerUnread > 0 ? selfMsgIds.slice(-peerUnread) : []
    );

    return (
      <div className="flex h-full flex-col bg-[#121931] text-[#FFFDF8]">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#182140] px-3 py-2.5 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                publishTyping(false);
                setActiveDmPeer(null);
                setComposerText('');
                setEmojiOpen(false);
              }}
              className="min-h-[36px] min-w-[36px] rounded-xl bg-white/10 flex items-center justify-center hover:bg-white/20 cursor-pointer shrink-0"
              aria-label="Kembali ke daftar pesan"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className={`h-2 w-2 rounded-full shrink-0 ${
                    peerOnline ? 'bg-emerald-400' : 'bg-slate-500'
                  }`}
                />
                <span className="text-xs font-bold truncate">{displayName}</span>
              </div>
              <div className="text-[10px] text-slate-400 truncate">
                {displayUsername ? `@${displayUsername} · ` : ''}
                {peerOnline ? 'Online' : 'Offline'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {onOpenP2p && !isBlocked && !readOnly && (
              <button
                type="button"
                onClick={() =>
                  onOpenP2p({
                    tab: 'transfer',
                    peerUid: activeDmPeer.uid,
                    peerName: displayName,
                    peerUsername: displayUsername,
                  })
                }
                className="min-h-[34px] rounded-lg border border-[#F2B84B]/45 bg-[#F2B84B]/20 px-2 text-[10px] font-bold text-[#F7D166] hover:bg-[#F2B84B]/35 flex items-center gap-1 cursor-pointer shrink-0"
                title="Transfer, Tagih, atau Barter"
              >
                <ArrowLeftRight className="h-3 w-3" />
                Kirim/Trade
              </button>
            )}
            <button
              type="button"
              disabled={readOnly}
              onClick={async () => {
                if (readOnly) return;
                try {
                  await callToggleBlockPlayer(activeDmPeer.uid, displayName, !isBlocked);
                  onNotify(!isBlocked ? `${displayName} diblokir.` : `Blokir ${displayName} dibuka.`);
                } catch (err) {
                  onNotify((err as Error).message || 'Gagal mengubah blokir.');
                }
              }}
              className={`min-h-[34px] rounded-lg border px-2 text-[10px] font-semibold flex items-center gap-1 disabled:opacity-45 cursor-pointer shrink-0 ${
                isBlocked
                  ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                  : 'border-rose-400/30 bg-rose-500/15 text-rose-200 hover:bg-rose-500/30'
              }`}
            >
              <Ban className="h-3 w-3" />
              {isBlocked ? 'Buka Blokir' : 'Blokir'}
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-2">
          {!simActive && displayedDmMessages.length >= dmFetchLimit && (
            <div className="flex justify-center pb-1">
              <button
                type="button"
                onClick={() => setDmFetchLimit((n) => n + socialJson.dmMessagesLimit)}
                className="rounded-lg border border-white/15 bg-white/5 px-3 py-1 text-[10px] font-semibold text-sky-300 hover:bg-white/10 cursor-pointer"
              >
                Muat pesan lebih lama
              </button>
            </div>
          )}

          {displayedDmMessages.length === 0 ? (
            <div className="py-10 text-center text-[11px] text-slate-400">
              Belum ada pesan dengan {displayName}. Mulai sapa sekarang!
            </div>
          ) : (
            displayedDmMessages.map((m) => {
              const isSelf = m.senderUid === character.uid;
              const isReadByPeer = isSelf && !unreadSelfIdSet.has(m.id);
              return (
                <div key={m.id} className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[82%] rounded-2xl px-3 py-2 text-xs leading-relaxed break-words ${
                      isSelf
                        ? 'bg-[#3BA9A4] text-[#0E162B] rounded-br-sm font-medium'
                        : 'bg-[#1F2B4D] text-[#FFFDF8] rounded-bl-sm border border-white/10'
                    }`}
                  >
                    {renderMessageContent(m.text, isSelf)}
                  </div>
                  <span className="mt-0.5 px-1 text-[9px] text-slate-400 font-mono inline-flex items-center gap-1">
                    <span>{formatClockTime(m.createdAtMs)}</span>
                    {isSelf && (
                      <span
                        className={`inline-flex items-center gap-0.5 font-sans ${
                          isReadByPeer ? 'text-[#7ECBA1]' : 'text-slate-400'
                        }`}
                        title={isReadByPeer ? 'Dibaca' : 'Terkirim'}
                      >
                        {isReadByPeer ? (
                          <>
                            <CheckCheck className="h-3 w-3" />
                            <span>Dibaca</span>
                          </>
                        ) : (
                          <>
                            <Check className="h-3 w-3" />
                            <span>Terkirim</span>
                          </>
                        )}
                      </span>
                    )}
                  </span>
                </div>
              );
            })
          )}
          {activeTypers.length > 0 && (
            <div className="text-[10px] italic text-[#7ECBA1] px-1">
              {activeTypers[0].name} sedang mengetik...
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {isBlocked ? (
          <div className="border-t border-rose-400/30 bg-rose-950/50 px-3 py-2.5 text-center text-[11px] text-rose-200">
            Pemain ini sedang Anda blokir. Buka blokir terlebih dahulu untuk mengirim pesan.
          </div>
        ) : readOnly ? (
          <div className="border-t border-amber-400/30 bg-amber-950/40 px-3 py-2.5 text-center text-[11px] font-semibold text-amber-200">
            Mode berkendara: Anda hanya dapat membaca pesan. Hentikan kendaraan untuk membalas.
          </div>
        ) : (
          <div className="border-t border-white/10 bg-[#182140] px-2.5 py-2 space-y-2 shrink-0">
            {emojiOpen && (
              <div className="flex flex-wrap gap-1 rounded-xl border border-white/10 bg-[#10172C] p-1.5">
                {(socialJson.dmEmojiQuickList || []).map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setComposerText((prev) => `${prev}${em}`)}
                    className="h-8 w-8 rounded-lg hover:bg-white/10 text-base flex items-center justify-center cursor-pointer"
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}
            <form onSubmit={handleSendMessage} className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setEmojiOpen((v) => !v)}
                className={`min-h-[40px] min-w-[36px] rounded-xl border flex items-center justify-center cursor-pointer shrink-0 ${
                  emojiOpen
                    ? 'border-[#3BA9A4] bg-[#3BA9A4]/25 text-[#7ECBA1]'
                    : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
                title="Pilih Emoji"
                aria-label="Pilih Emoji"
              >
                <Smile className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => void handleShareLocation()}
                className="min-h-[40px] min-w-[36px] rounded-xl border border-white/15 bg-white/5 text-[#7BC4EB] flex items-center justify-center hover:bg-white/10 disabled:opacity-40 cursor-pointer shrink-0"
                title="Bagikan Lokasi Saat Ini"
                aria-label="Bagikan Lokasi"
              >
                <MapPin className="h-4 w-4" />
              </button>
              {shareableProperty && (
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => void handleShareProperty()}
                  className="min-h-[40px] min-w-[36px] rounded-xl border border-white/15 bg-white/5 text-[#F7D166] flex items-center justify-center hover:bg-white/10 disabled:opacity-40 cursor-pointer shrink-0"
                  title={`Bagikan Lokasi ${shareableProperty.name}`}
                  aria-label="Bagikan Lokasi Properti"
                >
                  <Home className="h-4 w-4" />
                </button>
              )}
              <input
                type="text"
                value={composerText}
                onChange={(e) => handleComposerChange(e.target.value)}
                placeholder={`Kirim pesan ke ${displayName}...`}
                maxLength={socialJson.dmMaxMessageLength}
                className="flex-1 min-w-0 min-h-[40px] rounded-xl border border-white/20 bg-[#10172C] px-2.5 text-xs text-[#FFFDF8] placeholder:text-slate-500 focus:border-[#3BA9A4] focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || !composerText.trim()}
                className="min-h-[40px] min-w-[40px] rounded-xl bg-[#3BA9A4] text-[#10172C] flex items-center justify-center hover:bg-[#4ec0ba] disabled:opacity-40 cursor-pointer shrink-0"
                aria-label="Kirim DM"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        )}
      </div>
    );
  }

  // --- VIEW: CONVERSATION GROUP ---
  if (activeGroupId && activeGroupSummary) {
    const isOwner = activeGroupSummary.ownerUid === character.uid;
    const memberUidSet = new Set(displayedGroupMembers.map((m) => m.uid));
    const addableFriends = friends.filter((f) => !memberUidSet.has(f.friendUid));

    return (
      <div className="flex h-full flex-col bg-[#121931] text-[#FFFDF8]">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#182140] px-3 py-2.5 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                publishTyping(false);
                setShowGroupMembersSheet(false);
                setActiveGroupId(null);
                setComposerText('');
              }}
              className="min-h-[36px] min-w-[36px] rounded-xl bg-white/10 flex items-center justify-center hover:bg-white/20 cursor-pointer shrink-0"
              aria-label="Kembali ke daftar grup"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="text-xs font-bold truncate">{activeGroupSummary.groupName}</div>
              <div className="text-[10px] text-slate-400">
                {activeGroupSummary.memberCount} anggota
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowGroupMembersSheet((v) => !v)}
            className={`min-h-[34px] rounded-lg border px-2.5 text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0 ${
              showGroupMembersSheet
                ? 'border-[#3BA9A4] bg-[#3BA9A4] text-[#10172C]'
                : 'border-white/20 bg-white/10 text-[#FFFDF8] hover:bg-white/20'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Anggota
          </button>
        </div>

        {showGroupMembersSheet ? (
          <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-3">
            <div className="rounded-2xl border border-white/15 bg-[#19223E] p-3 space-y-2">
              <div className="text-[11px] font-bold text-slate-200">
                Anggota Grup ({displayedGroupMembers.length}/{socialJson.maxGroupMembers})
              </div>
              {displayedGroupMembers.map((m) => {
                const isOnline = m.uid === character.uid || Boolean(onlineUidSet[m.uid]);
                return (
                  <div
                    key={m.uid}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#121931] px-2.5 py-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          isOnline ? 'bg-emerald-400' : 'bg-slate-500'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 text-xs font-bold truncate">
                          <span>{m.name}</span>
                          {m.role === 'owner' && (
                            <Crown className="h-3 w-3 text-[#F7D166] shrink-0" />
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {m.username ? `@${m.username}` : 'Warga'} ·{' '}
                          {m.role === 'owner' ? 'Pembuat' : 'Anggota'}
                        </div>
                      </div>
                    </div>
                    {isOwner && m.uid !== character.uid && (
                      <button
                        type="button"
                        disabled={readOnly || memberActionBusy === `remove_${m.uid}`}
                        onClick={() => void handleGroupMemberAction('remove', m.uid)}
                        className="min-h-[34px] rounded-lg border border-rose-400/30 bg-rose-500/15 px-2 text-[10px] font-semibold text-rose-200 hover:bg-rose-500/30 disabled:opacity-45 flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <UserMinus className="h-3 w-3" />
                        Keluarkan
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {displayedGroupMembers.length < socialJson.maxGroupMembers && (
              <div className="rounded-2xl border border-white/15 bg-[#19223E] p-3 space-y-2">
                <div className="text-[11px] font-bold text-[#7ECBA1] flex items-center gap-1.5">
                  <UserPlus className="h-3.5 w-3.5" />
                  Tambah Teman ke Grup
                </div>
                {addableFriends.length === 0 ? (
                  <div className="text-[11px] text-slate-400">
                    Semua teman Anda sudah tergabung di grup ini.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {addableFriends.map((f) => (
                      <div
                        key={f.friendUid}
                        className="flex items-center justify-between gap-2 rounded-xl bg-[#121931] px-2.5 py-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{f.friendName}</div>
                          {f.friendUsername && (
                            <div className="text-[10px] text-slate-400">@{f.friendUsername}</div>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={readOnly || memberActionBusy === `add_${f.friendUid}`}
                          onClick={() => void handleGroupMemberAction('add', f.friendUid)}
                          className="min-h-[34px] rounded-lg bg-[#3BA9A4] px-2.5 text-[10px] font-bold text-[#10172C] hover:bg-[#4ec0ba] disabled:opacity-45 cursor-pointer shrink-0"
                        >
                          Undang
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={readOnly || memberActionBusy === 'leave_self'}
              onClick={() => void handleGroupMemberAction('leave')}
              className="w-full min-h-[42px] rounded-xl border border-rose-400/40 bg-rose-500/20 text-xs font-bold text-rose-200 hover:bg-rose-500/35 disabled:opacity-45 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              Keluar dari Grup
            </button>
          </div>
        ) : (
          <>
            <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-2">
              {!simActive && displayedGroupMessages.length >= groupFetchLimit && (
                <div className="flex justify-center pb-1">
                  <button
                    type="button"
                    onClick={() => setGroupFetchLimit((n) => n + socialJson.dmMessagesLimit)}
                    className="rounded-lg border border-white/15 bg-white/5 px-3 py-1 text-[10px] font-semibold text-sky-300 hover:bg-white/10 cursor-pointer"
                  >
                    Muat pesan lebih lama
                  </button>
                </div>
              )}

              {displayedGroupMessages.map((m) => {
                if (m.isSystem) {
                  return (
                    <div
                      key={m.id}
                      className="mx-auto max-w-[90%] rounded-xl bg-white/5 px-3 py-1.5 text-center text-[10px] text-slate-300"
                    >
                      {censorProfanity(m.text)}
                    </div>
                  );
                }
                const isSelf = m.senderUid === character.uid;
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
                  >
                    {!isSelf && (
                      <span className="px-1 mb-0.5 text-[10px] font-semibold text-[#7BC4EB]">
                        {m.senderName}
                      </span>
                    )}
                    <div
                      className={`max-w-[82%] rounded-2xl px-3 py-2 text-xs leading-relaxed break-words ${
                        isSelf
                          ? 'bg-[#3BA9A4] text-[#0E162B] rounded-br-sm font-medium'
                          : 'bg-[#1F2B4D] text-[#FFFDF8] rounded-bl-sm border border-white/10'
                      }`}
                    >
                      {renderMessageContent(m.text, isSelf)}
                    </div>
                    <span className="mt-0.5 px-1 text-[9px] text-slate-400 font-mono">
                      {formatClockTime(m.createdAtMs)}
                    </span>
                  </div>
                );
              })}
              {activeTypers.length > 0 && (
                <div className="text-[10px] italic text-[#7ECBA1] px-1">
                  {activeTypers.map((t) => t.name).slice(0, 2).join(', ')} sedang mengetik...
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {readOnly ? (
              <div className="border-t border-amber-400/30 bg-amber-950/40 px-3 py-2.5 text-center text-[11px] font-semibold text-amber-200">
                Mode berkendara: Anda hanya dapat membaca pesan grup. Hentikan kendaraan untuk membalas.
              </div>
            ) : (
              <div className="border-t border-white/10 bg-[#182140] px-2.5 py-2 space-y-2 shrink-0">
                {emojiOpen && (
                  <div className="flex flex-wrap gap-1 rounded-xl border border-white/10 bg-[#10172C] p-1.5">
                    {(socialJson.dmEmojiQuickList || []).map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setComposerText((prev) => `${prev}${em}`)}
                        className="h-8 w-8 rounded-lg hover:bg-white/10 text-base flex items-center justify-center cursor-pointer"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                )}
                <form onSubmit={handleSendMessage} className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setEmojiOpen((v) => !v)}
                    className={`min-h-[40px] min-w-[36px] rounded-xl border flex items-center justify-center cursor-pointer shrink-0 ${
                      emojiOpen
                        ? 'border-[#3BA9A4] bg-[#3BA9A4]/25 text-[#7ECBA1]'
                        : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                    title="Pilih Emoji"
                    aria-label="Pilih Emoji"
                  >
                    <Smile className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => void handleShareLocation()}
                    className="min-h-[40px] min-w-[36px] rounded-xl border border-white/15 bg-white/5 text-[#7BC4EB] flex items-center justify-center hover:bg-white/10 disabled:opacity-40 cursor-pointer shrink-0"
                    title="Bagikan Lokasi Saat Ini"
                    aria-label="Bagikan Lokasi"
                  >
                    <MapPin className="h-4 w-4" />
                  </button>
                  <input
                    type="text"
                    value={composerText}
                    onChange={(e) => handleComposerChange(e.target.value)}
                    placeholder="Ketik pesan ke grup..."
                    maxLength={socialJson.groupMaxMessageLength}
                    className="flex-1 min-w-0 min-h-[40px] rounded-xl border border-white/20 bg-[#10172C] px-2.5 text-xs text-[#FFFDF8] placeholder:text-slate-500 focus:border-[#3BA9A4] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sending || !composerText.trim()}
                    className="min-h-[40px] min-w-[40px] rounded-xl bg-[#3BA9A4] text-[#10172C] flex items-center justify-center hover:bg-[#4ec0ba] disabled:opacity-40 cursor-pointer shrink-0"
                    aria-label="Kirim Pesan Grup"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  // --- VIEW: INBOX (DM & GRUP LIST) ---
  return (
    <div className="flex h-full flex-col bg-[#121931] text-[#FFFDF8]">
      {/* Segmented Tab */}
      <div className="grid grid-cols-2 gap-1.5 border-b border-white/10 bg-[#182140] p-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            setTab('dm');
            setCreateGroupOpen(false);
          }}
          className={`min-h-[38px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            tab === 'dm'
              ? 'bg-[#3BA9A4] text-[#10172C]'
              : 'bg-white/5 text-slate-300 hover:bg-white/10'
          }`}
        >
          <span>Pesan Pribadi</span>
          {dmUnreadTotal > 0 && (
            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#EC7C70] text-white text-[10px] flex items-center justify-center tabular-nums">
              {dmUnreadTotal}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setTab('group');
            setNewDmPickerOpen(false);
          }}
          className={`min-h-[38px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            tab === 'group'
              ? 'bg-[#3BA9A4] text-[#10172C]'
              : 'bg-white/5 text-slate-300 hover:bg-white/10'
          }`}
        >
          <span>Grup ({myGroupMemberships.length})</span>
          {groupUnreadTotal > 0 && (
            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#EC7C70] text-white text-[10px] flex items-center justify-center tabular-nums">
              {groupUnreadTotal}
            </span>
          )}
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
        {readOnly && (
          <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-[11px] font-semibold text-amber-200">
            Mode berkendara: Hanya baca. Hentikan kendaraan untuk mengirim pesan atau membuat grup.
          </div>
        )}
        {tab === 'dm' ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-300">Percakapan Pribadi</span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => setNewDmPickerOpen((v) => !v)}
                  className="min-h-[36px] rounded-xl bg-[#F7D166] px-2.5 text-[11px] font-bold text-[#10172C] flex items-center gap-1 hover:bg-[#fae08f] cursor-pointer"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  {newDmPickerOpen ? 'Tutup' : 'Pesan Baru'}
                </button>
              )}
            </div>

            {newDmPickerOpen && (
              <div className="rounded-2xl border border-[#F7D166]/40 bg-[#19223E] p-3 space-y-2.5">
                <div className="text-[11px] font-bold text-[#F7D166]">
                  Pilih Teman atau Cari @username / Nama
                </div>
                <form onSubmit={handleSearchDmPeer} className="flex gap-1.5">
                  <input
                    type="text"
                    value={dmSearchText}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDmSearchText(val);
                      if (!val.trim()) setDmSearchResults(null);
                    }}
                    placeholder="Ketik @username atau nama warga..."
                    className="flex-1 min-h-[38px] rounded-xl border border-white/20 bg-[#10172C] px-2.5 text-xs text-[#FFFDF8] placeholder:text-slate-500 focus:border-[#F7D166] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={dmSearching}
                    className="min-h-[38px] rounded-xl bg-[#7BC4EB] px-3 text-xs font-bold text-[#10172C] cursor-pointer"
                  >
                    {dmSearching ? '...' : 'Cari'}
                  </button>
                </form>

                {dmSearchResults !== null && (
                  dmSearchResults.length === 0 ? (
                    <div className="rounded-xl border border-white/10 bg-[#121931] px-2.5 py-2 text-[11px] text-slate-300">
                      Tidak ditemukan warga untuk &ldquo;{dmSearchText.trim()}&rdquo;. Coba ketik nama karakter atau pilih Warga Online di bawah.
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {dmSearchResults.map((r) => (
                        <button
                          key={r.uid}
                          type="button"
                          onClick={() => {
                            setNewDmPickerOpen(false);
                            setActiveDmPeer({
                              uid: r.uid,
                              name: r.characterName,
                              username: r.username,
                            });
                          }}
                          className="w-full flex items-center justify-between rounded-xl bg-[#121931] px-2.5 py-2 text-left hover:bg-[#1E2B4F] cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">{r.characterName}</div>
                            <div className="text-[10px] text-slate-400">
                              {r.username ? `@${r.username}` : 'Warga Online'}
                            </div>
                          </div>
                          <span className="text-[10px] font-bold text-[#7ECBA1]">Kirim DM</span>
                        </button>
                      ))}
                    </div>
                  )
                )}

                {onlinePlayers.filter((p) => p.uid !== character.uid && !blockedUidSet.has(p.uid)).length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold text-emerald-300">Warga Online Sekarang</div>
                    {onlinePlayers
                      .filter((p) => p.uid !== character.uid && !blockedUidSet.has(p.uid))
                      .slice(0, 6)
                      .map((op) => (
                        <button
                          key={op.uid}
                          type="button"
                          onClick={() => {
                            setNewDmPickerOpen(false);
                            setActiveDmPeer({
                              uid: op.uid,
                              name: op.name,
                            });
                          }}
                          className="w-full flex items-center justify-between rounded-xl bg-[#121931] px-2.5 py-2 text-left hover:bg-[#1E2B4F] cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="h-2 w-2 rounded-full bg-emerald-400 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate">{op.name}</div>
                              {op.currentZone && (
                                <div className="text-[10px] text-slate-400 uppercase">{op.currentZone}</div>
                              )}
                            </div>
                          </div>
                          <span className="text-[10px] font-semibold text-[#7BC4EB]">Chat</span>
                        </button>
                      ))}
                  </div>
                )}

                {friends.length > 0 ? (
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold text-slate-400">Daftar Teman</div>
                    {friends.map((fr) => (
                      <button
                        key={fr.friendUid}
                        type="button"
                        onClick={() => {
                          setNewDmPickerOpen(false);
                          setActiveDmPeer({
                            uid: fr.friendUid,
                            name: fr.friendName,
                            username: fr.friendUsername,
                          });
                        }}
                        className="w-full flex items-center justify-between rounded-xl bg-[#121931] px-2.5 py-2 text-left hover:bg-[#1E2B4F] cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`h-2 w-2 rounded-full shrink-0 ${
                              onlineUidSet[fr.friendUid] ? 'bg-emerald-400' : 'bg-slate-500'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">{fr.friendName}</div>
                            {fr.friendUsername && (
                              <div className="text-[10px] text-slate-400">@{fr.friendUsername}</div>
                            )}
                          </div>
                        </div>
                        <span className="text-[10px] font-semibold text-[#3BA9A4]">Chat</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenContacts}
                    className="w-full rounded-xl border border-white/15 bg-white/5 py-2 text-[11px] font-semibold text-sky-300 hover:bg-white/10 cursor-pointer"
                  >
                    Belum ada teman — Buka Kontak
                  </button>
                )}
              </div>
            )}

            {sortedDmThreads.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 py-8 px-4 text-center space-y-2">
                <div className="text-xs font-semibold text-slate-300">Belum ada pesan pribadi</div>
                <p className="text-[11px] text-slate-400">
                  Ketuk &ldquo;Pesan Baru&rdquo; di atas atau pilih teman di aplikasi Kontak.
                </p>
              </div>
            ) : (
              sortedDmThreads.map((t) => {
                const peerUid = t.memberUids.find((u) => u !== character.uid) || '';
                const peerMeta = t.memberMeta?.[peerUid];
                const peerName = peerMeta?.name || 'Warga';
                const peerUsername = peerMeta?.username;
                const unread = Number(t.unreadCounts?.[character.uid] || 0);
                const isOnline = Boolean(onlineUidSet[peerUid]);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() =>
                      setActiveDmPeer({ uid: peerUid, name: peerName, username: peerUsername })
                    }
                    className="w-full flex items-center justify-between gap-2.5 rounded-2xl border border-white/10 bg-[#19223E] px-3 py-2.5 text-left hover:bg-[#212D50] cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="relative h-9 w-9 rounded-full bg-[#3BA9A4]/25 border border-[#3BA9A4]/50 flex items-center justify-center text-xs font-extrabold text-[#7ECBA1] shrink-0">
                        {peerName.slice(0, 1).toUpperCase()}
                        <span
                          className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-[#19223E] ${
                            isOnline ? 'bg-emerald-400' : 'bg-slate-500'
                          }`}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold truncate">{peerName}</span>
                          {peerUsername && (
                            <span className="text-[10px] text-slate-400 truncate">
                              @{peerUsername}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-300 truncate">
                          {t.lastSenderUid === character.uid ? 'Anda: ' : ''}
                          {t.lastMessageText ? censorProfanity(t.lastMessageText) : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span className="text-[9px] text-slate-400 font-mono">
                        {formatClockTime(t.lastMessageAtMs)}
                      </span>
                      {unread > 0 && (
                        <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#EC7C70] text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                          {unread}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-300">
                Grup Obrolan Kecil (maks {socialJson.maxGroupMembers} anggota)
              </span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => setCreateGroupOpen((v) => !v)}
                  className="min-h-[36px] rounded-xl bg-[#F7D166] px-2.5 text-[11px] font-bold text-[#10172C] flex items-center gap-1 hover:bg-[#fae08f] cursor-pointer shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {createGroupOpen ? 'Batal' : 'Buat Grup'}
                </button>
              )}
            </div>

            {createGroupOpen && !readOnly && (
              <form
                onSubmit={handleCreateGroupSubmit}
                className="rounded-2xl border border-[#F7D166]/40 bg-[#19223E] p-3 space-y-2.5"
              >
                <div className="text-[11px] font-bold text-[#F7D166]">Buat Grup Baru</div>
                <input
                  type="text"
                  value={groupNameDraft}
                  onChange={(e) => setGroupNameDraft(e.target.value)}
                  placeholder="Nama grup (mis. RT 02 Cicalengka)"
                  maxLength={socialJson.groupNameMaxLength}
                  className="w-full min-h-[38px] rounded-xl border border-white/20 bg-[#10172C] px-3 text-xs text-[#FFFDF8] placeholder:text-slate-500 focus:border-[#F7D166] focus:outline-none"
                />

                <div className="space-y-1">
                  <div className="text-[10px] font-semibold text-slate-300">
                    Pilih Teman Awal ({selectedFriendUids.length}/{socialJson.maxGroupMembers - 1})
                  </div>
                  {friends.length === 0 ? (
                    <div className="text-[10px] text-slate-400">
                      Anda bisa membuat grup dulu lalu mengundang teman setelah berteman.
                    </div>
                  ) : (
                    <div className="max-h-36 overflow-y-auto space-y-1">
                      {friends.map((fr) => {
                        const checked = selectedFriendUids.includes(fr.friendUid);
                        return (
                          <button
                            key={fr.friendUid}
                            type="button"
                            onClick={() => {
                              setSelectedFriendUids((prev) => {
                                if (prev.includes(fr.friendUid)) {
                                  return prev.filter((id) => id !== fr.friendUid);
                                }
                                if (prev.length >= socialJson.maxGroupMembers - 1) return prev;
                                return [...prev, fr.friendUid];
                              });
                            }}
                            className={`w-full flex items-center justify-between rounded-xl px-2.5 py-2 text-left cursor-pointer border ${
                              checked
                                ? 'border-[#3BA9A4] bg-[#3BA9A4]/20'
                                : 'border-white/10 bg-[#121931]'
                            }`}
                          >
                            <span className="text-xs font-semibold truncate">{fr.friendName}</span>
                            <span
                              className={`h-4 w-4 rounded flex items-center justify-center ${
                                checked ? 'bg-[#3BA9A4] text-[#10172C]' : 'border border-white/30'
                              }`}
                            >
                              {checked && <Check className="h-3 w-3" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={creatingGroup || !groupNameDraft.trim()}
                  className="w-full min-h-[40px] rounded-xl bg-[#3BA9A4] text-xs font-bold text-[#10172C] hover:bg-[#4ec0ba] disabled:opacity-45 cursor-pointer"
                >
                  {creatingGroup ? 'Membuat Grup...' : 'Buat Grup Sekarang'}
                </button>
              </form>
            )}

            {sortedGroups.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 py-8 px-4 text-center space-y-2">
                <div className="text-xs font-semibold text-slate-300">Belum tergabung di grup mana pun</div>
                <p className="text-[11px] text-slate-400">
                  Buat grup kecil bersama teman untuk koordinasi kerja, bisnis, atau nongkrong di Cicalengka.
                </p>
              </div>
            ) : (
              sortedGroups.map((g) => (
                <button
                  key={g.groupId}
                  type="button"
                  onClick={() => setActiveGroupId(g.groupId)}
                  className="w-full flex items-center justify-between gap-2.5 rounded-2xl border border-white/10 bg-[#19223E] px-3 py-2.5 text-left hover:bg-[#212D50] cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-[#F7D166]/20 border border-[#F7D166]/45 flex items-center justify-center shrink-0">
                      <Users className="h-4 w-4 text-[#F7D166]" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold truncate">{g.groupName}</span>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          · {g.memberCount} org
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-300 truncate">
                        {g.lastSenderName ? `${g.lastSenderName}: ` : ''}
                        {g.lastMessageText ? censorProfanity(g.lastMessageText) : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className="text-[9px] text-slate-400 font-mono">
                      {formatClockTime(g.lastMessageAtMs)}
                    </span>
                    {g.unreadCount > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#EC7C70] text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                        {g.unreadCount}
                      </span>
                    )}
                  </div>
                </button>
              ))
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default MessagesApp;
