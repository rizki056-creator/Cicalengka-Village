"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMinimarketConfig = getMinimarketConfig;
exports.getKasirTokoVariantConfig = getKasirTokoVariantConfig;
exports.getMinimarketCatalog = getMinimarketCatalog;
exports.generateMinimarketOrder = generateMinimarketOrder;
exports.createInitialMinimarketStationStates = createInitialMinimarketStationStates;
exports.normalizeMinimarketStationStates = normalizeMinimarketStationStates;
exports.extractUnitIndexFromKey = extractUnitIndexFromKey;
exports.validateMinimarketServe = validateMinimarketServe;
exports.validateMinimarketRestock = validateMinimarketRestock;
const products_json_1 = __importDefault(require("../config/products.json"));
const workSystem_json_1 = __importDefault(require("../config/workSystem.json"));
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
function createLocalSeededRng(seed, salt = 0) {
    let state = (seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function roundTo500(n) {
    return Math.max(500, Math.round(n / 500) * 500);
}
function getMinimarketConfig() {
    return workSystem_json_1.default.kasirMinimarket;
}
function getKasirTokoVariantConfig(workplaceId) {
    const mk = workSystem_json_1.default.kasirMinimarket;
    const variants = workSystem_json_1.default.kasirTokoVariants;
    const v = variants?.[workplaceId];
    return {
        title: v?.title || 'Mesin Kasir Minimarket',
        drawerTitle: v?.drawerTitle || 'Laci Kasir & Setoran Shift',
        shelfNames: {
            lorong_rak_1: v?.shelfNames?.lorong_rak_1 || 'Lorong Rak 1 (Sembako & Snack)',
            lorong_rak_2: v?.shelfNames?.lorong_rak_2 || 'Lorong Rak 2 (Rumah Tangga & Minuman)',
            rak_pendingin: v?.shelfNames?.rak_pendingin || 'Kulkas Minuman & Telur',
        },
        defectLabels: v?.defectLabels && v.defectLabels.length > 0 ? v.defectLabels : mk.defectLabels,
        supervisorMessages: v?.supervisorMessages && Object.keys(v.supervisorMessages).length > 0
            ? v.supervisorMessages
            : mk.supervisorMessages,
        catalog: v?.catalog,
    };
}
function getMinimarketCatalog(workplaceId = 'minimarket') {
    const variant = getKasirTokoVariantConfig(workplaceId);
    if (variant.catalog && variant.catalog.length > 0) {
        return variant.catalog.map((c) => ({
            id: c.id,
            name: c.name,
            price: roundTo500(Number(c.price || 10000)),
            category: c.category,
            shelfId: c.shelfId,
        }));
    }
    const cfg = getMinimarketConfig();
    const allowedIds = new Set(cfg.productIds);
    const items = [];
    for (const p of products_json_1.default.products) {
        if (!allowedIds.has(p.id))
            continue;
        const shelfId = p.id === 'es_teh_jumbo' || p.id === 'telur_ayam'
            ? 'rak_pendingin'
            : p.id === 'deterjen_cair' || p.id === 'kopi_sachet_pak' || p.id === 'daun_teh_gula'
                ? 'lorong_rak_2'
                : 'lorong_rak_1';
        items.push({
            id: p.id,
            name: p.name,
            price: roundTo500(Number(p.suggestedRetail || p.basePrice || 5000)),
            category: p.category,
            shelfId,
        });
    }
    return items;
}
function pickTenderedCash(total, rng) {
    if (total <= 10_000)
        return rng() < 0.5 ? 10_000 : 20_000;
    if (total <= 20_000)
        return rng() < 0.55 ? 20_000 : 50_000;
    if (total <= 50_000)
        return rng() < 0.7 ? 50_000 : 100_000;
    return Math.ceil(total / 50_000) * 50_000;
}
function generateMinimarketOrder(params) {
    const cfg = getMinimarketConfig();
    const rankIndex = Math.max(0, Math.floor(params.rankIndex ?? 0));
    const unitIndex = Math.max(0, Math.floor(params.unitIndex));
    const unitKey = `${params.workplaceId}_u${unitIndex}`;
    // Sinkron dengan PRNG generateDeterministicQueueUnits
    const baseRng = createLocalSeededRng(params.seed, unitIndex + 101);
    const npcName = NPC_FIRST_NAMES[Math.floor(baseRng() * NPC_FIRST_NAMES.length)];
    const roll = baseRng();
    const itemCount = 2 + Math.floor(baseRng() * 4);
    // PRNG terpisah untuk isi keranjang detail agar konsisten klien & server
    const orderRng = createLocalSeededRng(params.seed, unitIndex * 17 + 9001);
    const catalog = getMinimarketCatalog(params.workplaceId);
    const variantCfg = getKasirTokoVariantConfig(params.workplaceId);
    const pickedIndices = new Set();
    const items = [];
    const defectiveSlot = roll >= 0.62 ? Math.floor(orderRng() * itemCount) : -1;
    const missingBarcodeSlot = orderRng() < 0.35 ? Math.floor(orderRng() * itemCount) : -1;
    for (let i = 0; i < itemCount; i++) {
        let catIdx = Math.floor(orderRng() * catalog.length);
        let guard = 0;
        while (pickedIndices.has(catIdx) && pickedIndices.size < catalog.length && guard < 12) {
            catIdx = (catIdx + 1) % catalog.length;
            guard++;
        }
        pickedIndices.add(catIdx);
        const prod = catalog[catIdx] ?? catalog[0];
        const qty = orderRng() < 0.25 ? 2 : 1;
        const isDefective = i === defectiveSlot && itemCount >= 2;
        const missingBarcode = !isDefective && i === missingBarcodeSlot;
        const defectLabel = isDefective
            ? variantCfg.defectLabels[Math.floor(orderRng() * variantCfg.defectLabels.length)]
            : null;
        items.push({
            lineId: `item_${unitIndex}_${i}_${prod.id}`,
            productId: prod.id,
            name: prod.name,
            unitPrice: prod.price,
            qty,
            subtotal: prod.price * qty,
            shelfId: prod.shelfId,
            missingBarcode,
            isDefective,
            defectLabel,
        });
    }
    // Pastikan minimal 1 item tidak rusak
    if (items.every((it) => it.isDefective) && items.length > 0) {
        items[0].isDefective = false;
        items[0].defectLabel = null;
    }
    const rawValidSubtotal = items
        .filter((it) => !it.isDefective)
        .reduce((sum, it) => sum + it.subtotal, 0);
    const hasPriceMismatchComplaint = rankIndex >= Number(cfg.priceComplaintMinRankIndex ?? 2) &&
        rawValidSubtotal >= 10_000 &&
        orderRng() < 0.3;
    const priceMismatchDiscount = hasPriceMismatchComplaint ? 1000 : 0;
    const validTotal = Math.max(500, rawValidSubtotal - priceMismatchDiscount);
    const canUseDigital = rankIndex >= Number(cfg.qrisMinRankIndex ?? 1);
    const digitalPreferred = canUseDigital && roll >= 0.45 && roll < 0.78;
    const initialPaymentMethod = digitalPreferred
        ? orderRng() < 0.75
            ? 'qris'
            : 'debit'
        : 'cash';
    let isCounterfeitIncident = false;
    let counterfeitKind = null;
    let counterfeitLabel = null;
    let fakeProofAmount = null;
    if (initialPaymentMethod === 'qris' && orderRng() < 0.32) {
        isCounterfeitIncident = true;
        counterfeitKind = 'fake_qris';
        counterfeitLabel = cfg.counterfeitLabels[1] || 'Bukti QRIS Nominal Tidak Cocok';
        fakeProofAmount = Math.max(1000, validTotal - 5000);
    }
    else if (initialPaymentMethod === 'cash' && orderRng() < 0.22) {
        isCounterfeitIncident = true;
        counterfeitKind = 'torn_bill';
        counterfeitLabel = cfg.counterfeitLabels[0] || 'Uang Sobek & Nomor Seri Ganda';
    }
    // Jika insiden ditolak dengan benar, pelanggan membayar pakai uang tunai valid
    const finalPaymentMethod = isCounterfeitIncident
        ? 'cash'
        : initialPaymentMethod;
    const cashTendered = finalPaymentMethod === 'cash' ? pickTenderedCash(validTotal, orderRng) : validTotal;
    const expectedChange = finalPaymentMethod === 'cash' ? Math.max(0, cashTendered - validTotal) : 0;
    return {
        unitKey,
        unitIndex,
        npcName,
        items,
        rawValidSubtotal,
        hasPriceMismatchComplaint,
        priceMismatchDiscount,
        validTotal,
        initialPaymentMethod,
        finalPaymentMethod,
        isCounterfeitIncident,
        counterfeitKind,
        counterfeitLabel,
        fakeProofAmount,
        cashTendered,
        expectedChange,
    };
}
function createInitialMinimarketStationStates() {
    const cfg = getMinimarketConfig();
    return {
        racks: {
            lorong_rak_1: Number(cfg.initialRackStocks.lorong_rak_1 ?? 5),
            lorong_rak_2: Number(cfg.initialRackStocks.lorong_rak_2 ?? 4),
            rak_pendingin: Number(cfg.initialRackStocks.rak_pendingin ?? 5),
        },
        emptySinceMs: {},
        spillIncident: {
            active: false,
            triggeredAtUnit: -1,
        },
        returnBasketCount: 0,
    };
}
function normalizeMinimarketStationStates(raw) {
    const base = createInitialMinimarketStationStates();
    if (!raw || typeof raw !== 'object')
        return base;
    const obj = raw;
    const racksRaw = (obj.racks && typeof obj.racks === 'object' ? obj.racks : {});
    const emptyRaw = (obj.emptySinceMs && typeof obj.emptySinceMs === 'object' ? obj.emptySinceMs : {});
    const spillRaw = (obj.spillIncident && typeof obj.spillIncident === 'object'
        ? obj.spillIncident
        : {});
    return {
        racks: {
            lorong_rak_1: typeof racksRaw.lorong_rak_1 === 'number' ? Math.max(0, Math.floor(racksRaw.lorong_rak_1)) : base.racks.lorong_rak_1,
            lorong_rak_2: typeof racksRaw.lorong_rak_2 === 'number' ? Math.max(0, Math.floor(racksRaw.lorong_rak_2)) : base.racks.lorong_rak_2,
            rak_pendingin: typeof racksRaw.rak_pendingin === 'number' ? Math.max(0, Math.floor(racksRaw.rak_pendingin)) : base.racks.rak_pendingin,
        },
        emptySinceMs: {
            ...(typeof emptyRaw.lorong_rak_1 === 'number' ? { lorong_rak_1: emptyRaw.lorong_rak_1 } : {}),
            ...(typeof emptyRaw.lorong_rak_2 === 'number' ? { lorong_rak_2: emptyRaw.lorong_rak_2 } : {}),
            ...(typeof emptyRaw.rak_pendingin === 'number' ? { rak_pendingin: emptyRaw.rak_pendingin } : {}),
        },
        spillIncident: {
            active: Boolean(spillRaw.active),
            triggeredAtUnit: typeof spillRaw.triggeredAtUnit === 'number' ? spillRaw.triggeredAtUnit : -1,
        },
        returnBasketCount: typeof obj.returnBasketCount === 'number' ? Math.max(0, Math.floor(obj.returnBasketCount)) : 0,
    };
}
function extractUnitIndexFromKey(unitKey) {
    if (!unitKey)
        return null;
    const match = /_u(\d+)$/.exec(unitKey.trim());
    if (!match)
        return null;
    const idx = Number(match[1]);
    return Number.isInteger(idx) && idx >= 0 ? idx : null;
}
function validateMinimarketServe(params) {
    const cfg = getMinimarketConfig();
    const unitIndex = extractUnitIndexFromKey(params.unitKey);
    if (unitIndex === null) {
        return { ok: false, reason: 'ID antrean pelanggan minimarket tidak valid.' };
    }
    if (!params.receiptRaw || typeof params.receiptRaw !== 'object') {
        return { ok: false, reason: 'Data transaksi struk mesin kasir wajib dikirim.' };
    }
    const receipt = params.receiptRaw;
    if (!Array.isArray(receipt.scannedLineIds) || !Array.isArray(receipt.rejectedLineIds)) {
        return { ok: false, reason: 'Daftar item scan & retur kasir tidak lengkap.' };
    }
    const serviceDurationMs = Number(receipt.serviceDurationMs ?? params.elapsedSinceLastEventMs);
    const minCustMs = Number(cfg.minCustomerDurationMs ?? 3500);
    if (params.priorServeCount > 0 && params.elapsedSinceLastEventMs < minCustMs && serviceDurationMs < minCustMs) {
        return {
            ok: false,
            reason: 'Durasi pelayanan kasir terlalu cepat dari batas wajar.',
        };
    }
    const order = generateMinimarketOrder({
        workplaceId: params.workplaceId,
        seed: params.seed,
        unitIndex,
        rankIndex: params.rankIndex,
    });
    const paymentMethodSubmitted = receipt.paymentMethodSubmitted;
    if (paymentMethodSubmitted !== 'cash' && paymentMethodSubmitted !== 'qris' && paymentMethodSubmitted !== 'debit') {
        return { ok: false, reason: 'Metode pembayaran kasir tidak valid.' };
    }
    if ((paymentMethodSubmitted === 'qris' || paymentMethodSubmitted === 'debit') &&
        params.rankIndex < Number(cfg.qrisMinRankIndex ?? 1)) {
        return {
            ok: false,
            reason: 'Pembayaran QRIS/Debit baru terbuka di jenjang Kasir Senior.',
        };
    }
    const scannedSet = new Set(receipt.scannedLineIds.map((x) => String(x)));
    const rejectedSet = new Set(receipt.rejectedLineIds.map((x) => String(x)));
    let quality = 100;
    let errorCount = 0;
    let incidentResolved = false;
    const validItems = order.items.filter((it) => !it.isDefective);
    const defectiveItems = order.items.filter((it) => it.isDefective);
    // Cek item valid yang terlewat atau item cacat yang ikut discan
    for (const v of validItems) {
        if (!scannedSet.has(v.lineId)) {
            quality -= 22;
            errorCount += 1;
        }
    }
    for (const d of defectiveItems) {
        if (scannedSet.has(d.lineId)) {
            quality -= 28;
            errorCount += 1;
        }
        else if (!rejectedSet.has(d.lineId)) {
            quality -= 15;
        }
    }
    if (order.hasPriceMismatchComplaint && !receipt.priceAdjusted) {
        quality -= 15;
        errorCount += 1;
    }
    const counterfeitRejected = Boolean(receipt.counterfeitRejected);
    if (order.isCounterfeitIncident) {
        if (counterfeitRejected) {
            incidentResolved = true;
        }
        else {
            quality -= 30;
            errorCount += 1;
        }
    }
    else if (counterfeitRejected) {
        quality -= 12;
    }
    const changeGivenRaw = Number(receipt.changeGiven ?? 0);
    if (!Number.isFinite(changeGivenRaw) || changeGivenRaw < 0 || changeGivenRaw > 500_000) {
        return { ok: false, reason: 'Nominal uang kembalian tidak masuk akal.' };
    }
    const changeGiven = Math.round(changeGivenRaw);
    let cashDrawerDelta = 0;
    let expectedCashDelta = 0;
    let qrisSalesDelta = 0;
    let drawerDiscrepancy = 0;
    if (paymentMethodSubmitted === 'cash') {
        expectedCashDelta = order.validTotal;
        if (order.finalPaymentMethod === 'cash') {
            // Server menghitung arus kas laci nyata = uang diterima - kembalian yang benar-benar diberikan kasir
            cashDrawerDelta = order.cashTendered - changeGiven;
            drawerDiscrepancy = Math.abs(changeGiven - order.expectedChange);
            if (drawerDiscrepancy > 0) {
                quality -= 25;
                errorCount += 1;
            }
        }
        else {
            // Order aslinya digital tapi dikirim cash
            cashDrawerDelta = order.validTotal - changeGiven;
            drawerDiscrepancy = changeGiven;
            if (changeGiven > 0) {
                quality -= 20;
                errorCount += 1;
            }
        }
    }
    else {
        // QRIS / Debit: uang tidak masuk laci tunai
        if (order.isCounterfeitIncident && order.counterfeitKind === 'fake_qris' && !counterfeitRejected) {
            // Kasir meloloskan bukti QRIS palsu!
            drawerDiscrepancy = Math.max(1000, order.validTotal - (order.fakeProofAmount ?? 0));
            qrisSalesDelta = order.fakeProofAmount ?? 0;
        }
        else {
            qrisSalesDelta = order.validTotal;
        }
        if (changeGiven > 0) {
            quality -= 15;
            errorCount += 1;
            cashDrawerDelta = -changeGiven;
            drawerDiscrepancy += changeGiven;
        }
    }
    // Penalti kecil jika pelanggan antre melebihi batas sabar (40 detik)
    if (params.patienceStartMs && params.nowMs - params.patienceStartMs > Number(cfg.maxQueuePatienceSec ?? 40) * 1000) {
        quality -= 10;
    }
    const clampedQuality = Math.max(0, Math.min(100, Math.round(quality)));
    const shelfDepletions = {};
    for (const item of validItems) {
        if (scannedSet.has(item.lineId)) {
            shelfDepletions[item.shelfId] = (shelfDepletions[item.shelfId] || 0) + 1;
        }
    }
    const returnItemsAdded = defectiveItems.filter((d) => rejectedSet.has(d.lineId)).length;
    const shouldTriggerSpill = unitIndex % 3 === 1;
    return {
        ok: true,
        order,
        qualityScore: clampedQuality,
        isError: errorCount > 0,
        incidentResolved,
        cashDrawerDelta,
        expectedCashDelta,
        qrisSalesDelta,
        drawerDiscrepancy,
        returnItemsAdded,
        shelfDepletions,
        shouldTriggerSpill,
        summaryNote: errorCount === 0
            ? `Pelanggan ${order.npcName} puas! Struk Rp ${order.validTotal.toLocaleString('id-ID')}.`
            : `Transaksi ${order.npcName} selesai dengan ${errorCount} catatan kasir.`,
    };
}
function validateMinimarketRestock(params) {
    const cfg = getMinimarketConfig();
    const shelfId = params.stationId;
    if (shelfId !== 'lorong_rak_1' && shelfId !== 'lorong_rak_2' && shelfId !== 'rak_pendingin') {
        return { ok: false, reason: 'Pilih rak pajangan atau kulkas minuman yang valid untuk diisi ulang.' };
    }
    const duration = Number(params.carryDurationMs ?? params.elapsedSinceLastEventMs);
    const minRestockMs = Number(cfg.minRestockDurationMs ?? 2000);
    if (duration < minRestockMs && params.elapsedSinceLastEventMs < minRestockMs) {
        return { ok: false, reason: 'Membawa & menata kardus stok butuh waktu minimal beberapa detik.' };
    }
    const maxStock = Number(cfg.rackMaxStock ?? 6);
    const curStock = params.stationStates.racks[shelfId] ?? 0;
    if (curStock >= maxStock) {
        return { ok: false, reason: 'Stok rak ini masih penuh.' };
    }
    const emptyAt = params.stationStates.emptySinceMs[shelfId];
    const sigapBonus = typeof emptyAt === 'number' &&
        params.nowMs - emptyAt <= Number(cfg.restockSpeedBonusSec ?? 25) * 1000;
    const nextEmptySinceMs = { ...params.stationStates.emptySinceMs };
    delete nextEmptySinceMs[shelfId];
    const nextStates = {
        ...params.stationStates,
        racks: {
            ...params.stationStates.racks,
            [shelfId]: maxStock,
        },
        emptySinceMs: nextEmptySinceMs,
    };
    return {
        ok: true,
        shelfId,
        nextStationStates: nextStates,
        qualityScore: sigapBonus ? 100 : 90,
        sigapBonus,
    };
}
//# sourceMappingURL=kasirMinimarketRuntime.js.map