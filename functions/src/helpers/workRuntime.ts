import balanceConfigJson from '../config/balance.json';
import jobsConfigJson from '../config/jobs.json';
import workSystemConfigJson from '../config/workSystem.json';
import { computeEducationWageBonus, isHourWithinSchedule } from './jobRules';
import {
  createInitialMinimarketStationStates,
  getMinimarketConfig,
  normalizeMinimarketStationStates,
  validateMinimarketRestock,
  validateMinimarketServe,
  type MinimarketShelfId,
} from './kasirMinimarketRuntime';
import {
  createInitialLapakStationStates,
  getLapakConfig,
  normalizeLapakStationStates,
  validateLapakRestock,
  validateLapakServe,
  type LapakStallId,
} from './lapakNiagaRuntime';
import {
  createInitialProduksiStationStates,
  getProduksiConfig,
  isProduksiWorkplace,
  normalizeProduksiStationStates,
  validateProduksiCompleteUnit,
  validateProduksiLoadMachine,
  validateProduksiMaintenanceFix,
} from './produksiTeknisRuntime';
import {
  createInitialGuruStationStates,
  getGuruConfig,
  isGuruWorkplace,
  normalizeGuruStationStates,
  validateGuruAssistDesk,
  validateGuruGradeBooks,
  validateGuruIncident,
  validateGuruTeachBoard,
} from './guruKelasRuntime';
import {
  createInitialRuteStationStates,
  getRuteArmadaConfig,
  isRuteArmadaWorkplace,
  normalizeRuteStationStates,
  validateRuteCompleteStop,
  validateRutePickupBatch,
  validateRuteReturnParcel,
} from './ruteArmadaRuntime';
import {
  createInitialPolisiStationStates,
  generatePolisiSpktCase,
  generatePolisiTkpTask,
  generatePolisiTrafficTask,
  getPolisiConfig,
  getPolisiIndoorCoords,
  isPolisiWorkplace,
  normalizePolisiSpktCase,
  normalizePolisiStationStates,
  normalizePolisiTkpTask,
  normalizePolisiTrafficTask,
  validatePolisiCellCheck,
  validatePolisiEquipGear,
  validatePolisiFieldIncident,
  validatePolisiSpktService,
  validatePolisiTrafficStop,
} from './polisiPatroliRuntime';
import {
  createInitialPropertiStationStates,
  generateGedungSateArchiveTask,
  generatePropertiClientBrief,
  getPropertiConfig,
  getPropertiIndoorCoords,
  isPropertiWorkplace,
  normalizeGedungSateArchive,
  normalizePropertiClientBrief,
  normalizePropertiStationStates,
  normalizePropertiTour,
  validateGedungSateArchive,
  validatePropertiBriefAndPickFile,
  validatePropertiInspectPoint,
  validatePropertiValuationAndClose,
} from './administrasiPropertiRuntime';
import { getGameDayAndHour } from './vitals';

export type WorkMode = 'legacy' | 'embodied';

export type WorkRuntimeFamily =
  | 'kasir_toko'
  | 'lapak_niaga'
  | 'rute_armada'
  | 'produksi_teknis'
  | 'guru_kelas'
  | 'polisi_patroli'
  | 'administrasi_properti';

export type WorkSessionMode = 'active' | 'break' | 'completed' | 'abandoned';
export type WorkSessionStatus = 'working' | 'awaiting_claim' | 'claimed' | 'abandoned';

export interface WorkEventInput {
  eventId: string;
  type: string;
  unitKey?: string | null;
  occurredAtMs?: number;
  quality?: number; // 0..100
  isError?: boolean;
  cashDelta?: number; // Perubahan laci kas atau COD
  codCollected?: number;
  codDeposited?: number;
  incidentResolved?: boolean;
  stationId?: string | null;
  coords?: { x: number; z: number; interiorId?: string | null };
  payload?: Record<string, unknown>;
}

export interface WorkCounters {
  unitsDone: number;
  qualitySum: number;
  qualityCount: number;
  errors: number;
  incidentsResolved: number;
  unitBreakdown: Record<string, number>;
}

export interface WorkSessionState {
  uid: string;
  sessionId: string;
  jobId: string;
  jobTitle: string;
  runtimeFamily: WorkRuntimeFamily;
  workplaceId: string;
  zone: string;
  workMode: WorkMode;
  mode: WorkSessionMode;
  status: WorkSessionStatus;
  startedAtMs: number;
  clockInAtMs: number;
  lastActiveAtMs: number;
  lastEventAtMs: number;
  breakStartedAtMs: number | null;
  totalBreakMs: number;
  breaksUsed: number;
  activeWorkMs: number;
  seed: number;
  slotKey: string;
  queuePointer: number;
  state: Record<string, unknown>;
  counters: WorkCounters;
  drawerCash: number;
  codCash: number;
  assignedVehicleId: string | null;
  processedEventIds: string[];
  claimedUnitKeys: string[];
  wagePreview: WageBreakdown;
  claimedAtMs: number | null;
  isTraining?: boolean;
  version: number;
  updatedAtMs: number;
}

export interface WorkplaceClaimEntry {
  uid: string;
  sessionId: string;
  claimedAtMs: number;
  completedAtMs?: number | null;
  status: 'claimed' | 'completed';
}

export interface WorkplaceState {
  workplaceId: string;
  zone: string;
  slotKey: string;
  seed: number;
  queueCursor: number;
  claimedUnits: Record<string, WorkplaceClaimEntry>;
  stationStates: Record<string, Record<string, unknown>>;
  activeWorkerUids: string[];
  version: number;
  updatedAtMs: number;
}

export interface WorkplaceSlotContext {
  dayIndex: number;
  gameHour: number;
  slotIndex: number;
  slotKey: string;
  seed: number;
}

export interface WageBreakdown {
  activeMinutes: number;
  activeTimePay: number;
  unitPayTotal: number;
  qualityBonus: number;
  errorPenalty: number;
  shiftWindowBonusPay: number;
  grossBeforeMods: number;
  rankMultiplier: number;
  vehicleBonusRate: number;
  vehicleBonusPay: number;
  educationBonusRate?: number;
  educationBonusPay?: number;
  vitalsPayMultiplier: number;
  grossTotal: number;
  incomeTax: number;
  netPay: number;
  qualityScore: number;
  isAfkZeroPay: boolean;
}

export interface ResolvedFamilyConfig {
  label: string;
  activeMinutePay: number;
  maxActiveMinutes: number;
  qualityBonusMax: number;
  errorPenalty: number;
  expectedUnitsPerShift: number;
  unitPay: Record<string, number>;
  allowedEvents: string[];
  unitIncrementEvents: string[];
  shiftWindows: Array<{
    id: string;
    label: string;
    startHour: number;
    endHour: number;
    payBonusRate: number;
  }>;
}

export interface JobWorkConfigResolved {
  jobId: string;
  jobTitle: string;
  workMode: WorkMode;
  runtimeFamily: WorkRuntimeFamily;
  workplaceId: string;
  zone: string;
  energyCost: number;
  hygieneCost: number;
  minDurationSec: number;
  requiredSkills?: Record<string, number>;
  skillGain: Record<string, number>;
  family: ResolvedFamilyConfig;
}

export interface DeterministicQueueUnit {
  unitIndex: number;
  unitKey: string;
  npcName: string;
  variant: string;
  label: string;
  itemCount: number;
  expectedAction: string;
  isUnexpectedEvent: boolean;
  unexpectedType: string | null;
}

export const WORK_SYSTEM_VERSION = 1;
const DEFAULT_DAY_DURATION_MS = Number(balanceConfigJson.timeScale.gameDayDurationMs ?? 3_600_000);
const DEFAULT_EPOCH_MS = 1_704_067_200_000;

const NPC_FIRST_NAMES = [
  'Teh Rina',
  'Kang Asep',
  'Bu Yeti',
  'Pak Dedi',
  'Neng Sinta',
  'Mang Ujang',
  'Teh Wulan',
  'Kang Ilham',
  'Pak Hendra',
  'Bu Lilis',
  'Neng Fitri',
  'Kang Riki',
];

export function hashWorkplaceSeed(workplaceId: string, dayIndex: number, slotIndex: number): number {
  const input = `${workplaceId}:${dayIndex}:${slotIndex}`;
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createSeededRng(seed: number, salt = 0): () => number {
  let state = (seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getWorkplaceSlotContext(
  workplaceId: string,
  nowMs: number,
  dayDurationMs = DEFAULT_DAY_DURATION_MS,
  epochMs = DEFAULT_EPOCH_MS
): WorkplaceSlotContext {
  const { dayIndex, gameHour } = getGameDayAndHour(nowMs, dayDurationMs, epochMs);
  const slotHours = Math.max(1, Number(workSystemConfigJson.timeSlotHours ?? 4));
  const slotIndex = Math.floor(gameHour / slotHours);
  const slotKey = `d${dayIndex}_s${slotIndex}`;
  const seed = hashWorkplaceSeed(workplaceId, dayIndex, slotIndex);
  return { dayIndex, gameHour, slotIndex, slotKey, seed };
}

export function getIndoorWorkstationCoords(
  workplaceId: string
): Record<string, { x: number; z: number }> | null {
  if (workplaceId === 'minimarket') {
    return workSystemConfigJson.kasirMinimarket.stations as Record<string, { x: number; z: number }>;
  }
  const kasirVariants = (workSystemConfigJson as unknown as {
    kasirTokoVariants?: Record<string, { stations?: Record<string, { x: number; z: number }> }>;
  }).kasirTokoVariants;
  if (kasirVariants?.[workplaceId]?.stations) {
    return kasirVariants[workplaceId].stations!;
  }
  if (workplaceId === 'pasar') {
    return workSystemConfigJson.lapakNiaga.pasar.stations as Record<string, { x: number; z: number }>;
  }
  if (workplaceId === 'kios_oleh_oleh_nagreg') {
    return workSystemConfigJson.lapakNiaga.kios_oleh_oleh_nagreg.stations as Record<
      string,
      { x: number; z: number }
    >;
  }
  if (workplaceId === 'factory_rancaekek') {
    return workSystemConfigJson.produksiTeknis.factory_rancaekek.stations as Record<
      string,
      { x: number; z: number }
    >;
  }
  if (workplaceId === 'gudang_ekspedisi_rancaekek') {
    return workSystemConfigJson.produksiTeknis.gudang_ekspedisi_rancaekek.stations as Record<
      string,
      { x: number; z: number }
    >;
  }
  if (workplaceId === 'bengkel_nagreg') {
    return workSystemConfigJson.produksiTeknis.bengkel_nagreg.stations as Record<
      string,
      { x: number; z: number }
    >;
  }
  if (workplaceId === 'school_bandung' || workplaceId === 'sekolah') {
    return workSystemConfigJson.guruKelas.stations as Record<string, { x: number; z: number }>;
  }
  if (isPolisiWorkplace(workplaceId)) {
    return getPolisiIndoorCoords();
  }
  if (isPropertiWorkplace(workplaceId)) {
    return getPropertiIndoorCoords(workplaceId);
  }
  return null;
}

export function resolveJobWorkConfig(jobId: string, bizType?: string | null): JobWorkConfigResolved {
  const rules = workSystemConfigJson;
  if (jobId.startsWith('biz_')) {
    const isService = bizType === 'bengkel' || bizType === 'jasa';
    const runtimeFamily: WorkRuntimeFamily = isService ? 'lapak_niaga' : 'kasir_toko';
    const familyRaw = (rules.families as Record<string, ResolvedFamilyConfig>)[runtimeFamily];
    return {
      jobId,
      jobTitle: isService ? 'Staf Layanan Bisnis' : 'Kasir Bisnis',
      workMode: 'embodied',
      runtimeFamily,
      workplaceId: `biz_${jobId.slice(4)}`,
      zone: 'cicalengka',
      energyCost: 14,
      hygieneCost: 6,
      minDurationSec: 20,
      requiredSkills: {},
      skillGain: { komunikasi: 1, hitung: 1 },
      family: familyRaw,
    };
  }

  const jobEntry = jobsConfigJson.jobs.find((j) => j.id === jobId) as
    | (typeof jobsConfigJson.jobs)[number] & {
        workMode?: WorkMode;
        runtimeFamily?: WorkRuntimeFamily;
        workplaceId?: string;
      }
    | undefined;

  const runtimeFamily: WorkRuntimeFamily = jobEntry?.runtimeFamily ?? 'kasir_toko';
  const baseFamily = (rules.families as Record<string, ResolvedFamilyConfig>)[runtimeFamily];
  const override = (rules.jobOverrides as Record<string, Partial<ResolvedFamilyConfig>>)[jobId] || {};

  const mergedFamily: ResolvedFamilyConfig = {
    ...baseFamily,
    ...override,
    unitPay: {
      ...baseFamily.unitPay,
      ...(override.unitPay || {}),
    },
  };

  return {
    jobId,
    jobTitle: jobEntry?.title ?? jobId,
    workMode: (jobEntry?.workMode as WorkMode) ?? 'legacy',
    runtimeFamily,
    workplaceId: jobEntry?.workplaceId ?? 'minimarket',
    zone: jobEntry?.zone ?? 'cicalengka',
    energyCost: Number(jobEntry?.energyCost ?? 18),
    hygieneCost: Number(jobEntry?.hygieneCost ?? 8),
    minDurationSec: Number(jobEntry?.minDurationSec ?? 25),
    requiredSkills: (jobEntry?.requiredSkills as unknown as Record<string, number>) ?? {},
    skillGain: (jobEntry?.skillGain as unknown as Record<string, number>) ?? { hitung: 1, komunikasi: 1 },
    family: mergedFamily,
  };
}

export function generateDeterministicQueueUnits(params: {
  workplaceId: string;
  runtimeFamily: WorkRuntimeFamily;
  seed: number;
  startCursor?: number;
  count?: number;
}): DeterministicQueueUnit[] {
  const start = Math.max(0, Math.floor(params.startCursor ?? 0));
  const count = Math.max(1, Math.min(20, Math.floor(params.count ?? 8)));
  const units: DeterministicQueueUnit[] = [];

  for (let offset = 0; offset < count; offset++) {
    const unitIndex = start + offset;
    const rng = createSeededRng(params.seed, unitIndex + 101);
    const npcName = NPC_FIRST_NAMES[Math.floor(rng() * NPC_FIRST_NAMES.length)];
    const roll = rng();
    const isUnexpectedEvent = roll > 0.72;
    const itemCount = 2 + Math.floor(rng() * 4);

    let variant = 'reguler';
    let label = `Pelanggan #${unitIndex + 1}`;
    let expectedAction = 'serve_customer';
    let unexpectedType: string | null = null;

    if (params.runtimeFamily === 'kasir_toko') {
      variant = roll < 0.45 ? 'tunai' : roll < 0.75 ? 'qris' : 'barang_cacat';
      label = `${npcName} (${itemCount} barang)`;
      expectedAction = 'serve_customer';
      if (isUnexpectedEvent) {
        unexpectedType = roll > 0.88 ? 'rak_kosong' : 'barang_penyok';
      }
    } else if (params.runtimeFamily === 'lapak_niaga') {
      const isNagreg = params.workplaceId === 'kios_oleh_oleh_nagreg';
      variant = roll < 0.5 ? 'eceran' : 'tawar_menawar';
      label = isNagreg ? `${npcName} — Oleh-Oleh & Kopi` : `${npcName} — Pesanan Pasar`;
      expectedAction = 'serve_buyer';
      if (isUnexpectedEvent) {
        unexpectedType = roll > 0.86 ? (isNagreg ? 'kemasan_rusak' : 'sayur_busuk') : 'pembeli_cerewet';
      }
    } else if (params.runtimeFamily === 'rute_armada') {
      variant = roll < 0.35 ? 'cod' : roll < 0.7 ? 'fragile' : 'reguler';
      if (params.workplaceId === 'pangkalan_ojek') {
        label = `Order Ojol #${unitIndex + 1} · ${npcName}`;
        expectedAction = 'complete_route_stop';
        unexpectedType = isUnexpectedEvent ? 'penumpang_salah_halte' : null;
      } else if (params.workplaceId === 'terminal_angkot') {
        label = `Trayek Halte #${unitIndex + 1} · ${npcName}`;
        expectedAction = 'complete_route_stop';
        unexpectedType = isUnexpectedEvent ? 'penumpang_salah_halte' : null;
      } else if (params.workplaceId === 'pasar_grosir') {
        label = `Muatan Kargo #${unitIndex + 1} · ${npcName}`;
        expectedAction = 'complete_route_stop';
        unexpectedType = isUnexpectedEvent ? 'muatan_geser' : null;
      } else {
        label = `Paket #${unitIndex + 1} · ${npcName}`;
        expectedAction = 'deliver_parcel';
        if (isUnexpectedEvent) {
          unexpectedType = roll > 0.87 ? 'rumah_kosong' : 'cod_uang_besar';
        }
      }
    } else if (params.runtimeFamily === 'produksi_teknis') {
      variant = roll < 0.5 ? 'kain_katun' : 'kain_denim';
      label = `Batch Produksi #${unitIndex + 1}`;
      expectedAction = 'produce_textile_unit';
      if (isUnexpectedEvent) {
        unexpectedType = roll > 0.85 ? 'boiler_overheat' : 'benang_macet';
      }
    } else if (params.runtimeFamily === 'guru_kelas') {
      variant = roll < 0.5 ? 'matematika' : 'bahasa_ips';
      label = `Sesi Belajar #${unitIndex + 1} (${npcName})`;
      expectedAction = 'assist_student_desk';
      if (isUnexpectedEvent) {
        unexpectedType = roll > 0.85 ? 'murid_mengantuk' : 'papan_penuh';
      }
    } else if (params.runtimeFamily === 'polisi_patroli') {
      variant = roll < 0.5 ? 'radar_kecepatan' : 'tkp_warga';
      label = `Tugas Regu #${unitIndex + 1}`;
      expectedAction = roll < 0.5 ? 'resolve_traffic_stop' : 'resolve_field_incident';
      if (isUnexpectedEvent) {
        unexpectedType = 'indikasi_suap';
      }
    } else {
      variant = roll < 0.5 ? 'kontrakan' : 'ruko';
      label = `Klien ${npcName} #${unitIndex + 1}`;
      expectedAction = 'propose_valuation_and_close';
      if (isUnexpectedEvent) {
        unexpectedType = 'kerusakan_tersembunyi';
      }
    }

    units.push({
      unitIndex,
      unitKey: `${params.workplaceId}_u${unitIndex}`,
      npcName,
      variant,
      label,
      itemCount,
      expectedAction,
      isUnexpectedEvent,
      unexpectedType,
    });
  }

  return units;
}

export class JobRuntime {
  private static isKasirTokoWorkplace(workplaceId: string): boolean {
    return workplaceId === 'minimarket' || workplaceId === 'ruko_dangdeur' || workplaceId === 'koridor_braga';
  }

  private static isLapakNiagaWorkplace(workplaceId: string): boolean {
    return workplaceId === 'pasar' || workplaceId === 'kios_oleh_oleh_nagreg';
  }

  static createWorkplaceState(
    workplaceId: string,
    zone: string,
    slot: WorkplaceSlotContext,
    nowMs: number,
    runtimeFamily?: WorkRuntimeFamily
  ): WorkplaceState {
    const stationStates: Record<string, Record<string, unknown>> = {};
    if (this.isKasirTokoWorkplace(workplaceId) || (workplaceId.startsWith('biz_') && runtimeFamily === 'kasir_toko')) {
      stationStates[workplaceId] = createInitialMinimarketStationStates() as unknown as Record<string, unknown>;
    } else if (
      this.isLapakNiagaWorkplace(workplaceId) ||
      (workplaceId.startsWith('biz_') && runtimeFamily === 'lapak_niaga')
    ) {
      stationStates[workplaceId] = createInitialLapakStationStates() as unknown as Record<string, unknown>;
    } else if (isProduksiWorkplace(workplaceId)) {
      stationStates[workplaceId] = createInitialProduksiStationStates(workplaceId) as unknown as Record<
        string,
        unknown
      >;
    } else if (isGuruWorkplace(workplaceId)) {
      stationStates[workplaceId] = createInitialGuruStationStates(
        workplaceId,
        slot.seed,
        0
      ) as unknown as Record<string, unknown>;
    } else if (isRuteArmadaWorkplace(workplaceId)) {
      stationStates[workplaceId] = createInitialRuteStationStates(workplaceId) as unknown as Record<
        string,
        unknown
      >;
    } else if (isPolisiWorkplace(workplaceId)) {
      stationStates[workplaceId] = createInitialPolisiStationStates() as unknown as Record<
        string,
        unknown
      >;
    } else if (isPropertiWorkplace(workplaceId)) {
      stationStates[workplaceId] = createInitialPropertiStationStates() as unknown as Record<
        string,
        unknown
      >;
    }
    return {
      workplaceId,
      zone,
      slotKey: slot.slotKey,
      seed: slot.seed,
      queueCursor: 0,
      claimedUnits: {},
      stationStates,
      activeWorkerUids: [],
      version: WORK_SYSTEM_VERSION,
      updatedAtMs: nowMs,
    };
  }

  static syncWorkplaceSlot(
    workplace: WorkplaceState | null | undefined,
    workplaceId: string,
    zone: string,
    slot: WorkplaceSlotContext,
    nowMs: number,
    runtimeFamily?: WorkRuntimeFamily
  ): WorkplaceState {
    if (!workplace || workplace.slotKey !== slot.slotKey) {
      return this.createWorkplaceState(workplaceId, zone, slot, nowMs, runtimeFamily);
    }
    const maxClaims = Number(workSystemConfigJson.sessionRules.maxClaimedUnitsInWorkplace ?? 24);
    const claimEntries = Object.entries(workplace.claimedUnits || {});
    let prunedClaims = workplace.claimedUnits || {};
    if (claimEntries.length > maxClaims) {
      claimEntries.sort((a, b) => Number(b[1]?.claimedAtMs || 0) - Number(a[1]?.claimedAtMs || 0));
      prunedClaims = Object.fromEntries(claimEntries.slice(0, maxClaims));
    }

    const stationStates: Record<string, Record<string, unknown>> = {
      ...(workplace.stationStates || {}),
    };
    if (this.isKasirTokoWorkplace(workplaceId) || (workplaceId.startsWith('biz_') && runtimeFamily === 'kasir_toko')) {
      stationStates[workplaceId] = normalizeMinimarketStationStates(
        stationStates[workplaceId]
      ) as unknown as Record<string, unknown>;
    } else if (
      this.isLapakNiagaWorkplace(workplaceId) ||
      (workplaceId.startsWith('biz_') && runtimeFamily === 'lapak_niaga')
    ) {
      stationStates[workplaceId] = normalizeLapakStationStates(
        stationStates[workplaceId]
      ) as unknown as Record<string, unknown>;
    } else if (isProduksiWorkplace(workplaceId)) {
      stationStates[workplaceId] = normalizeProduksiStationStates(
        stationStates[workplaceId],
        workplaceId
      ) as unknown as Record<string, unknown>;
    } else if (isGuruWorkplace(workplaceId)) {
      stationStates[workplaceId] = normalizeGuruStationStates(
        stationStates[workplaceId],
        workplaceId,
        workplace.seed || slot.seed,
        0
      ) as unknown as Record<string, unknown>;
    } else if (isRuteArmadaWorkplace(workplaceId)) {
      stationStates[workplaceId] = normalizeRuteStationStates(
        stationStates[workplaceId],
        workplaceId
      ) as unknown as Record<string, unknown>;
    } else if (isPolisiWorkplace(workplaceId)) {
      stationStates[workplaceId] = normalizePolisiStationStates(
        stationStates[workplaceId]
      ) as unknown as Record<string, unknown>;
    } else if (isPropertiWorkplace(workplaceId)) {
      stationStates[workplaceId] = normalizePropertiStationStates(
        stationStates[workplaceId]
      ) as unknown as Record<string, unknown>;
    }

    return {
      ...workplace,
      claimedUnits: prunedClaims,
      stationStates,
      activeWorkerUids: Array.isArray(workplace.activeWorkerUids) ? workplace.activeWorkerUids : [],
      updatedAtMs: nowMs,
    };
  }

  static registerWorkerInWorkplace(workplace: WorkplaceState, uid: string, nowMs: number): WorkplaceState {
    const maxWorkers = Number(workSystemConfigJson.sessionRules.maxActiveWorkersPerWorkplace ?? 12);
    const existing = Array.isArray(workplace.activeWorkerUids) ? workplace.activeWorkerUids : [];
    const next = existing.includes(uid)
      ? existing
      : [...existing.slice(-(maxWorkers - 1)), uid];
    return {
      ...workplace,
      activeWorkerUids: next,
      updatedAtMs: nowMs,
    };
  }

  static unregisterWorkerFromWorkplace(workplace: WorkplaceState, uid: string, nowMs: number): WorkplaceState {
    const existing = Array.isArray(workplace.activeWorkerUids) ? workplace.activeWorkerUids : [];
    return {
      ...workplace,
      activeWorkerUids: existing.filter((x) => x !== uid),
      updatedAtMs: nowMs,
    };
  }

  static createInitialSession(params: {
    uid: string;
    sessionId: string;
    jobConfig: JobWorkConfigResolved;
    slot: WorkplaceSlotContext;
    assignedVehicleId?: string | null;
    rankIndex?: number;
    activeWorkerCount?: number;
    skills?: Record<string, number>;
    isTraining?: boolean;
    nowMs: number;
  }): WorkSessionState {
    const emptyCounters: WorkCounters = {
      unitsDone: 0,
      qualitySum: 0,
      qualityCount: 0,
      errors: 0,
      incidentsResolved: 0,
      unitBreakdown: {},
    };
    const isEmbodiedKasir =
      params.jobConfig.workMode === 'embodied' && params.jobConfig.runtimeFamily === 'kasir_toko';
    const isEmbodiedLapak =
      params.jobConfig.workMode === 'embodied' && params.jobConfig.runtimeFamily === 'lapak_niaga';
    const isEmbodiedProduksi =
      params.jobConfig.workMode === 'embodied' && params.jobConfig.runtimeFamily === 'produksi_teknis';
    const isEmbodiedGuru =
      params.jobConfig.workMode === 'embodied' && params.jobConfig.runtimeFamily === 'guru_kelas';
    const isEmbodiedRute =
      params.jobConfig.workMode === 'embodied' && params.jobConfig.runtimeFamily === 'rute_armada';
    const isEmbodiedPolisi =
      params.jobConfig.workMode === 'embodied' && params.jobConfig.runtimeFamily === 'polisi_patroli';
    const isEmbodiedProperti =
      params.jobConfig.workMode === 'embodied' && params.jobConfig.runtimeFamily === 'administrasi_properti';
    const mkCfg = getMinimarketConfig();
    const initialDrawerCash = isEmbodiedKasir ? Number(mkCfg.startingDrawerCash ?? 150_000) : 0;
    const initialState: Record<string, unknown> = isEmbodiedKasir
      ? {
          stage: 'clocked_in',
          carryingItem: null,
          startingDrawerCash: initialDrawerCash,
          expectedDrawerCash: initialDrawerCash,
          cashSalesTotal: 0,
          qrisSalesTotal: 0,
          drawerDiscrepancy: 0,
          drawerSettled: false,
          drawerAudited: false,
          rankIndex: Number(params.rankIndex ?? 0),
          activeWorkerCount: Number(params.activeWorkerCount ?? 1),
        }
      : isEmbodiedLapak
        ? {
            stage: 'clocked_in',
            carryingItem: null,
            cashSalesTotal: 0,
            wasteSortedTotal: 0,
            bulkOrdersCompleted: 0,
            rankIndex: Number(params.rankIndex ?? 0),
            activeWorkerCount: Number(params.activeWorkerCount ?? 1),
          }
        : isEmbodiedProduksi
          ? {
              stage: 'clocked_in',
              carryingItem: null,
              unitsProducedTotal: 0,
              exportPalletCount: 0,
              rejectBinCount: 0,
              conveyorCalibrated: false,
              rankIndex: Number(params.rankIndex ?? 0),
              activeWorkerCount: Number(params.activeWorkerCount ?? 1),
            }
          : isEmbodiedGuru
            ? {
                stage: 'clocked_in',
                carryingItem: null,
                lessonsCompleted: 0,
                desksAssistedTotal: 0,
                lastClassFocusAvg: 85,
                rankIndex: Number(params.rankIndex ?? 0),
                activeWorkerCount: Number(params.activeWorkerCount ?? 1),
              }
            : isEmbodiedRute
              ? {
                  stage: 'clocked_in',
                  carryingItem: null,
                  ruteBatch: null,
                  batchesCompleted: 0,
                  stopsCompletedTotal: 0,
                  returnedParcelsTotal: 0,
                  codCollectedTotal: 0,
                  codSettledTotal: 0,
                  rankIndex: Number(params.rankIndex ?? 0),
                  activeWorkerCount: Number(params.activeWorkerCount ?? 1),
                }
              : isEmbodiedPolisi
                ? {
                    stage: 'clocked_in',
                    carryingItem: null,
                    gearEquipped: false,
                    integrityScore: 100,
                    bribesAccepted: 0,
                    spktIndex: 0,
                    trafficIndex: 0,
                    tkpIndex: 0,
                    spktCase: generatePolisiSpktCase({
                      seed: params.slot.seed,
                      caseIndex: 0,
                      rankIndex: Number(params.rankIndex ?? 0),
                    }),
                    trafficTask: generatePolisiTrafficTask({
                      seed: params.slot.seed,
                      trafficIndex: 0,
                      rankIndex: Number(params.rankIndex ?? 0),
                    }),
                    tkpTask: generatePolisiTkpTask({
                      seed: params.slot.seed,
                      tkpIndex: 0,
                      rankIndex: Number(params.rankIndex ?? 0),
                    }),
                    rankIndex: Number(params.rankIndex ?? 0),
                    activeWorkerCount: Number(params.activeWorkerCount ?? 1),
                  }
                : isEmbodiedProperti
                  ? {
                      stage: 'clocked_in',
                      carryingItem: null,
                      unitIndex: 0,
                      propertiClientBrief:
                        params.jobConfig.workplaceId === 'kantor_agen'
                          ? generatePropertiClientBrief({
                              seed: params.slot.seed,
                              unitIndex: 0,
                              rankIndex: Number(params.rankIndex ?? 0),
                            })
                          : null,
                      propertiTour: null,
                      gedungSateArchive:
                        params.jobConfig.workplaceId === 'gedung_sate'
                          ? generateGedungSateArchiveTask({
                              seed: params.slot.seed,
                              unitIndex: 0,
                              rankIndex: Number(params.rankIndex ?? 0),
                            })
                          : null,
                      rankIndex: Number(params.rankIndex ?? 0),
                      activeWorkerCount: Number(params.activeWorkerCount ?? 1),
                    }
                  : {
                      stage: 'clocked_in',
                      carryingItem: null,
                      rankIndex: Number(params.rankIndex ?? 0),
                    };

    const baseSession: WorkSessionState = {
      uid: params.uid,
      sessionId: params.sessionId,
      jobId: params.jobConfig.jobId,
      jobTitle: params.jobConfig.jobTitle,
      runtimeFamily: params.jobConfig.runtimeFamily,
      workplaceId: params.jobConfig.workplaceId,
      zone: params.jobConfig.zone,
      workMode: params.jobConfig.workMode,
      mode: 'active',
      status: 'working',
      startedAtMs: params.nowMs,
      clockInAtMs: params.nowMs,
      lastActiveAtMs: params.nowMs,
      lastEventAtMs: params.nowMs,
      breakStartedAtMs: null,
      totalBreakMs: 0,
      breaksUsed: 0,
      activeWorkMs: 0,
      seed: params.slot.seed,
      slotKey: params.slot.slotKey,
      queuePointer: 0,
      state: initialState,
      counters: emptyCounters,
      drawerCash: initialDrawerCash,
      codCash: 0,
      assignedVehicleId: params.assignedVehicleId ?? null,
      processedEventIds: [],
      claimedUnitKeys: [],
      wagePreview: {
        activeMinutes: 0,
        activeTimePay: 0,
        unitPayTotal: 0,
        qualityBonus: 0,
        errorPenalty: 0,
        shiftWindowBonusPay: 0,
        grossBeforeMods: 0,
        rankMultiplier: 1,
        vehicleBonusRate: 0,
        vehicleBonusPay: 0,
        educationBonusRate: 0,
        educationBonusPay: 0,
        vitalsPayMultiplier: 1,
        grossTotal: 0,
        incomeTax: 0,
        netPay: 0,
        qualityScore: 0,
        isAfkZeroPay: true,
      },
      claimedAtMs: null,
      isTraining: Boolean(params.isTraining),
      version: WORK_SYSTEM_VERSION,
      updatedAtMs: params.nowMs,
    };

    baseSession.wagePreview = this.computeWageBreakdown({
      session: baseSession,
      jobConfig: params.jobConfig,
      nowMs: params.nowMs,
      rankIndex: params.rankIndex,
      activeWorkerCount: params.activeWorkerCount,
      skills: params.skills,
    });
    return baseSession;
  }

  static computeWageBreakdown(params: {
    session: WorkSessionState;
    jobConfig: JobWorkConfigResolved;
    nowMs: number;
    bizWagePerCycle?: number;
    rankMultiplier?: number;
    rankIndex?: number;
    activeWorkerCount?: number;
    vehicleBonusRate?: number;
    educationBonusRate?: number;
    skills?: Record<string, number>;
    vitalsPayMultiplier?: number;
    incomeTaxRate?: number;
    dayDurationMs?: number;
  }): WageBreakdown {
    const rules = workSystemConfigJson.sessionRules;
    const fam = params.jobConfig.family;
    const minUnits = Number(rules.minUnitsForAnyPay ?? 1);
    const counters = params.session.counters;

    const qualityScore =
      counters.unitsDone <= 0
        ? 0
        : counters.qualityCount > 0
          ? Math.max(0, Math.min(100, Math.round(counters.qualitySum / counters.qualityCount)))
          : Math.max(0, Math.min(100, 100 - counters.errors * 15));

    const isAfkZeroPay = counters.unitsDone < minUnits;
    const rankMultiplier = Math.max(1, Number(params.rankMultiplier ?? 1));
    const vehicleBonusRate = Math.max(0, Number(params.vehicleBonusRate ?? 0));
    const educationBonusRate =
      typeof params.educationBonusRate === 'number'
        ? Math.max(0, Math.min(0.85, Number(params.educationBonusRate)))
        : computeEducationWageBonus({
            requiredSkills: params.jobConfig.requiredSkills,
            skillGain: params.jobConfig.skillGain,
            skills: params.skills,
          }).bonusRate;
    const vitalsPayMultiplier = Math.max(0.2, Number(params.vitalsPayMultiplier ?? 1));
    const incomeTaxRate = Math.max(0, Number(params.incomeTaxRate ?? 0.05));

    if (params.session.isTraining) {
      return {
        activeMinutes: Math.round((params.session.activeWorkMs / 60_000) * 100) / 100,
        activeTimePay: 0,
        unitPayTotal: 0,
        qualityBonus: 0,
        errorPenalty: 0,
        shiftWindowBonusPay: 0,
        grossBeforeMods: 0,
        rankMultiplier,
        vehicleBonusRate,
        vehicleBonusPay: 0,
        educationBonusRate,
        educationBonusPay: 0,
        vitalsPayMultiplier,
        grossTotal: 0,
        incomeTax: 0,
        netPay: 0,
        qualityScore,
        isAfkZeroPay: false,
      };
    }

    if (isAfkZeroPay) {
      return {
        activeMinutes: Math.round((params.session.activeWorkMs / 60_000) * 100) / 100,
        activeTimePay: 0,
        unitPayTotal: 0,
        qualityBonus: 0,
        errorPenalty: 0,
        shiftWindowBonusPay: 0,
        grossBeforeMods: 0,
        rankMultiplier,
        vehicleBonusRate,
        vehicleBonusPay: 0,
        educationBonusRate,
        educationBonusPay: 0,
        vitalsPayMultiplier,
        grossTotal: 0,
        incomeTax: 0,
        netPay: 0,
        qualityScore,
        isAfkZeroPay: true,
      };
    }

    const activeMinutesRaw = Math.min(fam.maxActiveMinutes, params.session.activeWorkMs / 60_000);
    const activeMinutes = Math.round(activeMinutesRaw * 100) / 100;
    const activeTimePay = Math.round(activeMinutes * fam.activeMinutePay);

    let unitPayTotal = 0;
    for (const [evtType, qty] of Object.entries(counters.unitBreakdown || {})) {
      const rate = Number(fam.unitPay[evtType] ?? 0);
      if (rate > 0 && Number(qty) > 0) {
        unitPayTotal += rate * Number(qty);
      }
    }

    // Jika karyawan bisnis pemain, skalakan upah dasar terhadap wagePerCycle
    if (params.jobConfig.jobId.startsWith('biz_') && typeof params.bizWagePerCycle === 'number') {
      const bizScale = Math.max(0.5, Math.min(2.2, params.bizWagePerCycle / 25_000));
      unitPayTotal = Math.round(unitPayTotal * bizScale);
    }

    const qualityRatio = Math.max(0, Math.min(1, (qualityScore - 40) / 60));
    let qualityBonus = Math.round(fam.qualityBonusMax * qualityRatio);
    let errorPenalty = Math.round(Number(counters.errors || 0) * fam.errorPenalty);

    if (
      params.jobConfig.workMode === 'embodied' &&
      params.jobConfig.runtimeFamily === 'kasir_toko'
    ) {
      const mkCfg = getMinimarketConfig();
      const drawerDiscrepancy = Number(params.session.state?.drawerDiscrepancy ?? 0);
      const toleranceRp = Number(mkCfg.drawerToleranceRp ?? 1000);
      if (drawerDiscrepancy > toleranceRp) {
        errorPenalty += Math.round(drawerDiscrepancy * Number(mkCfg.drawerShortagePenaltyRate ?? 0.5));
      }
      const effRank = Number(params.rankIndex ?? params.session.state?.rankIndex ?? 0);
      const effWorkers = Number(params.activeWorkerCount ?? params.session.state?.activeWorkerCount ?? 1);
      if (effRank >= Number(mkCfg.auditMinRankIndex ?? 2) && effWorkers >= 2) {
        qualityBonus += Math.round(
          (activeTimePay + unitPayTotal) * Number(mkCfg.teamSupervisionBonusRate ?? 0.05)
        );
      }
    } else if (
      params.jobConfig.workMode === 'embodied' &&
      params.jobConfig.runtimeFamily === 'lapak_niaga'
    ) {
      const lapakCfg = getLapakConfig();
      const effRank = Number(params.rankIndex ?? params.session.state?.rankIndex ?? 0);
      const effWorkers = Number(params.activeWorkerCount ?? params.session.state?.activeWorkerCount ?? 1);
      if (effRank >= 2 && effWorkers >= 2) {
        qualityBonus += Math.round(
          (activeTimePay + unitPayTotal) * Number(lapakCfg.teamSupervisionBonusRate ?? 0.05)
        );
      }
    } else if (
      params.jobConfig.workMode === 'embodied' &&
      params.jobConfig.runtimeFamily === 'produksi_teknis'
    ) {
      const prodCfg = getProduksiConfig();
      const effRank = Number(params.rankIndex ?? params.session.state?.rankIndex ?? 0);
      const exportCount = Number(params.session.state?.exportPalletCount ?? 0);
      const teamTarget = Number(prodCfg.teamTargetUnits ?? 4);
      if (effRank >= 2 && exportCount >= teamTarget) {
        qualityBonus += Math.round(
          (activeTimePay + unitPayTotal) * Number(prodCfg.teamQuotaBonusRate ?? 0.08)
        );
      }
    } else if (
      params.jobConfig.workMode === 'embodied' &&
      params.jobConfig.runtimeFamily === 'guru_kelas'
    ) {
      const guruCfg = getGuruConfig();
      const effRank = Number(params.rankIndex ?? params.session.state?.rankIndex ?? 0);
      const lastFocus = Number(params.session.state?.lastClassFocusAvg ?? 0);
      if (effRank >= 2 && lastFocus >= Number(guruCfg.highFocusThreshold ?? 85)) {
        qualityBonus += Math.round(
          (activeTimePay + unitPayTotal) * Number(guruCfg.highFocusBonusRate ?? 0.1)
        );
      }
    } else if (
      params.jobConfig.workMode === 'embodied' &&
      params.jobConfig.runtimeFamily === 'rute_armada'
    ) {
      const ruteCfg = getRuteArmadaConfig();
      const effRank = Number(params.rankIndex ?? params.session.state?.rankIndex ?? 0);
      const stopsTotal = Number(params.session.state?.stopsCompletedTotal ?? 0);
      if (effRank >= 2 && stopsTotal >= 3) {
        qualityBonus += Math.round(
          (activeTimePay + unitPayTotal) * Number(ruteCfg.rank2EfficiencyBonusRate ?? 0.08)
        );
      }
    } else if (
      params.jobConfig.workMode === 'embodied' &&
      params.jobConfig.runtimeFamily === 'polisi_patroli'
    ) {
      const polCfg = getPolisiConfig();
      const effRank = Number(params.rankIndex ?? params.session.state?.rankIndex ?? 0);
      const integrityScore = Number(params.session.state?.integrityScore ?? 100);
      const bribesAccepted = Number(params.session.state?.bribesAccepted ?? 0);
      if (effRank >= 2 && integrityScore >= 85 && bribesAccepted === 0) {
        qualityBonus += Math.round(
          (activeTimePay + unitPayTotal) * Number(polCfg.rank2IntegrityBonusRate ?? 0.08)
        );
      }
    } else if (
      params.jobConfig.workMode === 'embodied' &&
      params.jobConfig.runtimeFamily === 'administrasi_properti'
    ) {
      const propCfg = getPropertiConfig();
      const effRank = Number(params.rankIndex ?? params.session.state?.rankIndex ?? 0);
      if (effRank >= 2 && counters.errors === 0 && counters.unitsDone >= 2) {
        qualityBonus += Math.round(
          (activeTimePay + unitPayTotal) * Number(propCfg.rank2CommissionBonusRate ?? 0.08)
        );
      }
    }

    const { gameHour } = getGameDayAndHour(
      params.session.clockInAtMs,
      params.dayDurationMs ?? DEFAULT_DAY_DURATION_MS,
      DEFAULT_EPOCH_MS
    );
    const matchedWindow = fam.shiftWindows.find((w) =>
      isHourWithinSchedule(gameHour, w.startHour, w.endHour)
    );
    const windowRate = Number(matchedWindow?.payBonusRate ?? 0);
    const subtotalBeforeWindow = Math.max(0, activeTimePay + unitPayTotal + qualityBonus - errorPenalty);
    const shiftWindowBonusPay = Math.round(subtotalBeforeWindow * windowRate);

    const grossBeforeMods = subtotalBeforeWindow + shiftWindowBonusPay;
    const afterRank = Math.round(grossBeforeMods * rankMultiplier);
    const vehicleBonusPay = Math.round(afterRank * vehicleBonusRate);
    const educationBonusPay = Math.round(afterRank * educationBonusRate);
    const grossTotal = Math.max(
      0,
      Math.round((afterRank + vehicleBonusPay + educationBonusPay) * vitalsPayMultiplier)
    );
    const incomeTax = Math.round(grossTotal * incomeTaxRate);
    const netPay = Math.max(0, grossTotal - incomeTax);

    return {
      activeMinutes,
      activeTimePay,
      unitPayTotal,
      qualityBonus,
      errorPenalty,
      shiftWindowBonusPay,
      grossBeforeMods,
      rankMultiplier,
      vehicleBonusRate,
      vehicleBonusPay,
      educationBonusRate,
      educationBonusPay,
      vitalsPayMultiplier,
      grossTotal,
      incomeTax,
      netPay,
      qualityScore,
      isAfkZeroPay: false,
    };
  }

  static processEventBatch(params: {
    session: WorkSessionState;
    workplace: WorkplaceState;
    jobConfig: JobWorkConfigResolved;
    events: WorkEventInput[];
    rankIndex?: number;
    activeWorkerCount?: number;
    skills?: Record<string, number>;
    nowMs: number;
  }): {
    nextSession: WorkSessionState;
    nextWorkplace: WorkplaceState;
    acceptedEventIds: string[];
    rejectedEvents: Array<{ eventId: string; reason: string }>;
  } {
    const rules = workSystemConfigJson.sessionRules;
    const fam = params.jobConfig.family;

    if (params.session.status !== 'working') {
      return {
        nextSession: params.session,
        nextWorkplace: params.workplace,
        acceptedEventIds: [],
        rejectedEvents: params.events.map((e) => ({
          eventId: e.eventId,
          reason: 'Sesi kerja sudah selesai atau diklaim.',
        })),
      };
    }

    if (params.session.mode !== 'active') {
      return {
        nextSession: params.session,
        nextWorkplace: params.workplace,
        acceptedEventIds: [],
        rejectedEvents: params.events.map((e) => ({
          eventId: e.eventId,
          reason: 'Akhiri istirahat terlebih dahulu sebelum melanjutkan tugas.',
        })),
      };
    }

    const batchLimit = Number(rules.maxEventsPerBatch ?? 10);
    const idleTimeoutMs = Number(rules.idleTimeoutSec ?? 45) * 1000;
    const minIntervalMs = Number(rules.minEventIntervalMs ?? 2200);
    const maxRecentIds = Number(rules.maxRecentProcessedIds ?? 40);

    const processedSet = new Set(params.session.processedEventIds || []);
    const claimedSet = new Set(params.session.claimedUnitKeys || []);
    const nextClaimedUnits: Record<string, WorkplaceClaimEntry> = {
      ...(params.workplace.claimedUnits || {}),
    };

    const nextCounters: WorkCounters = {
      ...params.session.counters,
      unitBreakdown: { ...(params.session.counters.unitBreakdown || {}) },
    };

    let activeWorkMs = Number(params.session.activeWorkMs || 0);
    let lastEventAtMs = Number(params.session.lastEventAtMs || params.session.clockInAtMs);
    let drawerCash = Number(params.session.drawerCash || 0);
    let codCash = Number(params.session.codCash || 0);
    let queueCursor = Number(params.workplace.queueCursor || 0);
    let queuePointer = Number(params.session.queuePointer || 0);
    const nextState: Record<string, unknown> = { ...(params.session.state || {}) };
    const nextStationStates: Record<string, Record<string, unknown>> = {
      ...(params.workplace.stationStates || {}),
    };

    const isEmbodiedKasir =
      params.jobConfig.workMode === 'embodied' && params.jobConfig.runtimeFamily === 'kasir_toko';
    const isEmbodiedLapak =
      params.jobConfig.workMode === 'embodied' && params.jobConfig.runtimeFamily === 'lapak_niaga';
    const isEmbodiedProduksi =
      params.jobConfig.workMode === 'embodied' && params.jobConfig.runtimeFamily === 'produksi_teknis';
    const isEmbodiedGuru =
      params.jobConfig.workMode === 'embodied' && params.jobConfig.runtimeFamily === 'guru_kelas';
    const isEmbodiedRute =
      params.jobConfig.workMode === 'embodied' && params.jobConfig.runtimeFamily === 'rute_armada';
    const isEmbodiedPolisi =
      params.jobConfig.workMode === 'embodied' && params.jobConfig.runtimeFamily === 'polisi_patroli';
    const isEmbodiedProperti =
      params.jobConfig.workMode === 'embodied' && params.jobConfig.runtimeFamily === 'administrasi_properti';
    const mkCfg = getMinimarketConfig();
    const lapakCfg = getLapakConfig();
    const wpStationKey = params.workplace.workplaceId;
    const effectiveRankIndex =
      typeof params.rankIndex === 'number'
        ? params.rankIndex
        : Number(nextState.rankIndex ?? 0);
    const effectiveActiveWorkers =
      typeof params.activeWorkerCount === 'number'
        ? params.activeWorkerCount
        : Math.max(
            Number(nextState.activeWorkerCount ?? 1),
            Array.isArray(params.workplace.activeWorkerUids) ? params.workplace.activeWorkerUids.length : 1
          );
    nextState.rankIndex = effectiveRankIndex;
    nextState.activeWorkerCount = effectiveActiveWorkers;

    let minimarketState = isEmbodiedKasir
      ? normalizeMinimarketStationStates(nextStationStates[wpStationKey])
      : null;
    let lapakState = isEmbodiedLapak
      ? normalizeLapakStationStates(nextStationStates[wpStationKey])
      : null;
    let produksiState = isEmbodiedProduksi
      ? normalizeProduksiStationStates(nextStationStates[wpStationKey], wpStationKey)
      : null;
    let guruState = isEmbodiedGuru
      ? normalizeGuruStationStates(
          nextStationStates[wpStationKey],
          wpStationKey,
          params.workplace.seed,
          effectiveRankIndex
        )
      : null;
    let ruteState = isEmbodiedRute
      ? normalizeRuteStationStates(nextStationStates[wpStationKey], wpStationKey)
      : null;
    let polisiState = isEmbodiedPolisi
      ? normalizePolisiStationStates(nextStationStates[wpStationKey])
      : null;
    let propertiState = isEmbodiedProperti
      ? normalizePropertiStationStates(nextStationStates[wpStationKey])
      : null;

    const acceptedEventIds: string[] = [];
    const rejectedEvents: Array<{ eventId: string; reason: string }> = [];

    const boundedEvents = params.events.slice(0, batchLimit);
    if (params.events.length > batchLimit) {
      for (const extra of params.events.slice(batchLimit)) {
        rejectedEvents.push({
          eventId: String(extra?.eventId || 'unknown'),
          reason: 'Melebihi batas ukuran batch per permintaan.',
        });
      }
    }

    for (let idx = 0; idx < boundedEvents.length; idx++) {
      const evt = boundedEvents[idx];
      const eventId = typeof evt?.eventId === 'string' ? evt.eventId.trim() : '';
      const evtType = typeof evt?.type === 'string' ? evt.type.trim() : '';

      if (!eventId || eventId.length > 80) {
        rejectedEvents.push({ eventId: eventId || `idx_${idx}`, reason: 'ID event tidak valid.' });
        continue;
      }
      if (processedSet.has(eventId)) {
        rejectedEvents.push({ eventId, reason: 'Event sudah pernah diproses.' });
        continue;
      }
      if (!fam.allowedEvents.includes(evtType)) {
        rejectedEvents.push({ eventId, reason: `Tipe aksi "${evtType}" tidak diizinkan untuk pekerjaan ini.` });
        continue;
      }

      const isUnitIncrement = fam.unitIncrementEvents.includes(evtType);
      const evtTimeMs =
        typeof evt.occurredAtMs === 'number' &&
        evt.occurredAtMs >= params.session.clockInAtMs &&
        evt.occurredAtMs <= params.nowMs + 2000
          ? evt.occurredAtMs
          : params.nowMs;

      // Anti-bot: minimal jeda realistis antar penyelesaian satuan hasil
      if (isUnitIncrement && nextCounters.unitsDone > 0 && evtTimeMs - lastEventAtMs < minIntervalMs) {
        rejectedEvents.push({
          eventId,
          reason: 'Kecepatan penyelesaian tugas terlalu cepat / tidak wajar.',
        });
        continue;
      }

      const unitKey = typeof evt.unitKey === 'string' && evt.unitKey.trim() ? evt.unitKey.trim().slice(0, 80) : null;
      const existingClaim = unitKey ? nextClaimedUnits[unitKey] : undefined;
      if (unitKey && existingClaim && existingClaim.uid !== params.session.uid) {
        rejectedEvents.push({
          eventId,
          reason: `Unit "${unitKey}" sudah diambil rekan kerja lain di lokasi ini.`,
        });
        continue;
      }

      // Validasi khusus pekerjaan embodied keluarga kasir_toko (kasir_minimarket, kasir_dangdeur, barista_braga)
      if (isEmbodiedKasir && minimarketState) {
        if (evtType === 'claim_customer') {
          if (!unitKey) {
            rejectedEvents.push({ eventId, reason: 'ID antrean pelanggan wajib dikirim untuk klaim.' });
            continue;
          }
          if (existingClaim && existingClaim.status === 'completed') {
            rejectedEvents.push({ eventId, reason: 'Pelanggan ini sudah selesai dilayani.' });
            continue;
          }
        } else if (evtType === 'serve_customer') {
          if (existingClaim && existingClaim.status === 'completed') {
            rejectedEvents.push({ eventId, reason: 'Transaksi pelanggan ini sudah diselesaikan.' });
            continue;
          }
          const serveCheck = validateMinimarketServe({
            workplaceId: params.workplace.workplaceId,
            seed: params.workplace.seed,
            unitKey,
            rankIndex: effectiveRankIndex,
            receiptRaw: evt.payload?.kasirReceipt,
            priorServeCount: Number(nextCounters.unitBreakdown.serve_customer || 0),
            elapsedSinceLastEventMs: Math.max(0, evtTimeMs - lastEventAtMs),
            patienceStartMs: existingClaim?.claimedAtMs ?? null,
            nowMs: evtTimeMs,
          });
          if (!serveCheck.ok) {
            rejectedEvents.push({ eventId, reason: serveCheck.reason });
            continue;
          }

          // Commit transaksi kasir berdasarkan hitungan murni server
          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          if (unitKey) {
            nextClaimedUnits[unitKey] = {
              uid: params.session.uid,
              sessionId: params.session.sessionId,
              claimedAtMs: existingClaim?.claimedAtMs ?? evtTimeMs,
              completedAtMs: evtTimeMs,
              status: 'completed',
            };
            claimedSet.add(unitKey);
          }

          nextCounters.unitsDone += 1;
          nextCounters.unitBreakdown.serve_customer = (nextCounters.unitBreakdown.serve_customer || 0) + 1;
          nextCounters.qualitySum += serveCheck.qualityScore;
          nextCounters.qualityCount += 1;
          if (serveCheck.isError) nextCounters.errors += 1;
          if (serveCheck.incidentResolved) nextCounters.incidentsResolved += 1;

          drawerCash = Math.max(0, Math.round(drawerCash + serveCheck.cashDrawerDelta));
          nextState.expectedDrawerCash = Math.max(
            0,
            Math.round(
              Number(nextState.expectedDrawerCash ?? mkCfg.startingDrawerCash ?? 150_000) +
                serveCheck.expectedCashDelta
            )
          );
          nextState.cashSalesTotal = Number(nextState.cashSalesTotal || 0) + serveCheck.expectedCashDelta;
          nextState.qrisSalesTotal = Number(nextState.qrisSalesTotal || 0) + serveCheck.qrisSalesDelta;
          nextState.drawerDiscrepancy =
            Number(nextState.drawerDiscrepancy || 0) + serveCheck.drawerDiscrepancy;
          nextState.drawerSettled = false;

          for (const [shelfKey, qtySold] of Object.entries(serveCheck.shelfDepletions)) {
            const sId = shelfKey as MinimarketShelfId;
            const prevQty = minimarketState.racks[sId] ?? 0;
            const nextQty = Math.max(0, prevQty - Number(qtySold || 0));
            minimarketState.racks[sId] = nextQty;
            if (nextQty === 0 && typeof minimarketState.emptySinceMs[sId] !== 'number') {
              minimarketState.emptySinceMs[sId] = evtTimeMs;
            }
          }
          minimarketState.returnBasketCount += serveCheck.returnItemsAdded;
          if (serveCheck.shouldTriggerSpill) {
            minimarketState.spillIncident = {
              active: true,
              triggeredAtUnit: serveCheck.order.unitIndex,
            };
          }

          queueCursor = Math.max(queueCursor, serveCheck.order.unitIndex + 1);
          queuePointer = queueCursor;
          nextState.lastStationId = evt.stationId || 'pos_kasir';
          nextState.lastEventType = evtType;
          nextState.stage = 'unit_completed';
          nextState.lastOrderSummary = serveCheck.summaryNote;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        } else if (evtType === 'restock_shelf') {
          const restockRes = validateMinimarketRestock({
            stationId:
              evt.stationId ??
              (typeof evt.payload?.shelfId === 'string' ? evt.payload.shelfId : null),
            rankIndex: effectiveRankIndex,
            stationStates: minimarketState,
            elapsedSinceLastEventMs: Math.max(0, evtTimeMs - lastEventAtMs),
            carryDurationMs:
              typeof evt.payload?.carryDurationMs === 'number'
                ? evt.payload.carryDurationMs
                : undefined,
            nowMs: evtTimeMs,
          });
          if (!restockRes.ok) {
            rejectedEvents.push({ eventId, reason: restockRes.reason });
            continue;
          }
          minimarketState = restockRes.nextStationStates;

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          nextCounters.unitsDone += 1;
          nextCounters.unitBreakdown.restock_shelf = (nextCounters.unitBreakdown.restock_shelf || 0) + 1;
          nextCounters.qualitySum += restockRes.qualityScore;
          nextCounters.qualityCount += 1;
          if (restockRes.sigapBonus) {
            nextCounters.incidentsResolved += 1;
          }
          nextState.lastStationId = restockRes.shelfId;
          nextState.lastEventType = evtType;
          nextState.stage = 'unit_completed';
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        } else if (evtType === 'handle_incident') {
          const incKind = typeof evt.payload?.incidentKind === 'string' ? evt.payload.incidentKind : '';
          if (incKind === 'clean_spill') {
            if (!minimarketState.spillIncident.active) {
              rejectedEvents.push({ eventId, reason: 'Lorong saat ini sudah bersih dari tumpahan.' });
              continue;
            }
            minimarketState.spillIncident = { active: false, triggeredAtUnit: -1 };
          } else if (incKind === 'empty_return_bin') {
            if (minimarketState.returnBasketCount <= 0) {
              rejectedEvents.push({ eventId, reason: 'Keranjang barang retur kasir masih kosong.' });
              continue;
            }
            minimarketState.returnBasketCount = 0;
          } else if (incKind === 'audit_drawer') {
            if (effectiveRankIndex < Number(mkCfg.auditMinRankIndex ?? 2)) {
              rejectedEvents.push({
                eventId,
                reason: 'Audit brankas hanya terbuka untuk Kepala Toko (Rank 3).',
              });
              continue;
            }
            nextState.drawerAudited = true;
          } else {
            rejectedEvents.push({ eventId, reason: 'Jenis penanganan insiden tidak valid.' });
            continue;
          }

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);
          nextCounters.incidentsResolved += 1;
          nextCounters.unitBreakdown.handle_incident = (nextCounters.unitBreakdown.handle_incident || 0) + 1;
          nextCounters.qualitySum += 96;
          nextCounters.qualityCount += 1;
          nextState.lastStationId = evt.stationId || incKind;
          nextState.lastEventType = evtType;
          nextState.stage = evtType;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        } else if (evtType === 'settle_drawer') {
          const servedCount = Number(nextCounters.unitBreakdown.serve_customer || 0);
          if (servedCount <= 0 || nextState.drawerSettled === true) {
            rejectedEvents.push({
              eventId,
              reason: 'Laci kas sudah disetor atau belum ada transaksi tunai baru.',
            });
            continue;
          }
          const startingCash = Number(mkCfg.startingDrawerCash ?? 150_000);
          const expectedDrawer = Number(nextState.expectedDrawerCash ?? startingCash);
          const discrepancy = Math.abs(drawerCash - expectedDrawer);
          const settleQuality = discrepancy === 0 ? 100 : Math.max(45, 100 - Math.round(discrepancy / 500));

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          nextCounters.unitBreakdown.settle_drawer = (nextCounters.unitBreakdown.settle_drawer || 0) + 1;
          nextCounters.qualitySum += settleQuality;
          nextCounters.qualityCount += 1;
          nextState.drawerSettled = true;
          nextState.settledDiscrepancy = discrepancy;
          drawerCash = startingCash;
          nextState.expectedDrawerCash = startingCash;
          nextState.lastStationId = evt.stationId || 'pos_kasir';
          nextState.lastEventType = evtType;
          nextState.stage = evtType;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        }
      }

      // Validasi khusus pekerjaan embodied keluarga lapak_niaga (pedagang_pasar, pemandu_wisata_nagreg)
      if (isEmbodiedLapak && lapakState) {
        if (evtType === 'claim_buyer') {
          if (!unitKey) {
            rejectedEvents.push({ eventId, reason: 'ID antrean pembeli wajib dikirim untuk klaim.' });
            continue;
          }
          if (existingClaim && existingClaim.status === 'completed') {
            rejectedEvents.push({ eventId, reason: 'Pembeli ini sudah selesai dilayani.' });
            continue;
          }
        } else if (evtType === 'serve_buyer') {
          if (existingClaim && existingClaim.status === 'completed') {
            rejectedEvents.push({ eventId, reason: 'Transaksi pembeli lapak ini sudah diselesaikan.' });
            continue;
          }
          const serveCheck = validateLapakServe({
            workplaceId: params.workplace.workplaceId,
            seed: params.workplace.seed,
            unitKey,
            rankIndex: effectiveRankIndex,
            submissionRaw: evt.payload?.lapakSubmission,
            priorServeCount: Number(nextCounters.unitBreakdown.serve_buyer || 0),
            elapsedSinceLastEventMs: Math.max(0, evtTimeMs - lastEventAtMs),
            patienceStartMs: existingClaim?.claimedAtMs ?? null,
            nowMs: evtTimeMs,
          });
          if (!serveCheck.ok) {
            rejectedEvents.push({ eventId, reason: serveCheck.reason });
            continue;
          }

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          if (unitKey) {
            nextClaimedUnits[unitKey] = {
              uid: params.session.uid,
              sessionId: params.session.sessionId,
              claimedAtMs: existingClaim?.claimedAtMs ?? evtTimeMs,
              completedAtMs: evtTimeMs,
              status: 'completed',
            };
            claimedSet.add(unitKey);
          }

          if (!serveCheck.walkedAway) {
            nextCounters.unitsDone += 1;
            nextCounters.unitBreakdown.serve_buyer = (nextCounters.unitBreakdown.serve_buyer || 0) + 1;
            if (serveCheck.order.isBulkOrder) {
              nextState.bulkOrdersCompleted = Number(nextState.bulkOrdersCompleted || 0) + 1;
            }
          }
          nextCounters.qualitySum += serveCheck.qualityScore;
          nextCounters.qualityCount += 1;
          if (serveCheck.isError) nextCounters.errors += 1;

          drawerCash = Math.max(0, Math.round(drawerCash + serveCheck.cashDrawerDelta));
          nextState.cashSalesTotal = Number(nextState.cashSalesTotal || 0) + serveCheck.cashDrawerDelta;
          nextState.wasteSortedTotal = Number(nextState.wasteSortedTotal || 0) + serveCheck.wasteItemsAdded;

          for (const [stKey, qtySold] of Object.entries(serveCheck.stallDepletions)) {
            const sId = stKey as LapakStallId;
            const prevQty = lapakState.stalls[sId] ?? 0;
            const nextQty = Math.max(0, prevQty - Number(qtySold || 0));
            lapakState.stalls[sId] = nextQty;
            if (nextQty === 0 && typeof lapakState.emptySinceMs[sId] !== 'number') {
              lapakState.emptySinceMs[sId] = evtTimeMs;
            }
          }
          lapakState.wasteBasketCount += serveCheck.wasteItemsAdded;
          if (serveCheck.shouldTriggerPriceSurge) {
            lapakState.priceSurgeActive = true;
            lapakState.priceSurgeTriggeredAtUnit = serveCheck.order.unitIndex;
          }

          queueCursor = Math.max(queueCursor, serveCheck.order.unitIndex + 1);
          queuePointer = queueCursor;
          nextState.lastStationId = evt.stationId || 'timbangan_lapak';
          nextState.lastEventType = evtType;
          nextState.stage = 'unit_completed';
          nextState.lastOrderSummary = serveCheck.summaryNote;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        } else if (evtType === 'restock_stall') {
          const restockRes = validateLapakRestock({
            stationId:
              evt.stationId ??
              (typeof evt.payload?.stallId === 'string' ? evt.payload.stallId : null),
            stationStates: lapakState,
            elapsedSinceLastEventMs: Math.max(0, evtTimeMs - lastEventAtMs),
            carryDurationMs:
              typeof evt.payload?.carryDurationMs === 'number'
                ? evt.payload.carryDurationMs
                : undefined,
            nowMs: evtTimeMs,
          });
          if (!restockRes.ok) {
            rejectedEvents.push({ eventId, reason: restockRes.reason });
            continue;
          }
          lapakState = restockRes.nextStationStates;

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          nextCounters.unitsDone += 1;
          nextCounters.unitBreakdown.restock_stall = (nextCounters.unitBreakdown.restock_stall || 0) + 1;
          nextCounters.qualitySum += restockRes.qualityScore;
          nextCounters.qualityCount += 1;
          if (restockRes.sigapBonus) {
            nextCounters.incidentsResolved += 1;
          }
          nextState.lastStationId = restockRes.stallId;
          nextState.lastEventType = evtType;
          nextState.stage = 'unit_completed';
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        } else if (evtType === 'resolve_incident') {
          const incKind = typeof evt.payload?.incidentKind === 'string' ? evt.payload.incidentKind : '';
          const maxStock = Number(lapakCfg.maxStallStock ?? 6);
          if (incKind === 'clean_waste_bin') {
            if (lapakState.wasteBasketCount <= 0) {
              rejectedEvents.push({ eventId, reason: 'Keranjang limbah sortir lapak masih kosong.' });
              continue;
            }
            lapakState.wasteBasketCount = 0;
          } else if (incKind === 'update_price_board') {
            if (!lapakState.priceSurgeActive) {
              rejectedEvents.push({ eventId, reason: 'Papan harga komoditas sudah sesuai.' });
              continue;
            }
            lapakState.priceSurgeActive = false;
            lapakState.priceSurgeTriggeredAtUnit = -1;
          } else if (incKind === 'buy_bandar_stock') {
            if (lapakState.stalls.lapak_utama >= maxStock && lapakState.stalls.lapak_grosir >= maxStock) {
              rejectedEvents.push({ eventId, reason: 'Stok kedua lapak masih terisi penuh.' });
              continue;
            }
            lapakState.stalls.lapak_utama = maxStock;
            lapakState.stalls.lapak_grosir = maxStock;
            lapakState.emptySinceMs = {};
          } else {
            rejectedEvents.push({ eventId, reason: 'Jenis penanganan insiden lapak tidak valid.' });
            continue;
          }

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);
          nextCounters.incidentsResolved += 1;
          nextCounters.unitBreakdown.resolve_incident = (nextCounters.unitBreakdown.resolve_incident || 0) + 1;
          nextCounters.qualitySum += 96;
          nextCounters.qualityCount += 1;
          nextState.lastStationId = evt.stationId || incKind;
          nextState.lastEventType = evtType;
          nextState.stage = evtType;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        }
      }

      // Validasi khusus pekerjaan embodied keluarga produksi_teknis (buruh_pabrik, operator_gudang_rancaekek, mekanik_nagreg)
      if (isEmbodiedProduksi && produksiState) {
        if (evtType === 'load_machine') {
          const loadRes = validateProduksiLoadMachine({
            workplaceId: wpStationKey,
            seed: params.workplace.seed,
            unitIndex: queueCursor,
            rankIndex: effectiveRankIndex,
            stationId:
              evt.stationId ??
              (typeof evt.payload?.machineId === 'string' ? evt.payload.machineId : null),
            stationStates: produksiState,
            uid: params.session.uid,
            carryDurationMs:
              typeof evt.payload?.carryDurationMs === 'number'
                ? evt.payload.carryDurationMs
                : undefined,
            elapsedSinceLastEventMs: Math.max(0, evtTimeMs - lastEventAtMs),
            nowMs: evtTimeMs,
          });
          if (!loadRes.ok) {
            rejectedEvents.push({ eventId, reason: loadRes.reason });
            continue;
          }
          produksiState = loadRes.nextStationStates;

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          nextClaimedUnits[loadRes.batch.unitKey] = {
            uid: params.session.uid,
            sessionId: params.session.sessionId,
            claimedAtMs: evtTimeMs,
            completedAtMs: null,
            status: 'claimed',
          };
          claimedSet.add(loadRes.batch.unitKey);
          queueCursor = Math.max(queueCursor, loadRes.batch.unitIndex + 1);
          queuePointer = queueCursor;

          nextCounters.unitBreakdown.load_machine = (nextCounters.unitBreakdown.load_machine || 0) + 1;
          nextCounters.qualitySum += loadRes.qualityScore;
          nextCounters.qualityCount += 1;
          if (loadRes.hadMoldyError) nextCounters.errors += 1;

          nextState.carryingItem = loadRes.batch.outputName;
          nextState.lastLoadedMachineId = loadRes.machineId;
          nextState.lastStationId = loadRes.machineId;
          nextState.lastEventType = evtType;
          nextState.stage = evtType;
          nextState.lastOrderSummary = `${loadRes.batch.materialName} dimuat ke ${loadRes.machineId}.`;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        } else if (evtType === 'maintenance_fix') {
          const fixRes = validateProduksiMaintenanceFix({
            workplaceId: wpStationKey,
            stationId:
              evt.stationId ??
              (typeof evt.payload?.machineId === 'string' ? evt.payload.machineId : null),
            stationStates: produksiState,
            actionKind: typeof evt.payload?.actionKind === 'string' ? evt.payload.actionKind : undefined,
          });
          if (!fixRes.ok) {
            rejectedEvents.push({ eventId, reason: fixRes.reason });
            continue;
          }
          produksiState = fixRes.nextStationStates;

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          nextCounters.incidentsResolved += 1;
          nextCounters.unitBreakdown.maintenance_fix = (nextCounters.unitBreakdown.maintenance_fix || 0) + 1;
          nextCounters.qualitySum += fixRes.qualityScore;
          nextCounters.qualityCount += 1;

          nextState.lastStationId = fixRes.machineId;
          nextState.lastEventType = evtType;
          nextState.stage = evtType;
          nextState.lastOrderSummary =
            fixRes.fixedKind === 'cool_steam'
              ? `Katup pendingin uap ${fixRes.machineId} berhasil dinormalkan.`
              : `Sumbatan mekanis pada ${fixRes.machineId} berhasil diurai.`;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        } else if (
          evtType === 'produce_textile_unit' ||
          evtType === 'dispatch_pallet' ||
          evtType === 'service_vehicle'
        ) {
          const expectedEvt =
            wpStationKey === 'bengkel_nagreg'
              ? 'service_vehicle'
              : wpStationKey === 'gudang_ekspedisi_rancaekek'
                ? 'dispatch_pallet'
                : 'produce_textile_unit';
          if (evtType !== expectedEvt) {
            rejectedEvents.push({
              eventId,
              reason: `Aksi penyelesaian unit untuk lokasi ini seharusnya "${expectedEvt}".`,
            });
            continue;
          }
          const compRes = validateProduksiCompleteUnit({
            workplaceId: wpStationKey,
            seed: params.workplace.seed,
            rankIndex: effectiveRankIndex,
            stationStates: produksiState,
            submissionRaw: evt.payload?.produksiSubmission ?? evt.payload,
            priorUnitCount: Number(nextCounters.unitBreakdown[evtType] || 0),
            elapsedSinceLastEventMs: Math.max(0, evtTimeMs - lastEventAtMs),
            nowMs: evtTimeMs,
          });
          if (!compRes.ok) {
            rejectedEvents.push({ eventId, reason: compRes.reason });
            continue;
          }
          produksiState = compRes.nextStationStates;

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          nextClaimedUnits[compRes.batch.unitKey] = {
            uid: params.session.uid,
            sessionId: params.session.sessionId,
            claimedAtMs: nextClaimedUnits[compRes.batch.unitKey]?.claimedAtMs ?? evtTimeMs,
            completedAtMs: evtTimeMs,
            status: 'completed',
          };
          claimedSet.add(compRes.batch.unitKey);
          queueCursor = Math.max(queueCursor, compRes.batch.unitIndex + 1);
          queuePointer = queueCursor;

          nextCounters.unitsDone += 1;
          nextCounters.unitBreakdown[evtType] = (nextCounters.unitBreakdown[evtType] || 0) + 1;
          nextCounters.qualitySum += compRes.qualityScore;
          nextCounters.qualityCount += 1;
          if (compRes.isError) nextCounters.errors += 1;

          nextState.carryingItem = null;
          nextState.unitsProducedTotal = Number(nextState.unitsProducedTotal || 0) + 1;
          nextState.exportPalletCount = produksiState.exportPalletCount;
          nextState.rejectBinCount = produksiState.rejectBinCount;
          nextState.lastStationId = evt.stationId || (wpStationKey === 'bengkel_nagreg' ? 'meja_montir' : 'konveyor_qc');
          nextState.lastEventType = evtType;
          nextState.stage = 'unit_completed';
          nextState.lastOrderSummary = compRes.summaryNote;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        } else if (evtType === 'resolve_factory_incident') {
          const incKind = typeof evt.payload?.incidentKind === 'string' ? evt.payload.incidentKind : '';
          if (incKind === 'discard_moldy_raw') {
            if (!produksiState.rawMaterialMoldyActive) {
              rejectedEvents.push({ eventId, reason: 'Tidak ada bahan baku lembap/rusak di rak bahan.' });
              continue;
            }
            produksiState.rawMaterialMoldyActive = false;
            nextState.lastOrderSummary = 'Bahan baku lembap berhasil disortir & dibuang.';
          } else if (incKind === 'calibrate_conveyor') {
            if (effectiveRankIndex < 2) {
              rejectedEvents.push({
                eventId,
                reason: 'Kalibrasi jalur konveyor hanya terbuka untuk Mandor / Kepala (Rank 3).',
              });
              continue;
            }
            if (produksiState.conveyorCalibrated) {
              rejectedEvents.push({ eventId, reason: 'Sensor jalur konveyor sudah dikalibrasi.' });
              continue;
            }
            produksiState.conveyorCalibrated = true;
            nextState.conveyorCalibrated = true;
            nextState.lastOrderSummary = 'Sensor jalur QC berhasil dikalibrasi Mandor (+mutu).';
          } else if (incKind === 'safety_apd_check') {
            if (produksiState.apdEquipped) {
              rejectedEvents.push({ eventId, reason: 'Helm & perlengkapan APD kerja sudah terpasang.' });
              continue;
            }
            produksiState.apdEquipped = true;
            nextState.lastOrderSummary = 'Helm proyek & APD kerja terpasang aman.';
          } else {
            rejectedEvents.push({ eventId, reason: 'Jenis penanganan insiden produksi tidak valid.' });
            continue;
          }

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          nextCounters.incidentsResolved += 1;
          nextCounters.unitBreakdown.resolve_factory_incident =
            (nextCounters.unitBreakdown.resolve_factory_incident || 0) + 1;
          nextCounters.qualitySum += 97;
          nextCounters.qualityCount += 1;
          nextState.lastStationId = evt.stationId || incKind;
          nextState.lastEventType = evtType;
          nextState.stage = evtType;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        }
      }

      // Validasi khusus pekerjaan embodied keluarga guru_kelas (guru_honorer)
      if (isEmbodiedGuru && guruState) {
        if (evtType === 'teach_board_lesson') {
          const teachRes = validateGuruTeachBoard({
            workplaceId: wpStationKey,
            seed: params.workplace.seed,
            rankIndex: effectiveRankIndex,
            stationStates: guruState,
            submissionRaw: evt.payload?.guruBoard ?? evt.payload,
            carryDurationMs:
              typeof evt.payload?.carryDurationMs === 'number'
                ? evt.payload.carryDurationMs
                : undefined,
            elapsedSinceLastEventMs: Math.max(0, evtTimeMs - lastEventAtMs),
            nowMs: evtTimeMs,
          });
          if (!teachRes.ok) {
            rejectedEvents.push({ eventId, reason: teachRes.reason });
            continue;
          }
          guruState = teachRes.nextStationStates;

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          nextCounters.unitsDone += 1;
          nextCounters.unitBreakdown.teach_board_lesson =
            (nextCounters.unitBreakdown.teach_board_lesson || 0) + 1;
          nextCounters.qualitySum += teachRes.qualityScore;
          nextCounters.qualityCount += 1;
          if (teachRes.isError) nextCounters.errors += 1;

          queueCursor = Math.max(queueCursor, teachRes.prompt.lessonIndex + 1);
          queuePointer = queueCursor;
          nextState.carryingItem = null;
          nextState.lastStationId = evt.stationId || 'papan_tulis';
          nextState.lastEventType = evtType;
          nextState.stage = 'unit_completed';
          nextState.lastOrderSummary = `Papan tulis terisi materi ${teachRes.prompt.subject}.`;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        } else if (evtType === 'assist_student_desk') {
          const assistRes = validateGuruAssistDesk({
            stationId: evt.stationId,
            stationStates: guruState,
            submissionRaw: evt.payload?.guruDesk ?? evt.payload,
            uid: params.session.uid,
          });
          if (!assistRes.ok) {
            rejectedEvents.push({ eventId, reason: assistRes.reason });
            continue;
          }
          guruState = assistRes.nextStationStates;

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          nextCounters.unitsDone += 1;
          nextCounters.unitBreakdown.assist_student_desk =
            (nextCounters.unitBreakdown.assist_student_desk || 0) + 1;
          nextCounters.qualitySum += assistRes.qualityScore;
          nextCounters.qualityCount += 1;
          if (assistRes.isError) nextCounters.errors += 1;
          if (assistRes.incidentResolved) nextCounters.incidentsResolved += 1;

          nextState.desksAssistedTotal = Number(nextState.desksAssistedTotal || 0) + 1;
          nextState.lastStationId = assistRes.deskId;
          nextState.lastEventType = evtType;
          nextState.stage = 'unit_completed';
          nextState.lastOrderSummary = assistRes.summaryNote;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        } else if (evtType === 'grade_student_books') {
          const gradeRes = validateGuruGradeBooks({
            workplaceId: wpStationKey,
            seed: params.workplace.seed,
            rankIndex: effectiveRankIndex,
            stationStates: guruState,
            submissionRaw: evt.payload?.guruGrading ?? evt.payload,
            nowMs: evtTimeMs,
          });
          if (!gradeRes.ok) {
            rejectedEvents.push({ eventId, reason: gradeRes.reason });
            continue;
          }
          guruState = gradeRes.nextStationStates;

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          nextClaimedUnits[gradeRes.prompt.unitKey] = {
            uid: params.session.uid,
            sessionId: params.session.sessionId,
            claimedAtMs: evtTimeMs,
            completedAtMs: evtTimeMs,
            status: 'completed',
          };
          claimedSet.add(gradeRes.prompt.unitKey);
          queueCursor = Math.max(queueCursor, gradeRes.prompt.lessonIndex + 1);
          queuePointer = queueCursor;

          nextCounters.unitsDone += 1;
          nextCounters.unitBreakdown.grade_student_books =
            (nextCounters.unitBreakdown.grade_student_books || 0) + 1;
          nextCounters.qualitySum += gradeRes.qualityScore;
          nextCounters.qualityCount += 1;
          if (gradeRes.isError) nextCounters.errors += 1;

          nextState.lessonsCompleted = Number(nextState.lessonsCompleted || 0) + 1;
          nextState.lastClassFocusAvg = gradeRes.classFocusAvg;
          nextState.lastStationId = evt.stationId || 'meja_guru';
          nextState.lastEventType = evtType;
          nextState.stage = 'unit_completed';
          nextState.lastOrderSummary = gradeRes.summaryNote;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        } else if (evtType === 'resolve_class_incident') {
          const incKind = typeof evt.payload?.incidentKind === 'string' ? evt.payload.incidentKind : '';
          const incRes = validateGuruIncident({
            stationStates: guruState,
            incidentKind: incKind,
          });
          if (!incRes.ok) {
            rejectedEvents.push({ eventId, reason: incRes.reason });
            continue;
          }
          guruState = incRes.nextStationStates;

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          nextCounters.incidentsResolved += 1;
          nextCounters.unitBreakdown.resolve_class_incident =
            (nextCounters.unitBreakdown.resolve_class_incident || 0) + 1;
          nextCounters.qualitySum += incRes.qualityScore;
          nextCounters.qualityCount += 1;

          nextState.lastStationId = evt.stationId || incKind;
          nextState.lastEventType = evtType;
          nextState.stage = evtType;
          nextState.lastOrderSummary = incRes.summaryNote;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        }
      }

      // Validasi khusus pekerjaan embodied keluarga rute_armada (kurir, ojek_online, sopir_angkot, sopir_logistik)
      if (isEmbodiedRute && ruteState) {
        if (evtType === 'pickup_parcel_batch') {
          const batchIndex = Math.max(0, Math.floor(queueCursor / 4));
          const pickupRes = validateRutePickupBatch({
            workplaceId: wpStationKey,
            seed: params.workplace.seed,
            batchIndex,
            rankIndex: effectiveRankIndex,
            currentBatchRaw: nextState.ruteBatch,
            stationStates: ruteState,
            submissionRaw: evt.payload?.rutePickup ?? evt.payload,
            elapsedSinceLastEventMs: Math.max(0, evtTimeMs - lastEventAtMs),
            nowMs: evtTimeMs,
          });
          if (!pickupRes.ok) {
            rejectedEvents.push({ eventId, reason: pickupRes.reason });
            continue;
          }
          ruteState = pickupRes.nextStationStates;

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          for (const stStop of pickupRes.batch.stops) {
            nextClaimedUnits[stStop.unitKey] = {
              uid: params.session.uid,
              sessionId: params.session.sessionId,
              claimedAtMs: evtTimeMs,
              completedAtMs: null,
              status: 'claimed',
            };
            claimedSet.add(stStop.unitKey);
          }
          queueCursor = Math.max(queueCursor, (pickupRes.batch.batchIndex + 1) * 4);
          queuePointer = queueCursor;

          nextCounters.unitBreakdown.pickup_parcel_batch =
            (nextCounters.unitBreakdown.pickup_parcel_batch || 0) + 1;
          nextCounters.qualitySum += pickupRes.qualityScore;
          nextCounters.qualityCount += 1;

          nextState.ruteBatch = pickupRes.batch;
          nextState.carryingItem = pickupRes.carryingLabel;
          nextState.lastStationId = evt.stationId || 'loading_bay';
          nextState.lastEventType = evtType;
          nextState.stage = evtType;
          nextState.lastOrderSummary = pickupRes.summaryNote;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        } else if (evtType === 'deliver_parcel' || evtType === 'complete_route_stop') {
          const expectedStopEvt =
            wpStationKey === 'pos_kurir' ? 'deliver_parcel' : 'complete_route_stop';
          if (evtType !== expectedStopEvt) {
            rejectedEvents.push({
              eventId,
              reason: `Aksi titik rute untuk lokasi ini seharusnya "${expectedStopEvt}".`,
            });
            continue;
          }
          const hasValidVehicle =
            Boolean(params.session.assignedVehicleId) && evt.payload?.hasValidVehicle !== false;
          const stopRes = validateRuteCompleteStop({
            workplaceId: wpStationKey,
            currentBatchRaw: nextState.ruteBatch,
            stationStates: ruteState,
            submissionRaw: evt.payload?.ruteStop ?? evt.payload,
            coords: evt.coords ?? null,
            hasValidVehicle,
            priorStopCount: Number(nextCounters.unitBreakdown[evtType] || 0),
            elapsedSinceLastEventMs: Math.max(0, evtTimeMs - lastEventAtMs),
            nowMs: evtTimeMs,
          });
          if (!stopRes.ok) {
            rejectedEvents.push({ eventId, reason: stopRes.reason });
            continue;
          }
          ruteState = stopRes.nextStationStates;

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          nextClaimedUnits[stopRes.completedStop.unitKey] = {
            uid: params.session.uid,
            sessionId: params.session.sessionId,
            claimedAtMs:
              nextClaimedUnits[stopRes.completedStop.unitKey]?.claimedAtMs ?? evtTimeMs,
            completedAtMs: stopRes.markedReturnOnly ? null : evtTimeMs,
            status: stopRes.markedReturnOnly ? 'claimed' : 'completed',
          };
          claimedSet.add(stopRes.completedStop.unitKey);

          if (!stopRes.markedReturnOnly) {
            nextCounters.unitsDone += 1;
            nextCounters.unitBreakdown[evtType] = (nextCounters.unitBreakdown[evtType] || 0) + 1;
            nextState.stopsCompletedTotal = Number(nextState.stopsCompletedTotal || 0) + 1;
          }
          nextCounters.qualitySum += stopRes.qualityScore;
          nextCounters.qualityCount += 1;
          if (stopRes.isError) nextCounters.errors += 1;
          if (stopRes.incidentResolved) nextCounters.incidentsResolved += 1;
          if (stopRes.codDelta > 0) {
            codCash = Math.max(0, Math.round(codCash + stopRes.codDelta));
            nextState.codCollectedTotal = Number(nextState.codCollectedTotal || 0) + stopRes.codDelta;
          }

          const anyRemaining = stopRes.nextBatch.stops.some(
            (s) => s.status === 'pending' || s.status === 'needs_return'
          );
          if (!anyRemaining) {
            nextState.carryingItem = null;
            nextState.batchesCompleted = Number(nextState.batchesCompleted || 0) + 1;
          }
          nextState.ruteBatch = stopRes.nextBatch;
          nextState.lastStationId = stopRes.completedStop.stopId;
          nextState.lastEventType = evtType;
          nextState.stage = stopRes.markedReturnOnly ? 'needs_return' : 'unit_completed';
          nextState.lastOrderSummary = stopRes.summaryNote;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        } else if (evtType === 'return_parcel') {
          const retRes = validateRuteReturnParcel({
            workplaceId: wpStationKey,
            currentBatchRaw: nextState.ruteBatch,
            stationStates: ruteState,
            stopId: typeof evt.payload?.stopId === 'string' ? evt.payload.stopId : null,
            coords: evt.coords ?? null,
          });
          if (!retRes.ok) {
            rejectedEvents.push({ eventId, reason: retRes.reason });
            continue;
          }
          ruteState = retRes.nextStationStates;

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          nextClaimedUnits[retRes.returnedStop.unitKey] = {
            uid: params.session.uid,
            sessionId: params.session.sessionId,
            claimedAtMs:
              nextClaimedUnits[retRes.returnedStop.unitKey]?.claimedAtMs ?? evtTimeMs,
            completedAtMs: evtTimeMs,
            status: 'completed',
          };
          claimedSet.add(retRes.returnedStop.unitKey);

          nextCounters.unitsDone += 1;
          nextCounters.incidentsResolved += 1;
          nextCounters.unitBreakdown.return_parcel =
            (nextCounters.unitBreakdown.return_parcel || 0) + 1;
          nextCounters.qualitySum += retRes.qualityScore;
          nextCounters.qualityCount += 1;

          const anyRemaining = retRes.nextBatch.stops.some(
            (s) => s.status === 'pending' || s.status === 'needs_return'
          );
          if (!anyRemaining) {
            nextState.carryingItem = null;
            nextState.batchesCompleted = Number(nextState.batchesCompleted || 0) + 1;
          }
          nextState.ruteBatch = retRes.nextBatch;
          nextState.returnedParcelsTotal = Number(nextState.returnedParcelsTotal || 0) + 1;
          nextState.lastStationId = 'loading_bay';
          nextState.lastEventType = evtType;
          nextState.stage = 'unit_completed';
          nextState.lastOrderSummary = retRes.summaryNote;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        } else if (evtType === 'settle_cod') {
          if (codCash <= 0) {
            rejectedEvents.push({ eventId, reason: 'Tidak ada uang COD/setoran yang perlu disetor.' });
            continue;
          }
          const deposited =
            typeof evt.codDeposited === 'number' && Number.isFinite(evt.codDeposited)
              ? Math.max(0, Math.round(evt.codDeposited))
              : codCash;
          const prevCod = codCash;
          codCash = Math.max(0, codCash - deposited);

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          nextCounters.unitBreakdown.settle_cod =
            (nextCounters.unitBreakdown.settle_cod || 0) + 1;
          const settleQuality = deposited >= prevCod ? 98 : 65;
          if (deposited < prevCod) nextCounters.errors += 1;
          nextCounters.qualitySum += settleQuality;
          nextCounters.qualityCount += 1;
          nextState.codSettledTotal = Number(nextState.codSettledTotal || 0) + Math.min(prevCod, deposited);
          nextState.lastStationId = evt.stationId || 'clock_board';
          nextState.lastEventType = evtType;
          nextState.stage = 'settle_cod';
          nextState.lastOrderSummary =
            codCash === 0
              ? `Setoran tunai/COD Rp ${Math.min(prevCod, deposited).toLocaleString('id-ID')} lunas ke loket!`
              : `Setoran sebagian diterima (sisa COD Rp ${codCash.toLocaleString('id-ID')}).`;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        }
      }

      // Validasi khusus pekerjaan embodied keluarga polisi_patroli (Polsek Cicalengka)
      if (isEmbodiedPolisi && polisiState) {
        const findFreePolisiIndex = (prefix: string, startFrom: number): number => {
          let cand = startFrom;
          for (let step = 0; step < 30; step++) {
            const existing = nextClaimedUnits[`${prefix}${cand}`];
            if (!existing) return cand;
            cand += 1;
          }
          return cand;
        };

        if (evtType === 'equip_patrol_gear') {
          const gearRes = validatePolisiEquipGear({
            gearEquipped: Boolean(nextState.gearEquipped),
            carryDurationMs:
              typeof evt.payload?.carryDurationMs === 'number'
                ? evt.payload.carryDurationMs
                : undefined,
          });
          if (!gearRes.ok) {
            rejectedEvents.push({ eventId, reason: gearRes.reason });
            continue;
          }

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          nextState.gearEquipped = true;
          nextState.carryingItem = 'Tas Pemeriksaan & Radar';
          nextCounters.qualitySum += 95;
          nextCounters.qualityCount += 1;
          nextCounters.unitBreakdown.equip_patrol_gear =
            (nextCounters.unitBreakdown.equip_patrol_gear || 0) + 1;
          nextState.lastStationId = evt.stationId || 'lemari_berkas';
          nextState.lastEventType = evtType;
          nextState.stage = evtType;
          nextState.lastOrderSummary = gearRes.summaryNote;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        } else if (evtType === 'process_polsek_service') {
          const activeCase = normalizePolisiSpktCase(nextState.spktCase);
          const spktClaim = activeCase ? nextClaimedUnits[activeCase.unitKey] : undefined;
          if (spktClaim && spktClaim.uid !== params.session.uid) {
            rejectedEvents.push({
              eventId,
              reason: `Berkas "${activeCase?.unitKey}" sudah diambil petugas piket lain.`,
            });
            continue;
          }
          const spktRes = validatePolisiSpktService({
            gearEquipped: Boolean(nextState.gearEquipped),
            activeCase,
            rankIndex: effectiveRankIndex,
            submissionRaw: evt.payload?.polisiSpkt ?? evt.payload,
            priorCount: Number(nextCounters.unitBreakdown.process_polsek_service || 0),
            elapsedSinceLastEventMs: Math.max(0, evtTimeMs - lastEventAtMs),
          });
          if (!spktRes.ok) {
            rejectedEvents.push({ eventId, reason: spktRes.reason });
            continue;
          }

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          if (activeCase) {
            nextClaimedUnits[activeCase.unitKey] = {
              uid: params.session.uid,
              sessionId: params.session.sessionId,
              claimedAtMs: evtTimeMs,
              completedAtMs: evtTimeMs,
              status: 'completed',
            };
            claimedSet.add(activeCase.unitKey);
          }

          polisiState.spktCasesClosed += 1;
          const totalPolisiOps =
            polisiState.spktCasesClosed +
            polisiState.trafficStopsClosed +
            polisiState.tkpResolvedCount;
          if (totalPolisiOps % 2 === 1) {
            polisiState.cellInspectionNeeded = true;
          }

          const nextCaseIdx = findFreePolisiIndex(
            'polsek_spkt_',
            Number(nextState.spktIndex ?? activeCase?.caseIndex ?? 0) + 1
          );
          nextState.spktIndex = nextCaseIdx;
          nextState.spktCase = generatePolisiSpktCase({
            seed: params.workplace.seed,
            caseIndex: nextCaseIdx,
            rankIndex: effectiveRankIndex,
          });
          nextState.integrityScore = Math.max(
            0,
            Math.min(100, Number(nextState.integrityScore ?? 100) + spktRes.integrityDelta)
          );

          nextCounters.unitsDone += 1;
          nextCounters.unitBreakdown.process_polsek_service =
            (nextCounters.unitBreakdown.process_polsek_service || 0) + 1;
          nextCounters.qualitySum += spktRes.qualityScore;
          nextCounters.qualityCount += 1;
          if (spktRes.isError) nextCounters.errors += 1;

          queueCursor = Math.max(queueCursor, (activeCase?.caseIndex ?? 0) + 1);
          queuePointer = queueCursor;
          nextState.lastStationId = evt.stationId || 'meja_penyidik';
          nextState.lastEventType = evtType;
          nextState.stage = 'unit_completed';
          nextState.lastOrderSummary = spktRes.summaryNote;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        } else if (evtType === 'resolve_traffic_stop') {
          const activeTask = normalizePolisiTrafficTask(nextState.trafficTask);
          const trafficClaim = activeTask ? nextClaimedUnits[activeTask.unitKey] : undefined;
          if (trafficClaim && trafficClaim.uid !== params.session.uid) {
            rejectedEvents.push({
              eventId,
              reason: `Pos patroli "${activeTask?.unitKey}" sudah ditangani petugas lain.`,
            });
            continue;
          }
          const trafficRes = validatePolisiTrafficStop({
            gearEquipped: Boolean(nextState.gearEquipped),
            activeTask,
            rankIndex: effectiveRankIndex,
            submissionRaw: evt.payload?.polisiTraffic ?? evt.payload,
            coords: evt.coords ?? null,
            priorCount: Number(nextCounters.unitBreakdown.resolve_traffic_stop || 0),
            elapsedSinceLastEventMs: Math.max(0, evtTimeMs - lastEventAtMs),
          });
          if (!trafficRes.ok) {
            rejectedEvents.push({ eventId, reason: trafficRes.reason });
            continue;
          }

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          if (activeTask) {
            nextClaimedUnits[activeTask.unitKey] = {
              uid: params.session.uid,
              sessionId: params.session.sessionId,
              claimedAtMs: evtTimeMs,
              completedAtMs: evtTimeMs,
              status: 'completed',
            };
            claimedSet.add(activeTask.unitKey);
          }

          polisiState.trafficStopsClosed += 1;
          const totalPolisiOps =
            polisiState.spktCasesClosed +
            polisiState.trafficStopsClosed +
            polisiState.tkpResolvedCount;
          if (totalPolisiOps % 2 === 1) {
            polisiState.cellInspectionNeeded = true;
          }

          const nextTrafficIdx = findFreePolisiIndex(
            'polsek_traffic_',
            Number(nextState.trafficIndex ?? activeTask?.trafficIndex ?? 0) + 1
          );
          nextState.trafficIndex = nextTrafficIdx;
          nextState.trafficTask = generatePolisiTrafficTask({
            seed: params.workplace.seed,
            trafficIndex: nextTrafficIdx,
            rankIndex: effectiveRankIndex,
          });
          nextState.integrityScore = Math.max(
            0,
            Math.min(100, Number(nextState.integrityScore ?? 100) + trafficRes.integrityDelta)
          );
          if (trafficRes.bribeAccepted) {
            nextState.bribesAccepted = Number(nextState.bribesAccepted ?? 0) + 1;
          }

          nextCounters.unitsDone += 1;
          nextCounters.unitBreakdown.resolve_traffic_stop =
            (nextCounters.unitBreakdown.resolve_traffic_stop || 0) + 1;
          nextCounters.qualitySum += trafficRes.qualityScore;
          nextCounters.qualityCount += 1;
          if (trafficRes.isError) nextCounters.errors += 1;
          if (trafficRes.incidentResolved) nextCounters.incidentsResolved += 1;

          queueCursor = Math.max(queueCursor, (activeTask?.trafficIndex ?? 0) + 1);
          queuePointer = queueCursor;
          nextState.lastStationId = activeTask?.spotId || evt.stationId || 'patrol_post';
          nextState.lastEventType = evtType;
          nextState.stage = 'unit_completed';
          nextState.lastOrderSummary = trafficRes.summaryNote;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        } else if (evtType === 'resolve_field_incident') {
          const activeTkp = normalizePolisiTkpTask(nextState.tkpTask);
          const tkpClaim = activeTkp ? nextClaimedUnits[activeTkp.unitKey] : undefined;
          if (tkpClaim && tkpClaim.uid !== params.session.uid) {
            rejectedEvents.push({
              eventId,
              reason: `Panggilan TKP "${activeTkp?.unitKey}" sudah ditangani petugas lain.`,
            });
            continue;
          }
          const tkpRes = validatePolisiFieldIncident({
            gearEquipped: Boolean(nextState.gearEquipped),
            activeTask: activeTkp,
            rankIndex: effectiveRankIndex,
            submissionRaw: evt.payload?.polisiTkp ?? evt.payload,
            coords: evt.coords ?? null,
            priorCount: Number(nextCounters.unitBreakdown.resolve_field_incident || 0),
            elapsedSinceLastEventMs: Math.max(0, evtTimeMs - lastEventAtMs),
          });
          if (!tkpRes.ok) {
            rejectedEvents.push({ eventId, reason: tkpRes.reason });
            continue;
          }

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          if (activeTkp) {
            nextClaimedUnits[activeTkp.unitKey] = {
              uid: params.session.uid,
              sessionId: params.session.sessionId,
              claimedAtMs: evtTimeMs,
              completedAtMs: evtTimeMs,
              status: 'completed',
            };
            claimedSet.add(activeTkp.unitKey);
          }

          polisiState.tkpResolvedCount += 1;
          const totalPolisiOps =
            polisiState.spktCasesClosed +
            polisiState.trafficStopsClosed +
            polisiState.tkpResolvedCount;
          if (totalPolisiOps % 2 === 1) {
            polisiState.cellInspectionNeeded = true;
          }

          const nextTkpIdx = findFreePolisiIndex(
            'polsek_tkp_',
            Number(nextState.tkpIndex ?? activeTkp?.tkpIndex ?? 0) + 1
          );
          nextState.tkpIndex = nextTkpIdx;
          nextState.tkpTask = generatePolisiTkpTask({
            seed: params.workplace.seed,
            tkpIndex: nextTkpIdx,
            rankIndex: effectiveRankIndex,
          });
          nextState.integrityScore = Math.max(
            0,
            Math.min(100, Number(nextState.integrityScore ?? 100) + tkpRes.integrityDelta)
          );

          nextCounters.unitsDone += 1;
          nextCounters.unitBreakdown.resolve_field_incident =
            (nextCounters.unitBreakdown.resolve_field_incident || 0) + 1;
          nextCounters.qualitySum += tkpRes.qualityScore;
          nextCounters.qualityCount += 1;
          if (tkpRes.isError) nextCounters.errors += 1;
          if (tkpRes.incidentResolved) nextCounters.incidentsResolved += 1;

          queueCursor = Math.max(queueCursor, (activeTkp?.tkpIndex ?? 0) + 1);
          queuePointer = queueCursor;
          nextState.lastStationId = activeTkp?.tkpId || evt.stationId || 'tkp';
          nextState.lastEventType = evtType;
          nextState.stage = 'unit_completed';
          nextState.lastOrderSummary = tkpRes.summaryNote;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        } else if (evtType === 'check_cell_zone') {
          const cellRes = validatePolisiCellCheck({
            stationStates: polisiState,
            nowMs: evtTimeMs,
          });
          if (!cellRes.ok) {
            rejectedEvents.push({ eventId, reason: cellRes.reason });
            continue;
          }
          polisiState = cellRes.nextStationStates;

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          nextCounters.incidentsResolved += 1;
          nextCounters.unitBreakdown.check_cell_zone =
            (nextCounters.unitBreakdown.check_cell_zone || 0) + 1;
          nextCounters.qualitySum += cellRes.qualityScore;
          nextCounters.qualityCount += 1;
          nextState.lastStationId = 'sel_tahanan';
          nextState.lastEventType = evtType;
          nextState.stage = evtType;
          nextState.lastOrderSummary = cellRes.summaryNote;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        }
      }

      // Validasi khusus pekerjaan embodied keluarga administrasi_properti (Kantor Agen & Gedung Sate)
      if (isEmbodiedProperti && propertiState && isPropertiWorkplace(wpStationKey)) {
        const findFreePropertiIndex = (startFrom: number): number => {
          let cand = startFrom;
          const prefix = `${wpStationKey}_u`;
          for (let step = 0; step < 30; step++) {
            const existing = nextClaimedUnits[`${prefix}${cand}`];
            if (!existing) return cand;
            cand += 1;
          }
          return cand;
        };

        if (evtType === 'brief_client_and_pick_file') {
          const activeBrief = normalizePropertiClientBrief(nextState.propertiClientBrief);
          const activeTour = normalizePropertiTour(nextState.propertiTour);
          const activeArchive = normalizeGedungSateArchive(nextState.gedungSateArchive);
          const targetUnitKey =
            wpStationKey === 'gedung_sate' ? activeArchive?.unitKey : activeBrief?.unitKey;
          const claimCheck = targetUnitKey ? nextClaimedUnits[targetUnitKey] : undefined;
          if (claimCheck && claimCheck.uid !== params.session.uid) {
            rejectedEvents.push({
              eventId,
              reason: `Berkas "${targetUnitKey}" sudah diambil rekan kerja lain.`,
            });
            continue;
          }

          const pickRes = validatePropertiBriefAndPickFile({
            workplaceId: wpStationKey,
            seed: params.workplace.seed,
            rankIndex: effectiveRankIndex,
            brief: activeBrief,
            activeTour,
            activeArchive,
            submissionRaw: evt.payload?.propertiPick ?? evt.payload,
            elapsedSinceLastEventMs: Math.max(0, evtTimeMs - lastEventAtMs),
          });
          if (!pickRes.ok) {
            rejectedEvents.push({ eventId, reason: pickRes.reason });
            continue;
          }

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          nextClaimedUnits[pickRes.unitKey] = {
            uid: params.session.uid,
            sessionId: params.session.sessionId,
            claimedAtMs: evtTimeMs,
            completedAtMs: null,
            status: 'claimed',
          };
          claimedSet.add(pickRes.unitKey);

          if (pickRes.mode === 'agen_tour' && pickRes.tour) {
            nextState.propertiTour = pickRes.tour;
          } else if (pickRes.mode === 'gedung_sate_archive' && pickRes.archiveTask) {
            nextState.gedungSateArchive = pickRes.archiveTask;
          }
          propertiState.briefsHandled += 1;
          propertiState.lastUpdatedAtMs = evtTimeMs;

          nextCounters.unitBreakdown.brief_client_and_pick_file =
            (nextCounters.unitBreakdown.brief_client_and_pick_file || 0) + 1;
          nextCounters.qualitySum += 95;
          nextCounters.qualityCount += 1;

          nextState.carryingItem = pickRes.carryingLabel;
          nextState.lastStationId = evt.stationId || 'rak_arsip_1';
          nextState.lastEventType = evtType;
          nextState.stage = evtType;
          nextState.lastOrderSummary = pickRes.summaryNote;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        } else if (evtType === 'inspect_property_point') {
          if (wpStationKey !== 'kantor_agen') {
            rejectedEvents.push({
              eventId,
              reason: 'Survei fisik properti hanya dilakukan oleh Agen Properti.',
            });
            continue;
          }
          const activeTour = normalizePropertiTour(nextState.propertiTour);
          const inspRes = validatePropertiInspectPoint({
            tour: activeTour,
            submissionRaw: evt.payload?.propertiInspect ?? evt.payload,
            coords: evt.coords ?? null,
            priorCount: Number(nextCounters.unitBreakdown.inspect_property_point || 0),
            elapsedSinceLastEventMs: Math.max(0, evtTimeMs - lastEventAtMs),
          });
          if (!inspRes.ok) {
            rejectedEvents.push({ eventId, reason: inspRes.reason });
            continue;
          }

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          nextState.propertiTour = inspRes.nextTour;
          if (inspRes.nextTour.readyToClose) {
            propertiState.toursCompleted += 1;
          }
          propertiState.lastUpdatedAtMs = evtTimeMs;

          nextCounters.unitsDone += 1;
          nextCounters.unitBreakdown.inspect_property_point =
            (nextCounters.unitBreakdown.inspect_property_point || 0) + 1;
          nextCounters.qualitySum += inspRes.qualityScore;
          nextCounters.qualityCount += 1;

          nextState.lastStationId = inspRes.nextTour.pickedPropertyId;
          nextState.lastEventType = evtType;
          nextState.stage = inspRes.nextTour.readyToClose ? 'tour_ready_to_close' : evtType;
          nextState.lastOrderSummary = inspRes.summaryNote;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        } else if (evtType === 'propose_valuation_and_close') {
          if (wpStationKey !== 'kantor_agen') {
            rejectedEvents.push({
              eventId,
              reason: 'Negosiasi & closing AJB hanya tersedia di Kantor Agen Properti.',
            });
            continue;
          }
          const activeTour = normalizePropertiTour(nextState.propertiTour);
          const closeRes = validatePropertiValuationAndClose({
            tour: activeTour,
            submissionRaw: evt.payload?.propertiClose ?? evt.payload,
          });
          if (!closeRes.ok) {
            rejectedEvents.push({ eventId, reason: closeRes.reason });
            continue;
          }

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          if (activeTour) {
            nextClaimedUnits[activeTour.unitKey] = {
              uid: params.session.uid,
              sessionId: params.session.sessionId,
              claimedAtMs: nextClaimedUnits[activeTour.unitKey]?.claimedAtMs ?? evtTimeMs,
              completedAtMs: evtTimeMs,
              status: 'completed',
            };
            claimedSet.add(activeTour.unitKey);
          }

          propertiState.dealsClosed += 1;
          propertiState.lastUpdatedAtMs = evtTimeMs;

          const nextIdx = findFreePropertiIndex(
            Number(nextState.unitIndex ?? activeTour?.unitIndex ?? 0) + 1
          );
          nextState.unitIndex = nextIdx;
          nextState.propertiTour = null;
          nextState.propertiClientBrief = generatePropertiClientBrief({
            seed: params.workplace.seed,
            unitIndex: nextIdx,
            rankIndex: effectiveRankIndex,
          });
          nextState.carryingItem = null;

          nextCounters.unitsDone += 1;
          nextCounters.unitBreakdown.propose_valuation_and_close =
            (nextCounters.unitBreakdown.propose_valuation_and_close || 0) + 1;
          nextCounters.qualitySum += closeRes.qualityScore;
          nextCounters.qualityCount += 1;
          if (closeRes.isError) nextCounters.errors += 1;
          if (closeRes.incidentResolved) nextCounters.incidentsResolved += 1;

          queueCursor = Math.max(queueCursor, (activeTour?.unitIndex ?? 0) + 1);
          queuePointer = queueCursor;
          nextState.lastStationId = evt.stationId || 'meja_konsultasi';
          nextState.lastEventType = evtType;
          nextState.stage = 'unit_completed';
          nextState.lastOrderSummary = closeRes.summaryNote;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        } else if (evtType === 'process_archive_request') {
          if (wpStationKey !== 'gedung_sate') {
            rejectedEvents.push({
              eventId,
              reason: 'Pengesahan berkas dinas hanya dilakukan di Gedung Sate.',
            });
            continue;
          }
          const activeArchive = normalizeGedungSateArchive(nextState.gedungSateArchive);
          const archRes = validateGedungSateArchive({
            archive: activeArchive,
            submissionRaw: evt.payload?.gedungSateArchive ?? evt.payload,
            elapsedSinceLastEventMs: Math.max(0, evtTimeMs - lastEventAtMs),
          });
          if (!archRes.ok) {
            rejectedEvents.push({ eventId, reason: archRes.reason });
            continue;
          }

          const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
          activeWorkMs += Math.min(elapsedSincePrev, idleTimeoutMs);
          lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

          if (activeArchive) {
            nextClaimedUnits[activeArchive.unitKey] = {
              uid: params.session.uid,
              sessionId: params.session.sessionId,
              claimedAtMs: nextClaimedUnits[activeArchive.unitKey]?.claimedAtMs ?? evtTimeMs,
              completedAtMs: evtTimeMs,
              status: 'completed',
            };
            claimedSet.add(activeArchive.unitKey);
          }

          propertiState.archivesProcessed += 1;
          propertiState.lastUpdatedAtMs = evtTimeMs;

          const nextIdx = findFreePropertiIndex(
            Number(nextState.unitIndex ?? activeArchive?.unitIndex ?? 0) + 1
          );
          nextState.unitIndex = nextIdx;
          nextState.gedungSateArchive = generateGedungSateArchiveTask({
            seed: params.workplace.seed,
            unitIndex: nextIdx,
            rankIndex: effectiveRankIndex,
          });
          nextState.carryingItem = null;

          nextCounters.unitsDone += 1;
          nextCounters.unitBreakdown.process_archive_request =
            (nextCounters.unitBreakdown.process_archive_request || 0) + 1;
          nextCounters.qualitySum += archRes.qualityScore;
          nextCounters.qualityCount += 1;
          if (archRes.isError) nextCounters.errors += 1;
          if (archRes.incidentResolved) nextCounters.incidentsResolved += 1;

          queueCursor = Math.max(queueCursor, (activeArchive?.unitIndex ?? 0) + 1);
          queuePointer = queueCursor;
          nextState.lastStationId = evt.stationId || 'meja_konsultasi';
          nextState.lastEventType = evtType;
          nextState.stage = 'unit_completed';
          nextState.lastOrderSummary = archRes.summaryNote;
          processedSet.add(eventId);
          acceptedEventIds.push(eventId);
          continue;
        }
      }

      if (unitKey) {
        nextClaimedUnits[unitKey] = {
          uid: params.session.uid,
          sessionId: params.session.sessionId,
          claimedAtMs: existingClaim?.claimedAtMs ?? evtTimeMs,
          completedAtMs: isUnitIncrement ? evtTimeMs : existingClaim?.completedAtMs ?? null,
          status: isUnitIncrement ? 'completed' : 'claimed',
        };
        claimedSet.add(unitKey);
      }

      // Hitung waktu aktif nyata tanpa menghitung waktu AFK melebihi idleTimeoutMs
      const elapsedSincePrev = Math.max(0, evtTimeMs - lastEventAtMs);
      const creditedMs = Math.min(elapsedSincePrev, idleTimeoutMs);
      activeWorkMs += creditedMs;
      lastEventAtMs = Math.max(lastEventAtMs, evtTimeMs);

      if (isUnitIncrement) {
        nextCounters.unitsDone += 1;
        nextCounters.unitBreakdown[evtType] = (nextCounters.unitBreakdown[evtType] || 0) + 1;
        queueCursor += 1;
        queuePointer = queueCursor;
      } else if (evtType in fam.unitPay) {
        nextCounters.unitBreakdown[evtType] = (nextCounters.unitBreakdown[evtType] || 0) + 1;
      }

      if (typeof evt.quality === 'number' && Number.isFinite(evt.quality)) {
        const clampedQ = Math.max(0, Math.min(100, Math.round(evt.quality)));
        nextCounters.qualitySum += clampedQ;
        nextCounters.qualityCount += 1;
      }
      if (evt.isError) {
        nextCounters.errors += 1;
      }
      if (evt.incidentResolved) {
        nextCounters.incidentsResolved += 1;
      }
      if (typeof evt.cashDelta === 'number' && Number.isFinite(evt.cashDelta)) {
        drawerCash = Math.max(0, Math.round(drawerCash + evt.cashDelta));
      }
      if (typeof evt.codCollected === 'number' && Number.isFinite(evt.codCollected)) {
        codCash = Math.max(0, Math.round(codCash + Math.max(0, evt.codCollected)));
      }
      if (typeof evt.codDeposited === 'number' && Number.isFinite(evt.codDeposited)) {
        codCash = Math.max(0, Math.round(codCash - Math.max(0, evt.codDeposited)));
      }

      if (evt.stationId) {
        nextState.lastStationId = evt.stationId;
      }
      nextState.lastEventType = evtType;
      nextState.stage = isUnitIncrement ? 'unit_completed' : evtType;

      processedSet.add(eventId);
      acceptedEventIds.push(eventId);
    }

    if (isEmbodiedKasir && minimarketState) {
      nextStationStates[wpStationKey] = minimarketState as unknown as Record<string, unknown>;
    } else if (isEmbodiedLapak && lapakState) {
      nextStationStates[wpStationKey] = lapakState as unknown as Record<string, unknown>;
    } else if (isEmbodiedProduksi && produksiState) {
      nextStationStates[wpStationKey] = produksiState as unknown as Record<string, unknown>;
    } else if (isEmbodiedGuru && guruState) {
      nextStationStates[wpStationKey] = guruState as unknown as Record<string, unknown>;
    } else if (isEmbodiedRute && ruteState) {
      nextStationStates[wpStationKey] = ruteState as unknown as Record<string, unknown>;
    } else if (isEmbodiedPolisi && polisiState) {
      nextStationStates[wpStationKey] = polisiState as unknown as Record<string, unknown>;
    } else if (isEmbodiedProperti && propertiState) {
      nextStationStates[wpStationKey] = propertiState as unknown as Record<string, unknown>;
    }

    const updatedSession: WorkSessionState = {
      ...params.session,
      lastActiveAtMs: params.nowMs,
      lastEventAtMs,
      activeWorkMs,
      queuePointer,
      state: nextState,
      counters: nextCounters,
      drawerCash,
      codCash,
      processedEventIds: Array.from(processedSet).slice(-maxRecentIds),
      claimedUnitKeys: Array.from(claimedSet).slice(-32),
      version: Number(params.session.version || 1) + 1,
      updatedAtMs: params.nowMs,
    };

    updatedSession.wagePreview = this.computeWageBreakdown({
      session: updatedSession,
      jobConfig: params.jobConfig,
      nowMs: params.nowMs,
      rankIndex: effectiveRankIndex,
      activeWorkerCount: effectiveActiveWorkers,
      skills: params.skills,
    });

    const updatedWorkplace = this.syncWorkplaceSlot(
      {
        ...params.workplace,
        queueCursor,
        claimedUnits: nextClaimedUnits,
        stationStates: nextStationStates,
        version: Number(params.workplace.version || 1) + 1,
      },
      params.workplace.workplaceId,
      params.workplace.zone,
      {
        dayIndex: 0,
        gameHour: 0,
        slotIndex: 0,
        slotKey: params.workplace.slotKey,
        seed: params.workplace.seed,
      },
      params.nowMs,
      params.jobConfig.runtimeFamily
    );

    return {
      nextSession: updatedSession,
      nextWorkplace: updatedWorkplace,
      acceptedEventIds,
      rejectedEvents,
    };
  }
}
