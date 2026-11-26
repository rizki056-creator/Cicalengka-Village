import interactionLocationsJson from '../../../../functions/src/config/interactionLocations.json';
import intercityZonesJson from '../../../../functions/src/config/intercityZones.json';
import { MINIGAME_VENUES } from '../../../../functions/src/helpers/minigamesMultiplayer';
import type { PropertyDoc, ZoneId } from '../../types/game';
import { getMapLandmarkSummaries } from '../../world3d/interactions/registry';
import { DESTINATION_INFILL_BUILDINGS, type DestinationZoneId } from '../../world3d/layout/destinationInfill';
import { LAYOUT_DATA } from '../../world3d/layout/layoutHelpers';
import { getPlazaBox, getRailBoxes, getRoadBoxes } from '../../world3d/layout/rules';
import { getZoneRoadNetwork } from '../../world3d/vehicles/vehiclePhysics';
import { FACTORY_RANCAEKEK_POS, SCHOOL_BANDUNG_POS } from '../../world3d/worldConstants';

export type MapPoiCategory =
  | 'all'
  | 'transit'
  | 'layanan'
  | 'ekonomi'
  | 'kendaraan'
  | 'olahraga'
  | 'hunian';

export type MapBuildingTone =
  | 'transit'
  | 'commercial'
  | 'civic'
  | 'health_edu'
  | 'residential'
  | 'industrial'
  | 'sport'
  | 'landmark';

export interface MapRoadBox {
  id: string;
  label: string;
  hierarchy: 'arteri' | 'kolektor' | 'lingkungan' | 'gang';
  minX: number;
  minZ: number;
  width: number;
  depth: number;
  sidewalkMinX: number;
  sidewalkMinZ: number;
  sidewalkWidth: number;
  sidewalkDepth: number;
  horizontal: boolean;
  crosswalksAt?: number[];
}

export interface MapRailSegment {
  id: string;
  yZ: number;
  minX: number;
  maxX: number;
  crossingX: number | null;
  crossingWidth: number;
}

export interface MapAreaBox {
  id: string;
  label?: string;
  minX: number;
  minZ: number;
  width: number;
  depth: number;
  kind: 'plaza' | 'sawah' | 'forest' | 'water';
}

export interface MapPlazaFeature {
  id: string;
  kind: 'beringin' | 'pendopo' | 'pkl_umbrella';
  x: number;
  z: number;
  radius?: number;
  width?: number;
  depth?: number;
  color?: string;
}

export interface MapDistrictLabel {
  id: string;
  label: string;
  x: number;
  z: number;
}

export interface MapBuildingFootprint {
  id: string;
  label?: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  rotDeg: number;
  tone: MapBuildingTone;
}

export interface MapLandmarkItem {
  id: string;
  label: string;
  shortTag: string;
  zone: ZoneId;
  x: number;
  z: number;
  category: Exclude<MapPoiCategory, 'all'>;
  color: string;
  priority: 1 | 2 | 3;
  subtitle?: string;
  isGate?: boolean;
  targetZone?: ZoneId;
}

export interface ZoneMetaInfo {
  id: ZoneId;
  label: string;
  shortLabel: string;
  elevation: string;
  tagline: string;
  groundColor: string;
  groundAccentColor: string;
  gridColor: string;
  accentHex: string;
}

export const CORRIDOR_ZONES: ZoneMetaInfo[] = [
  {
    id: 'bandung',
    label: 'Kota Bandung',
    shortLabel: 'Bandung',
    elevation: '+709m · KM 0',
    tagline: 'Heritage, Gedung Sate & Pusat Metropolitan',
    groundColor: '#1E293B',
    groundAccentColor: '#253449',
    gridColor: 'rgba(148,163,184,0.09)',
    accentHex: '#60A5FA',
  },
  {
    id: 'rancaekek',
    label: 'Kawasan Rancaekek',
    shortLabel: 'Rancaekek',
    elevation: '+668m · KM 18',
    tagline: 'Koridor Tekstil, Industri & Perumahan Kencana',
    groundColor: '#1D2E28',
    groundAccentColor: '#243A32',
    gridColor: 'rgba(148,163,184,0.08)',
    accentHex: '#FB923C',
  },
  {
    id: 'cicalengka',
    label: 'Pusat Cicalengka',
    shortLabel: 'Cicalengka',
    elevation: '+689m · KM 28',
    tagline: 'Alun-Alun, Stasiun DAOP 2 & Persawahan Timur',
    groundColor: '#1C2E2B',
    groundAccentColor: '#233B36',
    gridColor: 'rgba(148,163,184,0.09)',
    accentHex: '#34D399',
  },
  {
    id: 'nagreg',
    label: 'Pegunungan Nagreg',
    shortLabel: 'Nagreg',
    elevation: '+848m · KM 36',
    tagline: 'Lembah Cikaledong, Tanjakan & Wisata Puncak',
    groundColor: '#1A2D26',
    groundAccentColor: '#223B2E',
    gridColor: 'rgba(148,163,184,0.08)',
    accentHex: '#A78BFA',
  },
];

export const ZONE_META_MAP: Record<ZoneId, ZoneMetaInfo> = {
  bandung: CORRIDOR_ZONES[0],
  rancaekek: CORRIDOR_ZONES[1],
  cicalengka: CORRIDOR_ZONES[2],
  nagreg: CORRIDOR_ZONES[3],
};

export const MAP_CATEGORY_META: Array<{ id: MapPoiCategory; label: string; color: string }> = [
  { id: 'all', label: 'Semua', color: '#E2E8F0' },
  { id: 'transit', label: 'Transit', color: '#38BDF8' },
  { id: 'layanan', label: 'Layanan', color: '#A78BFA' },
  { id: 'ekonomi', label: 'Ekonomi', color: '#FACC15' },
  { id: 'kendaraan', label: 'Kendaraan', color: '#FB923C' },
  { id: 'olahraga', label: 'Olahraga', color: '#4ADE80' },
  { id: 'hunian', label: 'Hunian', color: '#5EEAD4' },
];

export function classifyPoiCategory(id: string): Exclude<MapPoiCategory, 'all'> {
  const low = id.toLowerCase();
  if (
    low.includes('stasiun') ||
    low.includes('station') ||
    low.includes('loket') ||
    low.includes('gate_') ||
    low.includes('ojek') ||
    low.includes('terminal')
  ) {
    return 'transit';
  }
  if (
    low.includes('arena') ||
    low.includes('futsal') ||
    low.includes('basket') ||
    low.includes('balap') ||
    low.includes('sirkuit')
  ) {
    return 'olahraga';
  }
  if (
    low.includes('dealer') ||
    low.includes('showroom') ||
    low.includes('motor') ||
    low.includes('mobil') ||
    low.includes('spbu') ||
    low.includes('bengkel') ||
    low.includes('samsat')
  ) {
    return 'kendaraan';
  }
  if (
    low.includes('bank') ||
    low.includes('atm') ||
    low.includes('pasar') ||
    low.includes('lelang') ||
    low.includes('mebel') ||
    low.includes('warung') ||
    low.includes('mart') ||
    low.includes('minimarket') ||
    low.includes('pabrik') ||
    low.includes('factory') ||
    low.includes('gudang') ||
    low.includes('kurir') ||
    low.includes('agen') ||
    low.includes('mall') ||
    low.includes('ruko') ||
    low.includes('kopi') ||
    low.includes('kuliner') ||
    low.includes('kios') ||
    low.includes('braga') ||
    low.includes('sate')
  ) {
    return 'ekonomi';
  }
  if (
    low.includes('kontrakan') ||
    low.includes('kos') ||
    low.includes('emperan') ||
    low.includes('penampungan') ||
    low.includes('home') ||
    low.includes('rumah') ||
    low.includes('perumahan')
  ) {
    return 'hunian';
  }
  return 'layanan';
}

function lotToBuildingTone(category: string, type: string): MapBuildingTone {
  const cat = category.toLowerCase();
  if (cat.includes('stasiun')) return 'transit';
  if (cat.includes('kesehatan') || cat.includes('pendidikan') || cat.includes('sekolah')) return 'health_edu';
  if (cat.includes('pemerintahan')) return 'civic';
  if (cat.includes('industri') || cat.includes('pabrik')) return 'industrial';
  if (cat.includes('hunian') || type === 'property' || type === 'kontrakan_npc') return 'residential';
  if (cat.includes('perdagangan') || type === 'stall') return 'commercial';
  return 'landmark';
}

function infillKindToTone(kind: string): MapBuildingTone {
  switch (kind) {
    case 'pabrik':
      return 'industrial';
    case 'gedung':
      return 'civic';
    case 'ruko':
    case 'warung':
      return 'commercial';
    default:
      return 'residential';
  }
}

export interface ZoneMapGeometry {
  zone: ZoneId;
  roads: MapRoadBox[];
  rails: MapRailSegment[];
  areas: MapAreaBox[];
  buildings: MapBuildingFootprint[];
  plazaFeatures: MapPlazaFeature[];
  districtLabels: MapDistrictLabel[];
}

function classifyLandmarkPriority(id: string, isGate: boolean): 1 | 2 | 3 {
  if (isGate) return 1;
  const low = id.toLowerCase();
  if (
    low === 'stasiun' ||
    low.startsWith('st_') ||
    low === 'alun_alun' ||
    low === 'pasar' ||
    low === 'bank' ||
    low === 'puskesmas' ||
    low === 'polsek' ||
    low === 'kantor_desa' ||
    low === 'masjid_reserved' ||
    low === 'sekolah' ||
    low === 'bdg_sate' ||
    low === 'bdg_braga' ||
    low === 'bdg_pvj' ||
    low === 'rck_factory' ||
    low === 'rck_gudang' ||
    low === 'ngr_gazebo' ||
    low === 'ngr_gardu' ||
    low.includes('spbu') ||
    low.includes('dealer')
  ) {
    return 1;
  }
  if (
    low.includes('warung') ||
    low.includes('minimarket') ||
    low.includes('mart') ||
    low.includes('klinik') ||
    low.includes('bengkel') ||
    low.includes('samsat') ||
    low.includes('lelang') ||
    low.includes('agen') ||
    low.includes('kurir') ||
    low.includes('ojek') ||
    low.includes('angkot') ||
    low.includes('arena') ||
    low.includes('sirkuit') ||
    low.includes('masjid') ||
    low.includes('kios')
  ) {
    return 2;
  }
  return 3;
}

const zoneGeometryCache = new Map<ZoneId, ZoneMapGeometry>();

export function getZoneMapGeometry(zone: ZoneId): ZoneMapGeometry {
  const cached = zoneGeometryCache.get(zone);
  if (cached) return cached;

  if (zone === 'cicalengka') {
    const rawRoads = getRoadBoxes(LAYOUT_DATA.roads);
    const roads: MapRoadBox[] = rawRoads.map((r) => {
      const roadDef = LAYOUT_DATA.roads.find((d) => d.id === r.roadId);
      const horizontal = r.asphalt.width >= r.asphalt.depth;
      return {
        id: r.roadId,
        label: roadDef?.label ?? r.roadId,
        hierarchy: r.hierarchy,
        minX: r.asphalt.minX,
        minZ: r.asphalt.minZ,
        width: r.asphalt.width,
        depth: r.asphalt.depth,
        sidewalkMinX: r.corridor.minX,
        sidewalkMinZ: r.corridor.minZ,
        sidewalkWidth: r.corridor.width,
        sidewalkDepth: r.corridor.depth,
        horizontal,
        crosswalksAt: (roadDef as { crosswalksAt?: number[] } | undefined)?.crosswalksAt,
      };
    });

    const rawRails = getRailBoxes(LAYOUT_DATA.rails, LAYOUT_DATA.rules.railSafeMeters, LAYOUT_DATA.lots);
    const rails: MapRailSegment[] = rawRails.map((rail) => {
      const def = LAYOUT_DATA.rails.find((d) => d.id === rail.railId);
      return {
        id: rail.railId,
        yZ: rail.ballast.cz,
        minX: rail.ballast.minX,
        maxX: rail.ballast.maxX,
        crossingX: def?.crossingX ?? 60,
        crossingWidth: def?.crossingWidth ?? 7.2,
      };
    });

    const plaza = getPlazaBox(LAYOUT_DATA);
    const areas: MapAreaBox[] = [
      {
        id: 'alun_alun',
        label: 'Alun-Alun Cicalengka',
        minX: plaza.minX,
        minZ: plaza.minZ,
        width: plaza.width,
        depth: plaza.depth,
        kind: 'plaza',
      },
      {
        id: 'irigasi_timur',
        minX: 64.9,
        minZ: -34,
        width: 1.4,
        depth: 66,
        kind: 'water',
      },
      {
        id: 'sawah_timur',
        label: 'Persawahan Timur',
        minX: 66.5,
        minZ: -34,
        width: 24,
        depth: 48,
        kind: 'sawah',
      },
      {
        id: 'empang_tenggara',
        label: 'Empang',
        minX: 66,
        minZ: 42,
        width: 12,
        depth: 12,
        kind: 'water',
      },
      {
        id: 'bukit_utara_barat',
        minX: -116,
        minZ: -116,
        width: 24,
        depth: 22,
        kind: 'forest',
      },
      {
        id: 'hutan_utara_tengah',
        minX: -18,
        minZ: -116,
        width: 36,
        depth: 16,
        kind: 'forest',
      },
    ];

    const lotBuildings: MapBuildingFootprint[] = LAYOUT_DATA.lots
      .filter(
        (lot) =>
          lot.type !== 'rail_crossing' &&
          lot.type !== 'plot' &&
          lot.id !== 'sawah_timur' &&
          lot.id !== 'empang'
      )
      .map((lot) => {
        const swapped = lot.rotDeg === 90 || lot.rotDeg === 270;
        const w = swapped ? lot.footprint.depth : lot.footprint.width;
        const d = swapped ? lot.footprint.width : lot.footprint.depth;
        const offX = lot.footprintOffset?.x ?? 0;
        const offZ = lot.footprintOffset?.z ?? 0;
        return {
          id: lot.id,
          label: lot.label,
          x: lot.position.x + offX,
          z: lot.position.z + offZ,
          width: w,
          depth: d,
          rotDeg: lot.rotDeg,
          tone: lotToBuildingTone(lot.category, lot.type),
        };
      });

    const venueBuildings: MapBuildingFootprint[] = MINIGAME_VENUES.filter((v) => v.zone === 'cicalengka').map(
      (v) => ({
        id: `arena_fp_${v.id}`,
        label: v.shortName,
        x: v.center.x,
        z: v.center.z,
        width: Math.max(8, v.length * 0.7),
        depth: Math.max(6, v.width * 0.7),
        rotDeg: 0,
        tone: 'sport',
      })
    );

    const plazaRawFeatures =
      (
        LAYOUT_DATA.plaza as {
          features?: Array<{
            id: string;
            kind: 'beringin' | 'pendopo' | 'pkl_umbrella';
            x: number;
            z: number;
            radius?: number;
            width?: number;
            depth?: number;
            colorToken?: string;
          }>;
        }
      ).features ?? [];

    const UMBRELLA_COLORS: Record<string, string> = {
      tarp_blue: '#38BDF8',
      tarp_red: '#F87171',
      tarp_yellow: '#FACC15',
    };

    const plazaFeatures: MapPlazaFeature[] = plazaRawFeatures.map((f) => ({
      id: f.id,
      kind: f.kind,
      x: f.x,
      z: f.z,
      radius: f.radius,
      width: f.width,
      depth: f.depth,
      color: f.colorToken ? UMBRELLA_COLORS[f.colorToken] ?? '#FBBF24' : undefined,
    }));

    const districtLabels: MapDistrictLabel[] = [
      { id: 'dist_stasiun', label: 'ZONA STASIUN', x: 0, z: -51 },
      { id: 'dist_pasar', label: 'NIAGA & PASAR', x: 38, z: -26 },
      { id: 'dist_alun', label: 'PUSAT KOTA', x: 0, z: -1 },
      { id: 'dist_sehat', label: 'KESEHATAN & EDU', x: -72, z: 14 },
      { id: 'dist_hunian', label: 'KAMPUNG & GRIYA', x: 16, z: 54 },
      { id: 'dist_industri', label: 'INDUSTRI UTARA', x: 46, z: -74 },
    ];

    const geom: ZoneMapGeometry = {
      zone,
      roads,
      rails,
      areas,
      buildings: [...lotBuildings, ...venueBuildings],
      plazaFeatures,
      districtLabels,
    };
    zoneGeometryCache.set(zone, geom);
    return geom;
  }

  // Kota Tujuan: Bandung, Rancaekek, Nagreg
  const net = getZoneRoadNetwork(zone);
  const roads: MapRoadBox[] = net.roads.map((r) => {
    const [p0, p1] = r.points;
    const minX = Math.min(p0[0], p1[0]);
    const maxX = Math.max(p0[0], p1[0]);
    const minZ = Math.min(p0[1], p1[1]);
    const maxZ = Math.max(p0[1], p1[1]);
    const horizontal = maxX - minX >= maxZ - minZ;
    const x = horizontal ? minX : (p0[0] + p1[0]) / 2 - r.width / 2;
    const z = horizontal ? (p0[1] + p1[1]) / 2 - r.width / 2 : minZ;
    const width = horizontal ? maxX - minX : r.width;
    const depth = horizontal ? r.width : maxZ - minZ;
    return {
      id: r.id,
      label: r.label,
      hierarchy: r.hierarchy,
      minX: x,
      minZ: z,
      width,
      depth,
      sidewalkMinX: x - r.sidewalkWidth,
      sidewalkMinZ: z - r.sidewalkWidth,
      sidewalkWidth: width + r.sidewalkWidth * 2,
      sidewalkDepth: depth + r.sidewalkWidth * 2,
      horizontal,
    };
  });

  const rails: MapRailSegment[] = [
    {
      id: `rail_${zone}`,
      yZ: -53.5,
      minX: -120,
      maxX: 120,
      crossingX: null,
      crossingWidth: 0,
    },
  ];

  const areas: MapAreaBox[] = net.plazas.map((pl) => ({
    id: pl.id,
    label: pl.label,
    minX: pl.x - pl.width / 2,
    minZ: pl.z - pl.depth / 2,
    width: pl.width,
    depth: pl.depth,
    kind: 'plaza',
  }));

  if (zone === 'rancaekek') {
    areas.push(
      { id: 'rck_sawah_w', label: 'Sawah Rancaekek', minX: -40, minZ: 59, width: 34, depth: 24, kind: 'sawah' },
      { id: 'rck_sawah_e', label: 'Sawah Timur', minX: 6, minZ: 59, width: 34, depth: 24, kind: 'sawah' }
    );
  } else if (zone === 'nagreg') {
    areas.push(
      { id: 'ngr_sawah_w', label: 'Terasering Barat', minX: -75, minZ: 66.5, width: 16, depth: 9, kind: 'sawah' },
      { id: 'ngr_sawah_e', label: 'Terasering Timur', minX: 59, minZ: 66.5, width: 16, depth: 9, kind: 'sawah' },
      { id: 'ngr_hill_nw', minX: -118, minZ: -118, width: 28, depth: 24, kind: 'forest' },
      { id: 'ngr_hill_ne', minX: 90, minZ: -118, width: 28, depth: 24, kind: 'forest' }
    );
  }

  const infillBuildings: MapBuildingFootprint[] = DESTINATION_INFILL_BUILDINGS[
    zone as DestinationZoneId
  ].map((b) => {
    const swapped = b.rotDeg === 90 || b.rotDeg === 270;
    return {
      id: b.id,
      label: b.title,
      x: b.x,
      z: b.z,
      width: swapped ? b.depth : b.width,
      depth: swapped ? b.width : b.depth,
      rotDeg: b.rotDeg,
      tone: infillKindToTone(b.kind),
    };
  });

  const primaryBuildings: MapBuildingFootprint[] = [
    {
      id: `st_${zone}`,
      label: `Stasiun ${ZONE_META_MAP[zone].shortLabel}`,
      x: 0,
      z: -46.5,
      width: 26,
      depth: 7.2,
      rotDeg: 0,
      tone: 'transit',
    },
  ];

  if (net.spbu) {
    primaryBuildings.push({
      id: net.spbu.id,
      label: net.spbu.label,
      x: net.spbu.x,
      z: net.spbu.z,
      width: 9.6,
      depth: 6.8,
      rotDeg: 0,
      tone: 'commercial',
    });
  }

  if (zone === 'bandung') {
    primaryBuildings.push(
      { id: 'bdg_sate', label: 'Gedung Sate', x: 22, z: -10, width: 19, depth: 10, rotDeg: 0, tone: 'civic' },
      { id: 'bdg_pvj', label: 'PVJ Mall', x: 66, z: -14, width: 14, depth: 8, rotDeg: 0, tone: 'commercial' },
      { id: 'bdg_sdn', label: 'SDN Harapan', x: SCHOOL_BANDUNG_POS.x, z: SCHOOL_BANDUNG_POS.z - 2, width: 14.8, depth: 6.5, rotDeg: 0, tone: 'health_edu' },
      { id: 'bdg_braga', label: 'Koridor Braga', x: -22, z: -1, width: 11, depth: 7.2, rotDeg: 0, tone: 'commercial' },
      { id: 'bdg_kosambi', label: 'Pasar Kosambi', x: -66, z: 25, width: 11.4, depth: 9.4, rotDeg: 0, tone: 'commercial' },
      { id: 'bdg_masjid', label: 'Masjid Raya', x: 66, z: 25, width: 8.8, depth: 8.8, rotDeg: 0, tone: 'civic' },
      { id: 'bdg_balaikota', label: 'Balai Kota', x: 22, z: 63, width: 10.8, depth: 7.6, rotDeg: 0, tone: 'civic' },
      { id: 'bdg_klinik', label: 'Klinik Medika', x: 22, z: 78, width: 11, depth: 7.2, rotDeg: 0, tone: 'health_edu' },
      { id: 'bdg_bank', label: 'Bank Priangan', x: -66, z: 77, width: 11.2, depth: 7.6, rotDeg: 0, tone: 'civic' },
      { id: 'bdg_bengkel', label: 'Bengkel Asia-Afrika', x: 66, z: 78, width: 8.2, depth: 5.2, rotDeg: 0, tone: 'commercial' }
    );
  } else if (zone === 'rancaekek') {
    primaryBuildings.push(
      { id: 'rck_factory', label: 'PT Tekstil Rancaekek', x: FACTORY_RANCAEKEK_POS.x, z: FACTORY_RANCAEKEK_POS.z, width: 21, depth: 13.6, rotDeg: 0, tone: 'industrial' },
      { id: 'rck_mart', label: 'Rancaekek Mart', x: -66, z: -1, width: 10.4, depth: 7.2, rotDeg: 0, tone: 'commercial' },
      { id: 'rck_kecamatan', label: 'Kecamatan Rancaekek', x: -24, z: -1, width: 10.8, depth: 7.6, rotDeg: 0, tone: 'civic' },
      { id: 'rck_gudang', label: 'Gudang Ekspedisi', x: 67, z: -11, width: 20, depth: 12, rotDeg: 0, tone: 'industrial' },
      { id: 'rck_puskesmas', label: 'Puskesmas Rancaekek', x: 23, z: 27, width: 11, depth: 7.2, rotDeg: 0, tone: 'health_edu' },
      { id: 'rck_masjid', label: 'Masjid Agung', x: 66, z: 25, width: 8.8, depth: 8.8, rotDeg: 0, tone: 'civic' },
      { id: 'rck_bank', label: 'Bank Priangan', x: -66, z: 70, width: 11.2, depth: 7.6, rotDeg: 0, tone: 'civic' },
      { id: 'rck_bengkel', label: 'Bengkel Rancaekek', x: 66, z: 70, width: 8.2, depth: 5.2, rotDeg: 0, tone: 'commercial' }
    );
  } else if (zone === 'nagreg') {
    primaryBuildings.push(
      { id: 'ngr_gazebo', label: 'Gazebo Puncak', x: 0, z: -10, width: 8, depth: 8, rotDeg: 0, tone: 'landmark' },
      { id: 'ngr_mart', label: 'Nagreg Mart', x: -66, z: 0, width: 10.4, depth: 7.2, rotDeg: 0, tone: 'commercial' },
      { id: 'ngr_masjid', label: 'Masjid Al-Hidayah', x: -28, z: -10, width: 8.8, depth: 8.8, rotDeg: 0, tone: 'civic' },
      { id: 'ngr_pasar', label: 'Pasar Wisata Nagreg', x: 28, z: -10, width: 11.4, depth: 9.4, rotDeg: 0, tone: 'commercial' },
      { id: 'ngr_sate', label: 'Warung Sate', x: 66, z: 1, width: 8.8, depth: 6.4, rotDeg: 0, tone: 'commercial' },
      { id: 'ngr_puskesmas', label: 'Puskesmas Nagreg', x: -66, z: 26, width: 11, depth: 7.2, rotDeg: 0, tone: 'health_edu' },
      { id: 'ngr_pos', label: 'Pos Terpadu Nagreg', x: -66, z: 41, width: 10.8, depth: 7.6, rotDeg: 0, tone: 'civic' },
      { id: 'ngr_rest', label: 'Rest Area Nagreg', x: -24, z: 30, width: 9, depth: 7, rotDeg: 0, tone: 'commercial' },
      { id: 'ngr_gardu', label: 'Gardu Pandang', x: 24, z: 30, width: 11, depth: 7.2, rotDeg: 0, tone: 'landmark' },
      { id: 'ngr_bengkel', label: 'Bengkel Touring', x: 66, z: 26, width: 8.2, depth: 5.2, rotDeg: 0, tone: 'commercial' },
      { id: 'ngr_kios', label: 'Kios Oleh-Oleh', x: -24, z: 70, width: 11, depth: 7.2, rotDeg: 0, tone: 'commercial' },
      { id: 'ngr_bank', label: 'Bank Priangan', x: 24, z: 70, width: 11.2, depth: 7.6, rotDeg: 0, tone: 'civic' }
    );
  }

  const venueBuildings: MapBuildingFootprint[] = MINIGAME_VENUES.filter((v) => v.zone === zone).map(
    (v) => ({
      id: `arena_fp_${v.id}`,
      label: v.shortName,
      x: v.center.x,
      z: v.center.z,
      width: Math.max(10, v.length * 0.72),
      depth: Math.max(7, v.width * 0.72),
      rotDeg: 0,
      tone: 'sport',
    })
  );

  const districtLabels: MapDistrictLabel[] =
    zone === 'bandung'
      ? [
          { id: 'd_bdg_st', label: 'STASIUN BANDUNG', x: 0, z: -40 },
          { id: 'd_bdg_sate', label: 'GEDUNG SATE', x: 22, z: -22 },
          { id: 'd_bdg_braga', label: 'BRAGA HERITAGE', x: -22, z: -12 },
          { id: 'd_bdg_pvj', label: 'SUKAJADI / PVJ', x: 66, z: -26 },
        ]
      : zone === 'rancaekek'
        ? [
            { id: 'd_rck_st', label: 'STASIUN RANCAEKEK', x: 0, z: -40 },
            { id: 'd_rck_ind', label: 'KAWASAN TEKSTIL', x: -24, z: -24 },
            { id: 'd_rck_log', label: 'EKSPEDISI TIMUR', x: 67, z: -24 },
          ]
        : [
            { id: 'd_ngr_st', label: 'STASIUN NAGREG', x: 0, z: -40 },
            { id: 'd_ngr_puncak', label: 'PUNCAK NAGREG', x: 0, z: -20 },
            { id: 'd_ngr_rest', label: 'LEMBAH & REST AREA', x: 0, z: 38 },
          ];

  const geom: ZoneMapGeometry = {
    zone,
    roads,
    rails,
    areas,
    buildings: [...infillBuildings, ...primaryBuildings, ...venueBuildings],
    plazaFeatures: [],
    districtLabels,
  };
  zoneGeometryCache.set(zone, geom);
  return geom;
}

interface RawInteractionLocation {
  zone?: string;
  label: string;
  x: number;
  z: number;
  doorX?: number;
  doorZ?: number;
}

export function getZoneInteractiveLandmarks(
  zone: ZoneId,
  homeProperty?: PropertyDoc | null
): MapLandmarkItem[] {
  const map = new Map<string, MapLandmarkItem>();

  // 1. Landmark utama terkurasi (termasuk arena & gerbang)
  const net = getZoneRoadNetwork(zone);
  const gateLookup = new Map(net.gates.map((g) => [g.id, g]));

  for (const lm of getMapLandmarkSummaries(zone)) {
    const gate = gateLookup.get(lm.id);
    const isGate = Boolean(gate);
    map.set(lm.id, {
      id: lm.id,
      label: lm.label,
      shortTag: lm.shortTag,
      zone,
      x: lm.x,
      z: lm.z,
      category: classifyPoiCategory(lm.id),
      color: lm.color,
      priority: classifyLandmarkPriority(lm.id, isGate),
      subtitle: gate ? `Jalur Darat ke ${gate.toLabel}` : ZONE_META_MAP[zone].label,
      isGate,
      targetZone: gate?.toZone,
    });
  }

  // 2. Titik interaksi resmi dari interactionLocations.json yang berada di zona ini
  const rawLocs = (interactionLocationsJson as { locations: Record<string, RawInteractionLocation> }).locations;
  for (const [id, entry] of Object.entries(rawLocs)) {
    const entryZone = (entry.zone || 'cicalengka') as ZoneId;
    if (entryZone !== zone) continue;
    const x = entry.doorX ?? entry.x;
    const z = entry.doorZ ?? entry.z;
    // Hindari duplikasi posisi terlalu dekat (< 5m) dengan landmark utama
    let nearExisting = false;
    for (const existing of map.values()) {
      if (Math.hypot(existing.x - x, existing.z - z) < 5.5) {
        nearExisting = true;
        break;
      }
    }
    if (!nearExisting && !map.has(id)) {
      const cat = classifyPoiCategory(id);
      const catMeta = MAP_CATEGORY_META.find((c) => c.id === cat);
      map.set(id, {
        id,
        label: entry.label,
        shortTag: entry.label.slice(0, 2).toUpperCase(),
        zone,
        x,
        z,
        category: cat,
        color: catMeta?.color ?? '#94A3B8',
        priority: classifyLandmarkPriority(id, false),
        subtitle: ZONE_META_MAP[zone].label,
      });
    }
  }

  // 3. Gerbang antar-kota dari intercityZones.json bila belum ada
  const zonesCfg = intercityZonesJson.zones as Record<
    string,
    { highwayGates?: Array<{ id: string; fromZone: ZoneId; toZone: ZoneId; toLabel: string; roadLabel: string; archPos: { x: number; z: number } }> }
  >;
  for (const gate of zonesCfg[zone]?.highwayGates ?? []) {
    if (!map.has(gate.id)) {
      map.set(gate.id, {
        id: gate.id,
        label: gate.roadLabel,
        shortTag: 'GB',
        zone: gate.fromZone,
        x: gate.archPos.x,
        z: gate.archPos.z,
        category: 'transit',
        color: '#22C55E',
        priority: 1,
        subtitle: `Menuju ${gate.toLabel}`,
        isGate: true,
        targetZone: gate.toZone,
      });
    }
  }

  // 4. Rumah / Kontrakan milik pemain jika berada di zona ini
  if (homeProperty && (homeProperty.zone || 'cicalengka') === zone && homeProperty.position) {
    map.set(`my_home_${homeProperty.id}`, {
      id: `my_home_${homeProperty.id}`,
      label: `Rumah Saya (${homeProperty.name})`,
      shortTag: 'RM',
      zone,
      x: homeProperty.position.x,
      z: homeProperty.position.z,
      category: 'hunian',
      color: '#10B981',
      priority: 1,
      subtitle: 'Hunian Aktif Anda',
    });
  }

  return Array.from(map.values());
}
