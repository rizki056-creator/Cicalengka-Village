"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SAFE_P2P_ID_RE = exports.P2P_CONFIG = void 0;
exports.getWibDayKey = getWibDayKey;
exports.isNewP2pAccount = isNewP2pAccount;
exports.getEffectiveP2pLimits = getEffectiveP2pLimits;
exports.parsePositiveRupiah = parsePositiveRupiah;
exports.computeP2pTransferQuote = computeP2pTransferQuote;
exports.computeP2pInvoiceQuote = computeP2pInvoiceQuote;
exports.computeSplitBillShares = computeSplitBillShares;
exports.sanitizeP2pNote = sanitizeP2pNote;
exports.normalizeP2pItemEntries = normalizeP2pItemEntries;
exports.computeP2pLoanSchedule = computeP2pLoanSchedule;
exports.computeP2pLoanLateFee = computeP2pLoanLateFee;
exports.computePlayerGigQuote = computePlayerGigQuote;
exports.validatePartnershipSharePercent = validatePartnershipSharePercent;
exports.buildPairKey = buildPairKey;
exports.evaluatePairFarmingRisk = evaluatePairFarmingRisk;
const economy_json_1 = __importDefault(require("../config/economy.json"));
const profanity_1 = require("./profanity");
exports.P2P_CONFIG = economy_json_1.default.p2p;
exports.SAFE_P2P_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
function getWibDayKey(nowMs) {
    const wibDate = new Date(nowMs + 7 * 3600_000);
    const y = wibDate.getUTCFullYear();
    const m = String(wibDate.getUTCMonth() + 1).padStart(2, '0');
    const d = String(wibDate.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}
function isNewP2pAccount(charData, nowMs, cfg = exports.P2P_CONFIG) {
    const shifts = Math.max(0, Number(charData.completedShifts || 0));
    if (shifts >= cfg.newAccountLimits.minCompletedShifts) {
        return false;
    }
    let createdAtMs = typeof charData.createdAtMs === 'number' ? charData.createdAtMs : 0;
    if (!createdAtMs && charData.createdAt && typeof charData.createdAt === 'object') {
        const c = charData.createdAt;
        if (typeof c.toMillis === 'function') {
            createdAtMs = c.toMillis();
        }
        else if (typeof c.seconds === 'number') {
            createdAtMs = c.seconds * 1000;
        }
    }
    else if (!createdAtMs && typeof charData.createdAt === 'number') {
        createdAtMs = charData.createdAt;
    }
    if (createdAtMs <= 0)
        return false;
    return nowMs - createdAtMs < cfg.newAccountLimits.minAccountAgeMs;
}
function getEffectiveP2pLimits(charData, nowMs, cfg = exports.P2P_CONFIG) {
    const isNew = isNewP2pAccount(charData, nowMs, cfg);
    return {
        isNewAccount: isNew,
        maxTransferAmount: isNew
            ? Math.min(cfg.transfer.maxAmount, cfg.newAccountLimits.maxTransferAmount)
            : cfg.transfer.maxAmount,
        maxDailyTransferTotal: isNew
            ? Math.min(cfg.maxDailyTransferTotal, cfg.newAccountLimits.maxDailyTransferTotal)
            : cfg.maxDailyTransferTotal,
        maxLoanPrincipal: isNew
            ? Math.min(cfg.loan.maxPrincipal, cfg.newAccountLimits.maxLoanPrincipal)
            : cfg.loan.maxPrincipal,
        maxGigEscrow: isNew
            ? Math.min(cfg.gig.maxReward, cfg.newAccountLimits.maxGigEscrow)
            : cfg.gig.maxReward,
        maxDailyGifts: isNew
            ? Math.min(cfg.maxDailyGifts, cfg.newAccountLimits.maxDailyGifts)
            : cfg.maxDailyGifts,
    };
}
function parsePositiveRupiah(raw, minAmount, maxAmount, label) {
    const num = Number(raw);
    if (!Number.isFinite(num) || !Number.isInteger(num) || !Number.isSafeInteger(num)) {
        return { ok: false, error: `${label} harus berupa bilangan bulat yang valid.` };
    }
    if (num < minAmount) {
        return {
            ok: false,
            error: `${label} minimal Rp ${minAmount.toLocaleString('id-ID')}.`,
        };
    }
    if (num > maxAmount) {
        return {
            ok: false,
            error: `${label} maksimal Rp ${maxAmount.toLocaleString('id-ID')}.`,
        };
    }
    return { ok: true, amount: num };
}
function computeP2pTransferQuote(rawAmount, source, cfg = exports.P2P_CONFIG, maxOverride) {
    const effectiveMax = typeof maxOverride === 'number'
        ? Math.min(cfg.transfer.maxAmount, maxOverride)
        : cfg.transfer.maxAmount;
    const parsed = parsePositiveRupiah(rawAmount, cfg.transfer.minAmount, effectiveMax, 'Nominal transfer');
    if (!parsed.ok)
        return parsed;
    const amount = parsed.amount;
    const fee = source === 'bank'
        ? Math.min(cfg.transfer.bankFeeMax, cfg.transfer.bankFeeFlat + Math.round(amount * cfg.transfer.bankFeeRate))
        : Math.round(amount * cfg.transfer.cashFeeRate);
    return {
        ok: true,
        amount,
        fee,
        totalDebit: amount + fee,
    };
}
function computeP2pInvoiceQuote(rawAmount, cfg = exports.P2P_CONFIG) {
    const parsed = parsePositiveRupiah(rawAmount, cfg.invoice.minAmount, cfg.invoice.maxAmount, 'Nominal tagihan');
    if (!parsed.ok)
        return parsed;
    const amount = parsed.amount;
    const fee = Math.max(0, Math.round(amount * cfg.invoice.feeRate));
    return {
        ok: true,
        amount,
        fee,
        netRecipient: Math.max(0, amount - fee),
    };
}
function computeSplitBillShares(totalAmount, members, creatorUid, cfg = exports.P2P_CONFIG) {
    const parsed = parsePositiveRupiah(totalAmount, cfg.splitBill.minTotalAmount, cfg.splitBill.maxTotalAmount, 'Total patungan');
    if (!parsed.ok)
        return parsed;
    const deduped = [];
    const seen = new Set();
    for (const m of members) {
        if (!m || !exports.SAFE_P2P_ID_RE.test(m.uid) || seen.has(m.uid))
            continue;
        seen.add(m.uid);
        deduped.push({
            uid: m.uid,
            name: (m.name || 'Warga').slice(0, 32),
            ...(m.username ? { username: m.username.slice(0, 18) } : {}),
        });
    }
    if (!seen.has(creatorUid)) {
        return { ok: false, error: 'Pembuat patungan harus termasuk peserta.' };
    }
    if (deduped.length < cfg.splitBill.minParticipants ||
        deduped.length > cfg.splitBill.maxParticipants) {
        return {
            ok: false,
            error: `Jumlah peserta patungan harus ${cfg.splitBill.minParticipants}–${cfg.splitBill.maxParticipants} warga.`,
        };
    }
    const n = deduped.length;
    const baseShare = Math.floor(parsed.amount / n);
    if (baseShare <= 0) {
        return { ok: false, error: 'Nominal per orang terlalu kecil.' };
    }
    const remainder = parsed.amount - baseShare * n;
    const shares = deduped.map((m) => ({
        ...m,
        isCreator: m.uid === creatorUid,
        amount: m.uid === creatorUid ? baseShare + remainder : baseShare,
    }));
    return {
        ok: true,
        shares,
        totalAmount: parsed.amount,
    };
}
function sanitizeP2pNote(raw, cfgOrMaxLength = exports.P2P_CONFIG) {
    if (raw === undefined || raw === null || (typeof raw === 'string' && !raw.trim())) {
        return { ok: true, note: '' };
    }
    if (typeof raw !== 'string') {
        return { ok: false, error: 'Catatan harus berupa teks.' };
    }
    const maxLen = typeof cfgOrMaxLength === 'number' ? cfgOrMaxLength : cfgOrMaxLength.noteMaxLength;
    try {
        const clean = (0, profanity_1.sanitizeAndFilterMessage)(raw, {
            maxLength: maxLen,
            blockLinks: true,
            rejectAnyLink: true,
        });
        return { ok: true, note: clean };
    }
    catch (err) {
        return { ok: false, error: err.message || 'Catatan tidak valid.' };
    }
}
function normalizeP2pItemEntries(rawItems, maxStacks, maxQtyPerStack) {
    if (rawItems === undefined || rawItems === null) {
        return { ok: true, items: [] };
    }
    if (!Array.isArray(rawItems)) {
        return { ok: false, error: 'Daftar barang harus berupa array.' };
    }
    const merged = new Map();
    for (const entry of rawItems) {
        if (!entry || typeof entry !== 'object') {
            return { ok: false, error: 'Format barang tidak valid.' };
        }
        const obj = entry;
        const itemId = typeof obj.itemId === 'string' ? obj.itemId.trim() : '';
        const qty = Number(obj.qty);
        if (!exports.SAFE_P2P_ID_RE.test(itemId)) {
            return { ok: false, error: 'ID barang tidak valid.' };
        }
        if (!Number.isInteger(qty) || qty < 1 || qty > maxQtyPerStack) {
            return {
                ok: false,
                error: `Jumlah tiap barang harus bilangan bulat 1–${maxQtyPerStack}.`,
            };
        }
        const nextQty = (merged.get(itemId) || 0) + qty;
        if (nextQty > maxQtyPerStack) {
            return {
                ok: false,
                error: `Total jumlah ${itemId} melebihi batas ${maxQtyPerStack} unit.`,
            };
        }
        merged.set(itemId, nextQty);
    }
    if (merged.size > maxStacks) {
        return {
            ok: false,
            error: `Maksimal ${maxStacks} jenis barang per pengiriman/penawaran.`,
        };
    }
    return {
        ok: true,
        items: Array.from(merged.entries()).map(([itemId, qty]) => ({ itemId, qty })),
    };
}
// --- LANGKAH 7: PRIORITAS 2 & ANTI-PENYALAHGUNAAN HELPERS ---
function computeP2pLoanSchedule(rawPrincipal, rawInterestRate, rawTermCycles, cfg = exports.P2P_CONFIG, maxPrincipalOverride) {
    const effectiveMax = typeof maxPrincipalOverride === 'number'
        ? Math.min(cfg.loan.maxPrincipal, maxPrincipalOverride)
        : cfg.loan.maxPrincipal;
    const parsed = parsePositiveRupiah(rawPrincipal, cfg.loan.minPrincipal, effectiveMax, 'Pokok pinjaman');
    if (!parsed.ok)
        return parsed;
    const rate = Number(rawInterestRate ?? 0);
    if (!Number.isFinite(rate) ||
        rate < cfg.loan.minInterestRate ||
        rate > cfg.loan.maxInterestRate) {
        return {
            ok: false,
            error: `Bunga pinjaman harus ${Math.round(cfg.loan.minInterestRate * 100)}%–${Math.round(cfg.loan.maxInterestRate * 100)}%.`,
        };
    }
    const term = Math.floor(Number(rawTermCycles));
    if (!Number.isFinite(term) ||
        term < cfg.loan.minTermCycles ||
        term > cfg.loan.maxTermCycles) {
        return {
            ok: false,
            error: `Tenor pinjaman harus ${cfg.loan.minTermCycles}–${cfg.loan.maxTermCycles} siklus.`,
        };
    }
    const cleanRate = Math.round(rate * 10000) / 10000;
    const interestAmount = Math.round(parsed.amount * cleanRate);
    const totalDue = parsed.amount + interestAmount;
    const installmentAmount = Math.ceil(totalDue / term);
    return {
        ok: true,
        principal: parsed.amount,
        interestRate: cleanRate,
        interestAmount,
        totalDue,
        totalRepayable: totalDue,
        termCycles: term,
        installmentAmount,
        installment: installmentAmount,
    };
}
function computeP2pLoanLateFee(baseAmount, dueAtMs, nowMs, status, cfg = exports.P2P_CONFIG) {
    if (status === 'paid')
        return 0;
    if (nowMs <= dueAtMs + cfg.loan.graceMs)
        return 0;
    return Math.max(0, Math.round(Number(baseAmount || 0) * cfg.loan.lateFeeRate));
}
function computePlayerGigQuote(rawReward, cfg = exports.P2P_CONFIG, maxOverride) {
    const effectiveMax = typeof maxOverride === 'number'
        ? Math.min(cfg.gig.maxReward, maxOverride)
        : cfg.gig.maxReward;
    const parsed = parsePositiveRupiah(rawReward, cfg.gig.minReward, effectiveMax, 'Upah pekerjaan lepas');
    if (!parsed.ok)
        return parsed;
    const feeAmount = Math.max(0, Math.round(parsed.amount * cfg.gig.platformFeeRate));
    const netPayout = Math.max(0, parsed.amount - feeAmount);
    return {
        ok: true,
        reward: parsed.amount,
        feeAmount,
        platformFee: feeAmount,
        netPayout,
    };
}
function validatePartnershipSharePercent(rawSharePercent, existingPartnersShareSum = 0, cfg = exports.P2P_CONFIG) {
    const pct = Math.floor(Number(rawSharePercent));
    if (!Number.isFinite(pct) || pct < cfg.partnership.minSharePercent || pct > cfg.partnership.maxSharePercent) {
        return {
            ok: false,
            error: `Bagi hasil mitra harus ${cfg.partnership.minSharePercent}%–${cfg.partnership.maxSharePercent}%.`,
        };
    }
    if (existingPartnersShareSum + pct > cfg.partnership.maxTotalPartnerSharePercent) {
        return {
            ok: false,
            error: `Total bagi hasil seluruh mitra maksimal ${cfg.partnership.maxTotalPartnerSharePercent}% dari laba bersih.`,
        };
    }
    return { ok: true, sharePercent: pct };
}
function buildPairKey(uidA, uidB) {
    return uidA < uidB ? `${uidA}__${uidB}` : `${uidB}__${uidA}`;
}
/**
 * Evaluasi aktivitas bolak-balik / closed-loop farming antar pasangan akun pada window konfigurasi.
 */
function evaluatePairFarmingRisk(existingSamples, incoming, cfg = exports.P2P_CONFIG) {
    const maxKeepWindow = Math.max(cfg.antiAbuse.pairWindowMs, cfg.antiAbuse.cycleDetectionWindowMs);
    const cutoffAll = incoming.atMs - maxKeepWindow;
    const recent = existingSamples.filter((s) => s.atMs >= cutoffAll).slice(-24);
    const nextSamples = [...recent, incoming].slice(-25);
    const pairCutoff = incoming.atMs - cfg.antiAbuse.pairWindowMs;
    const inPairWindow = nextSamples.filter((s) => s.atMs >= pairCutoff);
    const txCountInWindow = inPairWindow.length;
    const volumeInWindow = inPairWindow.reduce((sum, s) => sum + Math.max(0, s.amount), 0);
    const cycleCutoff = incoming.atMs - cfg.antiAbuse.cycleDetectionWindowMs;
    const inCycleWindow = nextSamples.filter((s) => s.atMs >= cycleCutoff);
    // Hitung pembalikan arah aliran uang (A->B lalu B->A) untuk mendeteksi putaran uang tertutup
    let directionChanges = 0;
    let lastDir = null;
    for (const s of inCycleWindow) {
        const dir = `${s.fromUid}->${s.toUid}`;
        if (lastDir && lastDir !== dir) {
            directionChanges += 1;
        }
        lastDir = dir;
    }
    const roundTrips = Math.floor(directionChanges / 2);
    if (directionChanges >= cfg.antiAbuse.cycleMinRoundTrips * 2 - 1 && inCycleWindow.length >= 4) {
        return {
            flagged: true,
            shouldThrottle: true,
            reason: 'closed_loop_farming',
            detail: `Terdeteksi perputaran dana bolak-balik (${inCycleWindow.length}x transaksi dua arah dalam jendela audit).`,
            txCountInWindow,
            volumeInWindow,
            roundTrips,
            nextSamples,
        };
    }
    if (txCountInWindow > cfg.antiAbuse.pairMaxTxCountInWindow) {
        return {
            flagged: true,
            shouldThrottle: true,
            reason: 'high_frequency_pair',
            detail: `Frekuensi transaksi pasangan terlalu tinggi (${txCountInWindow}x melewati batas ${cfg.antiAbuse.pairMaxTxCountInWindow}x).`,
            txCountInWindow,
            volumeInWindow,
            roundTrips,
            nextSamples,
        };
    }
    if (volumeInWindow > cfg.antiAbuse.pairMaxVolumeInWindow) {
        return {
            flagged: true,
            shouldThrottle: true,
            reason: 'excessive_pair_volume',
            detail: `Volume transaksi berulang Rp ${volumeInWindow.toLocaleString('id-ID')} melampaui batas wajar jendela waktu.`,
            txCountInWindow,
            volumeInWindow,
            roundTrips,
            nextSamples,
        };
    }
    return {
        flagged: false,
        shouldThrottle: false,
        reason: null,
        detail: '',
        txCountInWindow,
        volumeInWindow,
        roundTrips,
        nextSamples,
    };
}
//# sourceMappingURL=p2pEconomy.js.map