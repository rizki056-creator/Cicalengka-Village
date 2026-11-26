import workSystemJson from '../config/workSystem.json';
import { extractUnitIndexFromKey } from './kasirMinimarketRuntime';

export type LapakStallId = 'lapak_utama' | 'lapak_grosir';
export type LapakNegotiationChoice = 'accept_offer' | 'counter_middle' | 'hold_with_bonus';

export interface LapakCommodityEntry {
  id: string;
  name: string;
  pricePerKg: number;
  stall: LapakStallId;
  perishable: boolean;
  badLabel: string;
}

export interface LapakOrderRequestItem {
  commodityId: string;
  name: string;
  targetGrams: number;
  unitPricePerKg: number;
  subtotalListPrice: number;
  stall: LapakStallId;
}

export interface LapakOrderLot {
  lotId: string;
  commodityId: string;
  name: string;
  grams: number;
  fresh: boolean;
  badLabel: string | null;
  stall: LapakStallId;
}

export interface LapakBuyerOrder {
  unitKey: string;
  unitIndex: number;
  workplaceId: string;
  npcName: string;
  buyerRoleLabel: string;
  isBulkOrder: boolean;
  isFussyBuyer: boolean;
  requests: LapakOrderRequestItem[];
  crateLots: LapakOrderLot[];
  targetTotalGrams: number;
  listPrice: number;
  buyerInitialOffer: number;
  counterMiddlePrice: number;
  holdBonusPrice: number;
  allowsHoldBonus: boolean;
  hasPriceSurgeEvent: boolean;
}

export interface LapakServeSubmission {
  selectedLotIds: string[];
  discardedBadLotIds: string[];
  weighedGrams: number;
  negotiationChoice: LapakNegotiationChoice;
  serviceDurationMs?: number;
}

export interface LapakStationStates {
  stalls: Record<LapakStallId, number>;
  emptySinceMs: Partial<Record<LapakStallId, number>>;
  wasteBasketCount: number;
  priceSurgeActive: boolean;
  priceSurgeTriggeredAtUnit: number;
}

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

function createLapakRng(seed: number, salt = 0): () => number {
  let state = (seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundTo500(n: number): number {
  return Math.max(500, Math.round(n / 500) * 500);
}

export function getLapakConfig() {
  return workSystemJson.lapakNiaga;
}

export function getLapakWorkplaceVariant(workplaceId: string): {
  label: string;
  commodities: LapakCommodityEntry[];
  stations: Record<string, { x: number; z: number }>;
  supervisorMessages: Record<string, string>;
} {
  const cfg = getLapakConfig();
  const isNagreg = workplaceId === 'kios_oleh_oleh_nagreg';
  const raw = isNagreg ? cfg.kios_oleh_oleh_nagreg : cfg.pasar;
  return {
    label: raw.label,
    commodities: raw.commodities.map((c) => ({
      id: c.id,
      name: c.name,
      pricePerKg: Number(c.pricePerKg),
      stall: c.stall === 'lapak_grosir' ? 'lapak_grosir' : 'lapak_utama',
      perishable: Boolean(c.perishable),
      badLabel: c.badLabel,
    })),
    stations: raw.stations as Record<string, { x: number; z: number }>,
    supervisorMessages: raw.supervisorMessages as Record<string, string>,
  };
}

export function createInitialLapakStationStates(): LapakStationStates {
  const cfg = getLapakConfig();
  return {
    stalls: {
      lapak_utama: Number(cfg.initialStallStocks?.lapak_utama ?? 5),
      lapak_grosir: Number(cfg.initialStallStocks?.lapak_grosir ?? 4),
    },
    emptySinceMs: {},
    wasteBasketCount: 0,
    priceSurgeActive: false,
    priceSurgeTriggeredAtUnit: -1,
  };
}

export function normalizeLapakStationStates(raw: unknown): LapakStationStates {
  const base = createInitialLapakStationStates();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  const stallsRaw = (obj.stalls && typeof obj.stalls === 'object' ? obj.stalls : {}) as Record<string, unknown>;
  const emptyRaw = (obj.emptySinceMs && typeof obj.emptySinceMs === 'object' ? obj.emptySinceMs : {}) as Record<
    string,
    unknown
  >;
  return {
    stalls: {
      lapak_utama:
        typeof stallsRaw.lapak_utama === 'number'
          ? Math.max(0, Math.floor(stallsRaw.lapak_utama))
          : base.stalls.lapak_utama,
      lapak_grosir:
        typeof stallsRaw.lapak_grosir === 'number'
          ? Math.max(0, Math.floor(stallsRaw.lapak_grosir))
          : base.stalls.lapak_grosir,
    },
    emptySinceMs: {
      ...(typeof emptyRaw.lapak_utama === 'number' ? { lapak_utama: emptyRaw.lapak_utama } : {}),
      ...(typeof emptyRaw.lapak_grosir === 'number' ? { lapak_grosir: emptyRaw.lapak_grosir } : {}),
    },
    wasteBasketCount:
      typeof obj.wasteBasketCount === 'number' ? Math.max(0, Math.floor(obj.wasteBasketCount)) : 0,
    priceSurgeActive: Boolean(obj.priceSurgeActive),
    priceSurgeTriggeredAtUnit:
      typeof obj.priceSurgeTriggeredAtUnit === 'number' ? obj.priceSurgeTriggeredAtUnit : -1,
  };
}

export function generateLapakOrder(params: {
  workplaceId: string;
  seed: number;
  unitIndex: number;
  rankIndex?: number;
}): LapakBuyerOrder {
  const cfg = getLapakConfig();
  const variant = getLapakWorkplaceVariant(params.workplaceId);
  const rankIndex = Math.max(0, Math.floor(params.rankIndex ?? 0));
  const unitIndex = Math.max(0, Math.floor(params.unitIndex));
  const unitKey = `${params.workplaceId}_u${unitIndex}`;

  const baseRng = createLapakRng(params.seed, unitIndex + 101);
  const npcName = NPC_FIRST_NAMES[Math.floor(baseRng() * NPC_FIRST_NAMES.length)];
  const roll = baseRng();

  const lapakRng = createLapakRng(params.seed, unitIndex * 23 + 7717);
  const isBulkOrder = rankIndex >= Number(cfg.bulkOrderMinRankIndex ?? 2) && lapakRng() < 0.4;
  const isFussyBuyer = roll > 0.72 || lapakRng() < 0.3;

  const availableCatalog =
    rankIndex === 0
      ? variant.commodities.filter((c) => c.stall === 'lapak_utama')
      : variant.commodities;
  const catalog = availableCatalog.length > 0 ? availableCatalog : variant.commodities;

  const requestCount =
    isBulkOrder
      ? 2
      : rankIndex >= Number(cfg.multiItemMinRankIndex ?? 1)
        ? lapakRng() < 0.55
          ? 3
          : 2
        : 1;

  const pickedIdx = new Set<number>();
  const requests: LapakOrderRequestItem[] = [];
  const crateLots: LapakOrderLot[] = [];

  for (let i = 0; i < requestCount; i++) {
    let idx = Math.floor(lapakRng() * catalog.length);
    let guard = 0;
    while (pickedIdx.has(idx) && pickedIdx.size < catalog.length && guard < 10) {
      idx = (idx + 1) % catalog.length;
      guard++;
    }
    pickedIdx.add(idx);
    const comm = catalog[idx] ?? catalog[0];

    const gramChoices = isBulkOrder ? [2500, 3000, 4000, 5000] : [250, 500, 750, 1000];
    const targetGrams = gramChoices[Math.floor(lapakRng() * gramChoices.length)];
    const subtotalListPrice = roundTo500((comm.pricePerKg * targetGrams) / 1000);

    requests.push({
      commodityId: comm.id,
      name: comm.name,
      targetGrams,
      unitPricePerKg: comm.pricePerKg,
      subtotalListPrice,
      stall: comm.stall,
    });

    // Pecah ke ikatan/kemasan segar di peti & tambahkan peluang lot busuk (~36%)
    const baseBundle = isBulkOrder ? 1000 : 250;
    crateLots.push({
      lotId: `lot_${unitIndex}_${i}_fresh_a`,
      commodityId: comm.id,
      name: comm.name,
      grams: Math.min(targetGrams, baseBundle),
      fresh: true,
      badLabel: null,
      stall: comm.stall,
    });
    if (targetGrams > baseBundle) {
      crateLots.push({
        lotId: `lot_${unitIndex}_${i}_fresh_b`,
        commodityId: comm.id,
        name: comm.name,
        grams: targetGrams - baseBundle,
        fresh: true,
        badLabel: null,
        stall: comm.stall,
      });
    }

    if (lapakRng() < Number(cfg.defectRate ?? 0.36) || (i === 0 && roll > 0.72)) {
      crateLots.push({
        lotId: `lot_${unitIndex}_${i}_bad`,
        commodityId: comm.id,
        name: comm.name,
        grams: 250,
        fresh: false,
        badLabel: comm.badLabel,
        stall: comm.stall,
      });
    }
  }

  // Pastikan minimal ada 1 lot rusak pada sekitar tiap unit ke-2 agar fitur sortir selalu terasa
  if (crateLots.every((l) => l.fresh) && requests.length > 0 && unitIndex % 2 === 1) {
    const firstReq = requests[0];
    const comm = catalog.find((c) => c.id === firstReq.commodityId) ?? catalog[0];
    crateLots.push({
      lotId: `lot_${unitIndex}_0_bad_extra`,
      commodityId: comm.id,
      name: comm.name,
      grams: 250,
      fresh: false,
      badLabel: comm.badLabel,
      stall: comm.stall,
    });
  }

  const targetTotalGrams = requests.reduce((sum, r) => sum + r.targetGrams, 0);
  const listPrice = requests.reduce((sum, r) => sum + r.subtotalListPrice, 0);
  const buyerInitialOffer = roundTo500(listPrice * (isBulkOrder ? 0.84 : 0.86));
  const counterMiddlePrice = roundTo500((listPrice + buyerInitialOffer) / 2);
  const holdBonusPrice = isBulkOrder ? roundTo500(listPrice * 0.94) : listPrice;
  const allowsHoldBonus = rankIndex >= 1 || !isFussyBuyer;

  const isNagreg = params.workplaceId === 'kios_oleh_oleh_nagreg';
  const buyerRoleLabel = isBulkOrder
    ? isNagreg
      ? 'Rombongan Wisatawan Borongan'
      : 'Pemilik Warung (Borongan)'
    : isNagreg
      ? 'Wisatawan Singgah'
      : isFussyBuyer
        ? 'Pembeli Teliti'
        : 'Pelanggan Pasar';

  return {
    unitKey,
    unitIndex,
    workplaceId: params.workplaceId,
    npcName,
    buyerRoleLabel,
    isBulkOrder,
    isFussyBuyer,
    requests,
    crateLots,
    targetTotalGrams,
    listPrice,
    buyerInitialOffer,
    counterMiddlePrice,
    holdBonusPrice,
    allowsHoldBonus,
    hasPriceSurgeEvent: unitIndex % 3 === 2,
  };
}

export function validateLapakServe(params: {
  workplaceId: string;
  seed: number;
  unitKey: string | null | undefined;
  rankIndex: number;
  submissionRaw: unknown;
  priorServeCount: number;
  elapsedSinceLastEventMs: number;
  patienceStartMs?: number | null;
  nowMs: number;
}):
  | { ok: false; reason: string }
  | {
      ok: true;
      order: LapakBuyerOrder;
      qualityScore: number;
      isError: boolean;
      walkedAway: boolean;
      agreedPrice: number;
      cashDrawerDelta: number;
      wasteItemsAdded: number;
      stallDepletions: Partial<Record<LapakStallId, number>>;
      shouldTriggerPriceSurge: boolean;
      summaryNote: string;
    } {
  const cfg = getLapakConfig();
  const unitIndex = extractUnitIndexFromKey(params.unitKey);
  if (unitIndex === null) {
    return { ok: false, reason: 'ID antrean pembeli lapak tidak valid.' };
  }
  if (!params.submissionRaw || typeof params.submissionRaw !== 'object') {
    return { ok: false, reason: 'Data penimbangan & tawar-menawar lapak wajib dikirim.' };
  }

  const sub = params.submissionRaw as Partial<LapakServeSubmission>;
  if (!Array.isArray(sub.selectedLotIds) || !Array.isArray(sub.discardedBadLotIds)) {
    return { ok: false, reason: 'Daftar sortir bahan segar & busuk tidak lengkap.' };
  }
  if (typeof sub.weighedGrams !== 'number' || !Number.isFinite(sub.weighedGrams) || sub.weighedGrams <= 0) {
    return { ok: false, reason: 'Berat timbangan barang wajib lebih dari 0 gram.' };
  }

  const negChoice = sub.negotiationChoice;
  if (negChoice !== 'accept_offer' && negChoice !== 'counter_middle' && negChoice !== 'hold_with_bonus') {
    return { ok: false, reason: 'Pilihan negosiasi pembeli tidak valid.' };
  }

  const minDurMs = Number(cfg.minBuyerDurationMs ?? 4000);
  const serviceDurationMs = Number(sub.serviceDurationMs ?? params.elapsedSinceLastEventMs);
  if (params.priorServeCount > 0 && params.elapsedSinceLastEventMs < minDurMs && serviceDurationMs < minDurMs) {
    return { ok: false, reason: 'Durasi sortir & menimbang di lapak terlalu cepat dari batas wajar.' };
  }

  const order = generateLapakOrder({
    workplaceId: params.workplaceId,
    seed: params.seed,
    unitIndex,
    rankIndex: params.rankIndex,
  });

  const selectedSet = new Set(sub.selectedLotIds.map((x) => String(x)));
  const discardedSet = new Set(sub.discardedBadLotIds.map((x) => String(x)));
  const freshLots = order.crateLots.filter((l) => l.fresh);
  const badLots = order.crateLots.filter((l) => !l.fresh);

  let quality = 100;
  let errorCount = 0;
  let soldBadItem = false;

  for (const fl of freshLots) {
    if (!selectedSet.has(fl.lotId)) {
      quality -= 16;
      errorCount += 1;
    }
  }
  for (const bl of badLots) {
    if (selectedSet.has(bl.lotId)) {
      soldBadItem = true;
      quality -= 35;
      errorCount += 1;
    } else if (!discardedSet.has(bl.lotId)) {
      quality -= 10;
    }
  }

  const tolGrams = Number(cfg.weightToleranceGrams ?? 50);
  const underweightRatio = Number(cfg.underweightCheatThresholdRatio ?? 0.85);
  const gramDiff = Math.abs(sub.weighedGrams - order.targetTotalGrams);
  const isSeverelyUnderweight = sub.weighedGrams < order.targetTotalGrams * underweightRatio;

  if (isSeverelyUnderweight) {
    quality -= 30;
    errorCount += 1;
  } else if (gramDiff > tolGrams) {
    quality -= 18;
    errorCount += 1;
  }

  let walkedAway = false;
  let agreedPrice = order.buyerInitialOffer;

  if (soldBadItem) {
    walkedAway = true;
    agreedPrice = 0;
  } else if (negChoice === 'accept_offer') {
    agreedPrice = order.buyerInitialOffer;
    // Margin tipis mengurangi sedikit skor efisiensi dagang
    quality -= 6;
  } else if (negChoice === 'counter_middle') {
    agreedPrice = order.counterMiddlePrice;
  } else {
    // hold_with_bonus
    if (!order.allowsHoldBonus) {
      walkedAway = true;
      agreedPrice = 0;
      quality -= 25;
      errorCount += 1;
    } else {
      agreedPrice = order.holdBonusPrice;
    }
  }

  if (params.patienceStartMs && params.nowMs - params.patienceStartMs > Number(cfg.maxQueuePatienceSec ?? 45) * 1000) {
    quality -= 10;
  }

  const clampedQuality = Math.max(0, Math.min(100, Math.round(quality)));
  const stallDepletions: Partial<Record<LapakStallId, number>> = {};
  if (!walkedAway) {
    for (const req of order.requests) {
      stallDepletions[req.stall] = (stallDepletions[req.stall] || 0) + 1;
    }
  }
  const wasteItemsAdded = badLots.filter((b) => discardedSet.has(b.lotId)).length;

  return {
    ok: true,
    order,
    qualityScore: clampedQuality,
    isError: walkedAway || errorCount > 0,
    walkedAway,
    agreedPrice,
    cashDrawerDelta: walkedAway ? 0 : agreedPrice,
    wasteItemsAdded,
    stallDepletions,
    shouldTriggerPriceSurge: order.hasPriceSurgeEvent,
    summaryNote: walkedAway
      ? soldBadItem
        ? `${order.npcName} membatalkan beli karena ada barang busuk ikut ditimbang!`
        : `${order.npcName} merasa harga terlalu mahal dan pindah ke lapak sebelah.`
      : `Deal ${order.npcName}! ${order.targetTotalGrams}g disepakati Rp ${agreedPrice.toLocaleString('id-ID')}.`,
  };
}

export function validateLapakRestock(params: {
  stationId: string | null | undefined;
  stationStates: LapakStationStates;
  elapsedSinceLastEventMs: number;
  carryDurationMs?: number;
  nowMs: number;
}):
  | { ok: false; reason: string }
  | {
      ok: true;
      stallId: LapakStallId;
      nextStationStates: LapakStationStates;
      qualityScore: number;
      sigapBonus: boolean;
    } {
  const cfg = getLapakConfig();
  const mappedStall: LapakStallId | null =
    params.stationId === 'timbangan_lapak' || params.stationId === 'lapak_utama'
      ? 'lapak_utama'
      : params.stationId === 'lapak_grosir'
        ? 'lapak_grosir'
        : null;
  if (!mappedStall) {
    return { ok: false, reason: 'Pilih lapak sayur atau lapak grosir yang valid untuk diisi ulang.' };
  }

  const duration = Number(params.carryDurationMs ?? params.elapsedSinceLastEventMs);
  const minRestockMs = Number(cfg.minRestockDurationMs ?? 2000);
  if (duration < minRestockMs && params.elapsedSinceLastEventMs < minRestockMs) {
    return { ok: false, reason: 'Mengangkat & menyortir peti barang butuh waktu minimal beberapa detik.' };
  }

  const maxStock = Number(cfg.maxStallStock ?? 6);
  const curStock = params.stationStates.stalls[mappedStall] ?? 0;
  if (curStock >= maxStock) {
    return { ok: false, reason: 'Stok peti di lapak ini masih penuh.' };
  }

  const emptyAt = params.stationStates.emptySinceMs[mappedStall];
  const sigapBonus = typeof emptyAt === 'number' && params.nowMs - emptyAt <= 25_000;
  const nextEmptySinceMs = { ...params.stationStates.emptySinceMs };
  delete nextEmptySinceMs[mappedStall];

  return {
    ok: true,
    stallId: mappedStall,
    nextStationStates: {
      ...params.stationStates,
      stalls: {
        ...params.stationStates.stalls,
        [mappedStall]: maxStock,
      },
      emptySinceMs: nextEmptySinceMs,
    },
    qualityScore: sigapBonus ? 100 : 92,
    sigapBonus,
  };
}
