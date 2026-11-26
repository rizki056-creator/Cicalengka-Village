import React, { useMemo, useState } from 'react';
import {
  Compass,
  Home,
  LocateFixed,
  MapPin,
  Maximize2,
  Navigation,
  Search,
} from 'lucide-react';
import type { CharacterDoc, PropertyDoc, VehicleDoc, ZoneId } from '../../types/game';
import type { ActiveNavigationState } from '../../world3d/interactions/useLocationGate';
import { CityMapCanvas, type MapRemotePlayerPin } from '../map/CityMapCanvas';
import {
  getZoneInteractiveLandmarks,
  MAP_CATEGORY_META,
  ZONE_META_MAP,
  type MapPoiCategory,
} from '../map/mapData';

export interface PhoneMapPointTarget {
  id: string;
  label: string;
  subtitle?: string;
  x: number;
  z: number;
  zone?: ZoneId;
}

interface MapAppProps {
  currentZone: ZoneId;
  playerPos: { x: number; z: number };
  playerYaw?: number;
  activeNav?: ActiveNavigationState | null;
  vehicles?: VehicleDoc[];
  remotePlayers?: MapRemotePlayerPin[];
  activeOjek?: CharacterDoc['activeOjekRide'] | null;
  homeProperty?: PropertyDoc | null;
  readOnly?: boolean;
  onGuideToPoint: (target: PhoneMapPointTarget) => void;
  onOpenFullMap?: () => void;
  onClosePhone: () => void;
  onNotify: (msg: string) => void;
}

export const MapApp: React.FC<MapAppProps> = ({
  currentZone,
  playerPos,
  playerYaw = 0,
  activeNav = null,
  vehicles = [],
  remotePlayers = [],
  activeOjek = null,
  homeProperty = null,
  onGuideToPoint,
  onOpenFullMap,
  onClosePhone,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<MapPoiCategory>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [followPreview, setFollowPreview] = useState(true);

  const locations = useMemo(() => {
    const items = getZoneInteractiveLandmarks(currentZone, homeProperty).map((lm) => ({
      ...lm,
      distance: Math.round(Math.hypot(lm.x - playerPos.x, lm.z - playerPos.z)),
    }));
    return items.sort((a, b) => a.distance - b.distance);
  }, [currentZone, homeProperty, playerPos.x, playerPos.z]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return locations.filter((loc) => {
      if (category !== 'all' && loc.category !== category) return false;
      if (
        q &&
        !loc.label.toLowerCase().includes(q) &&
        !loc.id.toLowerCase().includes(q) &&
        !(loc.subtitle || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [locations, category, search]);

  const selectedLoc = useMemo(
    () => (selectedId ? locations.find((l) => l.id === selectedId) ?? null : null),
    [locations, selectedId]
  );

  const homeLoc = useMemo(
    () => locations.find((l) => l.id === 'rumah_saya') ?? null,
    [locations]
  );

  const handleNavigate = (loc: (typeof locations)[number]) => {
    onGuideToPoint({
      id: `gps_${loc.id}`,
      label: loc.label,
      subtitle: `Navigasi Peta HP · ${ZONE_META_MAP[loc.zone]?.label || loc.zone}`,
      x: loc.x,
      z: loc.z,
      zone: loc.zone,
    });
    onNotify(`GPS HP diarahkan ke ${loc.label}.`);
    onClosePhone();
  };

  const zoneMeta = ZONE_META_MAP[currentZone];

  return (
    <div className="flex h-full flex-col bg-[#10182C] text-[#FFFDF8]">
      {/* Posisi Saat Ini + Tombol Peta Besar */}
      <div className="border-b border-white/10 bg-[#17213D] px-3 py-2 space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="h-8 w-8 rounded-xl bg-[#38BDF8]/15 border border-[#38BDF8]/40 flex items-center justify-center shrink-0">
              <Compass className="h-4 w-4 text-[#38BDF8]" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-[#FFFDF8] truncate">
                {zoneMeta?.label || currentZone}
              </div>
              <div className="text-[10px] font-mono tabular-nums text-slate-400">
                X {playerPos.x.toFixed(1)} · Z {playerPos.z.toFixed(1)}
              </div>
            </div>
          </div>
          {onOpenFullMap && (
            <button
              type="button"
              onClick={() => {
                onClosePhone();
                onOpenFullMap();
              }}
              className="min-h-[36px] rounded-xl border border-[#38BDF8]/50 bg-[#38BDF8]/15 px-2.5 text-[10.5px] font-bold text-[#BAE6FD] hover:bg-[#38BDF8]/25 flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Maximize2 className="h-3 w-3 shrink-0" />
              <span>Peta Besar</span>
            </button>
          )}
        </div>

        {/* Pratinjau Peta Visual Interaktif */}
        <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-[#0B1220]">
          <CityMapCanvas
            viewedZone={currentZone}
            playerZone={currentZone}
            playerPos={playerPos}
            playerYaw={playerYaw}
            activeNav={activeNav}
            vehicles={vehicles}
            remotePlayers={remotePlayers}
            activeOjek={activeOjek}
            homeProperty={homeProperty}
            mode="preview"
            zoom={followPreview ? 1.5 : 1}
            followPlayer={followPreview}
            panCenter={followPreview ? undefined : { x: 0, z: 0 }}
            activeCategory={category}
            searchQuery={search}
            selectedLandmarkId={selectedId}
            showLabels={false}
            className="h-[152px] w-full block"
            onSelectLandmark={(lm) => setSelectedId(lm.id)}
          />
          <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
            {homeLoc && (
              <button
                type="button"
                onClick={() => setSelectedId(homeLoc.id)}
                className="rounded-lg border border-emerald-400/45 bg-[#090D16]/85 px-2 py-1 text-[9.5px] font-bold text-emerald-200 hover:bg-[#15253F] flex items-center gap-1 cursor-pointer"
              >
                <Home className="h-3 w-3" />
                <span>Rumah</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setFollowPreview((v) => !v)}
              className={`rounded-lg border px-2 py-1 text-[9.5px] font-bold flex items-center gap-1 cursor-pointer ${
                followPreview
                  ? 'border-[#38BDF8]/50 bg-[#090D16]/85 text-[#7DD3FC]'
                  : 'border-white/20 bg-[#090D16]/85 text-slate-200'
              }`}
              title={followPreview ? 'Tampilkan seluruh kota' : 'Fokus posisi Anda'}
            >
              <LocateFixed className="h-3 w-3" />
              <span>{followPreview ? 'Fokus' : 'Kota'}</span>
            </button>
          </div>
          {selectedLoc && (
            <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-[#121D36]/95 px-2.5 py-1.5">
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-white truncate">{selectedLoc.label}</div>
                <div className="text-[9.5px] font-mono tabular-nums text-[#7BC4EB]">
                  {selectedLoc.distance}m dari posisi Anda
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleNavigate(selectedLoc)}
                className="min-h-[34px] rounded-lg bg-[#38BDF8] px-2.5 text-[10px] font-extrabold text-[#0B1220] hover:bg-[#56CCFC] flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Navigation className="h-3 w-3" />
                <span>GPS</span>
              </button>
            </div>
          )}
        </div>

        <div className="relative">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari lokasi (Stasiun, Bank, SPBU...)"
            className="w-full min-h-[38px] rounded-xl border border-white/15 bg-[#0E1528] pl-8 pr-3 text-xs text-[#FFFDF8] placeholder:text-slate-500 focus:border-[#38BDF8] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          {MAP_CATEGORY_META.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`min-h-[30px] rounded-lg px-2 text-[10px] font-bold whitespace-nowrap shrink-0 cursor-pointer ${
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

      {/* Daftar Titik Lokasi */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-1.5">
        {filtered.length === 0 ? (
          <div className="py-8 text-center text-[11px] text-slate-400">
            Lokasi tidak ditemukan untuk kata kunci tersebut.
          </div>
        ) : (
          filtered.map((loc) => (
            <div
              key={loc.id}
              onClick={() => setSelectedId(loc.id)}
              className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2 cursor-pointer transition-colors ${
                selectedId === loc.id
                  ? 'border-[#38BDF8]/65 bg-[#1B2C52]'
                  : 'border-white/10 bg-[#17213B] hover:bg-[#1C2847]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <MapPin className="h-4 w-4 shrink-0" style={{ color: loc.color }} />
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{loc.label}</div>
                  <div className="text-[10px] font-mono tabular-nums text-slate-400 truncate">
                    {loc.distance} m · {loc.subtitle}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleNavigate(loc);
                }}
                className="min-h-[36px] rounded-xl bg-[#38BDF8] px-2.5 text-[11px] font-bold text-[#0B1220] hover:bg-[#56CCFC] flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Navigation className="h-3.5 w-3.5" />
                GPS
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default MapApp;
