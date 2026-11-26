import economyJson from '../../../functions/src/config/economy.json';
import initialPropertiesJson from '../../../functions/src/config/initialProperties.json';
import interactionLocationsJson from '../../../functions/src/config/interactionLocations.json';
import landConfigJson from '../../../functions/src/config/land.json';
import lawConfigJson from '../../../functions/src/config/law.json';
import constructionConfigJson from '../../../functions/src/config/construction.json';
import mortgageConfigJson from '../../../functions/src/config/mortgage.json';
import { DEFAULT_DECAY_RATES, EFFECTIVE_POLICY_VERSION } from '../../../functions/src/helpers/vitals';
import type {
  ConstructionConfigDoc,
  FurnitureCatalogItem,
  GameConfigDoc,
  LandConfigDoc,
  LandPlotDoc,
  LawConfigDoc,
  MortgageConfigDoc,
  PropertyDoc,
  PropertyListingDoc,
  WorldPosition,
  ZoneId,
} from '../types/game';

import { findLotPlacement, getLotById, LAYOUT_DATA } from './layout/layoutHelpers';

export const WORLD_HALF_SIZE = LAYOUT_DATA.rules.worldHalfSize;
export const GRID_ZONE_SIZE = 40;

const posOf = (id: string): { x: number; z: number } => {
  const lot = getLotById(id);
  return { x: lot.position.x, z: lot.position.z };
};

export const STATION_SPAWN: WorldPosition = {
  ...LAYOUT_DATA.anchors.stationSpawn,
};

export const WARUNG_POS = posOf('warung');
export const MINIMARKET_POS = posOf('minimarket');
export const PASAR_POS = posOf('pasar');
export const PUSKESMAS_POS = posOf('puskesmas');
export const KLINIK_SWASTA_POS = posOf('klinik_swasta');
export const SCHOOL_POS = posOf('sekolah');
export const BATH_POS = posOf('bath_mck');
export const COURIER_POS = posOf('pos_kurir');

// Landmark Fase 3
export const TOKO_MEBEL_POS = {
  ...posOf('toko_mebel'),
  label: getLotById('toko_mebel').label,
};
export const PENAMPUNGAN_POS = {
  ...posOf('penampungan'),
  label: getLotById('penampungan').label,
};
export const EMPERAN_SPOTS = [
  {
    id: 'emperan_pasar' as const,
    label: getLotById('emperan_pasar').label,
    ...posOf('emperan_pasar'),
  },
  {
    id: 'emperan_stasiun' as const,
    label: getLotById('emperan_stasiun').label,
    ...posOf('emperan_stasiun'),
  },
] as const;

// Landmark Fase 4 (Bank, ATM, Kantor Desa, Pasar Grosir, Balai Lelang)
export const BANK_POS = {
  ...posOf('bank'),
  label: getLotById('bank').label,
};
export const ATM_LOCATIONS = LAYOUT_DATA.anchors.atms.map((atm) => ({
  id: atm.id,
  x: atm.x,
  z: atm.z,
  label: atm.label,
}));
export const KANTOR_DESA_POS = {
  ...posOf('kantor_desa'),
  label: 'Kantor Desa Cicalengka (Izin Usaha)',
};
export const PASAR_GROSIR_POS = {
  ...posOf('pasar_grosir'),
  label: getLotById('pasar_grosir').label,
};
export const BALAI_LELANG_POS = {
  ...posOf('balai_lelang'),
  label: getLotById('balai_lelang').label,
};

// Landmark Fase 6 (Polsek, Tahanan, Kantor Agen Properti, CCTV, Kavling)
const rawLawConfig = lawConfigJson as LawConfigDoc;
const rawLandConfig = landConfigJson as LandConfigDoc;
const rawConstructionConfig = constructionConfigJson as ConstructionConfigDoc;

export const PHASE6_LAW_CONFIG: LawConfigDoc = {
  ...rawLawConfig,
  policeStation: { ...LAYOUT_DATA.anchors.policeStation },
  cctvZones: LAYOUT_DATA.anchors.cctvs.map((c) => ({ ...c })),
};
export const PHASE6_LAND_CONFIG: LandConfigDoc = {
  ...rawLandConfig,
  plots: rawLandConfig.plots.map((p) => {
    const placement = findLotPlacement(p.id);
    return placement
      ? { ...p, position: { x: placement.x, y: p.position.y ?? 0, z: placement.z } }
      : p;
  }),
};
export const PHASE6_CONSTRUCTION_CONFIG: ConstructionConfigDoc = {
  ...rawConstructionConfig,
  agentSettings: {
    ...rawConstructionConfig.agentSettings,
    officePos: { ...LAYOUT_DATA.anchors.agentOffice },
  },
};
export const PHASE6_MORTGAGE_CONFIG = mortgageConfigJson as MortgageConfigDoc;

export const POLSEK_POS = PHASE6_LAW_CONFIG.policeStation;
export const AGENT_OFFICE_POS = PHASE6_CONSTRUCTION_CONFIG.agentSettings.officePos;
export const CCTV_ZONES = PHASE6_LAW_CONFIG.cctvZones;

const ZONE_GOV_OWNER: Record<ZoneId, { id: string; name: string }> = {
  cicalengka: { id: 'npc_pemdes_cicalengka', name: 'Pemerintah Desa Cicalengka' },
  rancaekek: { id: 'npc_kecamatan_rancaekek', name: 'Kecamatan Rancaekek' },
  bandung: { id: 'npc_pemkot_bandung', name: 'Pemkot Bandung' },
  nagreg: { id: 'npc_pemdes_nagreg', name: 'Pemerintah Desa Nagreg' },
};

export const INITIAL_LAND_PLOTS_DATA: LandPlotDoc[] = PHASE6_LAND_CONFIG.plots.map((p) => {
  const zone: ZoneId = (p.zone as ZoneId) || 'cicalengka';
  const gov = ZONE_GOV_OWNER[zone] ?? ZONE_GOV_OWNER.cicalengka;
  return {
    id: p.id,
    name: p.name,
    areaTag: p.areaTag,
    zone,
    position: { ...p.position },
    rotationY: p.rotationY ?? 0,
    size: { ...p.size },
    roadAccess: p.roadAccess,
    zoning: p.zoning,
    price: p.price,
    ownerId: gov.id,
    ownerType: 'npc',
    ownerName: gov.name,
    imbStatus: 'none',
    imbSubmittedAtMs: null,
    imbReadyAtMs: null,
    constructionId: null,
    builtPropertyId: null,
    status: 'available',
  };
});

export const TICKET_BOOTH_POS: Record<ZoneId, { x: number; z: number }> = {
  ...LAYOUT_DATA.anchors.ticketBooth,
};

export const KONTRAKAN_POSITIONS = (
  ['kontrakan_1', 'kontrakan_2', 'kontrakan_3', 'kontrakan_4', 'kontrakan_5'] as const
).map((id) => {
  const lot = getLotById(id);
  return {
    id: lot.id,
    label: lot.label,
    x: lot.position.x,
    z: lot.position.z,
  };
});

export const ALUN_ALUN_POS = { ...LAYOUT_DATA.anchors.alunAlunCenter };

// Lokasi kerja di zona tujuan kereta
export const FACTORY_RANCAEKEK_POS = { x: 18, z: -14 };
export const SCHOOL_BANDUNG_POS = { x: -18, z: -12 };

export const INTERACT_RADIUS_METERS = interactionLocationsJson.interactRadiusMeters;
export const INTERACT_HYSTERESIS_METERS = interactionLocationsJson.hysteresisMeters;
export const NPC_INTERACT_RADIUS_METERS = interactionLocationsJson.npcInteractRadiusMeters;
export const REMOTE_PLAYER_CULL_RADIUS = 50;

export const DEFAULT_GAME_CONFIG: GameConfigDoc = {
  dayDurationMs: 3_600_000,
  epochMs: 1_704_067_200_000,
  hungerDecayPerHour: DEFAULT_DECAY_RATES.hungerDecayPerHour,
  thirstDecayPerHour: DEFAULT_DECAY_RATES.thirstDecayPerHour,
  energyDecayPerHour: DEFAULT_DECAY_RATES.energyDecayPerHour,
  startingMoney: Number(economyJson.startingMoney ?? 100_000),
  policyVersion: EFFECTIVE_POLICY_VERSION,
};

export const FURNITURE_CATALOG: FurnitureCatalogItem[] = [
  {
    id: 'kasur_lipat',
    name: 'Kasur Lipat Busa',
    category: 'bed',
    price: 45000,
    size: { w: 1, d: 2 },
    recoveryBonus: 0.08,
    moodBonus: 2,
    valueBonus: 22500,
    description: 'Kasur praktis hemat ruang untuk tidur lebih nyaman.',
  },
  {
    id: 'tempat_tidur_single',
    name: 'Tempat Tidur Single Kayu',
    category: 'bed',
    price: 95000,
    size: { w: 1, d: 2 },
    recoveryBonus: 0.16,
    moodBonus: 4,
    valueBonus: 47500,
    description: 'Rangka kayu kokoh yang mempercepat pemulihan energi.',
  },
  {
    id: 'tempat_tidur_queen',
    name: 'Tempat Tidur Queen Jati',
    category: 'bed',
    price: 185000,
    size: { w: 2, d: 2 },
    recoveryBonus: 0.28,
    moodBonus: 8,
    valueBonus: 92500,
    description: 'Kasur empuk ukuran luas dengan kualitas tidur maksimal.',
  },
  {
    id: 'meja_kayu',
    name: 'Meja Kayu Minimalis',
    category: 'living',
    price: 55000,
    size: { w: 2, d: 1 },
    recoveryBonus: 0,
    moodBonus: 3,
    valueBonus: 27500,
    description: 'Meja serbaguna untuk makan maupun menata barang.',
  },
  {
    id: 'kursi_santai',
    name: 'Kursi Santai Rotan',
    category: 'living',
    price: 35000,
    size: { w: 1, d: 1 },
    recoveryBonus: 0.04,
    moodBonus: 6,
    valueBonus: 17500,
    description: 'Kursi anyaman nyaman untuk melepas penat sepulang kerja.',
  },
  {
    id: 'tv_led',
    name: 'TV LED 32 Inch',
    category: 'electronics',
    price: 140000,
    size: { w: 2, d: 1 },
    recoveryBonus: 0,
    moodBonus: 12,
    valueBonus: 70000,
    description: 'Hiburan malam di rumah yang mendongkrak mood drastis.',
  },
  {
    id: 'kulkas_mini',
    name: 'Kulkas 1 Pintu',
    category: 'kitchen',
    price: 160000,
    size: { w: 1, d: 1 },
    recoveryBonus: 0,
    moodBonus: 5,
    valueBonus: 80000,
    description: 'Menjaga stok makanan di rumah tetap segar (+10% efek makan).',
  },
  {
    id: 'kompor_gas',
    name: 'Kompor Gas 2 Tungku',
    category: 'kitchen',
    price: 85000,
    size: { w: 1, d: 1 },
    recoveryBonus: 0,
    moodBonus: 4,
    valueBonus: 42500,
    description: 'Memasak bekal di rumah agar lebih hemat dan sehat (+15% efek makan).',
  },
];

const RAW_INITIAL_PROPERTIES_DATA: Array<PropertyDoc & { defaultListingKind: 'rent' | 'sale' }> = [
  ...(initialPropertiesJson.properties as unknown as Array<
    PropertyDoc & { defaultListingKind: 'rent' | 'sale' }
  >),
  // 3 Lapak Pasar Awal Fase 4
  {
    id: 'prop_lapak_pasar_1',
    name: 'Lapak Pasar Sayur Blok A1',
    type: 'lapak_pasar',
    zone: 'cicalengka',
    areaTag: 'pasar',
    ownerId: 'npc_pasar_pengurus',
    ownerType: 'npc',
    ownerName: 'Pengurus Pasar Sehat Cicalengka',
    position: { x: 38, y: 0, z: -20 },
    size: { width: 4, depth: 4 },
    rooms: 1,
    condition: 86,
    facilities: { electricity: true, water: true, internet: false, ac: false },
    defaultListingKind: 'rent',
    baseRent: 22000,
    baseDeposit: 15000,
    baseValue: 260000,
    layout: { gridCols: 4, gridRows: 4, wallColor: '#fef9c3', floorColor: '#cbd5e1' },
    furniture: [],
  },
  {
    id: 'prop_lapak_pasar_2',
    name: 'Lapak Pasar Kuliner Blok B2',
    type: 'lapak_pasar',
    zone: 'cicalengka',
    areaTag: 'pasar',
    ownerId: 'npc_pasar_pengurus',
    ownerType: 'npc',
    ownerName: 'Pengurus Pasar Sehat Cicalengka',
    position: { x: 46, y: 0, z: -20 },
    size: { width: 4, depth: 4 },
    rooms: 1,
    condition: 88,
    facilities: { electricity: true, water: true, internet: false, ac: false },
    defaultListingKind: 'rent',
    baseRent: 26000,
    baseDeposit: 18000,
    baseValue: 295000,
    layout: { gridCols: 4, gridRows: 4, wallColor: '#ffedd5', floorColor: '#cbd5e1' },
    furniture: [],
  },
  {
    id: 'prop_lapak_pasar_3',
    name: 'Lapak Pasar Sembako Blok C1',
    type: 'lapak_pasar',
    zone: 'cicalengka',
    areaTag: 'pasar',
    ownerId: 'npc_pasar_pengurus',
    ownerType: 'npc',
    ownerName: 'Pengurus Pasar Sehat Cicalengka',
    position: { x: 38, y: 0, z: -28 },
    size: { width: 4, depth: 4 },
    rooms: 1,
    condition: 82,
    facilities: { electricity: true, water: false, internet: false, ac: false },
    defaultListingKind: 'rent',
    baseRent: 19000,
    baseDeposit: 15000,
    baseValue: 230000,
    layout: { gridCols: 4, gridRows: 4, wallColor: '#dcfce7', floorColor: '#d6d3d1' },
    furniture: [],
  },
];

export const ZONE_STATION_POS: Record<ZoneId, { x: number; z: number }> = {
  cicalengka: { x: STATION_SPAWN.x, z: STATION_SPAWN.z },
  rancaekek: { x: 0, z: -42 },
  bandung: { x: 0, z: -42 },
  nagreg: { x: 0, z: -42 },
};

export function getStationDistanceForZone(
  zone: ZoneId | string | undefined,
  x: number,
  z: number
): { meters: number; tier: 'dekat' | 'sedang' | 'jauh' } {
  const zKey = (zone || 'cicalengka') as ZoneId;
  const st = ZONE_STATION_POS[zKey] ?? ZONE_STATION_POS.cicalengka;
  const meters = Math.round(distance2D(x, z, st.x, st.z));
  const tier = meters <= 32 ? 'dekat' : meters <= 70 ? 'sedang' : 'jauh';
  return { meters, tier };
}

export const INITIAL_PROPERTIES_DATA: Array<PropertyDoc & { defaultListingKind: 'rent' | 'sale' }> =
  RAW_INITIAL_PROPERTIES_DATA.map((p) => {
    const placement = findLotPlacement(p.id);
    const pos = placement
      ? { x: placement.x, y: p.position.y, z: placement.z }
      : p.position;
    const dist = getStationDistanceForZone(p.zone, pos.x, pos.z);
    return {
      ...p,
      position: pos,
      rotationY: placement?.rotY ?? p.rotationY ?? 0,
      stationDistanceTier: p.stationDistanceTier ?? dist.tier,
    };
  });

export const INITIAL_LISTINGS_DATA: PropertyListingDoc[] = INITIAL_PROPERTIES_DATA.map((p) => {
  const dist = getStationDistanceForZone(p.zone, p.position.x, p.position.z);
  return {
    id: `lst_${p.id}`,
    propertyId: p.id,
    propertyName: p.name,
    propertyType: p.type,
    areaTag: p.areaTag,
    zone: p.zone,
    position: { x: p.position.x, z: p.position.z },
    rotationY: p.rotationY ?? 0,
    rooms: p.rooms,
    condition: p.condition,
    stationDistanceTier: dist.tier,
    stationDistanceMeters: dist.meters,
    ownerId: p.ownerId,
    ownerType: p.ownerType,
    ownerName: p.ownerName,
    kind: p.defaultListingKind,
    price: p.defaultListingKind === 'rent' ? p.baseRent : p.baseValue,
    deposit: p.defaultListingKind === 'rent' ? p.baseDeposit : 0,
    status: 'active',
    createdAtMs: 1_704_067_200_000,
    expiresAtMs: 4_102_444_800_000,
  };
});

export function getZoneId(x: number, z: number): string {
  const gx = Math.floor(x / GRID_ZONE_SIZE);
  const gz = Math.floor(z / GRID_ZONE_SIZE);
  return `z_${gx}_${gz}`;
}

export function distance2D(ax: number, az: number, bx: number, bz: number): number {
  const dx = ax - bx;
  const dz = az - bz;
  return Math.sqrt(dx * dx + dz * dz);
}

