import React from 'react';
import { Bike, Camera, Compass, Eye, RefreshCw, Users, X } from 'lucide-react';
import {
  CAMERA_MODE_LABELS,
  CAMERA_MODE_ORDER,
  type CameraModeId,
} from '../../world3d/camera/CameraRig';
import type { ObserveTargetChoice } from '../CameraObserveControls';

interface CameraAppProps {
  cameraMode: CameraModeId;
  onSelectCameraMode: (mode: CameraModeId) => void;
  observeTarget: ObserveTargetChoice | null;
  availableTargets: ObserveTargetChoice[];
  canObserve: boolean;
  onRefreshTargets?: () => void;
  onSelectObserveTarget: (target: ObserveTargetChoice) => void;
  onStopObserving: () => void;
  canUseDrone?: boolean;
  onToggleDrone?: () => void;
  onClosePhone: () => void;
}

const CameraApp: React.FC<CameraAppProps> = ({
  cameraMode,
  onSelectCameraMode,
  observeTarget,
  availableTargets,
  canObserve,
  onRefreshTargets,
  onSelectObserveTarget,
  onStopObserving,
  canUseDrone = false,
  onToggleDrone,
  onClosePhone,
}) => {
  return (
    <div className="flex h-full flex-col overflow-y-auto p-3 space-y-3">
      {/* Pilihan Sudut Kamera */}
      <section className="rounded-2xl border border-white/10 bg-[#17203B] p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#FFFDF8]">
            <Camera className="h-4 w-4 text-[#7BC4EB]" />
            <span>Mode Kamera</span>
          </div>
          <span className="text-[11px] font-semibold text-[#7ECBA1]">
            {CAMERA_MODE_LABELS[cameraMode]}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {CAMERA_MODE_ORDER.map((mode) => {
            const active = cameraMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => onSelectCameraMode(mode)}
                className={`min-h-[44px] rounded-xl border px-2.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'border-[#7ECBA1] bg-[#3BA9A4]/25 text-[#FFFDF8]'
                    : 'border-white/10 bg-[#0F162B]/80 text-slate-300 hover:bg-white/10'
                }`}
              >
                {CAMERA_MODE_LABELS[mode]}
              </button>
            );
          })}
        </div>

        {canUseDrone && onToggleDrone && (
          <button
            type="button"
            onClick={() => {
              onClosePhone();
              onToggleDrone();
            }}
            className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-[#7BC4EB]/50 bg-sky-500/15 px-3 py-2 text-xs font-bold text-[#FFFDF8] hover:bg-sky-500/25 cursor-pointer"
          >
            <Compass className="h-4 w-4 text-[#7BC4EB]" />
            <span>Kamera Drone Udara</span>
          </button>
        )}
      </section>

      {/* Mode Amati NPC & Pengendara */}
      <section className="rounded-2xl border border-white/10 bg-[#17203B] p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#FFFDF8]">
            <Eye className="h-4 w-4 text-[#F2B84B]" />
            <span>Amati Warga &amp; Kendaraan</span>
          </div>
          {canObserve && onRefreshTargets && (
            <button
              type="button"
              onClick={onRefreshTargets}
              className="h-8 w-8 rounded-lg bg-white/10 flex items-center justify-center text-slate-300 hover:bg-white/20 hover:text-white cursor-pointer"
              aria-label="Segarkan daftar NPC"
              title="Segarkan"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {observeTarget && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#F2B84B]/55 bg-[#F2B84B]/15 px-3 py-2">
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-[#F2B84B]">Sedang Mengamati</div>
              <div className="text-xs font-bold text-[#FFFDF8] truncate">
                {observeTarget.label}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onStopObserving();
                onClosePhone();
              }}
              className="shrink-0 min-h-[36px] rounded-lg bg-[#EC7C70] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#F28C80] cursor-pointer flex items-center gap-1"
            >
              <X className="h-3.5 w-3.5" />
              Berhenti
            </button>
          </div>
        )}

        {!canObserve ? (
          <div className="rounded-xl bg-[#0F162B]/70 px-3 py-4 text-center text-[11px] text-slate-400">
            Hanya tersedia saat berjalan kaki di luar ruangan.
          </div>
        ) : availableTargets.length === 0 ? (
          <div className="rounded-xl bg-[#0F162B]/70 px-3 py-4 text-center text-[11px] text-slate-400">
            Tidak ada warga atau pengendara di sekitar.
          </div>
        ) : (
          <div className="space-y-1.5">
            {availableTargets.map((item) => {
              const isSelected =
                observeTarget?.kind === item.kind && observeTarget?.id === item.id;
              return (
                <button
                  key={`${item.kind}_${item.id}`}
                  type="button"
                  onClick={() => {
                    onSelectObserveTarget(item);
                    onClosePhone();
                  }}
                  className={`w-full min-h-[44px] rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                    isSelected
                      ? 'border-[#F2B84B] bg-[#F2B84B]/15'
                      : 'border-white/10 bg-[#0F162B]/85 hover:border-[#F2B84B]/50 hover:bg-[#1A2444]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="h-7 w-7 rounded-lg bg-white/10 flex items-center justify-center shrink-0 text-[#7ECBA1]">
                      {item.kind === 'traffic' ? (
                        <Bike className="h-3.5 w-3.5" />
                      ) : (
                        <Users className="h-3.5 w-3.5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#FFFDF8] truncate">{item.label}</div>
                      <div className="text-[10px] text-slate-400 truncate">{item.sublabel}</div>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-md bg-[#F2B84B]/20 px-2 py-0.5 text-[10px] font-bold text-[#F2B84B] tabular-nums">
                    {Math.round(item.distanceMeters)}m
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

export default CameraApp;
