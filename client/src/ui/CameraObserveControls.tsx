import React from 'react';
import { Camera, Eye, X } from 'lucide-react';
import {
  CAMERA_MODE_LABELS,
  CAMERA_MODE_ORDER,
  type CameraModeId,
} from '../world3d/camera/CameraRig';
import { useViewportMode } from './useViewportMode';

export interface ObserveTargetChoice {
  kind: 'npc' | 'traffic';
  id: string;
  label: string;
  sublabel: string;
  distanceMeters: number;
}

interface CameraObserveControlsProps {
  cameraMode: CameraModeId;
  onCycleCameraMode: () => void;
  onSelectCameraMode: (mode: CameraModeId) => void;
  observeTarget: ObserveTargetChoice | null;
  drawerOpen: boolean;
  onToggleDrawer: () => void;
  availableTargets: ObserveTargetChoice[];
  onSelectObserveTarget: (target: ObserveTargetChoice) => void;
  onStopObserving: () => void;
  canObserve: boolean;
  isCompactHud?: boolean;
  bottomOffsetPx?: number;
}

/**
 * Kontrol Amati aktif di layar 3D.
 * Tombol Kamera & Amati saat normal sekarang terpusat di dalam HP Warga agar layar tidak sempit.
 */
export const CameraObserveControls: React.FC<CameraObserveControlsProps> = ({
  cameraMode,
  onCycleCameraMode,
  onSelectCameraMode,
  observeTarget,
  onStopObserving,
  isCompactHud = false,
}) => {
  const { showTouchControls } = useViewportMode();
  const compact = isCompactHud || showTouchControls;

  if (!observeTarget) return null;

  if (compact) {
    return (
      <div className="fixed top-[56px] left-2 right-2 z-30 flex items-center justify-between gap-2 rounded-xl border border-[#F2B84B]/60 bg-[#161E38]/92 px-2.5 py-1.5 shadow-xl">
        <div className="min-w-0 flex items-center gap-2">
          <Eye className="h-4 w-4 shrink-0 text-[#F2B84B]" />
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-[#FFFDF8] truncate">
              Amati: {observeTarget.label}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onCycleCameraMode}
            className="h-8 rounded-lg border border-white/15 bg-white/10 px-2 text-[11px] font-semibold text-[#FFFDF8] flex items-center gap-1 cursor-pointer"
            title="Ganti sudut kamera"
          >
            <Camera className="h-3.5 w-3.5 text-[#7ECBA1]" />
            <span>{CAMERA_MODE_LABELS[cameraMode]}</span>
          </button>
          <button
            type="button"
            onClick={onStopObserving}
            className="h-8 rounded-lg bg-[#EC7C70] px-2.5 text-[11px] font-extrabold text-white hover:bg-[#F28C80] cursor-pointer flex items-center gap-1"
          >
            <X className="h-3.5 w-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed top-14 left-1/2 -translate-x-1/2 z-30 w-[min(520px,calc(100vw-1rem))] rounded-2xl border border-[#F2B84B]/55 bg-[#161E38]/95 p-3 shadow-2xl space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2">
          <span className="h-8 w-8 rounded-xl bg-[#F2B84B]/20 border border-[#F2B84B]/40 flex items-center justify-center shrink-0">
            <Eye className="h-4 w-4 text-[#F2B84B]" />
          </span>
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#F2B84B]">
              Mode Amati NPC
            </div>
            <div className="text-xs font-extrabold text-[#FFFDF8] truncate">
              {observeTarget.label} ·{' '}
              <span className="font-normal text-slate-300">{observeTarget.sublabel}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onStopObserving}
          className="shrink-0 rounded-xl bg-[#EC7C70] px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#F28C80] cursor-pointer flex items-center gap-1 shadow"
        >
          <X className="h-3.5 w-3.5" />
          Keluar Amati (Esc)
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {CAMERA_MODE_ORDER.map((mode) => {
          const active = cameraMode === mode;
          return (
            <button
              key={mode}
              type="button"
              onClick={() => onSelectCameraMode(mode)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#7ECBA1] text-[#0D1326]'
                  : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              {CAMERA_MODE_LABELS[mode]}
            </button>
          );
        })}
      </div>
    </div>
  );
};
