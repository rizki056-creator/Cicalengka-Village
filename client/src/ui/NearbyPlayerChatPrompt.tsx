import React, { useEffect, useState } from 'react';
import { MessageCircle, Send, Sparkles, UserCheck, X } from 'lucide-react';
import { getMeetingGreetingText, type NearbyPlayerInfo } from '../world3d/nearbyPlayers';
import { useViewportMode } from './useViewportMode';

interface NearbyPlayerChatPromptProps {
  nearbyPlayers: NearbyPlayerInfo[];
  drivingMode?: boolean;
  hasActiveNav?: boolean;
  onQuickGreet: (target: NearbyPlayerInfo, greetingText: string) => void;
  onOpenLocalChat: (target: NearbyPlayerInfo) => void;
  onOpenDm: (target: NearbyPlayerInfo) => void;
}

export const NearbyPlayerChatPrompt: React.FC<NearbyPlayerChatPromptProps> = ({
  nearbyPlayers,
  drivingMode = false,
  hasActiveNav = false,
  onQuickGreet,
  onOpenLocalChat,
  onOpenDm,
}) => {
  const { isCompactHud, isMobileLandscape } = useViewportMode();
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  const primary = nearbyPlayers[0] ?? null;
  const encounterKey = primary ? `${primary.uid}:${primary.latestBubble ?? ''}` : null;

  useEffect(() => {
    if (!primary) {
      setDismissedKey(null);
      return;
    }
    if (dismissedKey && !nearbyPlayers.some((p) => `${p.uid}:${p.latestBubble ?? ''}` === dismissedKey)) {
      if (!nearbyPlayers.some((p) => p.uid === primary.uid) || primary.latestBubble) {
        setDismissedKey(null);
      }
    }
  }, [dismissedKey, nearbyPlayers, primary]);

  if (!primary || (encounterKey && dismissedKey === encounterKey)) {
    return null;
  }

  const othersCount = Math.max(0, nearbyPlayers.length - 1);
  const greetingText = getMeetingGreetingText(primary);

  const positionClass = isMobileLandscape
    ? 'top-[52px] left-1/2 -translate-x-1/2 max-w-[min(360px,calc(100vw-11rem))]'
    : isCompactHud
      ? drivingMode
        ? 'bottom-[184px] left-1/2 -translate-x-1/2 w-[min(340px,calc(100vw-1.5rem))]'
        : 'bottom-[138px] left-1/2 -translate-x-1/2 w-[min(340px,calc(100vw-1.5rem))]'
      : hasActiveNav
        ? 'bottom-[82px] left-1/2 -translate-x-1/2 w-[min(380px,calc(100vw-2rem))]'
        : 'bottom-5 left-1/2 -translate-x-1/2 w-[min(380px,calc(100vw-2rem))]';

  return (
    <div
      className={`pointer-events-auto fixed z-20 ${positionClass}`}
      role="region"
      aria-label={`Bertemu pemain ${primary.name}`}
    >
      <div className="rounded-2xl border border-[#86C76D]/55 bg-[#141C33]/92 backdrop-blur-md px-3 py-2.5 text-[#FFFDF8] shadow-2xl space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#86C76D]/20 border border-[#86C76D]/45 text-[#86C76D]">
              <UserCheck className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold leading-tight">
                <span className="truncate">Bertemu: {primary.name}</span>
                <span className="shrink-0 rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#7ECBA1] tabular-nums">
                  {primary.sameVehicle ? 'Boncengan' : `${primary.distanceMeters.toFixed(1)}m`}
                </span>
              </div>
              <div className="text-[10.5px] text-slate-300 truncate">
                {othersCount > 0
                  ? `+${othersCount} warga lain di sekitar`
                  : primary.inSameInterior
                    ? 'Berada di ruangan yang sama'
                    : primary.sameVehicle
                      ? 'Satu kendaraan bersama'
                      : 'Warga sekitar siap diajak ngobrol'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDismissedKey(encounterKey)}
            className="h-7 w-7 shrink-0 rounded-lg flex items-center justify-center text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
            aria-label="Sembunyikan info pertemuan sementara"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {primary.latestBubble && (
          <div className="rounded-xl border border-white/15 bg-white/8 px-2.5 py-1.5 text-[11px] text-slate-100 leading-snug break-words">
            <span className="font-semibold text-[#86C76D]">{primary.name}: </span>
            <span>&ldquo;{primary.latestBubble}&rdquo;</span>
          </div>
        )}

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => onQuickGreet(primary, greetingText)}
            className="min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl border border-[#F7D166]/45 bg-[#F7D166]/18 px-2 text-[11px] font-bold text-[#F7D166] hover:bg-[#F7D166]/28 active:scale-95 transition-transform cursor-pointer"
            title={`Kirim cepat: ${greetingText}`}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Sapa</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenLocalChat(primary)}
            className="min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-2 text-[11px] font-bold text-slate-950 hover:bg-emerald-400 active:scale-95 transition-transform cursor-pointer"
          >
            <MessageCircle className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{primary.latestBubble ? 'Balas' : 'Chat'}</span>
            {!isCompactHud && (
              <kbd className="hidden md:inline-block rounded bg-slate-950/20 px-1 py-0.2 font-mono text-[9.5px] font-extrabold text-slate-950">
                T
              </kbd>
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenDm(primary)}
            className="min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl border border-[#7ECBA1]/45 bg-[#3BA9A4]/20 px-2 text-[11px] font-bold text-[#E6FAF5] hover:bg-[#3BA9A4]/35 active:scale-95 transition-transform cursor-pointer"
          >
            <Send className="h-3.5 w-3.5 shrink-0 text-[#7ECBA1]" />
            <span className="truncate">DM</span>
          </button>
        </div>
      </div>
    </div>
  );
};
