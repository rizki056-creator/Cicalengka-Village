import React, { useEffect, useMemo, useState } from 'react';
import {
  Bike,
  Car,
  Compass,
  Crosshair,
  Footprints,
  Home,
  LocateFixed,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Route,
  Search,
  Tag,
  TrainFront,
  Users,
  X,
} from 'lucide-react';
import type { CharacterDoc, PropertyDoc, VehicleDoc, ZoneId } from '../../types/game';
import {
  NAVIGATION_FEATURE_FLAGS,
  NAVIGATION_TUNING,
} from '../../world3d/interactions/navigationConfig';
import type { WorldPoint2D } from '../../world3d/interactions/registry';
import type { ActiveNavigationState } from '../../world3d/interactions/useLocationGate';
import {
  CityMapCanvas,
  type CustomMapPin,
  type MapRemotePlayerPin,
} from './CityMapCanvas';
import {
  CORRIDOR_ZONES,
  getZoneInteractiveLandmarks,
  MAP_CATEGORY_META,
  ZONE_META_MAP,
  type MapLandmarkItem,
  type MapPoiCategory,
} from './mapData';

export interface WorldMapGuideTarget {
  id: string;
  label: string;
  subtitle?: string;
  x: number;
  z: number;
  zone: ZoneId;
  autoWalk?: boolean;
}

interface WorldMapModalProps {
  open: boolean;
  currentZone: ZoneId;
  playerPos: WorldPoint2D;
  playerYaw?: number;
  activeNav: ActiveNavigationState | null;
  vehicles?: VehicleDoc[];
  remotePlayers?: MapRemotePlayerPin[];
  activeOjek?: CharacterDoc['activeOjekRide'] | null;
  homeProperty?: PropertyDoc | null;
  drivingMode?: boolean;
  onGuideToPoint: (target: WorldMapGuideTarget) => void;
  onCancelNav?: () => void;
  onClose: () => void;
}

type SelectedTargetState =
  | { kind: 'landmark'; item: MapLandmarkItem }
  | { kind: 'vehicle'; vehicle: VehicleDoc }
  | { kind: 'player'; player: MapRemotePlayerPin }
  | { kind: 'custom'; pin: CustomMapPin; zone: ZoneId }
  | null;

function formatEta(meters: number, driving: boolean): string {
  const speed = driving ? 13.5 : NAVIGATION_TUNING.WALK_SPEED_MPS;
  const sec = Math.max(1, Math.round(meters / speed));
  if (sec < 60) return `~${sec} dtk`;
  const min = Math.floor(sec / 60);
  const rem = sec % 60;
  return rem > 0 ? `~${min}m ${rem}d` : `~${min} mnt`;
}

function getScaleBarMeters(zoom: number): { meters: number; barPx: number } {
  const spanMeters = 240 / Math.max(1, zoom);
  const candidates = [10, 20, 25, 40, 50, 75, 100];
  let chosen = 50;
  for (const c of candidates) {
    if (c <= spanMeters * 0.28) {
      chosen = c;
    }
  }
  const barPx = Math.max(36, Math.min(92, Math.round((chosen / spanMeters) * 420)));
  return { meters: chosen, barPx };
}

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  open,
  currentZone,
  playerPos,
  playerYaw = 0,
  activeNav,
  vehicles = [],
  remotePlayers = [],
  activeOjek = null,
  homeProperty = null,
  drivingMode = false,
  onGuideToPoint,
  onCancelNav,
  onClose,
}) => {
  const [viewedZone, setViewedZone] = useState<ZoneId>(currentZone);
  const [zoom, setZoom] = useState(1.3);
  const [panCenter, setPanCenter] = useState<{ x: number; z: number }>({ x: 0, z: 0 });
  const [category, setCategory] = useState<MapPoiCategory>('all');
  const [search, setSearch] = useState('');
  const [showLabels, setShowLabels] = useState(true);
  const [showVehicles, setShowVehicles] = useState(true);
  const [showPlayers, setShowPlayers] = useState(true);
  const [hoverPoint, setHoverPoint] = useState<WorldPoint2D | null>(null);
  const [selected, setSelected] = useState<SelectedTargetState>(null);

  useEffect(() => {
    if (!open) return;
    setViewedZone(currentZone);
    setPanCenter({ x: playerPos.x, z: playerPos.z });
    setZoom(1.3);
    setHoverPoint(null);
    setSelected(null);
  }, [open, currentZone]); // center smoothly when modal opens or active zone switches

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const landmarks = useMemo(
    () => getZoneInteractiveLandmarks(viewedZone, homeProperty),
    [viewedZone, homeProperty]
  );

  const zoneVehicles = useMemo(
    () =>
      vehicles.filter(
        (v) => v.parkedPos && ((v.parkedPos.zone || 'cicalengka') as ZoneId) === viewedZone
      ),
    [vehicles, viewedZone]
  );

  const zoneRemotePlayers = useMemo(
    () =>
      remotePlayers.filter(
        (p) => ((p.zone || currentZone) as ZoneId) === viewedZone
      ),
    [remotePlayers, viewedZone, currentZone]
  );

  const filteredLandmarks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = landmarks.filter((lm) => {
      if (category !== 'all' && lm.category !== category) return false;
      if (
        q &&
        !lm.label.toLowerCase().includes(q) &&
        !lm.id.toLowerCase().includes(q) &&
        !(lm.subtitle || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
    if (viewedZone === currentZone) {
      return [...list].sort(
        (a, b) =>
          Math.hypot(a.x - playerPos.x, a.z - playerPos.z) -
          Math.hypot(b.x - playerPos.x, b.z - playerPos.z)
      );
    }
    return [...list].sort((a, b) => a.priority - b.priority || a.label.localeCompare(b.label));
  }, [landmarks, category, search, viewedZone, currentZone, playerPos.x, playerPos.z]);

  if (!open) return null;

  const zoneMeta = ZONE_META_MAP[viewedZone];
  const scaleInfo = getScaleBarMeters(zoom);
  const homeLandmark = landmarks.find((lm) => lm.id === 'rumah_saya') ?? null;

  const handleSelectZone = (z: ZoneId) => {
    setViewedZone(z);
    setSelected(null);
    setHoverPoint(null);
    if (z === currentZone) {
      setPanCenter({ x: playerPos.x, z: playerPos.z });
      setZoom(1.3);
    } else {
      setPanCenter({ x: 0, z: 0 });
      setZoom(1.15);
    }
  };

  const handleFocusPlayer = () => {
    setViewedZone(currentZone);
    setPanCenter({ x: playerPos.x, z: playerPos.z });
    setZoom(2.15);
  };

  const handleResetOverview = () => {
    setPanCenter({ x: 0, z: 0 });
    setZoom(1.0);
  };

  const handleZoomStep = (delta: number) => {
    setZoom((prev) => Math.max(1, Math.min(4.2, Number((prev + delta).toFixed(2)))));
  };

  const inspectedTarget = (() => {
    if (!selected) return null;
    if (selected.kind === 'landmark') {
      const lm = selected.item;
      const dist =
        lm.zone === currentZone
          ? Math.round(Math.hypot(lm.x - playerPos.x, lm.z - playerPos.z))
          : null;
      return {
        id: `gps_${lm.id}`,
        title: lm.label,
        subtitle: lm.subtitle || ZONE_META_MAP[lm.zone].label,
        zone: lm.zone,
        x: lm.x,
        z: lm.z,
        dist,
        color: lm.color,
        isCrossZone: lm.zone !== currentZone,
      };
    }
    if (selected.kind === 'vehicle') {
      const v = selected.vehicle;
      const vz = (v.parkedPos?.zone || 'cicalengka') as ZoneId;
      const dist =
        vz === currentZone
          ? Math.round(Math.hypot(v.parkedPos.x - playerPos.x, v.parkedPos.z - playerPos.z))
          : null;
      return {
        id: `veh_${v.id}`,
        title: `${v.name} (${v.plateNumber})`,
        subtitle: `Kendaraan Terparkir · ${ZONE_META_MAP[vz].shortLabel}`,
        zone: vz,
        x: v.parkedPos.x,
        z: v.parkedPos.z,
        dist,
        color: '#F59E0B',
        isCrossZone: vz !== currentZone,
      };
    }
    if (selected.kind === 'player') {
      const p = selected.player;
      const pz = (p.zone || currentZone) as ZoneId;
      const dist =
        pz === currentZone
          ? Math.round(Math.hypot(p.x - playerPos.x, p.z - playerPos.z))
          : null;
      return {
        id: `player_${p.uid}`,
        title: p.name,
        subtitle: `Warga Online · ${ZONE_META_MAP[pz]?.shortLabel || pz}`,
        zone: pz,
        x: p.x,
        z: p.z,
        dist,
        color: '#22D3EE',
        isCrossZone: pz !== currentZone,
      };
    }
    const { pin, zone } = selected;
    const dist =
      zone === currentZone
        ? Math.round(Math.hypot(pin.x - playerPos.x, pin.z - playerPos.z))
        : null;
    return {
      id: `custom_${Math.round(pin.x)}_${Math.round(pin.z)}`,
      title: pin.label,
      subtitle: `Titik Pilihan di ${ZONE_META_MAP[zone].shortLabel}`,
      zone,
      x: pin.x,
      z: pin.z,
      dist,
      color: '#F472B6',
      isCrossZone: zone !== currentZone,
    };
  })();

  const triggerGuide = (autoWalk: boolean) => {
    if (!inspectedTarget) return;
    onGuideToPoint({
      id: inspectedTarget.id,
      label: inspectedTarget.title,
      subtitle: inspectedTarget.subtitle,
      x: inspectedTarget.x,
      z: inspectedTarget.z,
      zone: inspectedTarget.zone,
      autoWalk,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-45 flex items-center justify-center bg-[#060A14]/82 backdrop-blur-md p-2 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Peta Interaktif Kota Priangan"
    >
      <div className="flex h-full max-h-[93dvh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-[#F5EFE0]/20 bg-[#0C1324] text-[#FFFDF8] shadow-[0_24px_80px_rgba(0,0,0,0.75)]">
        {/* Header Bar & Koridor 4 Kota */}
        <header className="shrink-0 border-b border-white/10 bg-[#121B33] px-3 py-2.5 sm:px-5 sm:py-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/15">
                <Compass className="h-5 w-5 text-[#38BDF8]" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-[#FFFDF8] truncate">
                  Atlas Koridor Priangan
                </h2>
                <p className="text-[11px] text-slate-300 truncate tabular-nums">
                  {zoneMeta.label} · {zoneMeta.elevation} · Posisi Anda{' '}
                  <span className="font-mono text-[#7BC4EB]">
                    X {playerPos.x.toFixed(0)} Z {playerPos.z.toFixed(0)}
                  </span>
                </p>
              </div>
            </div>

            {/* Koridor Rel & Jalan Raya Antar-Kota */}
            <nav
              aria-label="Pilih Wilayah Kota"
              className="flex items-center gap-1 overflow-x-auto py-0.5 max-w-full"
            >
              {CORRIDOR_ZONES.map((z, idx) => {
                const isViewed = z.id === viewedZone;
                const isPlayerHere = z.id === currentZone;
                return (
                  <React.Fragment key={z.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectZone(z.id)}
                      className={`min-h-[40px] flex items-center gap-1.5 rounded-xl border px-3 text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        isViewed
                          ? 'border-[#38BDF8]/75 bg-[#1E3A5F] text-white shadow-md'
                          : 'border-white/10 bg-[#0F172A]/85 text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {isPlayerHere && (
                        <Navigation
                          className="h-3 w-3 text-[#38BDF8] shrink-0"
                          aria-label="Lokasi Anda saat ini"
                        />
                      )}
                      <span>{z.shortLabel}</span>
                    </button>
                    {idx < CORRIDOR_ZONES.length - 1 && (
                      <TrainFront className="h-3.5 w-3.5 text-slate-500 shrink-0 hidden md:block" />
                    )}
                  </React.Fragment>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15 hover:text-white cursor-pointer shrink-0"
              aria-label="Tutup Peta Besar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Body Utama: Peta Kanvas + Sidebar */}
        <div className="flex flex-1 min-h-0 flex-col lg:flex-row">
          {/* Kanvas Peta Interaktif */}
          <div className="relative flex-1 min-h-[290px] bg-[#080E1B] overflow-hidden flex items-center justify-center">
            <CityMapCanvas
              viewedZone={viewedZone}
              playerZone={currentZone}
              playerPos={playerPos}
              playerYaw={playerYaw}
              activeNav={activeNav}
              vehicles={vehicles}
              remotePlayers={remotePlayers}
              activeOjek={activeOjek}
              homeProperty={homeProperty}
              mode="atlas"
              zoom={zoom}
              panCenter={panCenter}
              activeCategory={category}
              searchQuery={search}
              selectedLandmarkId={selected?.kind === 'landmark' ? selected.item.id : null}
              customPin={selected?.kind === 'custom' && selected.zone === viewedZone ? selected.pin : null}
              showLabels={showLabels}
              showVehicles={showVehicles}
              showPlayers={showPlayers}
              className="h-full w-full cursor-grab active:cursor-grabbing"
              onPanChange={setPanCenter}
              onWheelZoom={(deltaY) => handleZoomStep(deltaY < 0 ? 0.25 : -0.25)}
              onHoverWorldPoint={setHoverPoint}
              onDoubleClickPoint={(pt) => {
                setPanCenter(pt);
                handleZoomStep(0.55);
              }}
              onSelectLandmark={(lm) => {
                setSelected({ kind: 'landmark', item: lm });
                setPanCenter({ x: lm.x, z: lm.z });
              }}
              onSelectVehicle={(v) => {
                setSelected({ kind: 'vehicle', vehicle: v });
                setPanCenter({ x: v.parkedPos.x, z: v.parkedPos.z });
              }}
              onSelectPlayer={(p) => {
                setSelected({ kind: 'player', player: p });
                setPanCenter({ x: p.x, z: p.z });
              }}
              onSelectWorldPoint={(pt) => {
                setSelected({
                  kind: 'custom',
                  zone: viewedZone,
                  pin: {
                    x: Number(pt.x.toFixed(1)),
                    z: Number(pt.z.toFixed(1)),
                    label: `Titik (${pt.x.toFixed(0)}, ${pt.z.toFixed(0)})`,
                  },
                });
              }}
            />

            {/* Kompas Utara & Info Wilayah (Kiri Atas) */}
            <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2">
              <div className="flex h-10 w-10 flex-col items-center justify-center rounded-xl border border-white/15 bg-[#0F172A]/90 backdrop-blur-md shadow-lg">
                <span className="text-[10px] font-black text-red-400 leading-none">U</span>
                <span className="text-[8px] font-bold text-slate-400 leading-none mt-0.5">N</span>
              </div>
              <div className="hidden sm:block rounded-xl border border-white/10 bg-[#0F172A]/86 backdrop-blur-md px-3 py-1.5 shadow-lg">
                <div className="text-[11px] font-bold text-white flex items-center gap-1.5">
                  <span>{zoneMeta.label}</span>
                  {viewedZone !== currentZone && (
                    <span className="text-[10px] font-semibold text-amber-300">
                      · Pratinjau Wilayah
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-slate-300">{zoneMeta.tagline}</div>
              </div>
            </div>

            {/* Kontrol Zoom, Fokus & Lapisan (Kanan Atas) */}
            <div className="absolute top-3 right-3 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => handleZoomStep(0.35)}
                className="h-10 w-10 flex items-center justify-center rounded-xl border border-white/15 bg-[#0F172A]/92 text-white hover:bg-[#1E293B] shadow-lg cursor-pointer"
                aria-label="Perbesar peta"
                title="Perbesar peta"
              >
                <Plus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => handleZoomStep(-0.35)}
                className="h-10 w-10 flex items-center justify-center rounded-xl border border-white/15 bg-[#0F172A]/92 text-white hover:bg-[#1E293B] shadow-lg cursor-pointer"
                aria-label="Perkecil peta"
                title="Perkecil peta"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleFocusPlayer}
                className="h-10 w-10 flex items-center justify-center rounded-xl border border-[#38BDF8]/50 bg-[#0F172A]/92 text-[#38BDF8] hover:bg-[#1E3A5F] shadow-lg cursor-pointer"
                aria-label="Pusatkan ke lokasi saya"
                title="Pusatkan ke lokasi saya"
              >
                <LocateFixed className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleResetOverview}
                className="h-10 w-10 flex items-center justify-center rounded-xl border border-white/15 bg-[#0F172A]/92 text-slate-200 hover:bg-[#1E293B] shadow-lg cursor-pointer"
                aria-label="Tampilkan seluruh kota"
                title="Ikhtisar seluruh kota"
              >
                <Compass className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowLabels((v) => !v)}
                className={`h-10 w-10 flex items-center justify-center rounded-xl border shadow-lg cursor-pointer ${
                  showLabels
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/15 bg-[#0F172A]/92 text-slate-300 hover:bg-[#1E293B]'
                }`}
                aria-label={showLabels ? 'Sembunyikan label peta' : 'Tampilkan label peta'}
                title={showLabels ? 'Sembunyikan label' : 'Tampilkan label'}
              >
                <Tag className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowVehicles((v) => !v)}
                className={`h-10 w-10 flex items-center justify-center rounded-xl border shadow-lg cursor-pointer ${
                  showVehicles
                    ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                    : 'border-white/15 bg-[#0F172A]/92 text-slate-300 hover:bg-[#1E293B]'
                }`}
                aria-label={showVehicles ? 'Sembunyikan kendaraan' : 'Tampilkan kendaraan'}
                title={showVehicles ? 'Sembunyikan kendaraan' : 'Tampilkan kendaraan'}
              >
                <Car className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowPlayers((v) => !v)}
                className={`h-10 w-10 flex items-center justify-center rounded-xl border shadow-lg cursor-pointer ${
                  showPlayers
                    ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                    : 'border-white/15 bg-[#0F172A]/92 text-slate-300 hover:bg-[#1E293B]'
                }`}
                aria-label={showPlayers ? 'Sembunyikan warga online' : 'Tampilkan warga online'}
                title={showPlayers ? 'Sembunyikan warga online' : 'Tampilkan warga online'}
              >
                <Users className="h-4 w-4" />
              </button>
            </div>

            {/* Legenda & Skala Metrik Peta (Kiri Bawah) */}
            <div className="pointer-events-none absolute bottom-3 left-3 hidden sm:flex items-center gap-3 rounded-xl border border-white/10 bg-[#0F172A]/90 backdrop-blur-md px-3 py-1.5 text-[10px] text-slate-300 shadow-lg">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-red-500 ring-1 ring-white" />
                Anda
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
                Kendaraan
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-cyan-400" />
                Warga
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-green-500" />
                Gerbang
              </span>
              <span className="flex items-center gap-1.5 border-l border-white/15 pl-2.5 font-mono tabular-nums text-slate-200">
                <span
                  className="inline-block h-1.5 border-x border-b border-slate-200"
                  style={{ width: `${scaleInfo.barPx}px` }}
                />
                {scaleInfo.meters}m
              </span>
              <span className="font-mono tabular-nums text-slate-400">
                {zoom.toFixed(1)}x
              </span>
            </div>

            {/* Readout Kursor Langsung / Petunjuk Klik Titik (Kanan Bawah) */}
            <div className="pointer-events-none absolute bottom-3 right-3 rounded-xl border border-white/10 bg-[#0F172A]/88 backdrop-blur-md px-2.5 py-1 text-[10px] text-slate-300">
              {hoverPoint ? (
                <span className="font-mono tabular-nums text-[#7BC4EB]">
                  Kursor X {hoverPoint.x.toFixed(0)} · Z {hoverPoint.z.toFixed(0)} · Klik untuk GPS
                </span>
              ) : (
                <span>Seret geser · Gulir/2x klik perbesar · Klik lokasi untuk GPS</span>
              )}
            </div>
          </div>

          {/* Sidebar Direktori Lokasi & Kartu Inspeksi */}
          <aside className="flex w-full lg:w-[348px] shrink-0 flex-col border-t lg:border-t-0 lg:border-l border-white/10 bg-[#11192E] max-h-[42dvh] lg:max-h-none">
            {/* Pintasan Cepat Rumah & Kendaraan di Zona Ini */}
            {(homeLandmark || zoneVehicles.length > 0 || zoneRemotePlayers.length > 0) && (
              <div className="shrink-0 flex flex-wrap items-center gap-1.5 border-b border-white/10 bg-[#0E1528] px-3 py-2">
                {homeLandmark && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelected({ kind: 'landmark', item: homeLandmark });
                      setPanCenter({ x: homeLandmark.x, z: homeLandmark.z });
                      setZoom((z) => Math.max(z, 1.8));
                    }}
                    className="min-h-[34px] flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-2.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
                  >
                    <Home className="h-3.5 w-3.5 shrink-0" />
                    <span>Rumah Saya</span>
                  </button>
                )}
                {zoneVehicles.slice(0, 2).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setSelected({ kind: 'vehicle', vehicle: v });
                      setPanCenter({ x: v.parkedPos.x, z: v.parkedPos.z });
                      setZoom((z) => Math.max(z, 1.8));
                    }}
                    className="min-h-[34px] flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/12 px-2.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/22 cursor-pointer max-w-[170px]"
                  >
                    <Car className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{v.name}</span>
                  </button>
                ))}
                {zoneRemotePlayers.length > 0 && (
                  <span className="ml-auto text-[10.5px] font-semibold tabular-nums text-cyan-300">
                    {zoneRemotePlayers.length} warga online
                  </span>
                )}
              </div>
            )}

            {/* Kartu Inspeksi Target Terpilih */}
            {inspectedTarget && (
              <div className="shrink-0 border-b border-white/10 bg-[#172342] p-3 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div
                      className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15"
                      style={{ backgroundColor: `${inspectedTarget.color}25` }}
                    >
                      <MapPin className="h-4 w-4" style={{ color: inspectedTarget.color }} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xs sm:text-sm font-extrabold text-white truncate">
                        {inspectedTarget.title}
                      </h3>
                      <p className="text-[11px] text-slate-300 truncate">
                        {inspectedTarget.subtitle}
                      </p>
                      <p className="mt-0.5 text-[10.5px] font-mono tabular-nums text-[#7BC4EB]">
                        X {inspectedTarget.x.toFixed(0)} · Z {inspectedTarget.z.toFixed(0)}
                        {inspectedTarget.dist !== null ? (
                          <span className="text-emerald-300">
                            {' '}
                            · {inspectedTarget.dist}m ({formatEta(inspectedTarget.dist, drivingMode)})
                          </span>
                        ) : (
                          <span className="text-amber-300"> · Luar zona Anda</span>
                        )}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                    aria-label="Hapus pilihan lokasi"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => triggerGuide(false)}
                    className="min-h-[40px] flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-[#38BDF8] px-3 text-xs font-extrabold text-[#0B1220] hover:bg-[#56CCFC] whitespace-nowrap cursor-pointer"
                  >
                    <Navigation className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {inspectedTarget.isCrossZone ? 'Arahkan ke Stasiun' : 'Arahkan GPS'}
                    </span>
                  </button>
                  {NAVIGATION_FEATURE_FLAGS.AUTO_WALK_ENABLED &&
                    !inspectedTarget.isCrossZone &&
                    !drivingMode && (
                      <button
                        type="button"
                        onClick={() => triggerGuide(true)}
                        className="min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-3 text-xs font-bold text-emerald-200 hover:bg-emerald-500/30 whitespace-nowrap cursor-pointer"
                      >
                        <Footprints className="h-3.5 w-3.5 shrink-0" />
                        <span>Jalan Otomatis</span>
                      </button>
                    )}
                </div>
              </div>
            )}

            {/* Status Rute Aktif & CikOjek */}
            {activeOjek && (activeOjek.status === 'riding' || activeOjek.status === 'approaching') && (
              <div className="shrink-0 flex items-center gap-2 border-b border-white/10 bg-[#0D2620] px-3 py-2">
                <Bike className="h-4 w-4 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-emerald-200 truncate">
                    {activeOjek.status === 'approaching'
                      ? `CikOjek menjemput · tujuan ${activeOjek.destination.label}`
                      : `Perjalanan CikOjek menuju ${activeOjek.destination.label}`}
                  </div>
                  <div className="text-[10px] text-emerald-300/80">
                    Garis hijau di peta menunjukkan rute ojek
                  </div>
                </div>
              </div>
            )}

            {activeNav && (
              <div className="shrink-0 flex items-center justify-between gap-2 border-b border-white/10 bg-[#0F2438] px-3 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Route className="h-4 w-4 text-[#38BDF8] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-[#E0F2FE] truncate">
                      Rute Aktif: {activeNav.destination.label}
                    </div>
                    <div className="text-[10px] text-sky-300/80">
                      Ikuti garis & penunjuk arah biru
                    </div>
                  </div>
                </div>
                {onCancelNav && (
                  <button
                    type="button"
                    onClick={onCancelNav}
                    className="min-h-[34px] rounded-lg border border-red-400/40 bg-red-500/15 px-2.5 text-[10.5px] font-bold text-red-200 hover:bg-red-500/25 shrink-0 cursor-pointer"
                  >
                    Hentikan
                  </button>
                )}
              </div>
            )}

            {/* Pencarian & Filter Kategori */}
            <div className="shrink-0 border-b border-white/10 p-3 space-y-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={`Cari tempat di ${zoneMeta.shortLabel}...`}
                  className="w-full min-h-[40px] rounded-xl border border-white/15 bg-[#0B1222] pl-8 pr-8 text-xs text-white placeholder:text-slate-500 focus:border-[#38BDF8] focus:outline-none"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    aria-label="Bersihkan pencarian"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {MAP_CATEGORY_META.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`min-h-[34px] rounded-lg px-2.5 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      category === cat.id
                        ? 'bg-[#38BDF8] text-[#0B1220]'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Daftar Lokasi di Wilayah Terpilih */}
            <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-1.5">
              {filteredLandmarks.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Tidak ada lokasi yang cocok di {zoneMeta.shortLabel}.
                </div>
              ) : (
                filteredLandmarks.map((lm) => {
                  const isSel = selected?.kind === 'landmark' && selected.item.id === lm.id;
                  const dist =
                    lm.zone === currentZone
                      ? Math.round(Math.hypot(lm.x - playerPos.x, lm.z - playerPos.z))
                      : null;
                  return (
                    <button
                      key={lm.id}
                      type="button"
                      onClick={() => {
                        setSelected({ kind: 'landmark', item: lm });
                        setPanCenter({ x: lm.x, z: lm.z });
                        if (zoom < 1.55) setZoom(1.75);
                      }}
                      className={`w-full min-h-[48px] flex items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                        isSel
                          ? 'border-[#38BDF8]/75 bg-[#1B3154]'
                          : 'border-white/8 bg-[#15203B]/75 hover:bg-[#1B2A4E]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="h-3 w-3 rounded-full shrink-0 ring-2 ring-black/30"
                          style={{ backgroundColor: lm.color }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{lm.label}</div>
                          <div className="text-[10px] text-slate-400 truncate">{lm.subtitle}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {dist !== null && (
                          <span className="text-[10.5px] font-mono tabular-nums text-[#7BC4EB]">
                            {dist}m
                          </span>
                        )}
                        <Crosshair className="h-3.5 w-3.5 text-slate-400" />
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default WorldMapModal;
