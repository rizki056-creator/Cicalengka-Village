import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ArrowLeft,
  Box,
  Compass,
  Grid3X3,
  Layers,
  Moon,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  ASSET_MANIFEST,
  type AssetCategoryType,
  type AssetManifestEntry,
} from '../assets/assetManifest';
import type { ConstructionPhase, GraphicsQuality } from '../types/game';
import { getResolvedAssetSource } from '../world3d/assets/AssetModelLoader';
import { BuildingBank } from '../world3d/assets/BuildingBank';
import { BuildingClinic } from '../world3d/assets/BuildingClinic';
import { BuildingConstruction } from '../world3d/assets/BuildingConstruction';
import { BuildingKantorDesa } from '../world3d/assets/BuildingKantorDesa';
import { BuildingKontrakan } from '../world3d/assets/BuildingKontrakan';
import { BuildingKos } from '../world3d/assets/BuildingKos';
import { BuildingMasjid } from '../world3d/assets/BuildingMasjid';
import { BuildingMinimarket } from '../world3d/assets/BuildingMinimarket';
import { BuildingPabrik } from '../world3d/assets/BuildingPabrik';
import { BuildingPasar } from '../world3d/assets/BuildingPasar';
import { BuildingPolsek } from '../world3d/assets/BuildingPolsek';
import { BuildingRuko } from '../world3d/assets/BuildingRuko';
import { BuildingRumahKampung } from '../world3d/assets/BuildingRumahKampung';
import { BuildingRumahModern } from '../world3d/assets/BuildingRumahModern';
import { BuildingSekolah } from '../world3d/assets/BuildingSekolah';
import { BuildingStation } from '../world3d/assets/BuildingStation';
import { BuildingWarung } from '../world3d/assets/BuildingWarung';
import { CharacterLowPoly } from '../world3d/assets/CharacterLowPoly';
import { CharacterNpcVariants } from '../world3d/assets/CharacterNpcVariants';
import { InteriorKontrakan } from '../world3d/assets/InteriorKontrakan';
import { InteriorKos } from '../world3d/assets/InteriorKos';
import { InteriorWarung } from '../world3d/assets/InteriorWarung';
import { PasarMalam3D } from '../world3d/assets/PasarMalam3D';
import { PropEnvironment } from '../world3d/assets/PropEnvironment';
import { PropFurnitureItem } from '../world3d/assets/PropFurnitureSet';
import { PropJpoBridge } from '../world3d/assets/PropJpoBridge';
import { PropRailTrack } from '../world3d/assets/PropRailTrack';
import { VehicleAmbulance } from '../world3d/assets/VehicleAmbulance';
import { VehicleAngkot } from '../world3d/assets/VehicleAngkot';
import { VehicleBecak } from '../world3d/assets/VehicleBecak';
import { VehicleOjol } from '../world3d/assets/VehicleOjol';
import { VehicleTrain } from '../world3d/assets/VehicleTrain';
import { VehicleTruck } from '../world3d/assets/VehicleTruck';
import { WeatherEffects3D } from '../world3d/assets/WeatherEffects3D';
import { QUALITY_PRESETS } from '../world3d/performanceConfig';
import {
  ActionTileIcon,
  FoodIcon,
  StatusTileIcon,
  type ActionIconKind,
} from './GameIcons';

const TYPE_LABELS: Record<AssetCategoryType, string> = {
  dunia: 'Dunia',
  bangunan: 'Bangunan',
  karakter: 'Karakter',
  kendaraan: 'Kendaraan',
  prop: 'Prop',
  interior: 'Interior',
  atmosfer: 'Atmosfer',
  ikon: 'Ikon & HUD',
};

const FURNITURE_OPTIONS = [
  'kasur_lipat',
  'tempat_tidur_single',
  'tempat_tidur_queen',
  'meja_kayu',
  'kursi_santai',
  'tv_led',
  'kulkas_mini',
  'kompor_gas',
];

const NPC_SHOWCASE_ROLES = [
  { id: 'npc_bripka_asep', label: 'Polisi Patroli', role: 'polisi_patroli', gender: 'laki-laki' as const },
  { id: 'npc_mang_dadang', label: 'Pengojek / Kurir', role: 'ojek', gender: 'laki-laki' as const },
  { id: 'npc_teh_neng', label: 'Pedagang Warung', role: 'pedagang', gender: 'perempuan' as const },
  { id: 'npc_bu_nia', label: 'Guru SD', role: 'guru', gender: 'perempuan' as const },
  { id: 'npc_abah_eman', label: 'Petani Sawah', role: 'petani', gender: 'laki-laki' as const },
  { id: 'npc_rafi_siswa', label: 'Pelajar SD', role: 'pelajar', gender: 'laki-laki' as const },
];

const StudioEnvironment: React.FC<{ isNight: boolean }> = ({ isNight }) => {
  const { scene, gl } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const rt = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = rt.texture;
    scene.environmentIntensity = isNight ? 0.35 : 0.72;
    return () => {
      scene.environment = null;
      rt.dispose();
      roomEnv.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, isNight]);
  return null;
};

class ViewportErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full items-center justify-center p-6 text-center text-xs text-slate-300">
          Preview WebGL belum dapat dimuat di perangkat ini. Anda tetap dapat meninjau gambar referensi dan metadata aset.
        </div>
      );
    }
    return this.props.children;
  }
}

interface GallerySceneProps {
  entry: AssetManifestEntry;
  quality: GraphicsQuality;
  isNight: boolean;
  constructionPhase: ConstructionPhase;
  furnitureId: string;
  truckVariant: 'box' | 'pickup';
  npcPresetIndex: number;
}

const Asset3DShowcase: React.FC<GallerySceneProps> = ({
  entry,
  quality,
  isNight,
  constructionPhase,
  furnitureId,
  truckVariant,
  npcPresetIndex,
}) => {
  const playerPosDummyRef = useRef(new THREE.Vector3(0, 1, 10));

  switch (entry.id) {
    case 'world_kota_overview':
      return (
        <group scale={0.14}>
          <PropRailTrack length={72} doubleTrack crossingX={0} quality={quality} isNight={isNight} />
          <group position={[-18, 0, -14]}>
            <BuildingStation quality={quality} isNight={isNight} />
          </group>
          <group position={[18, 0, -12]}>
            <BuildingMasjid quality={quality} isNight={isNight} compact />
          </group>
          <group position={[0, 0, 14]}>
            <BuildingPasar quality={quality} isNight={isNight} />
          </group>
        </group>
      );
    case 'building_station':
      return <BuildingStation quality={quality} isNight={isNight} />;
    case 'prop_rail_track':
      return <PropRailTrack length={34} doubleTrack crossingX={0} quality={quality} isNight={isNight} />;
    case 'prop_jpo_bridge':
      return <PropJpoBridge quality={quality} isNight={isNight} spanLength={12} />;
    case 'prop_trees_environment':
      return (
        <group scale={0.42} position={[0, 0, -2]}>
          <PropEnvironment quality={quality} isNight={isNight} />
        </group>
      );
    case 'vehicle_train':
      return <VehicleTrain quality={quality} isNight={isNight} />;
    case 'atmosphere_day_night':
      return (
        <group>
          <BuildingStation quality={quality} isNight={isNight} scale={0.65} />
          <group position={[0, 11, -6]}>
            <mesh>
              <sphereGeometry args={[1.4, 20, 16]} />
              <meshStandardMaterial
                color={isNight ? '#E2E8F0' : '#FDE047'}
                emissive={isNight ? '#94A3B8' : '#F59E0B'}
                emissiveIntensity={isNight ? 0.65 : 1.15}
              />
            </mesh>
          </group>
        </group>
      );
    case 'building_pasar':
      return <BuildingPasar quality={quality} isNight={isNight} />;
    case 'building_warung':
      return <BuildingWarung quality={quality} isNight={isNight} />;
    case 'building_minimarket':
      return <BuildingMinimarket quality={quality} isNight={isNight} />;
    case 'building_kos':
      return <BuildingKos quality={quality} isNight={isNight} units={3} hasAc />;
    case 'building_kontrakan':
      return <BuildingKontrakan quality={quality} isNight={isNight} hasAc />;
    case 'building_rumah_kampung':
      return <BuildingRumahKampung quality={quality} isNight={isNight} withYardProps />;
    case 'building_ruko':
      return <BuildingRuko quality={quality} isNight={isNight} hasAc />;
    case 'building_clinic':
      return <BuildingClinic quality={quality} isNight={isNight} variant="puskesmas" />;
    case 'building_bank':
      return <BuildingBank quality={quality} isNight={isNight} />;
    case 'building_polsek':
      return <BuildingPolsek quality={quality} isNight={isNight} />;
    case 'building_kantor_desa':
      return <BuildingKantorDesa quality={quality} isNight={isNight} />;
    case 'building_pabrik':
      return <BuildingPabrik quality={quality} isNight={isNight} scale={0.75} />;
    case 'building_sekolah':
      return <BuildingSekolah quality={quality} isNight={isNight} scale={0.8} />;
    case 'building_masjid':
      return <BuildingMasjid quality={quality} isNight={isNight} scale={0.8} />;
    case 'building_rumah_modern':
      return <BuildingRumahModern quality={quality} isNight={isNight} hasAc hasCarport hasFence />;
    case 'building_construction':
      return (
        <BuildingConstruction
          phase={constructionPhase}
          width={7.5}
          depth={7.5}
          quality={quality}
          isNight={isNight}
        />
      );
    case 'char_player_male':
      return (
        <CharacterLowPoly
          gender="laki-laki"
          skinColor="#D2996C"
          hairColor="#1E1B18"
          shirtColor="#2563EB"
          pantsColor="#1E293B"
          hairStyle="neat_part"
          headwear="peci"
          outfitPreset="batik"
          anim="idle"
          scale={2.2}
        />
      );
    case 'char_player_female':
      return (
        <CharacterLowPoly
          gender="perempuan"
          skinColor="#DFB48E"
          hairColor="#1E1B18"
          shirtColor="#10B981"
          pantsColor="#334155"
          hairStyle="hijab_clean"
          hijabColor="#F472B6"
          outfitPreset="kasual"
          anim="idle"
          scale={2.2}
        />
      );
    case 'char_npc_lineup': {
      const preset = NPC_SHOWCASE_ROLES[npcPresetIndex % NPC_SHOWCASE_ROLES.length];
      return (
        <group>
          <group position={[-1.4, 0, 0]}>
            <CharacterNpcVariants
              npcId={preset.id}
              role={preset.role}
              gender={preset.gender}
              skinColor="#D2996C"
              hairColor="#1E1B18"
              shirtColor="#334155"
              pantsColor="#1E293B"
              anim="idle"
            />
          </group>
          <group position={[0, 0, 0]}>
            <CharacterNpcVariants
              npcId="npc_teh_neng"
              role="pedagang"
              gender="perempuan"
              skinColor="#DFB48E"
              hairColor="#1E1B18"
              shirtColor="#F97316"
              pantsColor="#475569"
              anim="idle"
            />
          </group>
          <group position={[1.4, 0, 0]}>
            <CharacterNpcVariants
              npcId="npc_mang_dadang"
              role="ojek"
              gender="laki-laki"
              skinColor="#C68642"
              hairColor="#1E1B18"
              shirtColor="#16A34A"
              pantsColor="#1E293B"
              anim="idle"
            />
          </group>
        </group>
      );
    }
    case 'vehicle_angkot':
      return <VehicleAngkot quality={quality} isNight={isNight} />;
    case 'vehicle_ojol':
      return <VehicleOjol quality={quality} isNight={isNight} />;
    case 'vehicle_becak':
      return <VehicleBecak quality={quality} />;
    case 'vehicle_truck_box':
      return <VehicleTruck variant={truckVariant} quality={quality} isNight={isNight} />;
    case 'vehicle_ambulance':
      return <VehicleAmbulance quality={quality} isNight={isNight} />;
    case 'prop_furniture_set':
      return (
        <group scale={1.7}>
          <PropFurnitureItem furnitureId={furnitureId} />
        </group>
      );
    case 'interior_kos':
      return (
        <InteriorKos
          roomW={5}
          roomD={5}
          wallHeight={2.8}
          bathPos={{ x: 1.5, z: -1.4 }}
          hasAc
          isNight={isNight}
          quality={quality}
          hideCeiling
        />
      );
    case 'interior_kontrakan':
      return (
        <InteriorKontrakan
          roomW={7}
          roomD={7}
          wallHeight={3.0}
          bathPos={{ x: 2.2, z: -2.0 }}
          exitPos={{ x: 0, z: 3.1 }}
          hasAc
          isNight={isNight}
          quality={quality}
          hideCeiling
        />
      );
    case 'interior_warung':
      return (
        <InteriorWarung
          roomW={7}
          roomD={7}
          wallHeight={3.0}
          theme={{ floor: '#F3DFC1', wall: '#F8F1E5', accent: '#2A9D8F' }}
          cashierSpot={{ x: -1.6, z: -1.8 }}
          craftSpot={{ x: 1.6, z: -1.8 }}
          quality={quality}
          hideCeiling
        />
      );
    case 'atmosphere_weather_rain_flood':
      return (
        <group>
          <BuildingWarung quality={quality} isNight={isNight} scale={0.7} />
          <WeatherEffects3D
            weather="hujan_deras"
            quality={quality}
            currentZone="cicalengka"
            playerPosRef={playerPosDummyRef}
          />
        </group>
      );
    case 'atmosphere_pasar_malam':
      return (
        <group scale={0.62}>
          <PasarMalam3D isNight hour={20} quality={quality} />
        </group>
      );
    default:
      return (
        <mesh position={[0, 1, 0]}>
          <boxGeometry args={[2, 2, 2]} />
          <meshStandardMaterial color="#38BDF8" roughness={0.5} />
        </mesh>
      );
  }
};

function getIdealCameraDistance(entry: AssetManifestEntry): [number, number, number] {
  const maxDim = Math.max(
    entry.footprint.width || 4,
    entry.footprint.depth || 4,
    entry.footprint.height || 3
  );
  if (entry.id === 'world_kota_overview' || entry.id === 'atmosphere_weather_rain_flood') {
    return [14, 10, 15];
  }
  if (entry.type === 'karakter' || entry.id === 'prop_furniture_set') {
    return [3.6, 2.4, 4.4];
  }
  if (entry.type === 'kendaraan' && entry.id !== 'vehicle_train') {
    return [4.2, 2.6, 4.8];
  }
  const d = Math.max(6, Math.min(28, maxDim * 1.15));
  return [d * 0.9, d * 0.65, d * 0.95];
}

export const AssetGalleryPage: React.FC = () => {
  const [selectedBatch, setSelectedBatch] = useState<number | 'all'>('all');
  const [selectedType, setSelectedType] = useState<AssetCategoryType | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string>(ASSET_MANIFEST.assets[1]?.id || 'building_station');
  const [quality, setQuality] = useState<GraphicsQuality>('high');
  const [isNight, setIsNight] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [useSecondaryRef, setUseSecondaryRef] = useState(false);
  const [constructionPhase, setConstructionPhase] = useState<ConstructionPhase>('finishing');
  const [furnitureId, setFurnitureId] = useState<string>('tempat_tidur_queen');
  const [truckVariant, setTruckVariant] = useState<'box' | 'pickup'>('box');
  const [npcPresetIndex, setNpcPresetIndex] = useState(0);
  const [imgFailed, setImgFailed] = useState(false);

  const filteredAssets = useMemo(() => {
    return ASSET_MANIFEST.assets.filter((a) => {
      if (selectedBatch !== 'all' && a.batch !== selectedBatch) return false;
      if (selectedType !== 'all' && a.type !== selectedType) return false;
      return true;
    });
  }, [selectedBatch, selectedType]);

  const activeEntry = useMemo(
    () =>
      filteredAssets.find((a) => a.id === selectedId) ||
      ASSET_MANIFEST.assets.find((a) => a.id === selectedId) ||
      filteredAssets[0] ||
      ASSET_MANIFEST.assets[0],
    [filteredAssets, selectedId]
  );

  useEffect(() => {
    setUseSecondaryRef(false);
    setImgFailed(false);
  }, [activeEntry?.id]);

  const cameraPos = useMemo(() => getIdealCameraDistance(activeEntry), [activeEntry]);
  const presetInfo = QUALITY_PRESETS[quality];
  const resolvedSource = getResolvedAssetSource(activeEntry.id);
  const activeRefImg =
    useSecondaryRef && activeEntry.secondaryReferenceFile
      ? activeEntry.secondaryReferenceFile
      : activeEntry.referenceFile;

  return (
    <div className="min-h-screen bg-[#0F172A] text-slate-100 flex flex-col">
      {/* Header Bar */}
      <header className="border-b border-slate-800 bg-[#161E38]/95 backdrop-blur-md px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <a
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Game
          </a>
          <div>
            <div className="flex items-center gap-2">
              <Box className="h-4 w-4 text-emerald-400" />
              <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-white">
                Galeri Inspeksi Aset 3D & Referensi — Cicalengka Life
              </h1>
            </div>
            <p className="text-[11px] text-slate-400">
              {ASSET_MANIFEST.assets.length} aset terdaftar · Skala 1 unit = {ASSET_MANIFEST.scaleUnitMeters}m · Hybrid Prosedural + GLB Override
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-700 bg-slate-900 p-0.5 text-[11px]">
            {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setQuality(q)}
                className={`rounded-lg px-2.5 py-1 font-semibold capitalize transition-colors ${
                  quality === q
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {q === 'low' ? 'Rendah' : q === 'medium' ? 'Sedang' : 'Tinggi'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setIsNight((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
              isNight
                ? 'border-indigo-400/50 bg-indigo-500/20 text-indigo-200'
                : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
            }`}
          >
            {isNight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            {isNight ? 'Malam' : 'Siang'}
          </button>

          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
              autoRotate
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                : 'border-slate-700 bg-slate-900 text-slate-300'
            }`}
          >
            <RotateCw className="h-3.5 w-3.5" />
            Putar
          </button>

          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
              showGrid
                ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                : 'border-slate-700 bg-slate-900 text-slate-300'
            }`}
          >
            <Grid3X3 className="h-3.5 w-3.5" />
            Grid 1m
          </button>
        </div>
      </header>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[290px_1fr] min-h-0">
        {/* Sidebar Filters & Asset Catalog */}
        <aside className="border-r border-slate-800 bg-[#111827] flex flex-col min-h-0 max-h-[45vh] lg:max-h-[calc(100vh-61px)]">
          <div className="p-3 border-b border-slate-800 space-y-2.5">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1">
                <Layers className="h-3 w-3" /> Filter Batch
              </div>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setSelectedBatch('all')}
                  className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                    selectedBatch === 'all'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  Semua ({ASSET_MANIFEST.assets.length})
                </button>
                {[1, 2, 3, 4, 5, 6].map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setSelectedBatch(b)}
                    className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                      selectedBatch === b
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    B{b}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1">
                <SlidersHorizontal className="h-3 w-3" /> Kategori
              </div>
              <select
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value as AssetCategoryType | 'all')}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="all">Semua Kategori</option>
                {(Object.keys(TYPE_LABELS) as AssetCategoryType[]).map((t) => (
                  <option key={t} value={t}>
                    {TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {filteredAssets.map((item) => {
              const isSelected = item.id === activeEntry.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left rounded-xl px-2.5 py-2 transition-colors border ${
                    isSelected
                      ? 'border-emerald-400/60 bg-emerald-500/15 text-white'
                      : 'border-transparent bg-slate-900/60 text-slate-300 hover:bg-slate-800/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold truncate">{item.name}</span>
                    <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                      B{item.batch}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between text-[10px] text-slate-400">
                    <span>{item.id}</span>
                    <span className="uppercase">{TYPE_LABELS[item.type]}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Main Inspection Stage: Side-by-Side 3D Viewport + Reference Image + Spec Card */}
        <main className="p-4 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {/* Left: Interactive 3D Viewport or UI Icon Set Showcase */}
            <section className="rounded-2xl border border-slate-800 bg-[#0B1220] overflow-hidden flex flex-col">
              <div className="px-3.5 py-2.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-[#161E38]/70">
                <div>
                  <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5" />
                    Preview 3D Interaktif ({resolvedSource.toUpperCase()})
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Seret untuk putar · Scroll untuk zoom · Klik kanan untuk geser
                  </div>
                </div>

                {/* Contextual Variant Controls */}
                {activeEntry.id === 'building_construction' && (
                  <div className="flex gap-1">
                    {(['pondasi', 'dinding', 'atap', 'finishing'] as ConstructionPhase[]).map((ph) => (
                      <button
                        key={ph}
                        type="button"
                        onClick={() => setConstructionPhase(ph)}
                        className={`rounded-md px-2 py-1 text-[10px] font-semibold capitalize ${
                          constructionPhase === ph
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {ph}
                      </button>
                    ))}
                  </div>
                )}

                {activeEntry.id === 'prop_furniture_set' && (
                  <select
                    value={furnitureId}
                    onChange={(e) => setFurnitureId(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-100"
                  >
                    {FURNITURE_OPTIONS.map((fid) => (
                      <option key={fid} value={fid}>
                        {fid}
                      </option>
                    ))}
                  </select>
                )}

                {activeEntry.id === 'vehicle_truck_box' && (
                  <div className="flex gap-1">
                    {(['box', 'pickup'] as const).map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setTruckVariant(v)}
                        className={`rounded-md px-2 py-1 text-[10px] font-semibold uppercase ${
                          truckVariant === v
                            ? 'bg-sky-400 text-slate-950'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                )}

                {activeEntry.id === 'char_npc_lineup' && (
                  <button
                    type="button"
                    onClick={() => setNpcPresetIndex((i) => i + 1)}
                    className="rounded-lg bg-slate-800 px-2.5 py-1 text-[10px] font-semibold text-emerald-300 hover:bg-slate-700"
                  >
                    Ganti Profesi ({NPC_SHOWCASE_ROLES[npcPresetIndex % NPC_SHOWCASE_ROLES.length].label})
                  </button>
                )}
              </div>

              <div className="relative h-[380px] sm:h-[430px] w-full">
                {activeEntry.type === 'ikon' ? (
                  <div className="h-full p-5 overflow-y-auto bg-gradient-to-br from-[#131C31] to-[#0B1220] flex flex-col justify-center gap-4">
                    <div className="text-xs font-semibold text-slate-300 text-center">
                      Pratinjau Komponen Ikon HUD Aktif (`GameIcons.tsx`)
                    </div>
                    <div className="grid grid-cols-4 sm:grid-cols-6 gap-3 max-w-md mx-auto">
                      {activeEntry.id === 'ui_status_icons' &&
                        (['hunger', 'thirst', 'energy', 'health', 'hygiene', 'mood', 'money', 'clock'] as const).map(
                          (k) => (
                            <div
                              key={k}
                              className="flex flex-col items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-900/90 p-2.5"
                            >
                              <StatusTileIcon kind={k} className="h-7 w-7" />
                              <span className="text-[10px] text-slate-300 capitalize">{k}</span>
                            </div>
                          )
                        )}
                      {activeEntry.id === 'ui_food_icons' &&
                        (
                          [
                            'nasi_goreng',
                            'mie_rebus',
                            'es_teh_manis',
                            'air_botol',
                            'tempe_goreng',
                            'bakso',
                            'pisang',
                            'kopi_sachet',
                          ] as const
                        ).map((fid) => (
                          <div
                            key={fid}
                            className="flex flex-col items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-900/90 p-2.5"
                          >
                            <FoodIcon itemId={fid} className="h-8 w-8" />
                            <span className="text-[10px] text-slate-300 text-center">
                              {fid.replace(/_/g, ' ')}
                            </span>
                          </div>
                        ))}
                      {(activeEntry.id === 'ui_action_icons' || activeEntry.id === 'ui_hud_mockup') &&
                        (
                          [
                            'buy',
                            'eat',
                            'sleep',
                            'work',
                            'apply_job',
                            'ride_train',
                            'visit_clinic',
                            'enter_house',
                            'trade',
                            'chat',
                            'phone',
                            'backpack',
                            'map',
                            'settings',
                          ] as ActionIconKind[]
                        ).map((k) => (
                          <div
                            key={k}
                            className="flex flex-col items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-900/90 p-2.5"
                          >
                            <ActionTileIcon kind={k} className="h-7 w-7" />
                            <span className="text-[10px] text-slate-300 capitalize">
                              {k.replace(/_/g, ' ')}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                ) : (
                  <ViewportErrorBoundary>
                    <Canvas
                      key={`${activeEntry.id}:${quality}`}
                      shadows={presetInfo.shadowsEnabled}
                      dpr={presetInfo.dpr}
                      camera={{ position: cameraPos, fov: 42, near: 0.1, far: 400 }}
                      gl={{
                        antialias: quality !== 'low',
                        toneMapping: THREE.ACESFilmicToneMapping,
                        toneMappingExposure: isNight ? 0.95 : 1.05,
                      }}
                    >
                      <color attach="background" args={[isNight ? '#0B1120' : '#DCE8F5']} />
                      <StudioEnvironment isNight={isNight} />
                      <hemisphereLight
                        intensity={isNight ? 0.45 : 0.75}
                        color={isNight ? '#94A3B8' : '#FFFDF8'}
                        groundColor="#334155"
                      />
                      <directionalLight
                        position={[18, 26, 14]}
                        intensity={isNight ? 0.85 : 1.75}
                        color={isNight ? '#A5B4FC' : '#FFF4DC'}
                        castShadow={presetInfo.shadowsEnabled}
                        shadow-mapSize-width={presetInfo.shadowMapSize}
                        shadow-mapSize-height={presetInfo.shadowMapSize}
                      />
                      <directionalLight
                        position={[-12, 10, -14]}
                        intensity={isNight ? 0.3 : 0.45}
                        color="#93C5FD"
                      />

                      <Suspense fallback={null}>
                        <Asset3DShowcase
                          entry={activeEntry}
                          quality={quality}
                          isNight={isNight}
                          constructionPhase={constructionPhase}
                          furnitureId={furnitureId}
                          truckVariant={truckVariant}
                          npcPresetIndex={npcPresetIndex}
                        />
                      </Suspense>

                      {showGrid && (
                        <gridHelper args={[40, 40, '#38BDF8', '#334155']} position={[0, 0.01, 0]} />
                      )}
                      {presetInfo.shadowsEnabled && (
                        <ContactShadows
                          position={[0, 0.005, 0]}
                          opacity={0.35}
                          scale={30}
                          blur={1.8}
                          far={12}
                        />
                      )}
                      <OrbitControls
                        makeDefault
                        enableDamping
                        dampingFactor={0.08}
                        autoRotate={autoRotate}
                        autoRotateSpeed={1.0}
                        maxPolarAngle={Math.PI * 0.48}
                        minDistance={1.8}
                        maxDistance={85}
                      />
                    </Canvas>
                  </ViewportErrorBoundary>
                )}
              </div>
            </section>

            {/* Right: Side-by-Side Reference Artwork */}
            <section className="rounded-2xl border border-slate-800 bg-[#0B1220] overflow-hidden flex flex-col">
              <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between gap-2 bg-[#161E38]/70">
                <div>
                  <div className="text-xs font-bold text-amber-300">
                    Gambar Referensi Sumber Kebenaran
                  </div>
                  <div className="text-[11px] text-slate-400 truncate max-w-[320px]">
                    {activeRefImg}
                  </div>
                </div>
                {activeEntry.secondaryReferenceFile && (
                  <button
                    type="button"
                    onClick={() => {
                      setImgFailed(false);
                      setUseSecondaryRef((v) => !v);
                    }}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-800"
                  >
                    {useSecondaryRef ? 'Referensi Utama' : 'Referensi Sekunder'}
                  </button>
                )}
              </div>
              <div className="relative h-[380px] sm:h-[430px] w-full flex items-center justify-center bg-[#090E1A] p-4">
                {imgFailed ? (
                  <div className="text-center text-xs text-slate-400 space-y-1">
                    <div>Gambar referensi belum tersedia di URL tersebut.</div>
                    <div className="text-[11px] text-slate-500">{activeRefImg}</div>
                  </div>
                ) : (
                  <img
                    src={activeRefImg}
                    alt={activeEntry.name}
                    onError={() => setImgFailed(true)}
                    className="max-h-full max-w-full rounded-xl object-contain shadow-2xl border border-slate-800"
                  />
                )}
              </div>
            </section>
          </div>

          {/* Specification & Performance Metadata Card */}
          <section className="rounded-2xl border border-slate-800 bg-[#111827] p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                <Compass className="h-3.5 w-3.5" /> Identitas & Komponen
              </div>
              <div className="text-sm font-bold text-white">{activeEntry.name}</div>
              <div className="text-xs text-slate-400">
                ID: <span className="text-slate-200 font-mono">{activeEntry.id}</span> · Batch {activeEntry.batch}
              </div>
              <div className="text-xs text-slate-400 break-all">
                Prosedural:{' '}
                <span className="text-slate-200 font-mono">
                  {activeEntry.proceduralComponent || '-'}
                </span>
              </div>
              <div className="text-xs text-slate-400 break-all">
                GLB Override:{' '}
                <span className="text-slate-200 font-mono">{activeEntry.glbPath || 'Tidak ada'}</span>
              </div>
              {activeEntry.notes && (
                <p className="text-xs text-amber-200/90 pt-1">{activeEntry.notes}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                Footprint, Poligon & LOD ({quality.toUpperCase()})
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-2.5">
                  <div className="text-[10px] text-slate-400">Dimensi (W × D × H)</div>
                  <div className="font-bold text-white">
                    {activeEntry.footprint.width}m × {activeEntry.footprint.depth}m ×{' '}
                    {activeEntry.footprint.height}m
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-2.5">
                  <div className="text-[10px] text-slate-400">Batas Segitiga</div>
                  <div className="font-bold text-white">
                    {activeEntry.maxTriangles.toLocaleString('id-ID')} tris
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-2.5">
                  <div className="text-[10px] text-slate-400">LOD High / Med / Cull</div>
                  <div className="font-bold text-white">
                    {activeEntry.lodDistances
                      ? `${activeEntry.lodDistances.high}m / ${activeEntry.lodDistances.medium}m / ${Math.round(
                          activeEntry.lodDistances.cull * presetInfo.buildingLodCullMultiplier
                        )}m`
                      : 'UI / Global'}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-2.5">
                  <div className="text-[10px] text-slate-400">Bayangan / Lampu Malam</div>
                  <div className="font-bold text-white">
                    {presetInfo.shadowsEnabled ? `${presetInfo.shadowMapSize}px` : 'Mati'} /{' '}
                    {presetInfo.maxActivePointLights} titik
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-violet-400">
                Keterhubungan Sistem Game (Fase 1–6)
              </div>
              <pre className="rounded-xl border border-slate-800 bg-slate-950 p-2.5 text-[11px] text-slate-300 overflow-x-auto max-h-36">
                {JSON.stringify(activeEntry.gameLinks, null, 2)}
              </pre>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
};
