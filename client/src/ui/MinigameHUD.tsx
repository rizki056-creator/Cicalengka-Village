import React, { useEffect, useState } from 'react';
import { Award, Check, Copy, Flag, Link2, Play, Trophy, Users } from 'lucide-react';
import {
  buildMinigameInviteUrl,
  getEffectiveRoomCode,
  getMinigameVenueById,
  hasNpcParticipants,
} from '../../../functions/src/helpers/minigamesMultiplayer';
import type {
  CharacterDoc,
  MinigameRewardClaimResult,
  MinigameRoomDoc,
} from '../types/game';
import type { MinigameActionControls } from '../world3d/MinigameWorldController';
import { copyMinigameText } from '../world3d/useMinigameSync';
import { useViewportMode } from './useViewportMode';

interface MinigameHUDProps {
  room: MinigameRoomDoc;
  character: CharacterDoc;
  serverNowMs: number;
  controls: MinigameActionControls;
  claimedReward?: MinigameRewardClaimResult;
  busy: boolean;
  onStartMatch: (roomId: string) => void;
  onLeaveRoom: (roomId: string) => void;
  onClaimReward: (roomId: string) => void;
  onTriggerPrimary: () => void;
  onTriggerSecondary: () => void;
  onOpenLobby: () => void;
  onNotify?: (msg: string) => void;
}

export const MinigameHUD: React.FC<MinigameHUDProps> = ({
  room,
  character,
  serverNowMs,
  controls,
  claimedReward,
  busy,
  onStartMatch,
  onLeaveRoom,
  onClaimReward,
  onTriggerPrimary,
  onTriggerSecondary,
  onOpenLobby,
  onNotify,
}) => {
  const { isCompactHud, isMobileLandscape, showTouchControls } = useViewportMode();
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  useEffect(() => {
    if (!copiedType) return;
    const t = window.setTimeout(() => setCopiedType(null), 1800);
    return () => window.clearTimeout(t);
  }, [copiedType]);

  const roomCode = getEffectiveRoomCode(room);

  const handleCopyCode = async () => {
    const ok = await copyMinigameText(roomCode);
    if (ok) {
      setCopiedType('code');
      onNotify?.(`Kode room "${roomCode}" berhasil disalin.`);
    } else {
      onNotify?.(`Kode room: ${roomCode}`);
    }
  };

  const handleCopyLink = async () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const url = buildMinigameInviteUrl(origin, roomCode);
    const ok = await copyMinigameText(url);
    if (ok) {
      setCopiedType('link');
      onNotify?.('Link undangan room berhasil disalin.');
    } else {
      onNotify?.(`Link room: ${url}`);
    }
  };

  const venue = getMinigameVenueById(room.venueId);
  const me = room.participants[character.uid];
  const isHost = room.hostUid === character.uid;
  const isSolo = room.participantUids.length <= 1;
  const hasNpc = hasNpcParticipants(room.participants);
  const participantCount = Object.keys(room.participants).length;
  const raceOrdered =
    room.kind === 'balap_motor'
      ? Object.values(room.participants).sort((a, b) => {
          if (a.finishedAtMs != null && b.finishedAtMs != null) {
            return a.finishedAtMs - b.finishedAtMs;
          }
          if (a.finishedAtMs != null) return -1;
          if (b.finishedAtMs != null) return 1;
          if (a.lap !== b.lap) return b.lap - a.lap;
          return b.checkpoint - a.checkpoint;
        })
      : [];
  const myRaceRank =
    room.kind === 'balap_motor'
      ? Math.max(1, raceOrdered.findIndex((p) => p.uid === character.uid) + 1)
      : 1;

  const countdownSec =
    room.status === 'countdown' && room.countdownEndsAtMs
      ? Math.max(1, Math.ceil((room.countdownEndsAtMs - serverNowMs) / 1000))
      : 0;
  const remainingSec =
    room.status === 'playing' && room.matchEndsAtMs
      ? Math.max(0, Math.ceil((room.matchEndsAtMs - serverNowMs) / 1000))
      : 0;

  const mm = String(Math.floor(remainingSec / 60)).padStart(2, '0');
  const ss = String(remainingSec % 60).padStart(2, '0');

  const zoneMatches = (character.currentZone || 'cicalengka') === room.zone;
  const isActiveMatch = room.status === 'countdown' || room.status === 'playing';
  const compactButtons = isCompactHud || showTouchControls;

  const topOffsetClass = isMobileLandscape
    ? 'top-[45px]'
    : isCompactHud
      ? 'top-[48px]'
      : 'top-[54px]';

  return (
    <>
      {/* Papan Skor & Status Atas-Tengah */}
      <div
        className={`pointer-events-none fixed ${topOffsetClass} left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1 ${
          isActiveMatch ? 'w-auto max-w-[calc(100vw-16px)]' : 'w-[min(360px,calc(100vw-20px))]'
        }`}
      >
        {isActiveMatch ? (
          /* Mode Ringkas Saat Pertandingan / Balapan Berlangsung */
          <div className="pointer-events-auto rounded-xl border border-[#F5EFE0]/25 bg-[#161E38]/88 backdrop-blur-md px-2.5 py-1.5 text-[#FFFDF8] shadow-xl">
            <div className="flex items-center gap-2 sm:gap-2.5">
              {room.kind !== 'balap_motor' ? (
                /* Scoreboard Ringkas Futsal / Basket */
                <div className="flex items-center gap-2 sm:gap-2.5">
                  <div className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-rose-400 shrink-0" />
                    <span className="hidden sm:inline text-[10px] font-bold text-rose-300 uppercase">
                      Merah
                    </span>
                    <span className="text-sm sm:text-base font-extrabold font-mono tabular-nums text-white leading-none">
                      {room.scoreA}
                    </span>
                  </div>

                  <div className="rounded-lg bg-[#0F162B]/90 border border-white/10 px-2 py-0.5 text-center leading-none">
                    <span className="text-xs sm:text-sm font-extrabold font-mono tabular-nums text-[#F7D166]">
                      {room.status === 'countdown' ? `Mulai ${countdownSec}d` : `${mm}:${ss}`}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <span className="text-sm sm:text-base font-extrabold font-mono tabular-nums text-white leading-none">
                      {room.scoreB}
                    </span>
                    <span className="hidden sm:inline text-[10px] font-bold text-sky-300 uppercase">
                      Biru
                    </span>
                    <span className="h-2 w-2 rounded-full bg-sky-400 shrink-0" />
                  </div>
                </div>
              ) : (
                /* Telemetry Ringkas Balap Motor */
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <Flag className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                  {raceOrdered.length > 1 && (
                    <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[11px] font-extrabold font-mono tabular-nums text-[#F7D166] leading-none">
                      #{myRaceRank}/{raceOrdered.length}
                    </span>
                  )}
                  <span className="text-[11px] font-bold font-mono tabular-nums text-slate-100 whitespace-nowrap">
                    Lap {me?.lap ?? 1}/{venue?.totalLaps ?? 2} · CP {me?.checkpoint ?? 0}/
                    {venue?.checkpoints?.length ?? 7}
                  </span>
                  <span className="h-3.5 w-px bg-white/15 shrink-0" />
                  <span className="text-xs font-extrabold font-mono tabular-nums text-[#F7D166] whitespace-nowrap">
                    {room.status === 'countdown' ? `Start ${countdownSec}d` : `${mm}:${ss}`}
                  </span>
                </div>
              )}

              <span className="h-3.5 w-px bg-white/15 shrink-0" />

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={onOpenLobby}
                  className="rounded-lg bg-white/10 px-2 py-0.5 text-[10px] font-semibold hover:bg-white/20 cursor-pointer"
                >
                  Lobby
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onLeaveRoom(room.id)}
                  className="rounded-lg bg-rose-500/25 border border-rose-400/40 px-2 py-0.5 text-[10px] font-semibold text-rose-100 hover:bg-rose-500/40 cursor-pointer"
                >
                  Keluar
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Panel Lobby / Selesai (Tetap Rapi & Ringkas) */
          <div className="pointer-events-auto w-full rounded-2xl border border-[#F5EFE0]/30 bg-[#161E38]/94 backdrop-blur-md px-3 py-2 text-[#FFFDF8] shadow-2xl space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Trophy className="h-3.5 w-3.5 text-[#F7D166] shrink-0" />
                <span className="text-xs font-extrabold truncate">{room.title}</span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <span className="flex items-center gap-1 text-[10px] font-mono tabular-nums text-emerald-300 mr-0.5">
                  <Users className="h-3 w-3" />
                  {participantCount}
                </span>
                <button
                  type="button"
                  onClick={onOpenLobby}
                  className="rounded-lg bg-white/10 px-2 py-0.5 text-[10px] font-semibold hover:bg-white/20 cursor-pointer"
                >
                  Lobby
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onLeaveRoom(room.id)}
                  className="rounded-lg bg-rose-500/25 border border-rose-400/40 px-2 py-0.5 text-[10px] font-semibold text-rose-100 hover:bg-rose-500/40 cursor-pointer"
                >
                  Keluar
                </button>
              </div>
            </div>

            {room.status === 'lobby' && (
              <div className="flex items-center justify-between gap-1.5 rounded-lg bg-[#0F162B]/90 border border-amber-400/30 px-2 py-1">
                <span className="text-[10.5px] font-bold font-mono tracking-wider text-[#F7D166] truncate">
                  Kode: {roomCode}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="inline-flex items-center gap-1 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-white/20 cursor-pointer"
                  >
                    {copiedType === 'code' ? (
                      <Check className="h-3 w-3 text-emerald-300" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copiedType === 'code' ? 'Tersalin' : 'Kode'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    className="inline-flex items-center gap-1 rounded bg-[#3BA9A4]/25 px-1.5 py-0.5 text-[10px] font-semibold text-[#9CEBE6] hover:bg-[#3BA9A4]/40 cursor-pointer"
                  >
                    {copiedType === 'link' ? (
                      <Check className="h-3 w-3 text-emerald-300" />
                    ) : (
                      <Link2 className="h-3 w-3" />
                    )}
                    {copiedType === 'link' ? 'Link OK' : 'Link'}
                  </button>
                </div>
              </div>
            )}

            {isSolo && (
              <div className="rounded-lg bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-200 text-center">
                {hasNpc
                  ? 'Mode Solo vs Lawan NPC Aktif'
                  : 'Mode Solo (Otomatis Lawan NPC saat Mulai)'}
              </div>
            )}

            {room.kind !== 'balap_motor' ? (
              <div className="grid grid-cols-3 items-center rounded-xl bg-[#0F162B] border border-white/10 px-2.5 py-1">
                <div className="text-left flex items-baseline gap-1.5">
                  <span className="text-[10px] font-bold text-rose-300 uppercase">Merah</span>
                  <span className="text-base font-extrabold font-mono tabular-nums text-white">
                    {room.scoreA}
                  </span>
                </div>
                <div className="text-center text-[10px] font-extrabold text-[#F7D166]">
                  {room.status === 'finished' ? 'SELESAI' : 'LOBBY'}
                </div>
                <div className="text-right flex items-baseline justify-end gap-1.5">
                  <span className="text-base font-extrabold font-mono tabular-nums text-white">
                    {room.scoreB}
                  </span>
                  <span className="text-[10px] font-bold text-sky-300 uppercase">Biru</span>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-[#0F162B] border border-white/10 px-2.5 py-1">
                <div className="flex items-center gap-1.5 text-[11px] font-bold font-mono tabular-nums">
                  <Flag className="h-3.5 w-3.5 text-emerald-300" />
                  <span>
                    {raceOrdered.length > 1 ? `#${myRaceRank}/${raceOrdered.length} · ` : ''}
                    Lap {me?.lap ?? 1}/{venue?.totalLaps ?? 2} · CP {me?.checkpoint ?? 0}/
                    {venue?.checkpoints?.length ?? 7}
                  </span>
                </div>
                <span className="text-xs font-extrabold font-mono text-[#F7D166]">
                  {room.status === 'finished' ? 'FINIS' : 'LOBBY'}
                </span>
              </div>
            )}

            {room.status === 'lobby' && (
              <div className="flex items-center justify-center pt-0.5">
                {isHost ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onStartMatch(room.id)}
                    className="min-h-[34px] flex items-center gap-1.5 rounded-xl bg-[#16A34A] px-3.5 py-1 text-xs font-extrabold text-white hover:bg-[#15803D] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {isSolo ? 'Mulai Laga vs NPC' : 'Mulai Pertandingan'}
                  </button>
                ) : (
                  <span className="text-[11px] font-semibold text-amber-300">
                    Menunggu Host ({room.hostName}) memulai...
                  </span>
                )}
              </div>
            )}

            {room.status === 'finished' && (
              <div className="flex flex-col items-center justify-center gap-1 pt-0.5">
                {room.kind === 'balap_motor' && raceOrdered.length > 0 && (
                  <div className="text-[11px] font-bold text-amber-200">
                    Peringkat Akhir: Juara #{myRaceRank} dari {raceOrdered.length} pembalap
                  </div>
                )}
                {!claimedReward ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onClaimReward(room.id)}
                    className="min-h-[34px] flex items-center gap-1.5 rounded-xl bg-[#F7D166] px-3.5 py-1 text-xs font-extrabold text-[#161E38] hover:bg-amber-300 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                  >
                    <Award className="h-3.5 w-3.5" />
                    Klaim Hadiah Pertandingan
                  </button>
                ) : (
                  <span className="text-xs font-bold text-emerald-300">
                    Hadiah Diklaim: +Rp{claimedReward.moneyReward.toLocaleString('id-ID')}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {!zoneMatches && (
          <div className="pointer-events-auto rounded-lg bg-rose-500/25 border border-rose-400/40 px-2.5 py-0.5 text-[10px] font-semibold text-rose-200 text-center">
            Di luar arena ({room.zone}). Buka Lobby untuk ke lokasi.
          </div>
        )}

        {isActiveMatch && room.lastEventText && !isMobileLandscape && (
          <div className="max-w-[260px] sm:max-w-[320px] truncate rounded-full border border-white/10 bg-[#161E38]/75 px-2.5 py-0.5 text-[10px] text-slate-200">
            {room.lastEventText}
          </div>
        )}

        {/* Countdown Overlay Ringkas */}
        {room.status === 'countdown' && (
          <div className="rounded-xl border border-[#F7D166] bg-[#161E38]/92 px-3.5 py-0.5 text-base font-extrabold font-mono tabular-nums text-[#F7D166] shadow-xl">
            {countdownSec}
          </div>
        )}

        {/* Meteran Tembakan Basket Berosilasi (Kompak) */}
        {room.kind === 'basket' && room.status === 'playing' && controls.isAimingBasket && (
          <div className="pointer-events-auto w-44 sm:w-52 rounded-xl border border-amber-400/60 bg-[#161E38]/92 px-2.5 py-1.5 shadow-xl space-y-1">
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="text-amber-300">Akurasi Ring</span>
              <span className="text-emerald-300">
                {compactButtons ? 'Ketuk Lepas!' : 'Tekan Space!'}
              </span>
            </div>
            <div className="relative h-3 w-full rounded-md bg-slate-800 border border-white/20 overflow-hidden">
              {/* Sweet spot hijau di tengah (38% - 62%) */}
              <div
                className="absolute inset-y-0 bg-emerald-500/65"
                style={{ left: '38%', width: '24%' }}
              />
              {/* Jarum bergerak */}
              <div
                className="absolute inset-y-0 w-1.5 bg-[#F7D166] shadow"
                style={{ left: `calc(${Math.round(controls.shotMeter * 100)}% - 3px)` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Tombol Kontrol Aksi Olahraga (Kanan-Bawah saat bermain Futsal/Basket) */}
      {room.status === 'playing' && room.kind !== 'balap_motor' && zoneMatches && (
        <div
          className={`pointer-events-auto fixed z-30 flex flex-col items-end ${
            isMobileLandscape
              ? 'bottom-3 right-3 gap-1.5'
              : isCompactHud
                ? 'bottom-4 right-3 gap-1.5'
                : 'bottom-5 right-5 gap-2'
          }`}
        >
          <button
            type="button"
            onClick={onTriggerSecondary}
            disabled={!controls.isCarryingBall && !controls.canSteal}
            className={`${
              compactButtons
                ? 'min-h-[36px] rounded-xl border border-white/75 px-3 py-1 text-[11px]'
                : 'min-h-[38px] rounded-xl border border-white/80 px-3.5 py-1.5 text-xs'
            } bg-[#1D2B4D]/92 font-extrabold text-white shadow-lg hover:bg-[#273964] disabled:opacity-45 whitespace-nowrap cursor-pointer`}
          >
            {compactButtons
              ? controls.isCarryingBall
                ? 'Oper'
                : 'Rebut'
              : controls.isCarryingBall
                ? 'Oper Bola (J)'
                : 'Rebut Bola (J)'}
          </button>
          <button
            type="button"
            onClick={onTriggerPrimary}
            disabled={
              room.kind === 'basket'
                ? !controls.isCarryingBall
                : !controls.isCarryingBall && controls.canSteal
            }
            className={`${
              compactButtons
                ? 'min-h-[42px] rounded-xl border-2 px-3.5 py-1.5 text-xs'
                : 'min-h-[44px] rounded-xl border-2 px-4 py-1.5 text-xs'
            } border-white bg-[#EC7C70] font-extrabold text-white shadow-xl hover:bg-[#F28C80] disabled:opacity-50 whitespace-nowrap cursor-pointer`}
          >
            {compactButtons
              ? room.kind === 'basket'
                ? controls.isAimingBasket
                  ? 'Lepas!'
                  : 'Tembak'
                : 'Tendang!'
              : room.kind === 'basket'
                ? controls.isAimingBasket
                  ? 'Lepas! (Space)'
                  : 'Tembak (Space)'
                : controls.isCarryingBall
                  ? 'Tendang! (Space)'
                  : 'Tendang Bola (Space)'}
          </button>
        </div>
      )}
    </>
  );
};

