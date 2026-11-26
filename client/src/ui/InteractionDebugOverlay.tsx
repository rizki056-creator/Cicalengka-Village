import React, { useState } from 'react';
import { Bug, ChevronDown, ChevronUp, Lock, ShieldAlert } from 'lucide-react';
import { useInteractionDebugState } from '../world3d/interactions/interactionDebug';
import { INTERACTION_BALANCE_CONFIG } from '../world3d/interactions/sensorTypes';
import { getActionShortcutLabel } from './actionButtonUtils';

const REJECT_REASON_LABELS: Record<'vertical' | 'distance' | 'facing' | 'occluded', string> = {
  vertical: 'Beda Lantai / Tinggi (Y)',
  distance: 'Di Luar Margin Sentuh',
  facing: 'Salah Arah Hadap',
  occluded: 'Terhalang Dinding (LOS)',
};

export const InteractionDebugOverlay: React.FC = () => {
  const debugState = useInteractionDebugState();
  const [collapsed, setCollapsed] = useState(false);

  if (!debugState) return null;

  const maxVisible = INTERACTION_BALANCE_CONFIG.maxVisibleButtons;

  return (
    <div className="pointer-events-auto fixed top-[116px] left-2 sm:left-3 z-40 w-[min(340px,calc(100vw-1rem))] rounded-2xl border border-yellow-400/50 bg-slate-950/92 text-slate-100 shadow-2xl backdrop-blur-md overflow-hidden text-[11px]">
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        className="w-full flex items-center justify-between gap-2 border-b border-white/10 bg-slate-900/90 px-3 py-2 text-left hover:bg-slate-800/90"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Bug className="h-3.5 w-3.5 shrink-0 text-yellow-400" />
          <span className="font-bold text-yellow-300 truncate">
            Debug Sensor ({debugState.activeSensorIds.length}/{debugState.totalSensors})
          </span>
          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-mono text-slate-300">
            {debugState.sceneLabel}
          </span>
        </div>
        {collapsed ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-300" />
        ) : (
          <ChevronUp className="h-3.5 w-3.5 shrink-0 text-slate-300" />
        )}
      </button>

      {!collapsed && (
        <div className="max-h-[min(360px,calc(100dvh-210px))] overflow-y-auto p-2.5 space-y-2.5">
          {/* Legenda & Posisi Pemain */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-white/10 bg-slate-900/70 px-2.5 py-1.5 font-mono text-[10px] text-slate-300">
            <span>
              Pos: ({debugState.playerPos.x.toFixed(1)}, {debugState.playerPos.y.toFixed(1)},{' '}
              {debugState.playerPos.z.toFixed(1)})
            </span>
            <span>Eval: {debugState.evalMs.toFixed(2)}ms</span>
            <div className="w-full flex items-center gap-3 pt-0.5 font-sans text-[10px]">
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-400" /> Bebas
              </span>
              <span className="inline-flex items-center gap-1 text-yellow-300">
                <span className="h-2 w-2 rounded-full bg-yellow-300" /> Bersentuhan
              </span>
              <span className="inline-flex items-center gap-1 text-sky-300">
                <span className="h-2 w-2 rounded-full bg-sky-400" /> Dinding LOS
              </span>
            </div>
          </div>

          {/* Daftar Aksi Aktif & Prioritasnya */}
          <div className="space-y-1">
            <div className="font-bold text-slate-200 flex items-center justify-between">
              <span>Aksi Aktif ({debugState.actions.length})</span>
              <span className="text-[10px] font-normal text-slate-400">
                Maks langsung: {maxVisible}
              </span>
            </div>
            {debugState.actions.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-slate-900/50 px-2.5 py-2 text-slate-400">
                Tidak ada sensor yang bersentuhan (0 tombol).
              </div>
            ) : (
              <div className="space-y-1">
                {debugState.actions.map((act, idx) => {
                  const slotTag =
                    idx < maxVisible
                      ? `#${idx + 1} [${getActionShortcutLabel(idx) ?? idx + 1}]`
                      : `#${idx + 1} [Lainnya]`;
                  return (
                    <div
                      key={act.id}
                      className={`rounded-xl border px-2.5 py-1.5 ${
                        act.locked
                          ? 'border-amber-400/45 bg-amber-950/35'
                          : idx === 0
                            ? 'border-yellow-400/55 bg-yellow-950/25'
                            : 'border-white/10 bg-slate-900/75'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-bold text-white truncate">
                          <span className="font-mono text-yellow-300 mr-1">{slotTag}</span>
                          {act.label}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-sky-300">
                          P:{act.priority} · {act.distanceMeters.toFixed(2)}m
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-1.5 text-[10px] text-slate-300">
                        <span className="truncate">
                          {act.objectName} ({act.category})
                        </span>
                        <span className="shrink-0 font-mono text-slate-400">{act.sensorId}</span>
                      </div>
                      {act.locked && (
                        <div className="mt-1 flex items-start gap-1 text-[10px] font-semibold text-amber-300">
                          <Lock className="h-3 w-3 shrink-0 mt-0.5" />
                          <span>Terkunci: {act.lockReason || 'Syarat belum terpenuhi'}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Sensor Terdekat yang Ditolak */}
          {debugState.rejectedNear.length > 0 && (
            <div className="space-y-1">
              <div className="font-bold text-slate-300 flex items-center gap-1">
                <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
                <span>Sensor Ditolak di Sekitar ({debugState.rejectedNear.length})</span>
              </div>
              <div className="space-y-1">
                {debugState.rejectedNear.slice(0, 6).map((rej) => (
                  <div
                    key={`${rej.sensorId}:${rej.reason}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-rose-400/25 bg-rose-950/25 px-2 py-1 text-[10px]"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-rose-200">{rej.objectName}</div>
                      <div className="truncate text-rose-300/90">
                        {REJECT_REASON_LABELS[rej.reason]}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-rose-300">
                      {rej.distXZ.toFixed(2)}m
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
