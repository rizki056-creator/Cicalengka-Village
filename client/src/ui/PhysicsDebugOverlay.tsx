import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  CircleDot,
  Download,
  Terminal,
} from 'lucide-react';
import {
  dumpPhysicsRecordingToConsole,
  PHYSICS_RECORD_DURATION_MS,
  startPhysicsRecording,
  stopPhysicsRecording,
  triggerPhysicsLogDownload,
  usePhysicsDebugState,
} from '../world3d/physicsDebug';

export const PhysicsDebugOverlay: React.FC = () => {
  const snap = usePhysicsDebugState();
  const [collapsed, setCollapsed] = useState(false);

  const s = snap.latest;
  const rec = snap.lastRecording;
  const recPct = Math.min(
    100,
    Math.round((snap.recordingElapsedMs / Math.max(1, snap.recordingTargetMs)) * 100)
  );

  const visualRbDiffY = s ? s.visualPos.y - s.rbPos.y : 0;

  return (
    <div className="pointer-events-auto fixed top-[116px] right-2 sm:right-3 z-40 w-[min(350px,calc(100vw-1rem))] rounded-2xl border border-cyan-400/50 bg-slate-950/92 text-slate-100 shadow-2xl backdrop-blur-md overflow-hidden text-[11px]">
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        className="w-full flex items-center justify-between gap-2 border-b border-white/10 bg-slate-900/90 px-3 py-2 text-left hover:bg-slate-800/90"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Activity className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
          <span className="font-bold text-cyan-300 truncate">
            Debug Fisika {s ? `· ${s.fps.toFixed(0)} FPS` : ''}
          </span>
          {s && (
            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-mono text-slate-300 truncate max-w-[125px]">
              {s.sceneLabel}
            </span>
          )}
        </div>
        {collapsed ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-300" />
        ) : (
          <ChevronUp className="h-3.5 w-3.5 shrink-0 text-slate-300" />
        )}
      </button>

      {!collapsed && (
        <div className="max-h-[min(430px,calc(100dvh-200px))] overflow-y-auto p-2.5 space-y-2">
          {!s ? (
            <div className="rounded-xl border border-white/10 bg-slate-900/60 px-2.5 py-2 text-slate-400">
              Menunggu frame fisika Rapier aktif...
            </div>
          ) : (
            <>
              {/* Posisi Badan Fisika vs Visual vs Kamera */}
              <div className="rounded-xl border border-white/10 bg-slate-900/75 p-2 font-mono text-[10px] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">RB Pos (x,y,z)</span>
                  <span className="text-emerald-300 font-semibold">
                    {s.rbPos.x.toFixed(3)}, {s.rbPos.y.toFixed(4)}, {s.rbPos.z.toFixed(3)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Visual Y / Ref Y</span>
                  <span className="text-sky-300">
                    {s.visualPos.y.toFixed(4)} / {s.playerPosRef.y.toFixed(4)}{' '}
                    <span className={Math.abs(visualRbDiffY) > 0.01 ? 'text-amber-300' : 'text-slate-400'}>
                      (Δ{visualRbDiffY >= 0 ? '+' : ''}
                      {visualRbDiffY.toFixed(4)})
                    </span>
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Linvel (x,y,z)</span>
                  <span className={Math.abs(s.linvel.y) > 0.05 ? 'text-rose-300 font-bold' : 'text-slate-200'}>
                    {s.linvel.x.toFixed(2)}, {s.linvel.y.toFixed(4)}, {s.linvel.z.toFixed(2)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Ground / Kontak</span>
                  <span>
                    <span className={s.isGrounded ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                      {s.isGrounded ? 'GROUNDED' : 'AIRBORNE'}
                    </span>{' '}
                    · Kontak: <span className="text-cyan-300 font-bold">{s.contactCount}</span>
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Cam (x,y,z)</span>
                  <span className="text-slate-200">
                    {s.camPos.x.toFixed(2)}, {s.camPos.y.toFixed(3)}, {s.camPos.z.toFixed(2)} (ΔY{' '}
                    {s.camDeltaY >= 0 ? '+' : ''}
                    {s.camDeltaY.toFixed(4)})
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Delta (dt / raw)</span>
                  <span className={s.rawDeltaMs > 33 ? 'text-amber-300 font-bold' : 'text-slate-300'}>
                    {s.dtMs.toFixed(2)}ms / {s.rawDeltaMs.toFixed(2)}ms ({s.fps.toFixed(1)} FPS)
                  </span>
                </div>
              </div>

              {/* Legenda Warna Debug 3D */}
              <div className="flex flex-wrap items-center gap-2.5 px-1 text-[10px] text-slate-300">
                <span className="inline-flex items-center gap-1 text-orange-300">
                  <span className="h-2 w-2 rounded-sm bg-orange-400" /> Prop Collider
                </span>
                <span className="inline-flex items-center gap-1 text-fuchsia-300">
                  <span className="h-2 w-2 rounded-sm bg-fuchsia-400" /> Furnitur (No Collider)
                </span>
                <span className="inline-flex items-center gap-1 text-cyan-300">
                  <span className="h-2 w-2 rounded-full bg-cyan-400" /> Spawn
                </span>
              </div>
            </>
          )}

          {/* Rekam Log 10 Detik */}
          <div className="rounded-xl border border-white/10 bg-slate-900/75 p-2 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-200 flex items-center gap-1">
                <CircleDot
                  className={`h-3.5 w-3.5 ${
                    snap.recordingActive ? 'text-rose-400 animate-pulse' : 'text-slate-400'
                  }`}
                />
                Rekam Log 10 Detik
              </span>
              <div className="flex items-center gap-1">
                {snap.recordingActive ? (
                  <button
                    type="button"
                    onClick={() => stopPhysicsRecording(true)}
                    className="rounded-lg bg-rose-600/80 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-rose-500"
                  >
                    Stop ({(snap.recordingElapsedMs / 1000).toFixed(1)}s)
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      startPhysicsRecording(s?.sceneLabel || 'Scene', PHYSICS_RECORD_DURATION_MS)
                    }
                    className="rounded-lg bg-cyan-600/80 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-cyan-500"
                  >
                    Rekam 10d
                  </button>
                )}
              </div>
            </div>

            {snap.recordingActive && (
              <div className="space-y-1">
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-cyan-400 transition-all duration-100"
                    style={{ width: `${recPct}%` }}
                  />
                </div>
                <div className="text-[10px] font-mono text-cyan-300">
                  Merekam... {snap.recordingSampleCount} frame ({recPct}%)
                </div>
              </div>
            )}

            {rec && (
              <div className="rounded-lg border border-cyan-500/30 bg-slate-950/70 p-1.5 font-mono text-[10px] space-y-0.5">
                <div className="text-cyan-300 font-bold">
                  Ringkasan ({rec.summary.durationSec}s · {rec.summary.sampleCount} frame)
                </div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-slate-300">
                  <span>ΔY RB: {rec.summary.rangeRbY.toFixed(4)}m</span>
                  <span>Max |Vy|: {rec.summary.maxAbsVy.toFixed(3)}</span>
                  <span>Vy Flips: {rec.summary.vySignFlips}x</span>
                  <span>Grounded: {(rec.summary.groundedRatio * 100).toFixed(0)}%</span>
                  <span>Max Cam ΔY: {rec.summary.maxCamDeltaY.toFixed(4)}</span>
                  <span>Koreksi: {rec.summary.correctionCount}</span>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1 pt-0.5">
              <button
                type="button"
                onClick={() => dumpPhysicsRecordingToConsole()}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-slate-700"
              >
                <Terminal className="h-3 w-3" /> Log Console
              </button>
              <button
                type="button"
                onClick={() => triggerPhysicsLogDownload('json')}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-slate-700"
              >
                <Download className="h-3 w-3" /> JSON
              </button>
              <button
                type="button"
                onClick={() => triggerPhysicsLogDownload('csv')}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-slate-700"
              >
                <Download className="h-3 w-3" /> CSV
              </button>
            </div>
          </div>

          {/* Koreksi Server / Jaringan / Clamp */}
          <div className="rounded-xl border border-white/10 bg-slate-900/75 p-2 space-y-1">
            <div className="flex items-center justify-between font-bold text-slate-200">
              <span className="flex items-center gap-1">
                <AlertTriangle
                  className={`h-3.5 w-3.5 ${
                    snap.totalCorrections > 0 ? 'text-amber-400' : 'text-slate-400'
                  }`}
                />
                Koreksi Posisi ({snap.totalCorrections})
              </span>
            </div>
            {snap.corrections.length === 0 ? (
              <div className="text-[10px] text-slate-400">
                Belum ada koreksi server/clamp tercatat.
              </div>
            ) : (
              <div className="space-y-1 max-h-24 overflow-y-auto">
                {snap.corrections.slice(0, 6).map((evt) => (
                  <div
                    key={evt.id}
                    className="rounded-lg border border-amber-400/30 bg-amber-950/25 px-2 py-1 text-[10px]"
                  >
                    <div className="font-mono font-bold text-amber-300">{evt.source}</div>
                    <div className="text-slate-200">{evt.detail}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
