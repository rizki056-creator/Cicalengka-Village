"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reportP2pTransaction = exports.withdrawGroupSaving = exports.contributeGroupSaving = exports.createGroupSaving = exports.respondBusinessPartnership = exports.proposeBusinessPartnership = exports.resolvePlayerGig = exports.submitPlayerGig = exports.acceptPlayerGig = exports.createPlayerGig = exports.repayP2pLoan = exports.respondP2pLoan = exports.proposeP2pLoan = void 0;
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const bank_1 = require("../helpers/bank");
const firebase_1 = require("../helpers/firebase");
const ledger_1 = require("../helpers/ledger");
const p2pAntiAbuse_1 = require("../helpers/p2pAntiAbuse");
const p2pEconomy_1 = require("../helpers/p2pEconomy");
const phase2_1 = require("../helpers/phase2");
const profanity_1 = require("../helpers/profanity");
const social_1 = require("../helpers/social");
function assertNotJailedData(charData, sentenceSnap, nowMs, label = 'Kamu') {
    const sData = sentenceSnap?.exists ? sentenceSnap.data() : null;
    const charSentence = (charData.sentence || {});
    const sentenceServing = Boolean(sData && sData.status === 'serving' && Number(sData.endAtMs || 0) > nowMs);
    const charJailed = Boolean(charSentence.active && Number(charSentence.endAtMs ?? charSentence.endsAtMs ?? 0) > nowMs);
    if (sentenceServing || charJailed) {
        throw new https_1.HttpsError('failed-precondition', `${label} sedang menjalani masa tahanan Polsek dan tidak dapat bertransaksi P2P.`);
    }
}
function assertP2pCooldown(charData, nowMs) {
    const lastAt = Number(charData.p2pLastActionAtMs || 0);
    if (lastAt > 0 && nowMs - lastAt < p2pEconomy_1.P2P_CONFIG.cooldownMs) {
        throw new https_1.HttpsError('resource-exhausted', 'Terlalu cepat. Tunggu sebentar sebelum transaksi berikutnya.');
    }
}
async function resolveTargetUid(callerUid, rawTargetUid, rawTargetUsername) {
    let targetUid = typeof rawTargetUid === 'string' ? rawTargetUid.trim() : '';
    const cleanUsername = (0, social_1.normalizeUsername)(rawTargetUsername);
    if (!targetUid && cleanUsername) {
        const unameSnap = await firebase_1.db.collection('usernames').doc(cleanUsername).get();
        if (!unameSnap.exists) {
            throw new https_1.HttpsError('not-found', `Pemain @${cleanUsername} tidak ditemukan.`);
        }
        targetUid = String(unameSnap.data()?.uid || '');
    }
    if (!p2pEconomy_1.SAFE_P2P_ID_RE.test(targetUid)) {
        throw new https_1.HttpsError('invalid-argument', 'Target pemain tidak valid.');
    }
    if (targetUid === callerUid) {
        throw new https_1.HttpsError('invalid-argument', 'Tidak dapat bertransaksi P2P dengan diri sendiri.');
    }
    return targetUid;
}
// ======================================================
// 1. PINJAMAN ANTAR PEMAIN (P2P LOANS)
// ======================================================
exports.proposeP2pLoan = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const body = (request.data || {});
    const mode = body.mode === 'lender_offer' ? 'lender_offer' : 'borrower_request';
    const noteRes = (0, p2pEconomy_1.sanitizeP2pNote)(body.note);
    if (!noteRes.ok)
        throw new https_1.HttpsError('invalid-argument', noteRes.error);
    const colNoteRes = (0, p2pEconomy_1.sanitizeP2pNote)(body.collateralNote, 80);
    if (!colNoteRes.ok)
        throw new https_1.HttpsError('invalid-argument', colNoteRes.error);
    const collateralType = body.collateralType === 'property' || body.collateralType === 'vehicle'
        ? body.collateralType
        : 'none';
    const collateralRefId = typeof body.collateralRefId === 'string' && p2pEconomy_1.SAFE_P2P_ID_RE.test(body.collateralRefId.trim())
        ? body.collateralRefId.trim()
        : '';
    const targetUid = await resolveTargetUid(uid, body.targetUid, body.targetUsername);
    const lenderUid = mode === 'lender_offer' ? uid : targetUid;
    const borrowerUid = mode === 'borrower_request' ? uid : targetUid;
    const nowMs = Date.now();
    const loanId = `p2pl_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
    const lenderCharRef = firebase_1.db.collection('characters').doc(lenderUid);
    const borrowerCharRef = firebase_1.db.collection('characters').doc(borrowerUid);
    const mySentRef = firebase_1.db.collection('sentences').doc(uid);
    const myBlockRef = firebase_1.db.collection('blocks').doc(uid).collection('blocked').doc(targetUid);
    const theirBlockRef = firebase_1.db.collection('blocks').doc(targetUid).collection('blocked').doc(uid);
    const borrowerLoansQuery = firebase_1.db
        .collection('p2p_loans')
        .where('borrowerUid', '==', borrowerUid)
        .where('status', 'in', ['pending', 'active'])
        .limit(p2pEconomy_1.P2P_CONFIG.loan.maxActiveAsBorrower + 2);
    const lenderLoansQuery = firebase_1.db
        .collection('p2p_loans')
        .where('lenderUid', '==', lenderUid)
        .where('status', 'in', ['pending', 'active'])
        .limit(p2pEconomy_1.P2P_CONFIG.loan.maxActiveAsLender + 2);
    const collateralDocRef = collateralType === 'property' && collateralRefId
        ? firebase_1.db.collection('properties').doc(collateralRefId)
        : collateralType === 'vehicle' && collateralRefId
            ? firebase_1.db.collection('vehicles').doc(collateralRefId)
            : null;
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const [lenderSnap, borrowerSnap, mySentSnap, myBlockSnap, theirBlockSnap, borrowerLoansSnap, lenderLoansSnap, colSnap,] = await Promise.all([
            tx.get(lenderCharRef),
            tx.get(borrowerCharRef),
            tx.get(mySentRef),
            tx.get(myBlockRef),
            tx.get(theirBlockRef),
            tx.get(borrowerLoansQuery),
            tx.get(lenderLoansQuery),
            collateralDocRef ? tx.get(collateralDocRef) : Promise.resolve(null),
        ]);
        if (!lenderSnap.exists || !borrowerSnap.exists) {
            throw new https_1.HttpsError('not-found', 'Data warga pemberi/penerima pinjaman tidak ditemukan.');
        }
        if (myBlockSnap.exists || theirBlockSnap.exists) {
            throw new https_1.HttpsError('failed-precondition', 'Pinjaman ditolak karena ada status blokir.');
        }
        const lenderChar = lenderSnap.data();
        const borrowerChar = borrowerSnap.data();
        const callerChar = uid === lenderUid ? lenderChar : borrowerChar;
        const otherChar = uid === lenderUid ? borrowerChar : lenderChar;
        assertNotJailedData(callerChar, mySentSnap, nowMs, 'Kamu');
        (0, p2pAntiAbuse_1.assertNotP2pRestricted)(callerChar, nowMs, 'Akunmu');
        (0, p2pAntiAbuse_1.assertNotP2pRestricted)(otherChar, nowMs, 'Akun lawan transaksi');
        assertP2pCooldown(callerChar, nowMs);
        const borrowerLimits = (0, p2pEconomy_1.getEffectiveP2pLimits)(borrowerChar, nowMs);
        const schedRes = (0, p2pEconomy_1.computeP2pLoanSchedule)(body.principal, body.interestRate, body.termCycles, p2pEconomy_1.P2P_CONFIG, borrowerLimits.maxLoanPrincipal);
        if (!schedRes.ok) {
            throw new https_1.HttpsError('invalid-argument', schedRes.error);
        }
        if (mode === 'lender_offer' && Number(lenderChar.money || 0) < schedRes.principal) {
            throw new https_1.HttpsError('failed-precondition', `Uang tunai tidak cukup untuk menawarkan pinjaman Rp ${schedRes.principal.toLocaleString('id-ID')}.`);
        }
        const borrowerCount = borrowerLoansSnap.docs.filter((d) => {
            const st = d.data().status;
            return st === 'active' || (st === 'pending' && Number(d.data().expiresAtMs || 0) > nowMs);
        }).length;
        if (borrowerCount >= p2pEconomy_1.P2P_CONFIG.loan.maxActiveAsBorrower) {
            throw new https_1.HttpsError('failed-precondition', `Peminjam maksimal memiliki ${p2pEconomy_1.P2P_CONFIG.loan.maxActiveAsBorrower} pinjaman P2P aktif/menunggu.`);
        }
        const lenderCount = lenderLoansSnap.docs.filter((d) => {
            const st = d.data().status;
            return st === 'active' || (st === 'pending' && Number(d.data().expiresAtMs || 0) > nowMs);
        }).length;
        if (lenderCount >= p2pEconomy_1.P2P_CONFIG.loan.maxActiveAsLender) {
            throw new https_1.HttpsError('failed-precondition', `Pemberi pinjaman maksimal memiliki ${p2pEconomy_1.P2P_CONFIG.loan.maxActiveAsLender} kontrak pinjaman aktif/menunggu.`);
        }
        if (collateralDocRef) {
            if (!colSnap?.exists || String(colSnap.data()?.ownerId || '') !== borrowerUid) {
                throw new https_1.HttpsError('failed-precondition', 'Aset agunan yang dipilih bukan milik peminjam.');
            }
        }
        const loanDoc = {
            id: loanId,
            uids: [lenderUid, borrowerUid],
            proposerUid: uid,
            mode,
            lenderUid,
            lenderName: String(lenderChar.name || 'Warga'),
            ...(lenderChar.username ? { lenderUsername: String(lenderChar.username) } : {}),
            borrowerUid,
            borrowerName: String(borrowerChar.name || 'Warga'),
            ...(borrowerChar.username ? { borrowerUsername: String(borrowerChar.username) } : {}),
            principal: schedRes.principal,
            interestRate: schedRes.interestRate,
            totalRepayable: schedRes.totalRepayable,
            termCycles: schedRes.termCycles,
            installment: schedRes.installment,
            remaining: schedRes.totalRepayable,
            paidCycles: 0,
            missedCount: 0,
            lastPenaltyCycle: 0,
            nextDueAtMs: null,
            collateralType: collateralDocRef ? collateralType : 'none',
            ...(collateralDocRef ? { collateralRefId } : {}),
            collateralNote: colNoteRes.note || '',
            note: noteRes.note || 'Kontrak pinjaman warga',
            status: 'pending',
            createdAtMs: nowMs,
            expiresAtMs: nowMs + p2pEconomy_1.P2P_CONFIG.loan.expireMs,
            activatedAtMs: null,
            updatedAtMs: nowMs,
        };
        tx.set(firebase_1.db.collection('p2p_loans').doc(loanId), loanDoc);
        tx.update(firebase_1.db.collection('characters').doc(uid), {
            p2pLastActionAtMs: nowMs,
            updatedAt: firestore_1.Timestamp.fromMillis(nowMs),
        });
        return { loan: loanDoc };
    });
    return { ok: true, ...result };
});
exports.respondP2pLoan = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const body = (request.data || {});
    const loanId = typeof body.loanId === 'string' ? body.loanId.trim() : '';
    const action = body.action === 'accept' || body.action === 'reject' || body.action === 'cancel'
        ? body.action
        : null;
    if (!p2pEconomy_1.SAFE_P2P_ID_RE.test(loanId) || !action) {
        throw new https_1.HttpsError('invalid-argument', 'Permintaan respon pinjaman tidak valid.');
    }
    const nowMs = Date.now();
    const now = firestore_1.Timestamp.fromMillis(nowMs);
    const loanRef = firebase_1.db.collection('p2p_loans').doc(loanId);
    const preSnap = await loanRef.get();
    if (!preSnap.exists)
        throw new https_1.HttpsError('not-found', 'Kontrak pinjaman tidak ditemukan.');
    const pre = preSnap.data();
    const lenderUid = String(pre.lenderUid);
    const borrowerUid = String(pre.borrowerUid);
    if (uid !== lenderUid && uid !== borrowerUid) {
        throw new https_1.HttpsError('permission-denied', 'Bukan kontrak pinjaman milikmu.');
    }
    const lenderCharRef = firebase_1.db.collection('characters').doc(lenderUid);
    const borrowerCharRef = firebase_1.db.collection('characters').doc(borrowerUid);
    const lenderSentRef = firebase_1.db.collection('sentences').doc(lenderUid);
    const borrowerSentRef = firebase_1.db.collection('sentences').doc(borrowerUid);
    const blkABRef = firebase_1.db.collection('blocks').doc(lenderUid).collection('blocked').doc(borrowerUid);
    const blkBARef = firebase_1.db.collection('blocks').doc(borrowerUid).collection('blocked').doc(lenderUid);
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const [loanSnap, lenderSnap, borrowerSnap, lenderSentSnap, borrowerSentSnap, blkABSnap, blkBASnap, pairCtx] = await Promise.all([
            tx.get(loanRef),
            tx.get(lenderCharRef),
            tx.get(borrowerCharRef),
            tx.get(lenderSentRef),
            tx.get(borrowerSentRef),
            tx.get(blkABRef),
            tx.get(blkBARef),
            (0, p2pAntiAbuse_1.readPairStatInTx)(tx, firebase_1.db, lenderUid, borrowerUid),
        ]);
        if (!loanSnap.exists)
            throw new https_1.HttpsError('not-found', 'Kontrak pinjaman tidak ditemukan.');
        const loan = loanSnap.data();
        if (loan.status !== 'pending') {
            throw new https_1.HttpsError('failed-precondition', `Kontrak pinjaman sudah berstatus ${String(loan.status)}.`);
        }
        if (nowMs > Number(loan.expiresAtMs || 0)) {
            tx.update(loanRef, { status: 'expired', updatedAtMs: nowMs });
            throw new https_1.HttpsError('failed-precondition', 'Tawaran pinjaman sudah kedaluwarsa.');
        }
        if (action === 'cancel') {
            if (uid !== String(loan.proposerUid)) {
                throw new https_1.HttpsError('permission-denied', 'Hanya pembuat pengajuan yang dapat membatalkan.');
            }
            tx.update(loanRef, { status: 'cancelled', updatedAtMs: nowMs });
            return { loanId, status: 'cancelled' };
        }
        if (uid === String(loan.proposerUid)) {
            throw new https_1.HttpsError('permission-denied', 'Menunggu respon dari pihak lawan kontrak.');
        }
        if (action === 'reject') {
            tx.update(loanRef, { status: 'rejected', updatedAtMs: nowMs });
            return { loanId, status: 'rejected' };
        }
        // action === 'accept'
        if (!lenderSnap.exists || !borrowerSnap.exists) {
            throw new https_1.HttpsError('not-found', 'Data karakter tidak ditemukan.');
        }
        if (blkABSnap.exists || blkBASnap.exists) {
            throw new https_1.HttpsError('failed-precondition', 'Pinjaman diblokir karena status blokir antar pemain.');
        }
        const lenderChar = lenderSnap.data();
        const borrowerChar = borrowerSnap.data();
        assertNotJailedData(lenderChar, lenderSentSnap, nowMs, String(loan.lenderName || 'Pemberi'));
        assertNotJailedData(borrowerChar, borrowerSentSnap, nowMs, String(loan.borrowerName || 'Peminjam'));
        (0, p2pAntiAbuse_1.assertNotP2pRestricted)(lenderChar, nowMs, String(loan.lenderName || 'Pemberi'));
        (0, p2pAntiAbuse_1.assertNotP2pRestricted)(borrowerChar, nowMs, String(loan.borrowerName || 'Peminjam'));
        const principal = Number(loan.principal || 0);
        const lenderMoney = Number(lenderChar.money || 0);
        const borrowerMoney = Number(borrowerChar.money || 0);
        if (lenderMoney < principal) {
            throw new https_1.HttpsError('failed-precondition', `Uang tunai ${String(loan.lenderName)} tidak cukup untuk mencairkan pinjaman.`);
        }
        await (0, p2pAntiAbuse_1.applyPairActivityCheckInTx)(tx, firebase_1.db, pairCtx, {
            fromUid: lenderUid,
            toUid: borrowerUid,
            amount: principal,
            kind: 'loan_disburse',
            nowMs,
            actorCharRef: uid === lenderUid ? lenderCharRef : borrowerCharRef,
            actorCharData: uid === lenderUid ? lenderChar : borrowerChar,
        });
        const nextLenderMoney = lenderMoney - principal;
        const nextBorrowerMoney = borrowerMoney + principal;
        const nextDueAtMs = nowMs + p2pEconomy_1.P2P_CONFIG.loan.cycleMs;
        tx.update(lenderCharRef, { money: nextLenderMoney, updatedAt: now });
        tx.update(borrowerCharRef, { money: nextBorrowerMoney, updatedAt: now });
        tx.update(loanRef, {
            status: 'active',
            activatedAtMs: nowMs,
            nextDueAtMs,
            updatedAtMs: nowMs,
        });
        (0, phase2_1.appendTransaction)(tx, firebase_1.db, lenderUid, {
            type: 'expense',
            category: 'p2p_loan_out',
            amount: principal,
            balanceAfter: nextLenderMoney,
            description: `Cairkan pinjaman P2P ke ${String(loan.borrowerName)}`,
            nowMs,
        });
        (0, phase2_1.appendTransaction)(tx, firebase_1.db, borrowerUid, {
            type: 'income',
            category: 'p2p_loan_in',
            amount: principal,
            balanceAfter: nextBorrowerMoney,
            description: `Terima pinjaman P2P dari ${String(loan.lenderName)}`,
            nowMs,
        });
        (0, ledger_1.appendLedger)(tx, firebase_1.db, {
            from: lenderUid,
            to: borrowerUid,
            amount: principal,
            reason: 'p2p_loan_disbursement',
            refId: loanId,
            nowMs,
        });
        return {
            loanId,
            status: 'active',
            nextDueAtMs,
            money: uid === lenderUid ? nextLenderMoney : nextBorrowerMoney,
        };
    });
    return { ok: true, ...result };
});
exports.repayP2pLoan = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const body = (request.data || {});
    const loanId = typeof body.loanId === 'string' ? body.loanId.trim() : '';
    const payMode = body.mode === 'full' ? 'full' : 'installment';
    const source = body.source === 'bank' ? 'bank' : 'wallet';
    if (!p2pEconomy_1.SAFE_P2P_ID_RE.test(loanId)) {
        throw new https_1.HttpsError('invalid-argument', 'ID pinjaman P2P tidak valid.');
    }
    const nowMs = Date.now();
    const now = firestore_1.Timestamp.fromMillis(nowMs);
    const loanRef = firebase_1.db.collection('p2p_loans').doc(loanId);
    const preSnap = await loanRef.get();
    if (!preSnap.exists)
        throw new https_1.HttpsError('not-found', 'Pinjaman P2P tidak ditemukan.');
    const pre = preSnap.data();
    const borrowerUid = String(pre.borrowerUid);
    const lenderUid = String(pre.lenderUid);
    if (uid !== borrowerUid) {
        throw new https_1.HttpsError('permission-denied', 'Hanya peminjam yang dapat melunasi pinjaman ini.');
    }
    const borrowerCharRef = firebase_1.db.collection('characters').doc(borrowerUid);
    const lenderCharRef = firebase_1.db.collection('characters').doc(lenderUid);
    const borrowerSentRef = firebase_1.db.collection('sentences').doc(borrowerUid);
    const borrowerAccRef = firebase_1.db.collection('accounts').doc(borrowerUid);
    const lenderAccRef = firebase_1.db.collection('accounts').doc(lenderUid);
    const nextCycleIdx = Math.max(0, Number(pre.paidCycles || 0)) + 1;
    const syncedBillRef = borrowerCharRef.collection('bills').doc(`p2ploan_${loanId}_c${nextCycleIdx}`);
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const [loanSnap, borrowerSnap, lenderSnap, borrowerSentSnap, borrowerAccSnap, lenderAccSnap, syncedBillSnap, pairCtx,] = await Promise.all([
            tx.get(loanRef),
            tx.get(borrowerCharRef),
            tx.get(lenderCharRef),
            tx.get(borrowerSentRef),
            tx.get(borrowerAccRef),
            tx.get(lenderAccRef),
            tx.get(syncedBillRef),
            (0, p2pAntiAbuse_1.readPairStatInTx)(tx, firebase_1.db, borrowerUid, lenderUid),
        ]);
        if (!loanSnap.exists)
            throw new https_1.HttpsError('not-found', 'Pinjaman P2P tidak ditemukan.');
        const loan = loanSnap.data();
        if (loan.status !== 'active' && loan.status !== 'defaulted') {
            throw new https_1.HttpsError('failed-precondition', `Pinjaman sudah berstatus ${String(loan.status)}.`);
        }
        if (!borrowerSnap.exists || !lenderSnap.exists) {
            throw new https_1.HttpsError('not-found', 'Data karakter tidak ditemukan.');
        }
        const borrowerChar = borrowerSnap.data();
        const lenderChar = lenderSnap.data();
        assertNotJailedData(borrowerChar, borrowerSentSnap, nowMs, 'Kamu');
        (0, p2pAntiAbuse_1.assertNotP2pRestricted)(borrowerChar, nowMs, 'Akunmu');
        const remaining = Math.max(0, Number(loan.remaining || 0));
        if (remaining <= 0) {
            throw new https_1.HttpsError('failed-precondition', 'Pinjaman ini sudah lunas.');
        }
        const installment = Math.max(1, Number(loan.installment || remaining));
        const basePay = payMode === 'full' ? remaining : Math.min(remaining, installment);
        const nextDueAtMs = Number(loan.nextDueAtMs || nowMs + p2pEconomy_1.P2P_CONFIG.loan.cycleMs);
        const lateFee = (0, p2pEconomy_1.computeP2pLoanLateFee)(basePay, nextDueAtMs, nowMs, 'unpaid', p2pEconomy_1.P2P_CONFIG);
        const totalPay = basePay + lateFee;
        await (0, p2pAntiAbuse_1.applyPairActivityCheckInTx)(tx, firebase_1.db, pairCtx, {
            fromUid: borrowerUid,
            toUid: lenderUid,
            amount: totalPay,
            kind: 'loan_repay',
            nowMs,
            actorCharRef: borrowerCharRef,
            actorCharData: borrowerChar,
        });
        let nextBorrowerMoney = Number(borrowerChar.money || 0);
        let nextBorrowerBank = borrowerAccSnap.exists ? Number(borrowerAccSnap.data().balance || 0) : 0;
        if (source === 'bank') {
            if (!borrowerAccSnap.exists) {
                throw new https_1.HttpsError('failed-precondition', 'Kamu belum memiliki rekening Bank Priangan.');
            }
            if (!lenderAccSnap.exists) {
                throw new https_1.HttpsError('failed-precondition', `${String(loan.lenderName)} belum memiliki rekening bank.`);
            }
            if (nextBorrowerBank < totalPay) {
                throw new https_1.HttpsError('failed-precondition', `Saldo bank kurang. Butuh Rp ${totalPay.toLocaleString('id-ID')}.`);
            }
            nextBorrowerBank -= totalPay;
            const nextLenderBank = Number(lenderAccSnap.data().balance || 0) + totalPay;
            tx.update(borrowerAccRef, { balance: nextBorrowerBank, updatedAtMs: nowMs });
            tx.update(lenderAccRef, { balance: nextLenderBank, updatedAtMs: nowMs });
        }
        else {
            if (nextBorrowerMoney < totalPay) {
                throw new https_1.HttpsError('failed-precondition', `Uang tunai kurang. Butuh Rp ${totalPay.toLocaleString('id-ID')}.`);
            }
            nextBorrowerMoney -= totalPay;
            const nextLenderMoney = Number(lenderChar.money || 0) + totalPay;
            tx.update(lenderCharRef, { money: nextLenderMoney, updatedAt: now });
            (0, phase2_1.appendTransaction)(tx, firebase_1.db, borrowerUid, {
                type: 'expense',
                category: 'p2p_loan_repay',
                amount: totalPay,
                balanceAfter: nextBorrowerMoney,
                description: `Bayar cicilan pinjaman ke ${String(loan.lenderName)}${lateFee > 0 ? ' (+denda)' : ''}`,
                nowMs,
            });
            (0, phase2_1.appendTransaction)(tx, firebase_1.db, lenderUid, {
                type: 'income',
                category: 'p2p_loan_receive',
                amount: totalPay,
                balanceAfter: nextLenderMoney,
                description: `Terima cicilan pinjaman dari ${String(loan.borrowerName)}`,
                nowMs,
            });
        }
        const nextRemaining = Math.max(0, remaining - basePay);
        const paidOff = nextRemaining <= 0;
        const curScore = Number(borrowerAccSnap.exists
            ? borrowerAccSnap.data().creditScore
            : borrowerChar.creditScore ?? 650);
        const creditDelta = (lateFee === 0 ? p2pEconomy_1.P2P_CONFIG.loan.onTimeCreditBonus : 0) +
            (paidOff ? p2pEconomy_1.P2P_CONFIG.loan.paidOffCreditBonus : 0);
        const nextScore = (0, bank_1.clampCreditScore)(curScore + creditDelta);
        const nextRep = Math.max(0, Math.min(100, Number(borrowerChar.reputation ?? 50) + (lateFee === 0 ? p2pEconomy_1.P2P_CONFIG.loan.onTimeRepDelta : 0)));
        tx.update(borrowerCharRef, {
            ...(source === 'wallet' ? { money: nextBorrowerMoney } : {}),
            creditScore: nextScore,
            reputation: nextRep,
            updatedAt: now,
        });
        if (borrowerAccSnap.exists) {
            tx.update(borrowerAccRef, { creditScore: nextScore, updatedAtMs: nowMs });
        }
        tx.update(loanRef, {
            remaining: nextRemaining,
            paidCycles: Number(loan.paidCycles || 0) + 1,
            nextDueAtMs: paidOff ? nextDueAtMs : nextDueAtMs + p2pEconomy_1.P2P_CONFIG.loan.cycleMs,
            missedCount: 0,
            status: paidOff ? 'paid' : 'active',
            updatedAtMs: nowMs,
        });
        if (syncedBillSnap.exists && syncedBillSnap.data()?.status !== 'paid') {
            tx.update(syncedBillRef, {
                lateFee,
                status: 'paid',
                paidAtMs: nowMs,
            });
        }
        (0, ledger_1.appendLedger)(tx, firebase_1.db, {
            from: borrowerUid,
            to: lenderUid,
            amount: totalPay,
            reason: paidOff ? 'p2p_loan_paid_off' : 'p2p_loan_repayment',
            refId: loanId,
            nowMs,
        });
        return {
            loanId,
            status: paidOff ? 'paid' : 'active',
            paidAmount: totalPay,
            lateFee,
            remaining: nextRemaining,
            creditScore: nextScore,
            reputation: nextRep,
            money: nextBorrowerMoney,
            bankBalance: nextBorrowerBank,
        };
    });
    return { ok: true, ...result };
});
// ======================================================
// 2. PEKERJAAN LEPAS ANTAR PEMAIN (ESCROWED GIGS)
// ======================================================
exports.createPlayerGig = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const body = (request.data || {});
    let cleanTitle;
    try {
        cleanTitle = (0, profanity_1.sanitizeAndFilterMessage)(body.title, {
            maxLength: 60,
            blockLinks: true,
            rejectAnyLink: true,
        });
    }
    catch (err) {
        throw new https_1.HttpsError('invalid-argument', err.message || 'Judul jasa tidak valid.');
    }
    if (cleanTitle.length < 4) {
        throw new https_1.HttpsError('invalid-argument', 'Judul jasa minimal 4 karakter.');
    }
    const descRes = (0, p2pEconomy_1.sanitizeP2pNote)(body.description, 160);
    if (!descRes.ok)
        throw new https_1.HttpsError('invalid-argument', descRes.error);
    const rawCat = typeof body.category === 'string' ? body.category.trim() : 'umum';
    const category = p2pEconomy_1.P2P_CONFIG.gig.categories.includes(rawCat) ? rawCat : 'umum';
    const nowMs = Date.now();
    const now = firestore_1.Timestamp.fromMillis(nowMs);
    const gigId = `gig_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
    const charRef = firebase_1.db.collection('characters').doc(uid);
    const sentRef = firebase_1.db.collection('sentences').doc(uid);
    const openGigsQuery = firebase_1.db
        .collection('gigs')
        .where('posterUid', '==', uid)
        .where('status', 'in', ['open', 'in_progress', 'submitted'])
        .limit(p2pEconomy_1.P2P_CONFIG.gig.maxOpenGigsPerPoster + 1);
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const [charSnap, sentSnap, openSnap] = await Promise.all([
            tx.get(charRef),
            tx.get(sentRef),
            tx.get(openGigsQuery),
        ]);
        if (!charSnap.exists)
            throw new https_1.HttpsError('not-found', 'Karakter belum dibuat.');
        const charData = charSnap.data();
        assertNotJailedData(charData, sentSnap, nowMs, 'Kamu');
        (0, p2pAntiAbuse_1.assertNotP2pRestricted)(charData, nowMs, 'Akunmu');
        assertP2pCooldown(charData, nowMs);
        const limits = (0, p2pEconomy_1.getEffectiveP2pLimits)(charData, nowMs);
        const quote = (0, p2pEconomy_1.computePlayerGigQuote)(body.reward, p2pEconomy_1.P2P_CONFIG, limits.maxGigEscrow);
        if (!quote.ok) {
            throw new https_1.HttpsError('invalid-argument', quote.error);
        }
        const activeOpenCount = openSnap.docs.filter((d) => d.data().status !== 'open' || Number(d.data().expiresAtMs || 0) > nowMs).length;
        if (activeOpenCount >= p2pEconomy_1.P2P_CONFIG.gig.maxOpenGigsPerPoster) {
            throw new https_1.HttpsError('failed-precondition', `Maksimal ${p2pEconomy_1.P2P_CONFIG.gig.maxOpenGigsPerPoster} pesanan jasa aktif bersamaan.`);
        }
        const curMoney = Number(charData.money || 0);
        if (curMoney < quote.reward) {
            throw new https_1.HttpsError('failed-precondition', `Uang tunai dompet kurang untuk escrow imbalan Rp ${quote.reward.toLocaleString('id-ID')}.`);
        }
        const nextMoney = curMoney - quote.reward;
        const gigDoc = {
            id: gigId,
            posterUid: uid,
            posterName: String(charData.name || 'Warga'),
            ...(charData.username ? { posterUsername: String(charData.username) } : {}),
            workerUid: null,
            workerName: null,
            workerUsername: null,
            title: cleanTitle,
            description: descRes.note || 'Pekerjaan lepas warga Cicalengka',
            category,
            reward: quote.reward,
            platformFee: quote.platformFee,
            netPayout: quote.netPayout,
            escrowHeld: quote.reward,
            status: 'open',
            submissionNote: null,
            createdAtMs: nowMs,
            expiresAtMs: nowMs + p2pEconomy_1.P2P_CONFIG.gig.expireMs,
            acceptedAtMs: null,
            submittedAtMs: null,
            reviewAutoReleaseAtMs: null,
            completedAtMs: null,
            updatedAtMs: nowMs,
        };
        tx.set(firebase_1.db.collection('gigs').doc(gigId), gigDoc);
        tx.update(charRef, { money: nextMoney, p2pLastActionAtMs: nowMs, updatedAt: now });
        (0, phase2_1.appendTransaction)(tx, firebase_1.db, uid, {
            type: 'expense',
            category: 'p2p_gig_escrow',
            amount: quote.reward,
            balanceAfter: nextMoney,
            description: `Escrow order jasa "${cleanTitle}"`,
            nowMs,
        });
        (0, ledger_1.appendLedger)(tx, firebase_1.db, {
            from: uid,
            to: 'escrow:p2p_gig',
            amount: quote.reward,
            reason: 'p2p_gig_escrow_hold',
            refId: gigId,
            nowMs,
        });
        return { gig: gigDoc, money: nextMoney };
    });
    return { ok: true, ...result };
});
exports.acceptPlayerGig = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const body = (request.data || {});
    const gigId = typeof body.gigId === 'string' ? body.gigId.trim() : '';
    if (!p2pEconomy_1.SAFE_P2P_ID_RE.test(gigId)) {
        throw new https_1.HttpsError('invalid-argument', 'ID order jasa tidak valid.');
    }
    const nowMs = Date.now();
    const gigRef = firebase_1.db.collection('gigs').doc(gigId);
    const preSnap = await gigRef.get();
    if (!preSnap.exists)
        throw new https_1.HttpsError('not-found', 'Order jasa tidak ditemukan.');
    const posterUid = String(preSnap.data().posterUid);
    if (posterUid === uid) {
        throw new https_1.HttpsError('invalid-argument', 'Tidak dapat mengambil order jasa milik sendiri.');
    }
    const myCharRef = firebase_1.db.collection('characters').doc(uid);
    const mySentRef = firebase_1.db.collection('sentences').doc(uid);
    const myBlockRef = firebase_1.db.collection('blocks').doc(uid).collection('blocked').doc(posterUid);
    const theirBlockRef = firebase_1.db.collection('blocks').doc(posterUid).collection('blocked').doc(uid);
    const acceptedQuery = firebase_1.db
        .collection('gigs')
        .where('workerUid', '==', uid)
        .where('status', 'in', ['in_progress', 'submitted'])
        .limit(p2pEconomy_1.P2P_CONFIG.gig.maxActiveAcceptedPerWorker + 1);
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const [gigSnap, myCharSnap, mySentSnap, blkAB, blkBA, acceptedSnap] = await Promise.all([
            tx.get(gigRef),
            tx.get(myCharRef),
            tx.get(mySentRef),
            tx.get(myBlockRef),
            tx.get(theirBlockRef),
            tx.get(acceptedQuery),
        ]);
        if (!gigSnap.exists)
            throw new https_1.HttpsError('not-found', 'Order jasa tidak ditemukan.');
        if (!myCharSnap.exists)
            throw new https_1.HttpsError('not-found', 'Karakter belum dibuat.');
        if (blkAB.exists || blkBA.exists) {
            throw new https_1.HttpsError('failed-precondition', 'Order jasa diblokir karena status blokir.');
        }
        const gig = gigSnap.data();
        if (gig.status !== 'open') {
            throw new https_1.HttpsError('failed-precondition', `Order jasa sudah berstatus ${String(gig.status)}.`);
        }
        if (nowMs > Number(gig.expiresAtMs || 0)) {
            tx.update(gigRef, { status: 'expired', updatedAtMs: nowMs });
            throw new https_1.HttpsError('failed-precondition', 'Order jasa sudah kedaluwarsa.');
        }
        const myChar = myCharSnap.data();
        assertNotJailedData(myChar, mySentSnap, nowMs, 'Kamu');
        (0, p2pAntiAbuse_1.assertNotP2pRestricted)(myChar, nowMs, 'Akunmu');
        if (acceptedSnap.size >= p2pEconomy_1.P2P_CONFIG.gig.maxActiveAcceptedPerWorker) {
            throw new https_1.HttpsError('failed-precondition', `Maksimal ${p2pEconomy_1.P2P_CONFIG.gig.maxActiveAcceptedPerWorker} order jasa aktif yang sedang dikerjakan.`);
        }
        tx.update(gigRef, {
            workerUid: uid,
            workerName: String(myChar.name || 'Warga'),
            workerUsername: myChar.username ? String(myChar.username) : null,
            status: 'in_progress',
            acceptedAtMs: nowMs,
            updatedAtMs: nowMs,
        });
        return { gigId, status: 'in_progress' };
    });
    return { ok: true, ...result };
});
exports.submitPlayerGig = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const body = (request.data || {});
    const gigId = typeof body.gigId === 'string' ? body.gigId.trim() : '';
    if (!p2pEconomy_1.SAFE_P2P_ID_RE.test(gigId)) {
        throw new https_1.HttpsError('invalid-argument', 'ID order jasa tidak valid.');
    }
    const noteRes = (0, p2pEconomy_1.sanitizeP2pNote)(body.submissionNote, 120);
    if (!noteRes.ok)
        throw new https_1.HttpsError('invalid-argument', noteRes.error);
    const nowMs = Date.now();
    const gigRef = firebase_1.db.collection('gigs').doc(gigId);
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const gigSnap = await tx.get(gigRef);
        if (!gigSnap.exists)
            throw new https_1.HttpsError('not-found', 'Order jasa tidak ditemukan.');
        const gig = gigSnap.data();
        if (String(gig.workerUid || '') !== uid) {
            throw new https_1.HttpsError('permission-denied', 'Hanya pekerja yang ditugaskan yang dapat melaporkan selesai.');
        }
        if (gig.status !== 'in_progress') {
            throw new https_1.HttpsError('failed-precondition', `Order jasa berstatus ${String(gig.status)}.`);
        }
        const reviewAutoReleaseAtMs = nowMs + p2pEconomy_1.P2P_CONFIG.gig.reviewAutoReleaseMs;
        tx.update(gigRef, {
            status: 'submitted',
            submissionNote: noteRes.note || 'Pekerjaan selesai dilaksanakan.',
            submittedAtMs: nowMs,
            reviewAutoReleaseAtMs,
            updatedAtMs: nowMs,
        });
        return { gigId, status: 'submitted', reviewAutoReleaseAtMs };
    });
    return { ok: true, ...result };
});
exports.resolvePlayerGig = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const body = (request.data || {});
    const gigId = typeof body.gigId === 'string' ? body.gigId.trim() : '';
    const action = body.action === 'approve' ||
        body.action === 'cancel' ||
        body.action === 'auto_release' ||
        body.action === 'abandon'
        ? body.action
        : null;
    if (!p2pEconomy_1.SAFE_P2P_ID_RE.test(gigId) || !action) {
        throw new https_1.HttpsError('invalid-argument', 'Parameter penyelesaian order jasa tidak valid.');
    }
    const nowMs = Date.now();
    const now = firestore_1.Timestamp.fromMillis(nowMs);
    const gigRef = firebase_1.db.collection('gigs').doc(gigId);
    const preSnap = await gigRef.get();
    if (!preSnap.exists)
        throw new https_1.HttpsError('not-found', 'Order jasa tidak ditemukan.');
    const pre = preSnap.data();
    const posterUid = String(pre.posterUid);
    const workerUid = typeof pre.workerUid === 'string' ? pre.workerUid : '';
    if (uid !== posterUid && uid !== workerUid) {
        throw new https_1.HttpsError('permission-denied', 'Bukan order jasa milikmu.');
    }
    const posterCharRef = firebase_1.db.collection('characters').doc(posterUid);
    const workerCharRef = workerUid ? firebase_1.db.collection('characters').doc(workerUid) : null;
    const treasuryRef = firebase_1.db.collection('state').doc('treasury');
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const [gigSnap, posterSnap, workerSnap, treasurySnap, pairCtx] = await Promise.all([
            tx.get(gigRef),
            tx.get(posterCharRef),
            workerCharRef ? tx.get(workerCharRef) : Promise.resolve(null),
            tx.get(treasuryRef),
            workerUid ? (0, p2pAntiAbuse_1.readPairStatInTx)(tx, firebase_1.db, posterUid, workerUid) : Promise.resolve(null),
        ]);
        if (!gigSnap.exists)
            throw new https_1.HttpsError('not-found', 'Order jasa tidak ditemukan.');
        const gig = gigSnap.data();
        if (action === 'abandon') {
            if (uid !== String(gig.workerUid || '')) {
                throw new https_1.HttpsError('permission-denied', 'Hanya pekerja yang dapat membatalkan pengerjaan.');
            }
            if (gig.status !== 'in_progress') {
                throw new https_1.HttpsError('failed-precondition', 'Hanya order yang sedang dikerjakan yang dapat dilepas.');
            }
            tx.update(gigRef, {
                workerUid: null,
                workerName: null,
                workerUsername: null,
                status: 'open',
                acceptedAtMs: null,
                updatedAtMs: nowMs,
            });
            return { gigId, status: 'open' };
        }
        if (action === 'cancel') {
            if (uid !== posterUid) {
                throw new https_1.HttpsError('permission-denied', 'Hanya pembuat order yang dapat membatalkan.');
            }
            if (gig.status !== 'open') {
                throw new https_1.HttpsError('failed-precondition', 'Order yang sudah diambil pekerja tidak dapat dibatalkan sepihak.');
            }
            if (!posterSnap.exists)
                throw new https_1.HttpsError('not-found', 'Karakter pembuat tidak ditemukan.');
            const refund = Math.max(0, Number(gig.escrowHeld || gig.reward || 0));
            const nextPosterMoney = Number(posterSnap.data().money || 0) + refund;
            tx.update(posterCharRef, { money: nextPosterMoney, updatedAt: now });
            tx.update(gigRef, {
                status: 'cancelled',
                escrowHeld: 0,
                updatedAtMs: nowMs,
            });
            (0, phase2_1.appendTransaction)(tx, firebase_1.db, posterUid, {
                type: 'income',
                category: 'p2p_gig_refund',
                amount: refund,
                balanceAfter: nextPosterMoney,
                description: `Refund escrow order jasa "${String(gig.title)}"`,
                nowMs,
            });
            (0, ledger_1.appendLedger)(tx, firebase_1.db, {
                from: 'escrow:p2p_gig',
                to: posterUid,
                amount: refund,
                reason: 'p2p_gig_escrow_refund',
                refId: gigId,
                nowMs,
            });
            return { gigId, status: 'cancelled', money: nextPosterMoney };
        }
        // action === 'approve' | 'auto_release'
        if (!workerUid || !workerSnap?.exists || !workerCharRef) {
            throw new https_1.HttpsError('failed-precondition', 'Belum ada pekerja pada order jasa ini.');
        }
        if (action === 'approve') {
            if (uid !== posterUid) {
                throw new https_1.HttpsError('permission-denied', 'Hanya pemberi order yang dapat menyetujui hasil kerja.');
            }
            if (gig.status !== 'in_progress' && gig.status !== 'submitted') {
                throw new https_1.HttpsError('failed-precondition', `Order jasa berstatus ${String(gig.status)}.`);
            }
        }
        else {
            if (uid !== workerUid) {
                throw new https_1.HttpsError('permission-denied', 'Hanya pekerja yang dapat mencairkan auto-release.');
            }
            if (gig.status !== 'submitted') {
                throw new https_1.HttpsError('failed-precondition', 'Laporan hasil kerja belum dikirim.');
            }
            if (nowMs < Number(gig.reviewAutoReleaseAtMs || Number.MAX_SAFE_INTEGER)) {
                throw new https_1.HttpsError('failed-precondition', 'Masa tunggu tinjauan pemberi order belum selesai.');
            }
        }
        const escrowHeld = Math.max(0, Number(gig.escrowHeld || gig.reward || 0));
        const platformFee = Math.max(0, Number(gig.platformFee || 0));
        const netPayout = Math.max(0, escrowHeld - platformFee);
        if (pairCtx) {
            await (0, p2pAntiAbuse_1.applyPairActivityCheckInTx)(tx, firebase_1.db, pairCtx, {
                fromUid: posterUid,
                toUid: workerUid,
                amount: netPayout,
                kind: 'gig_payout',
                nowMs,
            });
        }
        const workerData = workerSnap.data();
        const nextWorkerMoney = Number(workerData.money || 0) + netPayout;
        const nextRep = Math.max(0, Math.min(100, Number(workerData.reputation ?? 50) + p2pEconomy_1.P2P_CONFIG.gig.completionRepDelta));
        tx.update(workerCharRef, {
            money: nextWorkerMoney,
            reputation: nextRep,
            updatedAt: now,
        });
        tx.update(gigRef, {
            status: 'completed',
            escrowHeld: 0,
            completedAtMs: nowMs,
            updatedAtMs: nowMs,
        });
        if (platformFee > 0) {
            (0, ledger_1.applyTreasuryCredit)(tx, firebase_1.db, treasurySnap, platformFee, 'income', nowMs);
        }
        (0, phase2_1.appendTransaction)(tx, firebase_1.db, workerUid, {
            type: 'income',
            category: 'p2p_gig_income',
            amount: netPayout,
            balanceAfter: nextWorkerMoney,
            description: `Upah jasa "${String(gig.title)}" dari ${String(gig.posterName)}`,
            nowMs,
        });
        (0, ledger_1.appendLedger)(tx, firebase_1.db, {
            from: 'escrow:p2p_gig',
            to: workerUid,
            amount: netPayout,
            taxAmount: platformFee,
            reason: 'p2p_gig_payout',
            refId: gigId,
            nowMs,
        });
        return {
            gigId,
            status: 'completed',
            netPayout,
            platformFee,
            money: uid === workerUid ? nextWorkerMoney : undefined,
        };
    });
    return { ok: true, ...result };
});
// ======================================================
// 3. KEMITRAAN BISNIS & BAGI HASIL
// ======================================================
exports.proposeBusinessPartnership = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const body = (request.data || {});
    const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
    if (!p2pEconomy_1.SAFE_P2P_ID_RE.test(businessId)) {
        throw new https_1.HttpsError('invalid-argument', 'ID bisnis tidak valid.');
    }
    let roleTitle = 'Mitra Usaha';
    try {
        const cleanRole = (0, profanity_1.sanitizeAndFilterMessage)(body.roleTitle ?? 'Mitra Usaha', {
            maxLength: 36,
            blockLinks: true,
            rejectAnyLink: true,
        });
        if (cleanRole.length >= 2)
            roleTitle = cleanRole;
    }
    catch {
        throw new https_1.HttpsError('invalid-argument', 'Peran kemitraan tidak valid.');
    }
    const noteRes = (0, p2pEconomy_1.sanitizeP2pNote)(body.note);
    if (!noteRes.ok)
        throw new https_1.HttpsError('invalid-argument', noteRes.error);
    const targetUid = await resolveTargetUid(uid, body.targetUid, body.targetUsername);
    const nowMs = Date.now();
    const partnershipId = `prt_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
    const bizRef = firebase_1.db.collection('businesses').doc(businessId);
    const ownerCharRef = firebase_1.db.collection('characters').doc(uid);
    const partnerCharRef = firebase_1.db.collection('characters').doc(targetUid);
    const ownerSentRef = firebase_1.db.collection('sentences').doc(uid);
    const blkABRef = firebase_1.db.collection('blocks').doc(uid).collection('blocked').doc(targetUid);
    const blkBARef = firebase_1.db.collection('blocks').doc(targetUid).collection('blocked').doc(uid);
    const existingQuery = firebase_1.db
        .collection('business_partnerships')
        .where('businessId', '==', businessId)
        .where('status', 'in', ['pending', 'active'])
        .limit(10);
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const [bizSnap, ownerSnap, partnerSnap, ownerSentSnap, blkAB, blkBA, existingSnap] = await Promise.all([
            tx.get(bizRef),
            tx.get(ownerCharRef),
            tx.get(partnerCharRef),
            tx.get(ownerSentRef),
            tx.get(blkABRef),
            tx.get(blkBARef),
            tx.get(existingQuery),
        ]);
        if (!bizSnap.exists)
            throw new https_1.HttpsError('not-found', 'Bisnis tidak ditemukan.');
        if (!ownerSnap.exists || !partnerSnap.exists) {
            throw new https_1.HttpsError('not-found', 'Warga calon mitra tidak ditemukan.');
        }
        if (blkAB.exists || blkBA.exists) {
            throw new https_1.HttpsError('failed-precondition', 'Kemitraan ditolak karena ada status blokir.');
        }
        const biz = bizSnap.data();
        if (String(biz.ownerId) !== uid) {
            throw new https_1.HttpsError('permission-denied', 'Hanya pemilik bisnis yang dapat mengundang mitra.');
        }
        if (biz.status !== 'active') {
            throw new https_1.HttpsError('failed-precondition', 'Bisnis harus dalam status aktif.');
        }
        const ownerChar = ownerSnap.data();
        const partnerChar = partnerSnap.data();
        assertNotJailedData(ownerChar, ownerSentSnap, nowMs, 'Kamu');
        (0, p2pAntiAbuse_1.assertNotP2pRestricted)(ownerChar, nowMs, 'Akunmu');
        (0, p2pAntiAbuse_1.assertNotP2pRestricted)(partnerChar, nowMs, 'Akun calon mitra');
        assertP2pCooldown(ownerChar, nowMs);
        const livePartners = existingSnap.docs.filter((d) => {
            const data = d.data();
            return data.status === 'active' || (data.status === 'pending' && Number(data.expiresAtMs || 0) > nowMs);
        });
        if (livePartners.some((d) => String(d.data().partnerUid) === targetUid)) {
            throw new https_1.HttpsError('already-exists', 'Warga tersebut sudah menjadi mitra atau sedang diundang.');
        }
        const activePartners = Array.isArray(biz.partners)
            ? biz.partners
            : [];
        if (activePartners.length >= p2pEconomy_1.P2P_CONFIG.partnership.maxPartnersPerBusiness) {
            throw new https_1.HttpsError('failed-precondition', `Maksimal ${p2pEconomy_1.P2P_CONFIG.partnership.maxPartnersPerBusiness} mitra aktif per bisnis.`);
        }
        const existingShareSum = activePartners.reduce((acc, p) => acc + Math.max(0, Number(p.sharePercent || 0)), 0);
        const shareCheck = (0, p2pEconomy_1.validatePartnershipSharePercent)(body.sharePercent, existingShareSum);
        if (!shareCheck.ok) {
            throw new https_1.HttpsError('invalid-argument', shareCheck.error);
        }
        const docPayload = {
            id: partnershipId,
            uids: [uid, targetUid],
            businessId,
            businessName: String(biz.name || 'Bisnis'),
            businessType: String(biz.type || 'warung'),
            ownerUid: uid,
            ownerName: String(ownerChar.name || 'Warga'),
            ...(ownerChar.username ? { ownerUsername: String(ownerChar.username) } : {}),
            partnerUid: targetUid,
            partnerName: String(partnerChar.name || 'Warga'),
            ...(partnerChar.username ? { partnerUsername: String(partnerChar.username) } : {}),
            roleTitle,
            sharePercent: shareCheck.sharePercent,
            note: noteRes.note || 'Undangan kemitraan bagi hasil',
            totalProfitShared: 0,
            status: 'pending',
            createdAtMs: nowMs,
            expiresAtMs: nowMs + p2pEconomy_1.P2P_CONFIG.partnership.expireMs,
            acceptedAtMs: null,
            updatedAtMs: nowMs,
        };
        tx.set(firebase_1.db.collection('business_partnerships').doc(partnershipId), docPayload);
        tx.update(ownerCharRef, {
            p2pLastActionAtMs: nowMs,
            updatedAt: firestore_1.Timestamp.fromMillis(nowMs),
        });
        return { partnership: docPayload };
    });
    return { ok: true, ...result };
});
exports.respondBusinessPartnership = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const body = (request.data || {});
    const partnershipId = typeof body.partnershipId === 'string' ? body.partnershipId.trim() : '';
    const action = body.action === 'accept' ||
        body.action === 'reject' ||
        body.action === 'cancel' ||
        body.action === 'terminate'
        ? body.action
        : null;
    if (!p2pEconomy_1.SAFE_P2P_ID_RE.test(partnershipId) || !action) {
        throw new https_1.HttpsError('invalid-argument', 'Permintaan kemitraan tidak valid.');
    }
    const nowMs = Date.now();
    const partRef = firebase_1.db.collection('business_partnerships').doc(partnershipId);
    const preSnap = await partRef.get();
    if (!preSnap.exists)
        throw new https_1.HttpsError('not-found', 'Data kemitraan tidak ditemukan.');
    const pre = preSnap.data();
    const ownerUid = String(pre.ownerUid);
    const partnerUid = String(pre.partnerUid);
    const businessId = String(pre.businessId);
    if (uid !== ownerUid && uid !== partnerUid) {
        throw new https_1.HttpsError('permission-denied', 'Bukan kontrak kemitraan milikmu.');
    }
    const bizRef = firebase_1.db.collection('businesses').doc(businessId);
    const partnerCharRef = firebase_1.db.collection('characters').doc(partnerUid);
    const partnerSentRef = firebase_1.db.collection('sentences').doc(partnerUid);
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const [partSnap, bizSnap, partnerSnap, partnerSentSnap] = await Promise.all([
            tx.get(partRef),
            tx.get(bizRef),
            tx.get(partnerCharRef),
            tx.get(partnerSentRef),
        ]);
        if (!partSnap.exists)
            throw new https_1.HttpsError('not-found', 'Data kemitraan tidak ditemukan.');
        const part = partSnap.data();
        if (action === 'terminate') {
            if (part.status !== 'active') {
                throw new https_1.HttpsError('failed-precondition', 'Hanya kemitraan aktif yang dapat diakhiri.');
            }
            tx.update(partRef, { status: 'terminated', updatedAtMs: nowMs });
            if (bizSnap.exists) {
                const curPartners = Array.isArray(bizSnap.data().partners)
                    ? bizSnap.data().partners
                    : [];
                const nextPartners = curPartners.filter((p) => p.partnershipId !== partnershipId && p.uid !== partnerUid);
                tx.update(bizRef, {
                    partners: nextPartners,
                    partnerUids: nextPartners.map((p) => p.uid),
                    updatedAtMs: nowMs,
                });
            }
            return { partnershipId, status: 'terminated' };
        }
        if (part.status !== 'pending') {
            throw new https_1.HttpsError('failed-precondition', `Undangan kemitraan sudah ${String(part.status)}.`);
        }
        if (action === 'cancel') {
            if (uid !== ownerUid) {
                throw new https_1.HttpsError('permission-denied', 'Hanya pemilik bisnis yang dapat membatalkan undangan.');
            }
            tx.update(partRef, { status: 'cancelled', updatedAtMs: nowMs });
            return { partnershipId, status: 'cancelled' };
        }
        if (action === 'reject') {
            if (uid !== partnerUid) {
                throw new https_1.HttpsError('permission-denied', 'Hanya calon mitra yang dapat menolak.');
            }
            tx.update(partRef, { status: 'rejected', updatedAtMs: nowMs });
            return { partnershipId, status: 'rejected' };
        }
        // action === 'accept'
        if (uid !== partnerUid) {
            throw new https_1.HttpsError('permission-denied', 'Hanya calon mitra yang dapat menerima undangan.');
        }
        if (nowMs > Number(part.expiresAtMs || 0)) {
            tx.update(partRef, { status: 'rejected', updatedAtMs: nowMs });
            throw new https_1.HttpsError('failed-precondition', 'Undangan kemitraan sudah kedaluwarsa.');
        }
        if (!bizSnap.exists || bizSnap.data().status !== 'active') {
            throw new https_1.HttpsError('failed-precondition', 'Bisnis sudah tidak aktif.');
        }
        if (!partnerSnap.exists) {
            throw new https_1.HttpsError('not-found', 'Karakter mitra tidak ditemukan.');
        }
        assertNotJailedData(partnerSnap.data(), partnerSentSnap, nowMs, 'Kamu');
        (0, p2pAntiAbuse_1.assertNotP2pRestricted)(partnerSnap.data(), nowMs, 'Akunmu');
        const curPartners = Array.isArray(bizSnap.data().partners)
            ? bizSnap.data().partners
            : [];
        if (curPartners.some((p) => p.uid === partnerUid)) {
            throw new https_1.HttpsError('already-exists', 'Kamu sudah menjadi mitra bisnis ini.');
        }
        if (curPartners.length >= p2pEconomy_1.P2P_CONFIG.partnership.maxPartnersPerBusiness) {
            throw new https_1.HttpsError('failed-precondition', 'Slot mitra pada bisnis ini sudah penuh.');
        }
        const curSum = curPartners.reduce((acc, p) => acc + Number(p.sharePercent || 0), 0);
        const shareCheck = (0, p2pEconomy_1.validatePartnershipSharePercent)(part.sharePercent, curSum);
        if (!shareCheck.ok) {
            throw new https_1.HttpsError('failed-precondition', shareCheck.error);
        }
        const nextPartners = [
            ...curPartners,
            {
                partnershipId,
                uid: partnerUid,
                name: String(partnerSnap.data().name || part.partnerName || 'Mitra'),
                ...(partnerSnap.data().username ? { username: String(partnerSnap.data().username) } : {}),
                roleTitle: String(part.roleTitle || 'Mitra'),
                sharePercent: shareCheck.sharePercent,
                joinedAtMs: nowMs,
            },
        ];
        tx.update(partRef, {
            status: 'active',
            acceptedAtMs: nowMs,
            updatedAtMs: nowMs,
        });
        tx.update(bizRef, {
            partners: nextPartners,
            partnerUids: nextPartners.map((p) => p.uid),
            updatedAtMs: nowMs,
        });
        (0, ledger_1.appendLedger)(tx, firebase_1.db, {
            from: ownerUid,
            to: partnerUid,
            amount: 0,
            reason: 'business_partnership_formed',
            refId: partnershipId,
            nowMs,
        });
        return { partnershipId, status: 'active', partners: nextPartners };
    });
    return { ok: true, ...result };
});
// ======================================================
// 4. KAS KECIL KELOMPOK / URUNAN (GROUP SAVINGS)
// ======================================================
exports.createGroupSaving = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const body = (request.data || {});
    let cleanTitle;
    try {
        cleanTitle = (0, profanity_1.sanitizeAndFilterMessage)(body.title, {
            maxLength: 60,
            blockLinks: true,
            rejectAnyLink: true,
        });
    }
    catch (err) {
        throw new https_1.HttpsError('invalid-argument', err.message || 'Nama kas kelompok tidak valid.');
    }
    if (cleanTitle.length < 3) {
        throw new https_1.HttpsError('invalid-argument', 'Nama kas kelompok minimal 3 karakter.');
    }
    const targetRes = (0, p2pEconomy_1.parsePositiveRupiah)(body.targetAmount, p2pEconomy_1.P2P_CONFIG.groupSaving.minTargetAmount, p2pEconomy_1.P2P_CONFIG.groupSaving.maxTargetAmount, 'Target kas kelompok');
    if (!targetRes.ok)
        throw new https_1.HttpsError('invalid-argument', targetRes.error);
    const rawMembers = Array.isArray(body.memberUids) ? body.memberUids : [];
    const candidateUids = Array.from(new Set([uid, ...rawMembers.map((x) => (typeof x === 'string' ? x.trim() : ''))].filter((x) => p2pEconomy_1.SAFE_P2P_ID_RE.test(x))));
    if (candidateUids.length > p2pEconomy_1.P2P_CONFIG.groupSaving.maxMembers) {
        throw new https_1.HttpsError('invalid-argument', `Maksimal ${p2pEconomy_1.P2P_CONFIG.groupSaving.maxMembers} anggota per kas kelompok.`);
    }
    const nowMs = Date.now();
    const savingId = `sav_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
    const charRef = firebase_1.db.collection('characters').doc(uid);
    const sentRef = firebase_1.db.collection('sentences').doc(uid);
    const activeQuery = firebase_1.db
        .collection('group_savings')
        .where('creatorUid', '==', uid)
        .where('status', '==', 'open')
        .limit(p2pEconomy_1.P2P_CONFIG.groupSaving.maxActivePerCreator + 1);
    const otherUids = candidateUids.filter((id) => id !== uid);
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const [charSnap, sentSnap, activeSnap, ...otherSnaps] = await Promise.all([
            tx.get(charRef),
            tx.get(sentRef),
            tx.get(activeQuery),
            ...otherUids.map((oid) => tx.get(firebase_1.db.collection('characters').doc(oid))),
        ]);
        if (!charSnap.exists)
            throw new https_1.HttpsError('not-found', 'Karakter belum dibuat.');
        const charData = charSnap.data();
        assertNotJailedData(charData, sentSnap, nowMs, 'Kamu');
        (0, p2pAntiAbuse_1.assertNotP2pRestricted)(charData, nowMs, 'Akunmu');
        if (activeSnap.size >= p2pEconomy_1.P2P_CONFIG.groupSaving.maxActivePerCreator) {
            throw new https_1.HttpsError('failed-precondition', `Maksimal ${p2pEconomy_1.P2P_CONFIG.groupSaving.maxActivePerCreator} kas kelompok aktif.`);
        }
        const validMembers = [uid];
        for (let i = 0; i < otherUids.length; i++) {
            if (otherSnaps[i]?.exists) {
                validMembers.push(otherUids[i]);
            }
        }
        const savingDoc = {
            id: savingId,
            creatorUid: uid,
            creatorName: String(charData.name || 'Warga'),
            ...(charData.username ? { creatorUsername: String(charData.username) } : {}),
            title: cleanTitle,
            targetAmount: targetRes.amount,
            currentAmount: 0,
            memberUids: validMembers,
            contributions: {},
            status: 'open',
            createdAtMs: nowMs,
            withdrawnAtMs: null,
            updatedAtMs: nowMs,
        };
        tx.set(firebase_1.db.collection('group_savings').doc(savingId), savingDoc);
        return { saving: savingDoc };
    });
    return { ok: true, ...result };
});
exports.contributeGroupSaving = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const body = (request.data || {});
    const savingId = typeof body.savingId === 'string' ? body.savingId.trim() : '';
    if (!p2pEconomy_1.SAFE_P2P_ID_RE.test(savingId)) {
        throw new https_1.HttpsError('invalid-argument', 'ID kas kelompok tidak valid.');
    }
    const amtRes = (0, p2pEconomy_1.parsePositiveRupiah)(body.amount, p2pEconomy_1.P2P_CONFIG.groupSaving.minContribution, p2pEconomy_1.P2P_CONFIG.groupSaving.maxTargetAmount, 'Nominal setoran');
    if (!amtRes.ok)
        throw new https_1.HttpsError('invalid-argument', amtRes.error);
    const nowMs = Date.now();
    const now = firestore_1.Timestamp.fromMillis(nowMs);
    const savingRef = firebase_1.db.collection('group_savings').doc(savingId);
    const charRef = firebase_1.db.collection('characters').doc(uid);
    const sentRef = firebase_1.db.collection('sentences').doc(uid);
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const [savingSnap, charSnap, sentSnap] = await Promise.all([
            tx.get(savingRef),
            tx.get(charRef),
            tx.get(sentRef),
        ]);
        if (!savingSnap.exists)
            throw new https_1.HttpsError('not-found', 'Kas kelompok tidak ditemukan.');
        if (!charSnap.exists)
            throw new https_1.HttpsError('not-found', 'Karakter belum dibuat.');
        const saving = savingSnap.data();
        if (saving.status !== 'open') {
            throw new https_1.HttpsError('failed-precondition', `Kas kelompok sudah berstatus ${String(saving.status)}.`);
        }
        const memberUids = Array.isArray(saving.memberUids) ? saving.memberUids : [];
        if (!memberUids.includes(uid)) {
            throw new https_1.HttpsError('permission-denied', 'Kamu bukan anggota kas kelompok ini.');
        }
        const charData = charSnap.data();
        assertNotJailedData(charData, sentSnap, nowMs, 'Kamu');
        (0, p2pAntiAbuse_1.assertNotP2pRestricted)(charData, nowMs, 'Akunmu');
        const curMoney = Number(charData.money || 0);
        if (curMoney < amtRes.amount) {
            throw new https_1.HttpsError('failed-precondition', 'Uang tunai dompet tidak cukup.');
        }
        const nextMoney = curMoney - amtRes.amount;
        const contributions = { ...(saving.contributions || {}) };
        const prev = contributions[uid];
        contributions[uid] = {
            uid,
            name: String(charData.name || 'Warga'),
            ...(charData.username ? { username: String(charData.username) } : {}),
            contributed: (prev ? Number(prev.contributed || 0) : 0) + amtRes.amount,
            lastAtMs: nowMs,
        };
        const nextTotal = Number(saving.currentAmount || 0) + amtRes.amount;
        tx.update(charRef, { money: nextMoney, updatedAt: now });
        tx.update(savingRef, {
            currentAmount: nextTotal,
            contributions,
            updatedAtMs: nowMs,
        });
        (0, phase2_1.appendTransaction)(tx, firebase_1.db, uid, {
            type: 'expense',
            category: 'group_saving_in',
            amount: amtRes.amount,
            balanceAfter: nextMoney,
            description: `Setor urunan kas "${String(saving.title)}"`,
            nowMs,
        });
        (0, ledger_1.appendLedger)(tx, firebase_1.db, {
            from: uid,
            to: 'pot:group_saving',
            amount: amtRes.amount,
            reason: 'group_saving_contribute',
            refId: savingId,
            nowMs,
        });
        return { savingId, currentAmount: nextTotal, money: nextMoney };
    });
    return { ok: true, ...result };
});
exports.withdrawGroupSaving = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const body = (request.data || {});
    const savingId = typeof body.savingId === 'string' ? body.savingId.trim() : '';
    const action = body.action === 'cancel' ? 'cancel' : 'withdraw';
    if (!p2pEconomy_1.SAFE_P2P_ID_RE.test(savingId)) {
        throw new https_1.HttpsError('invalid-argument', 'ID kas kelompok tidak valid.');
    }
    const nowMs = Date.now();
    const now = firestore_1.Timestamp.fromMillis(nowMs);
    const savingRef = firebase_1.db.collection('group_savings').doc(savingId);
    const preSnap = await savingRef.get();
    if (!preSnap.exists)
        throw new https_1.HttpsError('not-found', 'Kas kelompok tidak ditemukan.');
    const pre = preSnap.data();
    if (String(pre.creatorUid) !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Hanya pembuat kas yang dapat mencairkan atau membubarkan.');
    }
    const preContributions = (pre.contributions || {});
    const contributorUids = action === 'cancel'
        ? Object.keys(preContributions).filter((cUid) => Number(preContributions[cUid]?.contributed || 0) > 0)
        : [];
    const creatorCharRef = firebase_1.db.collection('characters').doc(uid);
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const [savingSnap, creatorSnap, ...contribSnaps] = await Promise.all([
            tx.get(savingRef),
            tx.get(creatorCharRef),
            ...contributorUids.map((cUid) => tx.get(firebase_1.db.collection('characters').doc(cUid))),
        ]);
        if (!savingSnap.exists)
            throw new https_1.HttpsError('not-found', 'Kas kelompok tidak ditemukan.');
        if (!creatorSnap.exists)
            throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
        const saving = savingSnap.data();
        if (saving.status !== 'open') {
            throw new https_1.HttpsError('failed-precondition', `Kas kelompok sudah ${String(saving.status)}.`);
        }
        if (action === 'cancel') {
            const contributions = (saving.contributions || {});
            for (let i = 0; i < contributorUids.length; i++) {
                const cUid = contributorUids[i];
                const cSnap = contribSnaps[i];
                const refundAmt = Math.max(0, Number(contributions[cUid]?.contributed || 0));
                if (refundAmt > 0 && cSnap?.exists) {
                    const nextM = Number(cSnap.data().money || 0) + refundAmt;
                    tx.update(cSnap.ref, { money: nextM, updatedAt: now });
                    (0, phase2_1.appendTransaction)(tx, firebase_1.db, cUid, {
                        type: 'income',
                        category: 'group_saving_refund',
                        amount: refundAmt,
                        balanceAfter: nextM,
                        description: `Refund kas kelompok "${String(saving.title)}" dibatalkan`,
                        nowMs,
                    });
                    (0, ledger_1.appendLedger)(tx, firebase_1.db, {
                        from: 'pot:group_saving',
                        to: cUid,
                        amount: refundAmt,
                        reason: 'group_saving_cancel_refund',
                        refId: savingId,
                        nowMs,
                    });
                }
            }
            tx.update(savingRef, {
                status: 'cancelled',
                currentAmount: 0,
                updatedAtMs: nowMs,
            });
            return { savingId, status: 'cancelled' };
        }
        const poolAmount = Math.max(0, Number(saving.currentAmount || 0));
        if (poolAmount <= 0) {
            throw new https_1.HttpsError('failed-precondition', 'Belum ada dana terkumpul untuk dicairkan.');
        }
        const nextCreatorMoney = Number(creatorSnap.data().money || 0) + poolAmount;
        tx.update(creatorCharRef, { money: nextCreatorMoney, updatedAt: now });
        tx.update(savingRef, {
            status: 'withdrawn',
            withdrawnAtMs: nowMs,
            updatedAtMs: nowMs,
        });
        (0, phase2_1.appendTransaction)(tx, firebase_1.db, uid, {
            type: 'income',
            category: 'group_saving_out',
            amount: poolAmount,
            balanceAfter: nextCreatorMoney,
            description: `Cairkan kas kelompok "${String(saving.title)}"`,
            nowMs,
        });
        (0, ledger_1.appendLedger)(tx, firebase_1.db, {
            from: 'pot:group_saving',
            to: uid,
            amount: poolAmount,
            reason: 'group_saving_withdraw',
            refId: savingId,
            nowMs,
        });
        return { savingId, status: 'withdrawn', withdrawnAmount: poolAmount, money: nextCreatorMoney };
    });
    return { ok: true, ...result };
});
// ======================================================
// 5. LAPORAN PENIPUAN P2P & PEMBATASAN OTOMATIS
// ======================================================
const VALID_REPORT_TYPES = new Set([
    'transfer',
    'invoice',
    'split',
    'gift',
    'trade',
    'loan',
    'gig',
    'partnership',
    'other',
]);
exports.reportP2pTransaction = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const body = (request.data || {});
    const targetType = typeof body.targetType === 'string' && VALID_REPORT_TYPES.has(body.targetType)
        ? body.targetType
        : 'other';
    const targetRefId = typeof body.targetRefId === 'string' && p2pEconomy_1.SAFE_P2P_ID_RE.test(body.targetRefId.trim())
        ? body.targetRefId.trim()
        : '';
    let cleanReason;
    try {
        cleanReason = (0, profanity_1.sanitizeAndFilterMessage)(body.reason ?? 'Dugaan penipuan transaksi P2P', {
            maxLength: 80,
            blockLinks: true,
            rejectAnyLink: true,
        });
    }
    catch {
        throw new https_1.HttpsError('invalid-argument', 'Alasan laporan tidak valid.');
    }
    if (cleanReason.length < 4) {
        throw new https_1.HttpsError('invalid-argument', 'Jelaskan alasan laporan minimal 4 karakter.');
    }
    const detailsRes = (0, p2pEconomy_1.sanitizeP2pNote)(body.details, 200);
    if (!detailsRes.ok)
        throw new https_1.HttpsError('invalid-argument', detailsRes.error);
    const targetUid = await resolveTargetUid(uid, body.targetUid, body.targetUsername);
    const nowMs = Date.now();
    const todayKey = (0, p2pEconomy_1.getWibDayKey)(nowMs);
    const reportId = `rep_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
    const collectionByType = {
        invoice: 'p2p_invoices',
        split: 'p2p_split_bills',
        gift: 'p2p_gifts',
        trade: 'p2p_trades',
        loan: 'p2p_loans',
        gig: 'gigs',
        partnership: 'business_partnerships',
    };
    const evidenceCol = collectionByType[targetType];
    const evidenceRef = evidenceCol && targetRefId ? firebase_1.db.collection(evidenceCol).doc(targetRefId) : null;
    const recentReportsQuery = firebase_1.db
        .collection('p2p_reports')
        .where('reportedUid', '==', targetUid)
        .where('createdAtMs', '>=', nowMs - p2pEconomy_1.P2P_CONFIG.antiAbuse.reportWindowMs)
        .limit(20);
    const reporterCharRef = firebase_1.db.collection('characters').doc(uid);
    const reportedCharRef = firebase_1.db.collection('characters').doc(targetUid);
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const [reporterSnap, reportedSnap, evidenceSnap, recentReportsSnap] = await Promise.all([
            tx.get(reporterCharRef),
            tx.get(reportedCharRef),
            evidenceRef ? tx.get(evidenceRef) : Promise.resolve(null),
            tx.get(recentReportsQuery),
        ]);
        if (!reporterSnap.exists || !reportedSnap.exists) {
            throw new https_1.HttpsError('not-found', 'Data pelapor atau terlapor tidak ditemukan.');
        }
        const reporter = reporterSnap.data();
        const reported = reportedSnap.data();
        const prevTracker = (reporter.p2pReportTracker || {});
        const dailyCount = prevTracker.dayKey === todayKey ? Number(prevTracker.count || 0) : 0;
        if (dailyCount >= p2pEconomy_1.P2P_CONFIG.antiAbuse.maxDailyReports) {
            throw new https_1.HttpsError('resource-exhausted', `Batas pengiriman laporan harian (${p2pEconomy_1.P2P_CONFIG.antiAbuse.maxDailyReports}x) tercapai.`);
        }
        const duplicateSameRef = targetRefId &&
            recentReportsSnap.docs.some((d) => d.data().reporterUid === uid && String(d.data().targetRefId || '') === targetRefId);
        if (duplicateSameRef) {
            throw new https_1.HttpsError('already-exists', 'Kamu sudah melaporkan referensi transaksi ini sebelumnya.');
        }
        const evidenceData = evidenceSnap?.exists ? evidenceSnap.data() || {} : {};
        const evidenceSnapshot = evidenceSnap?.exists
            ? {
                refId: targetRefId,
                collection: evidenceCol,
                status: evidenceData.status ?? null,
                amount: evidenceData.amount ??
                    evidenceData.principal ??
                    evidenceData.reward ??
                    evidenceData.totalAmount ??
                    null,
                createdAtMs: evidenceData.createdAtMs ?? null,
            }
            : { refId: targetRefId || 'manual', note: 'Tanpa dokumen referensi terstruktur' };
        const uniqueReporters = new Set([uid]);
        for (const d of recentReportsSnap.docs) {
            uniqueReporters.add(String(d.data().reporterUid));
        }
        const shouldRestrict = uniqueReporters.size >= p2pEconomy_1.P2P_CONFIG.antiAbuse.reportsThresholdForRestriction;
        const restrictedUntilMs = shouldRestrict
            ? nowMs + p2pEconomy_1.P2P_CONFIG.antiAbuse.restrictionDurationMs
            : null;
        const reportDoc = {
            id: reportId,
            reporterUid: uid,
            reporterName: String(reporter.name || 'Warga'),
            reportedUid: targetUid,
            reportedName: String(reported.name || 'Warga'),
            targetType,
            targetRefId,
            reason: cleanReason,
            details: detailsRes.note || '',
            evidenceSnapshot,
            status: shouldRestrict ? 'auto_restricted' : 'submitted',
            createdAtMs: nowMs,
        };
        tx.set(firebase_1.db.collection('p2p_reports').doc(reportId), reportDoc);
        tx.update(reporterCharRef, {
            p2pReportTracker: { dayKey: todayKey, count: dailyCount + 1 },
            updatedAt: firestore_1.Timestamp.fromMillis(nowMs),
        });
        if (shouldRestrict && restrictedUntilMs) {
            const flagId = `flg_rep_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
            tx.set(firebase_1.db.collection('p2p_abuse_flags').doc(flagId), {
                id: flagId,
                uids: [targetUid],
                targetUid,
                flagType: 'community_reports',
                severity: 'throttled',
                details: `${uniqueReporters.size} warga melaporkan aktivitas P2P: ${cleanReason}`,
                restrictedUntilMs,
                createdAtMs: nowMs,
            });
            tx.update(reportedCharRef, {
                p2pRestrictedUntilMs: Math.max(Number(reported.p2pRestrictedUntilMs || 0), restrictedUntilMs),
                p2pRestrictionReason: `Pembatasan otomatis akibat ${uniqueReporters.size} laporan penipuan`,
                p2pAbuseFlagCount: Math.max(0, Number(reported.p2pAbuseFlagCount || 0)) + 1,
            });
        }
        return { report: reportDoc, autoRestricted: shouldRestrict };
    });
    return { ok: true, ...result };
});
//# sourceMappingURL=p2pAdvanced.js.map