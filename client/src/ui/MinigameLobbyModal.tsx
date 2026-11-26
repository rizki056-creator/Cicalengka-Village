import React, { useEffect, useMemo, useState } from 'react';
import { Award, Check, Copy, Flag, KeyRound, Link2, Play, Plus, Trophy, Users } from 'lucide-react';
import {
  buildMinigameInviteUrl,
  getEffectiveRoomCode,
  getMinigameVenueById,
  hasNpcParticipants,
  isNpcParticipantUid,
  MINIGAME_VENUES,
  type MinigameVenueDef,
} from '../../../functions/src/helpers/minigamesMultiplayer';
import type {
  CharacterDoc,
  MinigameKind,
  MinigameRewardClaimResult,
  MinigameRoomDoc,
  ZoneId,
} from '../types/game';
import { copyMinigameText } from '../world3d/useMinigameSync';
import { ModalShell } from './ModalShell';

interface MinigameLobbyModalProps {
  open: boolean;
  initialVenueId?: string | null;
  character: CharacterDoc;
  rooms: MinigameRoomDoc[];
  activeRoom: MinigameRoomDoc | null;
  claimedRewards: Record<string, MinigameRewardClaimResult>;
  busy: boolean;
  onCreateRoom: (venueId: string, title?: string) => Promise<unknown>;
  onPlaySoloVsNpc: (venueId: string, title?: string) => Promise<unknown>;
  onJoinRoom: (roomId: string) => Promise<boolean>;
  onJoinRoomByCode: (codeOrLink: string) => Promise<{ ok: boolean; room: MinigameRoomDoc | null }>;
  onLeaveRoom: (roomId: string) => Promise<void>;
  onSwitchTeam: (roomId: string, team: 'a' | 'b') => Promise<void>;
  onStartMatch: (roomId: string) => Promise<void>;
  onClaimReward: (roomId: string) => Promise<MinigameRewardClaimResult | null>;
  onGuideToVenue: (venue: MinigameVenueDef) => void;
  onNotify?: (msg: string) => void;
  onClose: () => void;
}

const KIND_LABELS: Record<MinigameKind, string> = {
  futsal: 'Futsal 5v5',
  basket: 'Basket Streetball',
  balap_motor: 'Balap Motor Sirkuit',
};

const ZONE_LABELS: Record<ZoneId, string> = {
  cicalengka: 'Cicalengka',
  bandung: 'Bandung',
  rancaekek: 'Rancaekek',
  nagreg: 'Nagreg',
};

export const MinigameLobbyModal: React.FC<MinigameLobbyModalProps> = ({
  open,
  initialVenueId,
  character,
  rooms,
  activeRoom,
  claimedRewards,
  busy,
  onCreateRoom,
  onPlaySoloVsNpc,
  onJoinRoom,
  onJoinRoomByCode,
  onLeaveRoom,
  onSwitchTeam,
  onStartMatch,
  onClaimReward,
  onGuideToVenue,
  onNotify,
  onClose,
}) => {
  const [selectedKind, setSelectedKind] = useState<'all' | MinigameKind>('all');
  const [roomTitleInput, setRoomTitleInput] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [copiedFeedback, setCopiedFeedback] = useState<'code' | 'link' | null>(null);

  useEffect(() => {
    if (!copiedFeedback) return;
    const t = window.setTimeout(() => setCopiedFeedback(null), 2000);
    return () => window.clearTimeout(t);
  }, [copiedFeedback]);

  const handleCopyRoomCode = async (room: MinigameRoomDoc) => {
    const code = getEffectiveRoomCode(room);
    const ok = await copyMinigameText(code);
    if (ok) {
      setCopiedFeedback('code');
      onNotify?.(`Kode room "${code}" berhasil disalin.`);
    } else {
      onNotify?.(`Kode room: ${code}`);
    }
  };

  const handleCopyInviteLink = async (room: MinigameRoomDoc) => {
    const code = getEffectiveRoomCode(room);
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const inviteUrl = buildMinigameInviteUrl(origin, code);
    const ok = await copyMinigameText(inviteUrl);
    if (ok) {
      setCopiedFeedback('link');
      onNotify?.('Link undangan room berhasil disalin.');
    } else {
      onNotify?.(`Link room: ${inviteUrl}`);
    }
  };

  const handleSubmitJoinCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const res = await onJoinRoomByCode(joinCodeInput);
    if (res.ok && res.room) {
      setJoinCodeInput('');
      const v = getMinigameVenueById(res.room.venueId);
      if (v && v.zone === currentZone) {
        onGuideToVenue(v);
      }
    }
  };

  const currentZone = (character.currentZone || 'cicalengka') as ZoneId;
  const focusedVenue = useMemo(
    () => (initialVenueId ? getMinigameVenueById(initialVenueId) : null),
    [initialVenueId]
  );

  const visibleVenues = useMemo(() => {
    return MINIGAME_VENUES.filter((v) => {
      if (selectedKind !== 'all' && v.kind !== selectedKind) return false;
      return true;
    }).sort((a, b) => {
      if (a.zone === currentZone && b.zone !== currentZone) return -1;
      if (b.zone === currentZone && a.zone !== currentZone) return 1;
      return a.name.localeCompare(b.name);
    });
  }, [currentZone, selectedKind]);

  const openRooms = useMemo(() => {
    return rooms.filter((r) => {
      if (activeRoom && r.id === activeRoom.id) return false;
      if (selectedKind !== 'all' && r.kind !== selectedKind) return false;
      return r.status === 'lobby' || r.status === 'playing';
    });
  }, [activeRoom, rooms, selectedKind]);

  const activeVenue = activeRoom ? getMinigameVenueById(activeRoom.venueId) : null;
  const activeClaim = activeRoom ? claimedRewards[activeRoom.id] : undefined;
  const isHost = activeRoom ? activeRoom.hostUid === character.uid : false;
  const activeHasNpc = activeRoom ? hasNpcParticipants(activeRoom.participants) : false;
  const totalRosterCount = activeRoom ? Object.keys(activeRoom.participants).length : 0;

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={focusedVenue ? focusedVenue.name : 'Arena Olahraga & Balap Multiplayer'}
      subtitle="Futsal 5v5, Basket Streetball & Balap Motor Sirkuit Antar Warga"
      icon={<Trophy className="h-5 w-5" />}
      iconBgClass="bg-amber-500/15 border-amber-400/30 text-[#F7D166]"
      maxWidthClass="sm:max-w-3xl"
      zIndexClass="z-50"
    >
      <div className="p-3.5 sm:p-4 space-y-4">
          {/* Room Aktif Pemain */}
          {activeRoom && activeVenue && (
            <section className="rounded-xl border border-[#3BA9A4]/50 bg-[#1B2848] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold text-[#7ECBA1] uppercase tracking-wide">
                      {KIND_LABELS[activeRoom.kind]}
                    </span>
                    <span className="text-[11px] font-semibold text-amber-300">
                      ·{' '}
                      {activeRoom.participantUids.length <= 1
                        ? activeHasNpc
                          ? `Mode Solo vs Lawan NPC (${totalRosterCount} Peserta)`
                          : 'Mode Solo (Otomatis Lawan NPC saat Mulai)'
                        : `Mode Multiplayer (${activeRoom.participantUids.length} Pemain)`}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-white mt-0.5">{activeRoom.title}</h3>
                  <p className="text-[11px] text-slate-300">
                    Lokasi: {activeVenue.name} ({ZONE_LABELS[activeVenue.zone]})
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-[#10172D] px-2.5 py-1 text-xs font-extrabold font-mono tracking-wider text-[#F7D166]">
                      <KeyRound className="h-3.5 w-3.5 text-amber-300" />
                      Kode: {getEffectiveRoomCode(activeRoom)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyRoomCode(activeRoom)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/20 cursor-pointer"
                    >
                      {copiedFeedback === 'code' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 text-slate-200" />
                      )}
                      {copiedFeedback === 'code' ? 'Tersalin' : 'Salin Kode'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyInviteLink(activeRoom)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#3BA9A4]/45 bg-[#3BA9A4]/20 px-2.5 py-1 text-[11px] font-bold text-[#9CEBE6] hover:bg-[#3BA9A4]/30 cursor-pointer"
                    >
                      {copiedFeedback === 'link' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                      ) : (
                        <Link2 className="h-3.5 w-3.5" />
                      )}
                      {copiedFeedback === 'link' ? 'Link Tersalin' : 'Salin Link'}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeRoom.zone !== currentZone && (
                    <button
                      type="button"
                      onClick={() => {
                        onGuideToVenue(activeVenue);
                        onClose();
                      }}
                      className="min-h-[38px] rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-500 whitespace-nowrap cursor-pointer"
                    >
                      Arahkan ke {ZONE_LABELS[activeRoom.zone]}
                    </button>
                  )}
                  {activeRoom.status === 'lobby' && isHost && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        void onStartMatch(activeRoom.id).then(() => {
                          onClose();
                        });
                      }}
                      className="min-h-[38px] rounded-xl bg-[#16A34A] px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-[#15803D] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                    >
                      {activeRoom.participantUids.length > 1
                        ? 'Mulai Pertandingan'
                        : 'Mulai Laga vs NPC'}
                    </button>
                  )}
                  {(activeRoom.status === 'countdown' || activeRoom.status === 'playing') && (
                    <button
                      type="button"
                      onClick={onClose}
                      className="min-h-[38px] rounded-xl bg-[#F7D166] px-3.5 py-1.5 text-xs font-extrabold text-[#161E38] hover:bg-amber-300 whitespace-nowrap cursor-pointer"
                    >
                      Lanjutkan Bermain
                    </button>
                  )}
                  {activeRoom.status === 'finished' && !activeClaim && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onClaimReward(activeRoom.id)}
                      className="min-h-[38px] flex items-center gap-1.5 rounded-xl bg-[#F7D166] px-3.5 py-1.5 text-xs font-extrabold text-[#161E38] hover:bg-amber-300 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                    >
                      <Award className="h-4 w-4" />
                      Klaim Hadiah
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onLeaveRoom(activeRoom.id)}
                    className="min-h-[38px] rounded-xl border border-rose-400/50 bg-rose-500/20 px-3 py-1.5 text-xs font-bold text-rose-100 hover:bg-rose-500/35 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                  >
                    Keluar Room
                  </button>
                </div>
              </div>

              {/* Daftar Pemain & Pemilihan Tim (untuk Futsal & Basket) */}
              {activeRoom.kind !== 'balap_motor' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(['a', 'b'] as const).map((teamId) => {
                    const members = Object.values(activeRoom.participants).filter(
                      (p) => p && (teamId === 'b' ? p.team === 'b' : p.team !== 'b')
                    );
                    const myTeam = activeRoom.participants[character.uid]?.team === 'b' ? 'b' : 'a';
                    return (
                      <div
                        key={teamId}
                        className={`rounded-xl border p-2.5 ${
                          teamId === 'a'
                            ? 'border-rose-400/40 bg-rose-950/35'
                            : 'border-sky-400/40 bg-sky-950/35'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span
                            className={`text-xs font-extrabold ${
                              teamId === 'a' ? 'text-rose-300' : 'text-sky-300'
                            }`}
                          >
                            {teamId === 'a' ? 'Tim Merah' : 'Tim Biru'} ({members.length})
                          </span>
                          {activeRoom.status === 'lobby' && myTeam !== teamId && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void onSwitchTeam(activeRoom.id, teamId)}
                              className="rounded-lg bg-white/15 px-2 py-0.5 text-[11px] font-semibold hover:bg-white/25 cursor-pointer"
                            >
                              Pindah ke Tim ini
                            </button>
                          )}
                        </div>
                        <div className="space-y-1 text-xs">
                          {members.length === 0 ? (
                            <div className="text-slate-400 italic text-[11px]">Belum ada pemain</div>
                          ) : (
                            members.map((m) => (
                              <div key={m.uid} className="flex items-center justify-between">
                                <span className="truncate font-semibold">
                                  {m.name}
                                  {m.uid === activeRoom.hostUid ? ' (Host)' : ''}
                                </span>
                                <span className="font-mono tabular-nums text-[11px] text-slate-300">
                                  {m.score > 0
                                    ? `${m.score} poin`
                                    : isNpcParticipantUid(m.uid) || m.isNpc
                                      ? 'Bot NPC'
                                      : 'Siap'}
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-amber-400/35 bg-amber-950/25 p-2.5 space-y-1.5">
                  <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                    <Flag className="h-3.5 w-3.5" />
                    Peserta Balap Sirkuit ({Object.keys(activeRoom.participants).length}/{activeVenue.maxPlayers})
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-xs">
                    {Object.values(activeRoom.participants).map((p, idx) => {
                      if (!p) return null;
                      return (
                        <div
                          key={p.uid}
                          className="rounded-lg bg-white/10 px-2 py-1.5 flex items-center justify-between gap-1"
                        >
                          <span className="truncate font-semibold">
                            #{idx + 1} {p.name}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-slate-300">
                    Jika belum memiliki motor pribadi, motor sirkuit disediakan gratis otomatis saat balapan dimulai.
                  </p>
                </div>
              )}

              {activeClaim && (
                <div className="rounded-xl border border-emerald-400/50 bg-emerald-950/50 px-3 py-2 text-xs text-emerald-200 font-semibold">
                  Hadiah Diklaim: {activeClaim.placementLabel} · +Rp
                  {activeClaim.moneyReward.toLocaleString('id-ID')} · Mood +{activeClaim.moodGain} · Fisik +{activeClaim.fisikGain}
                </div>
              )}
            </section>
          )}

          {/* Gabung via Kode atau Link Room */}
          <form
            onSubmit={(e) => void handleSubmitJoinCode(e)}
            className="rounded-xl border border-white/15 bg-[#10172D] p-2.5 flex flex-col sm:flex-row sm:items-center gap-2"
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200 shrink-0">
              <KeyRound className="h-4 w-4 text-[#F7D166]" />
              <span>Gabung Kode / Link:</span>
            </div>
            <div className="flex flex-1 items-center gap-2">
              <input
                type="text"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value)}
                placeholder="Masukkan Kode Room (mis. K7M4P9) atau tempel Link..."
                maxLength={200}
                className="min-h-[38px] flex-1 rounded-xl border border-white/20 bg-[#161E38] px-3 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3BA9A4]"
              />
              <button
                type="submit"
                disabled={busy || !joinCodeInput.trim()}
                className="min-h-[38px] rounded-xl bg-[#3BA9A4] px-3.5 py-1.5 text-xs font-extrabold text-[#161E38] hover:bg-[#56C2BD] disabled:opacity-50 whitespace-nowrap cursor-pointer shrink-0"
              >
                Gabung Kode
              </button>
            </div>
          </form>

          {/* Filter Jenis Game */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex overflow-x-auto no-scrollbar gap-1.5 pb-0.5">
              {(
                [
                  { id: 'all', label: 'Semua Arena' },
                  { id: 'futsal', label: 'Futsal 5v5' },
                  { id: 'basket', label: 'Basket Streetball' },
                  { id: 'balap_motor', label: 'Balap Motor' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSelectedKind(tab.id)}
                  className={`min-h-[40px] shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    selectedKind === tab.id
                      ? 'bg-[#F7D166] text-[#161E38]'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={roomTitleInput}
              onChange={(e) => setRoomTitleInput(e.target.value)}
              placeholder="Nama room (opsional)..."
              maxLength={40}
              className="min-h-[40px] w-full sm:w-52 rounded-xl border border-white/20 bg-[#10172D] px-3 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#F7D166]"
            />
          </div>

          {/* Room Multiplayer Terbuka dari Pemain Lain */}
          <section className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
              <Users className="h-4 w-4 text-[#7ECBA1]" />
              <span>Room Terbuka Saat Ini ({openRooms.length})</span>
            </div>
            {openRooms.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#10172D]/70 px-3 py-3 text-xs text-slate-300">
                Belum ada room lain yang dibuka saat ini. Buat room baru di salah satu arena di bawah ini agar pemain lain bisa bergabung!
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {openRooms.map((r) => {
                  const v = getMinigameVenueById(r.venueId);
                  return (
                    <div
                      key={r.id}
                      className="rounded-xl border border-white/15 bg-[#10172D] p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-[#7ECBA1]">
                          {KIND_LABELS[r.kind]} · {ZONE_LABELS[r.zone]}
                          {r.roomCode ? ` · Kode ${r.roomCode}` : ''}
                        </div>
                        <div className="text-xs font-bold text-white truncate">{r.title}</div>
                        <div className="text-[11px] text-slate-300 font-mono tabular-nums">
                          Host: {r.hostName} · {r.participantUids.length}/{v?.maxPlayers ?? 8} pemain ·{' '}
                          {r.status === 'playing' ? 'Berlangsung' : 'Lobby'}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          void onJoinRoom(r.id).then((ok) => {
                            if (ok && v && v.zone === currentZone) {
                              onGuideToVenue(v);
                            }
                          });
                        }}
                        className="min-h-[38px] rounded-xl bg-[#3BA9A4] px-3 py-1.5 text-xs font-extrabold text-[#161E38] hover:bg-[#56C2BD] disabled:opacity-60 whitespace-nowrap cursor-pointer shrink-0"
                      >
                        Gabung
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Daftar Semua Arena Tersedia di Seluruh Kota */}
          <section className="space-y-2">
            <div className="text-xs font-bold text-slate-300">
              Daftar Venue Arena & Sirkuit (4 Kota)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {visibleVenues.map((venue) => {
                const isHere = venue.zone === currentZone;
                const isFocused = focusedVenue?.id === venue.id;
                return (
                  <div
                    key={venue.id}
                    className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 ${
                      isFocused
                        ? 'border-[#F7D166] bg-[#1E2B4E]'
                        : 'border-white/15 bg-[#10172D]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-amber-300">
                          {KIND_LABELS[venue.kind]}
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            isHere ? 'text-emerald-300' : 'text-slate-400'
                          }`}
                        >
                          {ZONE_LABELS[venue.zone]}
                          {isHere ? ' (Kota Ini)' : ''}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-white mt-0.5">{venue.name}</h3>
                      <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
                        {venue.description}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                      <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                        {venue.durationSec}d · Maks {venue.maxPlayers} pemain
                      </span>
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {isHere ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              void onPlaySoloVsNpc(venue.id, roomTitleInput).then((created) => {
                                if (created) {
                                  onClose();
                                }
                              });
                            }}
                            className="min-h-[36px] flex items-center gap-1 rounded-xl bg-[#16A34A] px-3 py-1 text-xs font-extrabold text-white hover:bg-[#15803D] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                          >
                            <Play className="h-3.5 w-3.5" />
                            Main vs NPC
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              onGuideToVenue(venue);
                              onClose();
                            }}
                            className="min-h-[36px] rounded-xl border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20 whitespace-nowrap cursor-pointer"
                          >
                            Arahkan
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            void onCreateRoom(venue.id, roomTitleInput).then((created) => {
                              if (created && venue.zone === currentZone) {
                                onGuideToVenue(venue);
                              }
                            });
                          }}
                          className="min-h-[36px] flex items-center gap-1 rounded-xl bg-[#EC7C70] px-2.5 py-1 text-xs font-extrabold text-white hover:bg-[#F28C80] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Lobby
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
      </div>
    </ModalShell>
  );
};
