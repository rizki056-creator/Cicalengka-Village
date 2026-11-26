"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.assertNotP2pRestricted = assertNotP2pRestricted;
exports.readPairStatInTx = readPairStatInTx;
exports.applyPairActivityCheckInTx = applyPairActivityCheckInTx;
exports.syncLazyP2pLoanInstallments = syncLazyP2pLoanInstallments;
const https_1 = require("firebase-functions/v2/https");
const bank_1 = require("./bank");
const ledger_1 = require("./ledger");
const p2pEconomy_1 = require("./p2pEconomy");
function assertNotP2pRestricted(charData, nowMs, label = 'Akun') {
    const untilMs = Number(charData.p2pRestrictedUntilMs || 0);
    if (untilMs > nowMs) {
        const waitSec = Math.max(1, Math.ceil((untilMs - nowMs) / 1000));
        const reason = typeof charData.p2pRestrictionReason === 'string' && charData.p2pRestrictionReason.trim()
            ? ` (${charData.p2pRestrictionReason.trim()})`
            : '';
        throw new https_1.HttpsError('resource-exhausted', `${label} dibatasi sementara untuk transaksi P2P${reason}. Tunggu ${waitSec} detik.`);
    }
}
async function readPairStatInTx(tx, db, uidA, uidB) {
    const pairKey = (0, p2pEconomy_1.buildPairKey)(uidA, uidB);
    const pairRef = db.collection('p2p_pair_stats').doc(pairKey);
    const pairSnap = await tx.get(pairRef);
    return { pairKey, pairRef, pairSnap };
}
async function applyPairActivityCheckInTx(tx, db, ctx, params) {
    const existingData = ctx.pairSnap.exists ? ctx.pairSnap.data() || {} : {};
    const existingSamples = Array.isArray(existingData.samples)
        ? existingData.samples
        : [];
    const evalRes = (0, p2pEconomy_1.evaluatePairFarmingRisk)(existingSamples, {
        fromUid: params.fromUid,
        toUid: params.toUid,
        amount: Math.max(0, Math.round(params.amount)),
        atMs: params.nowMs,
        kind: params.kind,
    }, p2pEconomy_1.P2P_CONFIG);
    const mappedFlagType = evalRes.reason === 'closed_loop_farming'
        ? 'round_trip_farming'
        : evalRes.reason === 'excessive_pair_volume'
            ? 'pair_volume'
            : 'pair_frequency';
    if (evalRes.shouldThrottle) {
        const flagId = `flg_${params.nowMs}_${Math.random().toString(36).slice(2, 7)}`;
        const restrictedUntil = params.nowMs + p2pEconomy_1.P2P_CONFIG.antiAbuse.autoThrottleCooldownMs;
        const writes = [
            db.collection('p2p_abuse_flags').doc(flagId).set({
                id: flagId,
                uids: [params.fromUid, params.toUid].sort(),
                targetUid: params.fromUid,
                flagType: mappedFlagType,
                severity: 'throttled',
                details: evalRes.detail || 'Anomali sirkulasi P2P antar pasangan terdeteksi.',
                restrictedUntilMs: restrictedUntil,
                createdAtMs: params.nowMs,
            }),
        ];
        if (params.actorCharRef && params.actorCharData) {
            const prevFlags = Math.max(0, Number(params.actorCharData.p2pAbuseFlagCount || 0));
            writes.push(params.actorCharRef.update({
                p2pRestrictedUntilMs: restrictedUntil,
                p2pRestrictionReason: evalRes.detail || 'Terdeteksi sirkulasi transaksi berulang',
                p2pAbuseFlagCount: prevFlags + 1,
            }));
        }
        await Promise.all(writes);
        throw new https_1.HttpsError('resource-exhausted', evalRes.detail || 'Aktivitas P2P dengan pemain ini terlalu padat. Tunggu beberapa menit.');
    }
    if (evalRes.flagged) {
        const flagId = `flg_${params.nowMs}_${Math.random().toString(36).slice(2, 7)}`;
        tx.set(db.collection('p2p_abuse_flags').doc(flagId), {
            id: flagId,
            uids: [params.fromUid, params.toUid].sort(),
            targetUid: params.fromUid,
            flagType: mappedFlagType,
            severity: 'warning',
            details: evalRes.detail || 'Anomali sirkulasi P2P antar pasangan terdeteksi.',
            restrictedUntilMs: null,
            createdAtMs: params.nowMs,
        });
    }
    tx.set(ctx.pairRef, {
        pairKey: ctx.pairKey,
        uids: [params.fromUid, params.toUid].sort(),
        samples: evalRes.nextSamples.slice(-40),
        lastTxAtMs: params.nowMs,
        updatedAtMs: params.nowMs,
    }, { merge: true });
}
/**
 * Evaluasi cicilan pinjaman antar-pemain (P2P) secara lazy saat pemain membuka tagihan:
 * - Menghasilkan bill `p2p_loan_installment` di `characters/{uid}/bills`
 * - Menghitung denda telat melewati grace period
 * - Menurunkan creditScore & reputation jika telat atau gagal bayar (defaulted)
 */
async function syncLazyP2pLoanInstallments(db, uid, nowMs) {
    const activeSnap = await db
        .collection('p2p_loans')
        .where('borrowerUid', '==', uid)
        .where('status', '==', 'active')
        .limit(5)
        .get();
    if (activeSnap.empty)
        return;
    for (const loanDoc of activeSnap.docs) {
        await db.runTransaction(async (tx) => {
            const loanRef = loanDoc.ref;
            const charRef = db.collection('characters').doc(uid);
            const accRef = db.collection('accounts').doc(uid);
            const [freshLoan, freshChar, freshAcc] = await Promise.all([
                tx.get(loanRef),
                tx.get(charRef),
                tx.get(accRef),
            ]);
            if (!freshLoan.exists || !freshChar.exists)
                return;
            const loan = freshLoan.data();
            if (loan.status !== 'active')
                return;
            const remaining = Math.max(0, Number(loan.remaining || 0));
            if (remaining <= 0) {
                tx.update(loanRef, { status: 'paid', remaining: 0, updatedAtMs: nowMs });
                return;
            }
            const nextDueAtMs = Number(loan.nextDueAtMs || nowMs + p2pEconomy_1.P2P_CONFIG.loan.cycleMs);
            const paidCycles = Math.max(0, Number(loan.paidCycles || 0));
            const installmentIndex = paidCycles + 1;
            const billId = `p2ploan_${loan.id}_c${installmentIndex}`;
            const billRef = charRef.collection('bills').doc(billId);
            const billSnap = await tx.get(billRef);
            const baseDue = Math.min(remaining, Math.max(1, Number(loan.installment || remaining)));
            if (!billSnap.exists && nowMs >= nextDueAtMs - p2pEconomy_1.P2P_CONFIG.loan.cycleMs) {
                tx.set(billRef, {
                    uid,
                    billType: 'p2p_loan_installment',
                    title: `Cicilan Pinjaman P2P #${installmentIndex} (${String(loan.lenderName || 'Warga')})`,
                    periodIndex: installmentIndex,
                    baseAmount: baseDue,
                    lateFee: 0,
                    status: 'unpaid',
                    p2pLoanId: loan.id,
                    dueAtMs: nextDueAtMs,
                });
            }
            const graceEnd = nextDueAtMs + p2pEconomy_1.P2P_CONFIG.loan.graceMs;
            const lastPenaltyCycle = Number(loan.lastPenaltyCycle || 0);
            if (nowMs > graceEnd && lastPenaltyCycle < installmentIndex) {
                const currentScore = Number(freshAcc.exists
                    ? freshAcc.data().creditScore
                    : freshChar.data().creditScore ?? 650);
                const currentRep = Number(freshChar.data().reputation ?? 50);
                const nextMissed = Math.max(0, Number(loan.missedCount || 0)) + 1;
                const defaulted = nextMissed >= p2pEconomy_1.P2P_CONFIG.loan.maxMissedBeforeDefault;
                const nextScore = (0, bank_1.clampCreditScore)(currentScore +
                    p2pEconomy_1.P2P_CONFIG.loan.lateCreditPenalty +
                    (defaulted ? p2pEconomy_1.P2P_CONFIG.loan.defaultCreditPenalty : 0));
                const nextRep = Math.max(0, Math.min(100, currentRep +
                    p2pEconomy_1.P2P_CONFIG.loan.lateRepDelta +
                    (defaulted ? p2pEconomy_1.P2P_CONFIG.loan.defaultRepPenalty : 0)));
                tx.update(charRef, { creditScore: nextScore, reputation: nextRep });
                if (freshAcc.exists) {
                    tx.update(accRef, { creditScore: nextScore, updatedAtMs: nowMs });
                }
                const lateFee = (0, p2pEconomy_1.computeP2pLoanLateFee)(baseDue, nextDueAtMs, nowMs, 'unpaid', p2pEconomy_1.P2P_CONFIG);
                if (billSnap.exists && billSnap.data().status === 'unpaid') {
                    tx.update(billRef, {
                        lateFee,
                        ...(defaulted ? { status: 'defaulted' } : {}),
                    });
                }
                tx.update(loanRef, {
                    missedCount: nextMissed,
                    lastPenaltyCycle: installmentIndex,
                    status: defaulted ? 'defaulted' : 'active',
                    updatedAtMs: nowMs,
                });
                if (defaulted) {
                    (0, ledger_1.appendLedger)(tx, db, {
                        from: uid,
                        to: String(loan.lenderUid || 'system:p2p'),
                        amount: 0,
                        reason: 'p2p_loan_default_penalty',
                        refId: String(loan.id),
                        nowMs,
                    });
                }
            }
        });
    }
}
//# sourceMappingURL=p2pAntiAbuse.js.map