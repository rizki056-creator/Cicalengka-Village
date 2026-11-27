import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  AtSign,
  Ban,
  Check,
  Gift,
  Home,
  MapPin,
  MessageSquare,
  ReceiptText,
  Search,
  ShieldCheck,
  UserCheck,
  UserMinus,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import socialJson from '../../../../functions/src/config/social.json';
import {
  computeUsernameCooldownRemainingMs,
  validateUsernameFormat,
} from '../../../../functions/src/helpers/social';
import {
  callClaimUsername,
  callGrantGuestAccess,
  callRemoveFriend,
  callRespondFriendRequest,
  callSearchPlayers,
  callSendFriendRequest,
  callToggleBlockPlayer,
} from '../../firebase/api';
import type {
  ActivePhoneP2pTarget,
  BlockedPlayerDoc,
  CharacterDoc,
  FriendDoc,
  FriendRequestDoc,
  PropertyDoc,
  UsernameLookupResult,
  ZoneId,
} from '../../types/game';

const ZONE_LABELS: Record<ZoneId, string> = {
  cicalengka: 'Cicalengka',
  rancaekek: 'Rancaekek',
  bandung: 'Bandung',
  nagreg: 'Nagreg',
};

interface ContactsAppProps {
  character: CharacterDoc;
  friends: FriendDoc[];
  friendRequests: FriendRequestDoc[];
  blockedPlayers: BlockedPlayerDoc[];
  onlineUidSet: Record<string, boolean>;
  onlinePresenceByUid?: Record<string, { currentZone?: ZoneId | string; activity?: string }>;
  onlinePlayers?: Array<{ uid: string; name: string; currentZone?: string }>;
  properties?: PropertyDoc[];
  readOnly?: boolean;
  serverNowMs: number;
  onOpenDirectChat: (targetUid: string, peerName: string, peerUsername?: string) => void;
  onOpenP2p?: (target: ActivePhoneP2pTarget) => void;
  onNotify: (msg: string) => void;
}

export const ContactsApp: React.FC<ContactsAppProps> = ({
  character,
  friends,
  friendRequests,
  blockedPlayers,
  onlineUidSet,
  onlinePresenceByUid = {},
  onlinePlayers = [],
  properties = [],
  readOnly = false,
  serverNowMs,
  onOpenDirectChat,
  onOpenP2p,
  onNotify,
}) => {
  const [editingUsername, setEditingUsername] = useState(!character.username);
  const [usernameDraft, setUsernameDraft] = useState(character.username || '');
  const [claimingUsername, setClaimingUsername] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<UsernameLookupResult[] | null>(null);

  const [friendFilter, setFriendFilter] = useState('');
  const [selectedFriendUid, setSelectedFriendUid] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [showBlocked, setShowBlocked] = useState(false);

  const usernameCheck = useMemo(
    () => (usernameDraft.trim() ? validateUsernameFormat(usernameDraft, socialJson) : null),
    [usernameDraft]
  );

  const cooldownRemainingMs = useMemo(() => {
    if (!character.username) return 0;
    return computeUsernameCooldownRemainingMs(character.usernameUpdatedAtMs, serverNowMs, socialJson);
  }, [character.username, character.usernameUpdatedAtMs, serverNowMs]);

  const cooldownHoursLeft =
    cooldownRemainingMs > 0 ? Math.max(1, Math.ceil(cooldownRemainingMs / 3_600_000)) : 0;

  const incomingRequests = useMemo(
    () => friendRequests.filter((r) => r.status === 'pending' && r.toUid === character.uid),
    [friendRequests, character.uid]
  );

  const outgoingRequests = useMemo(
    () => friendRequests.filter((r) => r.status === 'pending' && r.fromUid === character.uid),
    [friendRequests, character.uid]
  );

  const friendUidSet = useMemo(() => new Set(friends.map((f) => f.friendUid)), [friends]);
  const outgoingUidSet = useMemo(() => new Set(outgoingRequests.map((r) => r.toUid)), [outgoingRequests]);
  const incomingUidSet = useMemo(
    () => new Set(incomingRequests.map((r) => r.fromUid)),
    [incomingRequests]
  );
  const blockedUidSet = useMemo(
    () => new Set(blockedPlayers.map((b) => b.targetUid)),
    [blockedPlayers]
  );

  const currentHomeName = useMemo(() => {
    if (!character.currentHomeId) return null;
    return properties.find((p) => p.id === character.currentHomeId)?.name || 'Hunian Anda';
  }, [character.currentHomeId, properties]);

  const sortedFriends = useMemo(() => {
    const q = friendFilter.trim().toLowerCase().replace(/^@+/, '');
    const list = q
      ? friends.filter(
          (f) =>
            f.friendName.toLowerCase().includes(q) ||
            (f.friendUsername || '').toLowerCase().includes(q)
        )
      : friends;
    return [...list].sort((a, b) => {
      const aOnline = onlineUidSet[a.friendUid] ? 1 : 0;
      const bOnline = onlineUidSet[b.friendUid] ? 1 : 0;
      if (aOnline !== bOnline) return bOnline - aOnline;
      return a.friendName.localeCompare(b.friendName);
    });
  }, [friends, onlineUidSet, friendFilter]);

  const handleSaveUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onNotify('Hentikan kendaraan terlebih dahulu untuk mengubah @username.');
      return;
    }
    const check = validateUsernameFormat(usernameDraft, socialJson);
    if (!check.ok) {
      onNotify(check.error);
      return;
    }
    setClaimingUsername(true);
    try {
      const res = await callClaimUsername(check.username);
      onNotify(`Username aktif: @${res.username}`);
      setEditingUsername(false);
    } catch (err) {
      onNotify((err as Error).message || 'Gagal menyimpan username.');
    } finally {
      setClaimingUsername(false);
    }
  };

  const findLocalContactMatches = (rawQuery: string): UsernameLookupResult[] => {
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
          characterName:
            prev?.characterName && prev.characterName !== 'Warga' ? prev.characterName : name || 'Warga',
        });
      }
    };

    for (const fr of friends) {
      addIfMatch(fr.friendUid, fr.friendName, fr.friendUsername || '');
    }
    for (const op of onlinePlayers) {
      addIfMatch(op.uid, op.name, '');
    }
    return Array.from(map.values());
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = searchQuery.trim().replace(/^@+/, '');
    if (clean.replace(/\s+/g, '').length < 2) {
      onNotify('Ketik minimal 2 karakter @username atau nama warga untuk mencari.');
      return;
    }
    setSearching(true);
    try {
      const localMatches = findLocalContactMatches(clean);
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
      setSearchResults(Array.from(merged.values()));
    } catch (err) {
      const localMatches = findLocalContactMatches(clean);
      if (localMatches.length > 0) {
        setSearchResults(localMatches);
      } else {
        setSearchResults([]);
        onNotify((err as Error).message || 'Gagal mencari pemain.');
      }
    } finally {
      setSearching(false);
    }
  };

  const handleAddFriend = async (target: UsernameLookupResult) => {
    if (readOnly) {
      onNotify('Hentikan kendaraan terlebih dahulu untuk menambah teman.');
      return;
    }
    setBusyKey(`add_${target.uid}`);
    try {
      const res = await callSendFriendRequest({
        targetUid: target.uid,
        targetUsername: target.username,
        targetName: target.characterName,
      });
      onNotify(
        res.status === 'accepted'
          ? `Sekarang berteman dengan ${res.targetName}!`
          : `Permintaan teman dikirim ke ${res.targetName}.`
      );
    } catch (err) {
      onNotify((err as Error).message || 'Gagal mengirim permintaan teman.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRespondRequest = async (req: FriendRequestDoc, accept: boolean) => {
    if (readOnly) {
      onNotify('Hentikan kendaraan terlebih dahulu untuk memproses permintaan teman.');
      return;
    }
    setBusyKey(`req_${req.id}`);
    try {
      const res = await callRespondFriendRequest(req.id, accept);
      if (res.status === 'accepted') {
        onNotify(`${req.fromName} ditambahkan ke daftar teman!`);
      } else if (res.status === 'cancelled') {
        onNotify('Permintaan teman dibatalkan.');
      } else {
        onNotify('Permintaan teman ditolak.');
      }
    } catch (err) {
      onNotify((err as Error).message || 'Gagal memproses permintaan teman.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemoveFriend = async (friend: FriendDoc) => {
    if (readOnly) {
      onNotify('Hentikan kendaraan terlebih dahulu untuk menghapus teman.');
      return;
    }
    setBusyKey(`rm_${friend.friendUid}`);
    try {
      await callRemoveFriend(friend.friendUid);
      if (selectedFriendUid === friend.friendUid) setSelectedFriendUid(null);
      onNotify(`${friend.friendName} dihapus dari daftar teman.`);
    } catch (err) {
      onNotify((err as Error).message || 'Gagal menghapus teman.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleBlock = async (uid: string, name: string, block: boolean) => {
    if (readOnly) {
      onNotify('Hentikan kendaraan terlebih dahulu untuk mengubah status blokir.');
      return;
    }
    setBusyKey(`blk_${uid}`);
    try {
      await callToggleBlockPlayer(uid, name, block);
      if (block && selectedFriendUid === uid) setSelectedFriendUid(null);
      onNotify(block ? `${name} diblokir.` : `Blokir ${name} dibuka.`);
    } catch (err) {
      onNotify((err as Error).message || 'Gagal memperbarui status blokir.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleInviteGuest = async (friend: FriendDoc) => {
    if (readOnly) {
      onNotify('Hentikan kendaraan terlebih dahulu untuk mengundang tamu.');
      return;
    }
    if (!character.currentHomeId) {
      onNotify('Anda belum memiliki atau menyewa hunian aktif.');
      return;
    }
    setBusyKey(`inv_${friend.friendUid}`);
    try {
      await callGrantGuestAccess(character.currentHomeId, friend.friendName, 4);
      onNotify(`${friend.friendName} diundang ke ${currentHomeName || 'hunian'} selama 4 jam.`);
    } catch (err) {
      onNotify((err as Error).message || 'Gagal memberi izin akses tamu.');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto px-3 py-3 space-y-3 text-[#FFFDF8]">
      {readOnly && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-[11px] font-semibold text-amber-200">
          Mode berkendara: Kontak hanya dapat dilihat. Hentikan kendaraan untuk mengubah atau mengirim permintaan.
        </div>
      )}

      {/* Kartu @username Anda */}
      <section className="rounded-2xl border border-[#F5EFE0]/20 bg-[#1B2544] p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="h-8 w-8 rounded-xl bg-[#3BA9A4]/20 border border-[#3BA9A4]/50 flex items-center justify-center shrink-0">
              <AtSign className="h-4 w-4 text-[#7ECBA1]" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-slate-300">Username Anda</div>
              <div className="text-xs font-bold text-[#FFFDF8] truncate">
                {character.username ? `@${character.username}` : 'Belum punya @username'}
              </div>
            </div>
          </div>
          {!readOnly && (
            <button
              type="button"
              onClick={() => {
                setUsernameDraft(character.username || '');
                setEditingUsername((v) => !v);
              }}
              className="min-h-[36px] rounded-xl border border-white/20 bg-white/10 px-2.5 text-[11px] font-semibold hover:bg-white/20 cursor-pointer shrink-0"
            >
              {editingUsername ? 'Tutup' : character.username ? 'Ubah' : 'Pasang'}
            </button>
          )}
        </div>

        {editingUsername && !readOnly && (
          <form onSubmit={handleSaveUsername} className="mt-2.5 space-y-2 border-t border-white/10 pt-2.5">
            <div className="flex gap-1.5">
              <div className="relative flex-1">
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                  @
                </span>
                <input
                  type="text"
                  value={usernameDraft}
                  onChange={(e) => setUsernameDraft(e.target.value.toLowerCase())}
                  placeholder="mis. asep.ccl"
                  maxLength={socialJson.usernameMaxLength}
                  disabled={claimingUsername}
                  className="w-full min-h-[40px] rounded-xl border border-white/20 bg-[#10172C] pl-6 pr-2.5 text-xs text-[#FFFDF8] placeholder:text-slate-500 focus:border-[#3BA9A4] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={
                  claimingUsername ||
                  !usernameCheck?.ok ||
                  (Boolean(character.username) &&
                    cooldownRemainingMs > 0 &&
                    usernameCheck.username !== character.username)
                }
                className="min-h-[40px] rounded-xl bg-[#3BA9A4] px-3 text-xs font-bold text-[#161E38] hover:bg-[#4ec0ba] disabled:opacity-45 cursor-pointer shrink-0"
              >
                {claimingUsername ? 'Simpan...' : 'Simpan'}
              </button>
            </div>
            {usernameDraft.trim().length > 0 && usernameCheck && !usernameCheck.ok && (
              <p className="text-[10px] text-[#EC7C70]">{usernameCheck.error}</p>
            )}
            {character.username && cooldownRemainingMs > 0 && (
              <p className="text-[10px] text-amber-300">
                Username dapat diubah lagi dalam ±{cooldownHoursLeft} jam.
              </p>
            )}
          </form>
        )}
      </section>

      {/* Cari Pemain lewat @username atau Nama */}
      <section className="rounded-2xl border border-[#F5EFE0]/15 bg-[#19223E] p-3 space-y-2">
        <div className="text-[11px] font-bold text-slate-200 flex items-center gap-1.5">
          <Search className="h-3.5 w-3.5 text-[#7BC4EB]" />
          <span>Cari Warga (@username atau Nama)</span>
        </div>
        <form onSubmit={handleSearch} className="flex gap-1.5">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              const val = e.target.value;
              setSearchQuery(val);
              if (!val.trim()) setSearchResults(null);
            }}
            placeholder="Ketik @username atau nama warga..."
            className="flex-1 min-h-[40px] rounded-xl border border-white/20 bg-[#10172C] px-3 text-xs text-[#FFFDF8] placeholder:text-slate-500 focus:border-[#7BC4EB] focus:outline-none"
          />
          <button
            type="submit"
            disabled={searching}
            className="min-h-[40px] rounded-xl bg-[#7BC4EB] px-3 text-xs font-bold text-[#161E38] hover:bg-[#95d1f0] disabled:opacity-50 cursor-pointer shrink-0"
          >
            {searching ? '...' : 'Cari'}
          </button>
        </form>

        {searchResults !== null && (
          <div className="space-y-1.5 pt-1">
            {searchResults.length === 0 ? (
              <div className="text-[11px] text-slate-400">
                Tidak ada warga yang cocok. Pastikan warga tersebut sudah mengatur @username atau sedang online.
              </div>
            ) : (
              searchResults.map((res) => {
                const isFriend = friendUidSet.has(res.uid);
                const isOutgoing = outgoingUidSet.has(res.uid);
                const isIncoming = incomingUidSet.has(res.uid);
                const isBlocked = blockedUidSet.has(res.uid);
                return (
                  <div
                    key={res.uid}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#121931] px-2.5 py-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{res.characterName}</div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {res.username ? `@${res.username}` : 'Warga Online (tanpa @username)'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {!isBlocked && (
                        <button
                          type="button"
                          onClick={() => onOpenDirectChat(res.uid, res.characterName, res.username)}
                          className="min-h-[34px] rounded-lg border border-[#3BA9A4]/50 bg-[#3BA9A4]/20 px-2 text-[11px] font-semibold text-[#7ECBA1] hover:bg-[#3BA9A4]/35 cursor-pointer"
                          title="Kirim pesan pribadi"
                        >
                          Pesan
                        </button>
                      )}
                      {isFriend ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2 py-1 text-[10px] font-bold text-emerald-300">
                          <UserCheck className="h-3 w-3" /> Teman
                        </span>
                      ) : isOutgoing ? (
                        <span className="rounded-lg bg-amber-500/20 px-2 py-1 text-[10px] font-semibold text-amber-200">
                          Terkirim
                        </span>
                      ) : isIncoming ? (
                        <span className="rounded-lg bg-sky-500/20 px-2 py-1 text-[10px] font-semibold text-sky-200">
                          Menunggu
                        </span>
                      ) : isBlocked ? (
                        <span className="rounded-lg bg-rose-500/20 px-2 py-1 text-[10px] font-semibold text-rose-300">
                          Diblokir
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={readOnly || busyKey === `add_${res.uid}`}
                          onClick={() => void handleAddFriend(res)}
                          className="min-h-[34px] inline-flex items-center gap-1 rounded-lg bg-[#F7D166] px-2.5 text-[11px] font-bold text-[#161E38] hover:bg-[#fae08f] disabled:opacity-45 cursor-pointer"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          Tambah
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </section>

      {/* Permintaan Pertemanan Masuk & Terkirim */}
      {(incomingRequests.length > 0 || outgoingRequests.length > 0) && (
        <section className="rounded-2xl border border-[#F7D166]/30 bg-[#1E2747] p-3 space-y-2">
          <div className="text-[11px] font-bold text-[#F7D166]">
            Permintaan Pertemanan ({incomingRequests.length + outgoingRequests.length})
          </div>

          {incomingRequests.map((req) => (
            <div
              key={req.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#121931] px-2.5 py-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">{req.fromName}</div>
                <div className="text-[10px] text-slate-400 truncate">
                  {req.fromUsername ? `@${req.fromUsername} · ingin berteman` : 'Ingin berteman'}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={readOnly || busyKey === `req_${req.id}`}
                  onClick={() => void handleRespondRequest(req, true)}
                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg bg-[#56C25E] px-2 text-[11px] font-bold text-[#10172C] hover:bg-[#6cd473] disabled:opacity-45 cursor-pointer"
                  title="Terima teman"
                >
                  <Check className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={readOnly || busyKey === `req_${req.id}`}
                  onClick={() => void handleRespondRequest(req, false)}
                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg bg-rose-500/25 border border-rose-400/40 px-2 text-[11px] font-bold text-rose-200 hover:bg-rose-500/40 disabled:opacity-45 cursor-pointer"
                  title="Tolak"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}

          {outgoingRequests.map((req) => (
            <div
              key={req.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#121931] px-2.5 py-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">{req.toName}</div>
                <div className="text-[10px] text-amber-300 truncate">
                  {req.toUsername ? `@${req.toUsername} · menunggu konfirmasi` : 'Menunggu konfirmasi'}
                </div>
              </div>
              <button
                type="button"
                disabled={readOnly || busyKey === `req_${req.id}`}
                onClick={() => void handleRespondRequest(req, false)}
                className="min-h-[34px] rounded-lg border border-white/20 bg-white/10 px-2.5 text-[10px] font-semibold text-slate-200 hover:bg-white/20 disabled:opacity-45 cursor-pointer shrink-0"
              >
                Batal
              </button>
            </div>
          ))}
        </section>
      )}

      {/* Daftar Teman */}
      <section className="rounded-2xl border border-[#F5EFE0]/15 bg-[#19223E] p-3 space-y-2">
        <div className="flex items-center justify-between text-[11px] font-bold text-slate-200">
          <span>
            Daftar Teman ({friends.length}/{socialJson.maxFriends})
          </span>
        </div>

        {friends.length > 0 && (
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={friendFilter}
              onChange={(e) => setFriendFilter(e.target.value)}
              placeholder="Filter daftar teman..."
              className="w-full min-h-[36px] rounded-xl border border-white/15 bg-[#10172C] pl-8 pr-3 text-xs text-[#FFFDF8] placeholder:text-slate-500 focus:border-[#3BA9A4] focus:outline-none"
            />
          </div>
        )}

        {sortedFriends.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 py-5 px-3 text-center text-[11px] text-slate-400">
            {friends.length === 0
              ? 'Belum ada teman. Cari @username di atas atau klik nama pemain di obrolan kota untuk menambah teman.'
              : 'Tidak ada teman yang cocok dengan filter.'}
          </div>
        ) : (
          <div className="space-y-1.5">
            {sortedFriends.map((fr) => {
              const isOnline = Boolean(onlineUidSet[fr.friendUid]);
              const presence = onlinePresenceByUid[fr.friendUid];
              const zoneLabel = presence?.currentZone
                ? ZONE_LABELS[presence.currentZone as ZoneId] || presence.currentZone
                : null;
              const activityText = presence?.activity;
              const isExpanded = selectedFriendUid === fr.friendUid;
              const friendSinceText = fr.sinceMs
                ? new Date(fr.sinceMs).toLocaleDateString('id-ID', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })
                : null;

              return (
                <div
                  key={fr.friendUid}
                  className="rounded-xl border border-white/10 bg-[#121931] overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedFriendUid((prev) =>
                          prev === fr.friendUid ? null : fr.friendUid
                        )
                      }
                      className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span
                        className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                          isOnline ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]' : 'bg-slate-500'
                        }`}
                        title={isOnline ? 'Sedang online' : 'Offline'}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{fr.friendName}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {fr.friendUsername ? `@${fr.friendUsername}` : 'Warga'} ·{' '}
                          <span className={isOnline ? 'text-emerald-300' : 'text-slate-500'}>
                            {isOnline
                              ? [
                                  'Online',
                                  zoneLabel,
                                  activityText,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')
                              : 'Offline'}
                          </span>
                        </div>
                      </div>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenDirectChat(fr.friendUid, fr.friendName, fr.friendUsername)
                        }
                        className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg bg-[#3BA9A4] text-[#10172C] hover:bg-[#4ec0ba] cursor-pointer"
                        title="Kirim Pesan (DM)"
                        aria-label={`Pesan ${fr.friendName}`}
                      >
                        <MessageSquare className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={readOnly || busyKey === `rm_${fr.friendUid}`}
                        onClick={() => void handleRemoveFriend(fr)}
                        className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-300 hover:bg-white/15 disabled:opacity-45 cursor-pointer"
                        title="Hapus teman"
                        aria-label={`Hapus teman ${fr.friendName}`}
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={readOnly || busyKey === `blk_${fr.friendUid}`}
                        onClick={() => void handleToggleBlock(fr.friendUid, fr.friendName, true)}
                        className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-rose-400/30 bg-rose-500/15 text-rose-300 hover:bg-rose-500/30 disabled:opacity-45 cursor-pointer"
                        title="Blokir pemain"
                        aria-label={`Blokir ${fr.friendName}`}
                      >
                        <Ban className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-white/10 bg-[#0E1528] px-3 py-2.5 space-y-2 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-slate-300">
                        <span className="flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-[#7BC4EB]" />
                          {isOnline
                            ? zoneLabel
                              ? `Berada di ${zoneLabel}${activityText ? ` (${activityText})` : ''}`
                              : 'Sedang aktif di kota'
                            : 'Sedang offline'}
                        </span>
                        {friendSinceText && (
                          <span className="text-[10px] text-slate-400">
                            Berteman sejak {friendSinceText}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenDirectChat(fr.friendUid, fr.friendName, fr.friendUsername)
                          }
                          className="min-h-[32px] rounded-lg bg-[#3BA9A4]/25 border border-[#3BA9A4]/50 px-2.5 text-[10px] font-bold text-[#7ECBA1] hover:bg-[#3BA9A4]/40 cursor-pointer"
                        >
                          Buka DM
                        </button>
                        {onOpenP2p && !readOnly && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenP2p({
                                  tab: 'transfer',
                                  peerUid: fr.friendUid,
                                  peerName: fr.friendName,
                                  peerUsername: fr.friendUsername,
                                })
                              }
                              className="min-h-[32px] rounded-lg bg-[#F2B84B]/20 border border-[#F2B84B]/50 px-2.5 text-[10px] font-bold text-[#F7D166] hover:bg-[#F2B84B]/35 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Wallet className="h-3 w-3" />
                              Transfer
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenP2p({
                                  tab: 'invoice',
                                  peerUid: fr.friendUid,
                                  peerName: fr.friendName,
                                  peerUsername: fr.friendUsername,
                                })
                              }
                              className="min-h-[32px] rounded-lg bg-[#7BC4EB]/20 border border-[#7BC4EB]/50 px-2.5 text-[10px] font-bold text-[#7BC4EB] hover:bg-[#7BC4EB]/35 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ReceiptText className="h-3 w-3" />
                              Tagih
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenP2p({
                                  tab: 'gift',
                                  peerUid: fr.friendUid,
                                  peerName: fr.friendName,
                                  peerUsername: fr.friendUsername,
                                })
                              }
                              className="min-h-[32px] rounded-lg bg-[#7ECBA1]/20 border border-[#7ECBA1]/50 px-2.5 text-[10px] font-bold text-[#7ECBA1] hover:bg-[#7ECBA1]/35 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Gift className="h-3 w-3" />
                              Hadiah
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenP2p({
                                  tab: 'trade',
                                  peerUid: fr.friendUid,
                                  peerName: fr.friendName,
                                  peerUsername: fr.friendUsername,
                                })
                              }
                              className="min-h-[32px] rounded-lg bg-amber-500/20 border border-amber-400/50 px-2.5 text-[10px] font-bold text-amber-200 hover:bg-amber-500/35 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ArrowLeftRight className="h-3 w-3" />
                              Trade
                            </button>
                          </>
                        )}
                        {currentHomeName && !readOnly && (
                          <button
                            type="button"
                            disabled={busyKey === `inv_${fr.friendUid}`}
                            onClick={() => void handleInviteGuest(fr)}
                            className="min-h-[32px] rounded-lg bg-[#F7D166]/20 border border-[#F7D166]/50 px-2.5 text-[10px] font-bold text-[#F7D166] hover:bg-[#F7D166]/35 inline-flex items-center gap-1 disabled:opacity-45 cursor-pointer"
                          >
                            <Home className="h-3 w-3" />
                            Undang ke Rumah
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Daftar Pemain yang Diblokir */}
      <section className="rounded-2xl border border-white/10 bg-[#151D36] p-3">
        <button
          type="button"
          onClick={() => setShowBlocked((v) => !v)}
          className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-300 cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
            Daftar Diblokir ({blockedPlayers.length})
          </span>
          <span className="text-[10px] text-sky-300">{showBlocked ? 'Tutup' : 'Lihat'}</span>
        </button>

        {showBlocked && (
          <div className="mt-2 space-y-1.5 border-t border-white/10 pt-2">
            {blockedPlayers.length === 0 ? (
              <div className="text-[11px] text-slate-400">Tidak ada pemain yang diblokir.</div>
            ) : (
              blockedPlayers.map((b) => (
                <div
                  key={b.targetUid}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[#10172C] px-2.5 py-2"
                >
                  <span className="text-xs font-semibold truncate">{b.targetName}</span>
                  <button
                    type="button"
                    disabled={readOnly || busyKey === `blk_${b.targetUid}`}
                    onClick={() => void handleToggleBlock(b.targetUid, b.targetName, false)}
                    className="min-h-[32px] rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-2.5 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/35 disabled:opacity-45 cursor-pointer"
                  >
                    Buka Blokir
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </section>
    </div>
  );
};

export default ContactsApp;
