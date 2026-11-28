import React from 'react';
import { Building2, Compass, Home, Hospital, Store, TrainFront } from 'lucide-react';
import type { ZoneId } from '../types/game';

export type SceneLoadingKind =
  | 'building_enter'
  | 'property_enter'
  | 'business_enter'
  | 'exit_to_town'
  | 'zone_cross'
  | 'train_arrive'
  | 'hospital_rescue'
  | 'generic';

export interface SceneLoadingState {
  active: boolean;
  kind: SceneLoadingKind;
  title: string;
  subtitle: string;
  progress: number;
}

export interface SceneLoadingMeta {
  kind: SceneLoadingKind;
  title: string;
  subtitle: string;
}

export function getZoneDisplayName(zone?: ZoneId | string | null): string {
  switch (zone) {
    case 'bandung':
      return 'Kota Bandung';
    case 'rancaekek':
      return 'Kota Rancaekek';
    case 'nagreg':
      return 'Kawasan Nagreg';
    case 'cicalengka':
    default:
      return 'Kota Cicalengka';
  }
}

export function clampSceneLoadingProgress(progress: number): number {
  if (!Number.isFinite(progress)) return 0;
  return Math.max(0, Math.min(100, Math.round(progress)));
}

export function formatSceneLoadingMeta(
  kind: SceneLoadingKind,
  targetName?: string | null,
  zone?: ZoneId | string | null
): SceneLoadingMeta {
  const cleanName = targetName?.trim() || '';
  const zoneLabel = getZoneDisplayName(zone);

  switch (kind) {
    case 'building_enter':
      return {
        kind,
        title: cleanName ? `Memasuki ${cleanName}` : 'Memasuki Bangunan',
        subtitle: 'Menyiapkan ruangan, pintu keluar & titik interaksi...',
      };
    case 'property_enter':
      return {
        kind,
        title: cleanName ? `Masuk ke ${cleanName}` : 'Memasuki Hunian',
        subtitle: 'Menyiapkan interior ruangan & tata letak perabotan...',
      };
    case 'business_enter':
      return {
        kind,
        title: cleanName ? `Memasuki ${cleanName}` : 'Memasuki Tempat Usaha',
        subtitle: 'Menyiapkan meja kasir, etalase & ruang usaha...',
      };
    case 'exit_to_town':
      return {
        kind,
        title: `Kembali ke ${zoneLabel}`,
        subtitle: 'Menyiapkan jalan raya, warga sekitar & area luar...',
      };
    case 'zone_cross':
      return {
        kind,
        title: `Menuju ${cleanName || zoneLabel}`,
        subtitle: 'Memuat kawasan, jalur jalan & bangunan kota...',
      };
    case 'train_arrive':
      return {
        kind,
        title: `Tiba di ${cleanName || zoneLabel}`,
        subtitle: 'Menyiapkan peron stasiun & lingkungan sekitar...',
      };
    case 'hospital_rescue':
      return {
        kind,
        title: cleanName || 'Evakuasi Medis Darurat',
        subtitle: 'Menyiapkan ruang penanganan Puskesmas Cicalengka...',
      };
    case 'generic':
    default:
      return {
        kind: 'generic',
        title: cleanName || 'Memuat Ruangan',
        subtitle: 'Menyiapkan adegan 3D & fisika lingkungan...',
      };
  }
}

const SceneLoadingIcon: React.FC<{ kind: SceneLoadingKind }> = ({ kind }) => {
  const cls = 'h-5 w-5 text-emerald-300';
  switch (kind) {
    case 'building_enter':
      return <Building2 className={cls} aria-hidden="true" />;
    case 'property_enter':
      return <Home className={cls} aria-hidden="true" />;
    case 'business_enter':
      return <Store className={cls} aria-hidden="true" />;
    case 'train_arrive':
      return <TrainFront className="h-5 w-5 text-amber-300" aria-hidden="true" />;
    case 'hospital_rescue':
      return <Hospital className="h-5 w-5 text-rose-300" aria-hidden="true" />;
    case 'zone_cross':
    case 'exit_to_town':
    default:
      return <Compass className={cls} aria-hidden="true" />;
  }
};

export const SceneLoadingOverlay: React.FC<{ state: SceneLoadingState }> = ({ state }) => {
  if (!state.active) return null;

  const pct = clampSceneLoadingProgress(state.progress);
  const isTravel = state.kind === 'train_arrive' || state.kind === 'zone_cross';
  const isMedical = state.kind === 'hospital_rescue';
  const accentBarClass = isMedical
    ? 'bg-rose-400'
    : isTravel
      ? 'bg-amber-400'
      : 'bg-emerald-400';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={state.title}
      className="fixed inset-0 z-[115] flex items-center justify-center bg-[#081018]/96 p-5 pointer-events-auto select-none"
    >
      <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-white/14 bg-[#0D1620] shadow-[0_24px_70px_rgba(2,6,18,0.85)]">
        <div className={`h-1 w-full ${accentBarClass}`} />
        <div className="p-6">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-[#13202E]">
              <SceneLoadingIcon kind={state.kind} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-300">
                Memuat Area
              </div>
              <h2 className="mt-0.5 font-display text-lg font-bold leading-snug text-white">
                {state.title}
              </h2>
            </div>
          </div>

          <p className="mt-3 text-xs leading-relaxed text-slate-300">
            {state.subtitle}
          </p>

          <div className="mt-5">
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
              <div
                style={{ transform: `scaleX(${pct / 100})` }}
                className={`h-full w-full origin-left transition-transform duration-200 ease-out ${accentBarClass}`}
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
              <span>Menyelaraskan ruang &amp; kolisi...</span>
              <span className="font-mono font-semibold tabular-nums text-slate-200">{pct}%</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
