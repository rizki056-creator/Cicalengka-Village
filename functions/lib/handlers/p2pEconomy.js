"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cancelP2pTrade = exports.confirmP2pTrade = exports.updateP2pTradeOffer = exports.proposeP2pTrade = exports.sendPlayerGift = exports.respondSplitBill = exports.createSplitBill = exports.respondP2pInvoice = exports.createP2pInvoice = exports.transferMoney = void 0;
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const firebase_1 = require("../helpers/firebase");
const authGuard_1 = require("../helpers/authGuard");
const ledger_1 = require("../helpers/ledger");
const phase2_1 = require("../helpers/phase2");
const p2pAntiAbuse_1 = require("../helpers/p2pAntiAbuse");
const p2pEconomy_1 = require("../helpers/p2pEconomy");
const profanity_1 = require("../helpers/profanity");
const social_1 = require("../helpers/social");
function getDailyTracker(charData, nowMs) {
    const todayKey = (0, p2pEconomy_1.getWibDayKey)(nowMs);
    const raw = (charData.p2pDailyTracker || {});
    if (raw.dayKey !== todayKey) {
        return { dayKey: todayKey, transferTotal: 0, giftCount: 0 };
    }
    return {
        dayKey: todayKey,
        transferTotal: Math.max(0, Number(raw.transferTotal || 0)),
        giftCount: Math.max(0, Number(raw.giftCount || 0)),
    };
}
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
async function readInventorySlotsForItems(tx, ownerUid, items) {
    const map = new Map();
    if (items.length === 0)
        return map;
    const ownerRef = firebase_1.db.collection('characters').doc(ownerUid);
    const refs = items.map((it) => ({
        itemId: it.itemId,
        primaryRef: ownerRef.collection('inventory').doc(it.itemId),
        legacyRef: firebase_1.db.collection('items').doc(`${ownerUid}_${it.itemId}`),
    }));
    const snaps = await Promise.all(refs.flatMap((r) => [tx.get(r.primaryRef), tx.get(r.legacyRef)]));
    for (let i = 0; i < refs.length; i++) {
        const primarySnap = snaps[i * 2];
        const legacySnap = snaps[i * 2 + 1];
        const primaryData = primarySnap.exists ? primarySnap.data() : null;
        const legacyData = legacySnap.exists ? legacySnap.data() : null;
        const primaryQty = primaryData ? Math.max(0, Number(primaryData.quantity ?? primaryData.qty ?? 0)) : 0;
        const legacyQty = legacyData ? Math.max(0, Number(legacyData.quantity ?? 0)) : 0;
        map.set(refs[i].itemId, {
            itemId: refs[i].itemId,
            name: String(primaryData?.name || legacyData?.name || refs[i].itemId),
            category: String(primaryData?.category || (legacyData ? 'food' : 'misc')),
            primaryRef: refs[i].primaryRef,
            primarySnap,
            legacyRef: refs[i].legacyRef,
            legacySnap,
            availableQty: primaryQty + legacyQty,
        });
    }
    return map;
}
async function readRecipientInventoryDocs(tx, recipientUid, itemIds) {
    const uniqueIds = Array.from(new Set(itemIds));
    const map = new Map();
    if (uniqueIds.length === 0)
        return map;
    const invCol = firebase_1.db.collection('characters').doc(recipientUid).collection('inventory');
    const refs = uniqueIds.map((id) => ({ id, ref: invCol.doc(id) }));
    const snaps = await Promise.all(refs.map((r) => tx.get(r.ref)));
    for (let i = 0; i < refs.length; i++) {
        map.set(refs[i].id, { ref: refs[i].ref, snap: snaps[i] });
    }
    return map;
}
function debitInventorySlot(tx, slot, qtyNeeded, nowMs) {
    let remainingToTake = qtyNeeded;
    const pData = slot.primarySnap.exists ? slot.primarySnap.data() : null;
    const pQty = pData ? Math.max(0, Number(pData.quantity ?? pData.qty ?? 0)) : 0;
    if (pQty > 0) {
        const takePrimary = Math.min(pQty, remainingToTake);
        const nextPrimary = pQty - takePrimary;
        remainingToTake -= takePrimary;
        if (nextPrimary <= 0) {
            tx.delete(slot.primaryRef);
        }
        else {
            tx.update(slot.primaryRef, { quantity: nextPrimary, updatedAtMs: nowMs });
        }
    }
    if (remainingToTake > 0 && slot.legacySnap.exists) {
        const lQty = Math.max(0, Number(slot.legacySnap.data().quantity || 0));
        const takeLegacy = Math.min(lQty, remainingToTake);
        const nextLegacy = lQty - takeLegacy;
        remainingToTake -= takeLegacy;
        if (nextLegacy <= 0) {
            tx.delete(slot.legacyRef);
        }
        else {
            tx.update(slot.legacyRef, { quantity: nextLegacy, updatedAt: firestore_1.Timestamp.fromMillis(nowMs) });
        }
    }
    if (remainingToTake > 0) {
        throw new https_1.HttpsError('failed-precondition', `Stok ${slot.name} tidak mencukupi.`);
    }
}
function creditRecipientInventory(tx, recipientUid, targetMap, item, nowMs) {
    const entry = targetMap.get(item.itemId);
    if (!entry)
        return;
    const existingData = entry.snap.exists ? entry.snap.data() : null;
    const oldQty = existingData ? Math.max(0, Number(existingData.quantity ?? existingData.qty ?? 0)) : 0;
    tx.set(entry.ref, {
        uid: recipientUid,
        itemId: item.itemId,
        category: String(existingData?.category || item.category || 'misc'),
        name: String(existingData?.name || item.name || item.itemId),
        quantity: oldQty + item.qty,
        updatedAtMs: nowMs,
    }, { merge: true });
}
// 1. Transfer Uang P2P Langsung (Tunai atau Bank)
exports.transferMoney = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    const { uid } = (0, authGuard_1.requireGoogleAuth)(request);
    const body = (request.data || {});
    const source = body.source === 'bank' ? 'bank' : 'wallet';
    const quote = (0, p2pEconomy_1.computeP2pTransferQuote)(body.amount, source);
    if (!quote.ok) {
        throw new https_1.HttpsError('invalid-argument', quote.error);
    }
    const noteRes = (0, p2pEconomy_1.sanitizeP2pNote)(body.note);
    if (!noteRes.ok) {
        throw new https_1.HttpsError('invalid-argument', noteRes.error);
    }
    const clientTxIdRaw = typeof body.clientTxId === 'string' ? body.clientTxId.trim() : '';
    const clientTxId = p2pEconomy_1.SAFE_P2P_ID_RE.test(clientTxIdRaw) ? clientTxIdRaw : '';
    const targetUid = await resolveTargetUid(uid, body.targetUid, body.targetUsername);
    const nowMs = Date.now();
    const now = firestore_1.Timestamp.fromMillis(nowMs);
    const senderCharRef = firebase_1.db.collection('characters').doc(uid);
    const targetCharRef = firebase_1.db.collection('characters').doc(targetUid);
    const senderSentRef = firebase_1.db.collection('sentences').doc(uid);
    const targetSentRef = firebase_1.db.collection('sentences').doc(targetUid);
    const myBlockRef = firebase_1.db.collection('blocks').doc(uid).collection('blocked').doc(targetUid);
    const theirBlockRef = firebase_1.db.collection('blocks').doc(targetUid).collection('blocked').doc(uid);
    const senderAccRef = firebase_1.db.collection('accounts').doc(uid);
    const targetAccRef = firebase_1.db.collection('accounts').doc(targetUid);
    const treasuryRef = firebase_1.db.collection('state').doc('treasury');
    const dedupRef = clientTxId ? senderCharRef.collection('p2p_dedup').doc(clientTxId) : null;
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const [senderCharSnap, targetCharSnap, senderSentSnap, targetSentSnap, myBlockSnap, theirBlockSnap, senderAccSnap, targetAccSnap, treasurySnap, dedupSnap, pairCtx,] = await Promise.all([
            tx.get(senderCharRef),
            tx.get(targetCharRef),
            tx.get(senderSentRef),
            tx.get(targetSentRef),
            tx.get(myBlockRef),
            tx.get(theirBlockRef),
            tx.get(senderAccRef),
            tx.get(targetAccRef),
            tx.get(treasuryRef),
            dedupRef ? tx.get(dedupRef) : Promise.resolve(null),
            (0, p2pAntiAbuse_1.readPairStatInTx)(tx, firebase_1.db, uid, targetUid),
        ]);
        if (dedupSnap?.exists) {
            return {
                deduped: true,
                amount: quote.amount,
                fee: quote.fee,
                source,
                targetUid,
                targetName: String(targetCharSnap.data()?.name || 'Warga'),
                money: Number(senderCharSnap.data()?.money || 0),
                bankBalance: Number(senderAccSnap.data()?.balance || 0),
            };
        }
        if (!senderCharSnap.exists)
            throw new https_1.HttpsError('not-found', 'Karakter belum dibuat.');
        if (!targetCharSnap.exists)
            throw new https_1.HttpsError('not-found', 'Warga penerima tidak ditemukan.');
        if (myBlockSnap.exists || theirBlockSnap.exists) {
            throw new https_1.HttpsError('failed-precondition', 'Transfer diblokir karena status blokir antar pemain.');
        }
        const senderChar = senderCharSnap.data();
        const targetChar = targetCharSnap.data();
        assertNotJailedData(senderChar, senderSentSnap, nowMs, 'Kamu');
        assertNotJailedData(targetChar, targetSentSnap, nowMs, 'Penerima');
        (0, p2pAntiAbuse_1.assertNotP2pRestricted)(senderChar, nowMs, 'Akunmu');
        (0, p2pAntiAbuse_1.assertNotP2pRestricted)(targetChar, nowMs, 'Akun penerima');
        assertP2pCooldown(senderChar, nowMs);
        const limits = (0, p2pEconomy_1.getEffectiveP2pLimits)(senderChar, nowMs);
        if (quote.amount > limits.maxTransferAmount) {
            throw new https_1.HttpsError('failed-precondition', limits.isNewAccount
                ? `Akun baru dibatasi maksimal Rp ${limits.maxTransferAmount.toLocaleString('id-ID')} per transfer (selesaikan ${p2pEconomy_1.P2P_CONFIG.newAccountLimits.minCompletedShifts} shift & umur akun 24 jam).`
                : `Nominal transfer melebihi batas.`);
        }
        const daily = getDailyTracker(senderChar, nowMs);
        if (daily.transferTotal + quote.amount > limits.maxDailyTransferTotal) {
            throw new https_1.HttpsError('failed-precondition', `Batas transfer harian Rp ${limits.maxDailyTransferTotal.toLocaleString('id-ID')} tercapai.`);
        }
        const senderName = String(senderChar.name || 'Warga');
        const targetName = String(targetChar.name || 'Warga');
        let nextSenderMoney = Number(senderChar.money || 0);
        let nextSenderBank = senderAccSnap.exists ? Number(senderAccSnap.data().balance || 0) : 0;
        if (source === 'bank') {
            if (!senderAccSnap.exists) {
                throw new https_1.HttpsError('failed-precondition', 'Kamu belum memiliki rekening Bank Priangan.');
            }
            if (!targetAccSnap.exists) {
                throw new https_1.HttpsError('failed-precondition', `${targetName} belum memiliki rekening bank.`);
            }
            if (nextSenderBank < quote.totalDebit) {
                throw new https_1.HttpsError('failed-precondition', `Saldo rekening kurang. Butuh Rp ${quote.totalDebit.toLocaleString('id-ID')}.`);
            }
            nextSenderBank -= quote.totalDebit;
            const nextTargetBank = Number(targetAccSnap.data().balance || 0) + quote.amount;
            tx.update(senderAccRef, { balance: nextSenderBank, updatedAtMs: nowMs });
            tx.update(targetAccRef, { balance: nextTargetBank, updatedAtMs: nowMs });
        }
        else {
            if (nextSenderMoney < quote.totalDebit) {
                throw new https_1.HttpsError('failed-precondition', `Uang tunai kurang. Butuh Rp ${quote.totalDebit.toLocaleString('id-ID')}.`);
            }
            nextSenderMoney -= quote.totalDebit;
            const nextTargetMoney = Number(targetChar.money || 0) + quote.amount;
            tx.update(targetCharRef, { money: nextTargetMoney, updatedAt: now });
            (0, phase2_1.appendTransaction)(tx, firebase_1.db, uid, {
                type: 'expense',
                category: 'p2p_transfer_out',
                amount: quote.totalDebit,
                balanceAfter: nextSenderMoney,
                description: `Kirim ke ${targetName}${noteRes.note ? ` (${noteRes.note})` : ''}`,
                nowMs,
            });
            (0, phase2_1.appendTransaction)(tx, firebase_1.db, targetUid, {
                type: 'income',
                category: 'p2p_transfer_in',
                amount: quote.amount,
                balanceAfter: nextTargetMoney,
                description: `Terima dari ${senderName}${noteRes.note ? ` (${noteRes.note})` : ''}`,
                nowMs,
            });
        }
        tx.update(senderCharRef, {
            ...(source === 'wallet' ? { money: nextSenderMoney } : {}),
            p2pLastActionAtMs: nowMs,
            p2pDailyTracker: {
                ...daily,
                transferTotal: daily.transferTotal + quote.amount,
            },
            updatedAt: now,
        });
        if (dedupRef) {
            tx.set(dedupRef, { atMs: nowMs, kind: 'transfer' });
        }
        await (0, p2pAntiAbuse_1.applyPairActivityCheckInTx)(tx, firebase_1.db, pairCtx, {
            fromUid: uid,
            toUid: targetUid,
            amount: quote.amount,
            kind: source === 'bank' ? 'transfer_bank' : 'transfer_wallet',
            nowMs,
            actorCharRef: senderCharRef,
            actorCharData: senderChar,
        });
        const refId = `p2ptrf_${nowMs}`;
        if (quote.fee > 0) {
            (0, ledger_1.applyTreasuryCredit)(tx, firebase_1.db, treasurySnap, quote.fee, 'bank', nowMs);
        }
        (0, ledger_1.appendLedger)(tx, firebase_1.db, {
            from: uid,
            to: targetUid,
            amount: quote.amount,
            taxAmount: quote.fee,
            reason: source === 'bank' ? 'p2p_transfer_bank' : 'p2p_transfer_wallet',
            refId,
            nowMs,
        });
        return {
            deduped: false,
            amount: quote.amount,
            fee: quote.fee,
            source,
            targetUid,
            targetName,
            money: nextSenderMoney,
            bankBalance: nextSenderBank,
        };
    });
    return { ok: true, ...result };
});
// 2. Buat Tagihan (Invoice) ke Pemain Lain
exports.createP2pInvoice = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    const { uid } = (0, authGuard_1.requireGoogleAuth)(request);
    const body = (request.data || {});
    const quote = (0, p2pEconomy_1.computeP2pInvoiceQuote)(body.amount);
    if (!quote.ok)
        throw new https_1.HttpsError('invalid-argument', quote.error);
    const noteRes = (0, p2pEconomy_1.sanitizeP2pNote)(body.note);
    if (!noteRes.ok)
        throw new https_1.HttpsError('invalid-argument', noteRes.error);
    const targetUid = await resolveTargetUid(uid, body.targetUid, body.targetUsername);
    const nowMs = Date.now();
    const invoiceId = `inv_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
    const myCharRef = firebase_1.db.collection('characters').doc(uid);
    const targetCharRef = firebase_1.db.collection('characters').doc(targetUid);
    const mySentRef = firebase_1.db.collection('sentences').doc(uid);
    const myBlockRef = firebase_1.db.collection('blocks').doc(uid).collection('blocked').doc(targetUid);
    const theirBlockRef = firebase_1.db.collection('blocks').doc(targetUid).collection('blocked').doc(uid);
    const pendingSentQuery = firebase_1.db
        .collection('p2p_invoices')
        .where('fromUid', '==', uid)
        .where('status', '==', 'pending')
        .limit(p2pEconomy_1.P2P_CONFIG.maxActiveInvoicesSent + 1);
    const invoiceRef = firebase_1.db.collection('p2p_invoices').doc(invoiceId);
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const [myCharSnap, targetCharSnap, mySentSnap, myBlockSnap, theirBlockSnap, pendingSnap] = await Promise.all([
            tx.get(myCharRef),
            tx.get(targetCharRef),
            tx.get(mySentRef),
            tx.get(myBlockRef),
            tx.get(theirBlockRef),
            tx.get(pendingSentQuery),
        ]);
        if (!myCharSnap.exists)
            throw new https_1.HttpsError('not-found', 'Karakter belum dibuat.');
        if (!targetCharSnap.exists)
            throw new https_1.HttpsError('not-found', 'Warga tujuan tidak ditemukan.');
        if (myBlockSnap.exists || theirBlockSnap.exists) {
            throw new https_1.HttpsError('failed-precondition', 'Tidak dapat menagih pemain yang diblokir.');
        }
        const myChar = myCharSnap.data();
        const targetChar = targetCharSnap.data();
        assertNotJailedData(myChar, mySentSnap, nowMs, 'Kamu');
        assertP2pCooldown(myChar, nowMs);
        const activePendingCount = pendingSnap.docs.filter((d) => Number(d.data().expiresAtMs || 0) > nowMs).length;
        if (activePendingCount >= p2pEconomy_1.P2P_CONFIG.maxActiveInvoicesSent) {
            throw new https_1.HttpsError('failed-precondition', `Maksimal ${p2pEconomy_1.P2P_CONFIG.maxActiveInvoicesSent} tagihan aktif menunggu dibayar.`);
        }
        const docPayload = {
            id: invoiceId,
            fromUid: uid,
            fromName: String(myChar.name || 'Warga'),
            ...(myChar.username ? { fromUsername: String(myChar.username) } : {}),
            toUid: targetUid,
            toName: String(targetChar.name || 'Warga'),
            ...(targetChar.username ? { toUsername: String(targetChar.username) } : {}),
            amount: quote.amount,
            feeAmount: quote.fee,
            note: noteRes.note || 'Tagihan warga',
            status: 'pending',
            paidSource: null,
            createdAtMs: nowMs,
            expiresAtMs: nowMs + p2pEconomy_1.P2P_CONFIG.invoice.expireMs,
            updatedAtMs: nowMs,
            paidAtMs: null,
        };
        tx.set(invoiceRef, docPayload);
        tx.update(myCharRef, { p2pLastActionAtMs: nowMs, updatedAt: firestore_1.Timestamp.fromMillis(nowMs) });
        return { invoice: docPayload };
    });
    return { ok: true, ...result };
});
// 3. Respon Tagihan P2P (Bayar / Tolak / Batalkan)
exports.respondP2pInvoice = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    const { uid } = (0, authGuard_1.requireGoogleAuth)(request);
    const body = (request.data || {});
    const invoiceId = typeof body.invoiceId === 'string' ? body.invoiceId.trim() : '';
    const action = body.action === 'pay' || body.action === 'reject' || body.action === 'cancel' ? body.action : null;
    const source = body.source === 'bank' ? 'bank' : 'wallet';
    if (!p2pEconomy_1.SAFE_P2P_ID_RE.test(invoiceId) || !action) {
        throw new https_1.HttpsError('invalid-argument', 'Permintaan respon tagihan tidak valid.');
    }
    const nowMs = Date.now();
    const now = firestore_1.Timestamp.fromMillis(nowMs);
    const invRef = firebase_1.db.collection('p2p_invoices').doc(invoiceId);
    const invPre = await invRef.get();
    if (!invPre.exists)
        throw new https_1.HttpsError('not-found', 'Tagihan tidak ditemukan.');
    const invPreData = invPre.data();
    const fromUid = String(invPreData.fromUid);
    const toUid = String(invPreData.toUid);
    if (uid !== fromUid && uid !== toUid) {
        throw new https_1.HttpsError('permission-denied', 'Bukan tagihan milikmu.');
    }
    const payerCharRef = firebase_1.db.collection('characters').doc(toUid);
    const recipientCharRef = firebase_1.db.collection('characters').doc(fromUid);
    const payerSentRef = firebase_1.db.collection('sentences').doc(toUid);
    const payerAccRef = firebase_1.db.collection('accounts').doc(toUid);
    const recipientAccRef = firebase_1.db.collection('accounts').doc(fromUid);
    const treasuryRef = firebase_1.db.collection('state').doc('treasury');
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const [invSnap, payerCharSnap, recipientCharSnap, payerSentSnap, payerAccSnap, recipientAccSnap, treasurySnap, pairCtx] = await Promise.all([
            tx.get(invRef),
            tx.get(payerCharRef),
            tx.get(recipientCharRef),
            tx.get(payerSentRef),
            tx.get(payerAccRef),
            tx.get(recipientAccRef),
            tx.get(treasuryRef),
            (0, p2pAntiAbuse_1.readPairStatInTx)(tx, firebase_1.db, toUid, fromUid),
        ]);
        if (!invSnap.exists)
            throw new https_1.HttpsError('not-found', 'Tagihan tidak ditemukan.');
        const inv = invSnap.data();
        if (inv.status !== 'pending') {
            throw new https_1.HttpsError('failed-precondition', `Tagihan sudah berstatus ${String(inv.status)}.`);
        }
        if (nowMs > Number(inv.expiresAtMs || 0)) {
            tx.update(invRef, { status: 'expired', updatedAtMs: nowMs });
            throw new https_1.HttpsError('failed-precondition', 'Tagihan sudah kedaluwarsa.');
        }
        if (action === 'cancel') {
            if (uid !== fromUid)
                throw new https_1.HttpsError('permission-denied', 'Hanya penagih yang dapat membatalkan.');
            tx.update(invRef, { status: 'cancelled', updatedAtMs: nowMs });
            return { invoiceId, status: 'cancelled' };
        }
        if (action === 'reject') {
            if (uid !== toUid)
                throw new https_1.HttpsError('permission-denied', 'Hanya tertagih yang dapat menolak.');
            tx.update(invRef, { status: 'rejected', updatedAtMs: nowMs });
            return { invoiceId, status: 'rejected' };
        }
        // action === 'pay'
        if (uid !== toUid)
            throw new https_1.HttpsError('permission-denied', 'Hanya tertagih yang dapat membayar.');
        if (!payerCharSnap.exists || !recipientCharSnap.exists) {
            throw new https_1.HttpsError('not-found', 'Data karakter tidak ditemukan.');
        }
        const payerChar = payerCharSnap.data();
        const recipientChar = recipientCharSnap.data();
        assertNotJailedData(payerChar, payerSentSnap, nowMs, 'Kamu');
        (0, p2pAntiAbuse_1.assertNotP2pRestricted)(payerChar, nowMs, 'Akunmu');
        const amount = Number(inv.amount || 0);
        const feeAmount = Math.max(0, Number(inv.feeAmount || 0));
        const netRecipient = Math.max(0, amount - feeAmount);
        await (0, p2pAntiAbuse_1.applyPairActivityCheckInTx)(tx, firebase_1.db, pairCtx, {
            fromUid: toUid,
            toUid: fromUid,
            amount,
            kind: 'invoice_pay',
            nowMs,
            actorCharRef: payerCharRef,
            actorCharData: payerChar,
        });
        let nextPayerMoney = Number(payerChar.money || 0);
        let nextPayerBank = payerAccSnap.exists ? Number(payerAccSnap.data().balance || 0) : 0;
        if (source === 'bank') {
            if (!payerAccSnap.exists) {
                throw new https_1.HttpsError('failed-precondition', 'Kamu belum membuka rekening Bank Priangan.');
            }
            if (!recipientAccSnap.exists) {
                throw new https_1.HttpsError('failed-precondition', `${String(inv.fromName)} belum memiliki rekening bank.`);
            }
            if (nextPayerBank < amount) {
                throw new https_1.HttpsError('failed-precondition', 'Saldo rekening bank tidak cukup.');
            }
            nextPayerBank -= amount;
            const nextRecBank = Number(recipientAccSnap.data().balance || 0) + netRecipient;
            tx.update(payerAccRef, { balance: nextPayerBank, updatedAtMs: nowMs });
            tx.update(recipientAccRef, { balance: nextRecBank, updatedAtMs: nowMs });
        }
        else {
            if (nextPayerMoney < amount) {
                throw new https_1.HttpsError('failed-precondition', 'Uang tunai dompet tidak cukup.');
            }
            nextPayerMoney -= amount;
            const nextRecMoney = Number(recipientChar.money || 0) + netRecipient;
            tx.update(payerCharRef, { money: nextPayerMoney, updatedAt: now });
            tx.update(recipientCharRef, { money: nextRecMoney, updatedAt: now });
            (0, phase2_1.appendTransaction)(tx, firebase_1.db, toUid, {
                type: 'expense',
                category: 'p2p_invoice_pay',
                amount,
                balanceAfter: nextPayerMoney,
                description: `Bayar tagihan ke ${String(inv.fromName)}: ${String(inv.note || '')}`,
                nowMs,
            });
            (0, phase2_1.appendTransaction)(tx, firebase_1.db, fromUid, {
                type: 'income',
                category: 'p2p_invoice_receive',
                amount: netRecipient,
                balanceAfter: nextRecMoney,
                description: `Tagihan dibayar ${String(inv.toName)}: ${String(inv.note || '')}`,
                nowMs,
            });
        }
        tx.update(invRef, {
            status: 'paid',
            paidSource: source,
            paidAtMs: nowMs,
            updatedAtMs: nowMs,
        });
        if (feeAmount > 0) {
            (0, ledger_1.applyTreasuryCredit)(tx, firebase_1.db, treasurySnap, feeAmount, 'bank', nowMs);
        }
        (0, ledger_1.appendLedger)(tx, firebase_1.db, {
            from: toUid,
            to: fromUid,
            amount: netRecipient,
            taxAmount: feeAmount,
            reason: source === 'bank' ? 'p2p_invoice_bank' : 'p2p_invoice_wallet',
            refId: invoiceId,
            nowMs,
        });
        return {
            invoiceId,
            status: 'paid',
            amount,
            source,
            money: nextPayerMoney,
            bankBalance: nextPayerBank,
        };
    });
    return { ok: true, ...result };
});
// 4. Buat Patungan (Split Bill)
exports.createSplitBill = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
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
        throw new https_1.HttpsError('invalid-argument', err.message || 'Judul patungan tidak valid.');
    }
    if (cleanTitle.length < 3) {
        throw new https_1.HttpsError('invalid-argument', 'Judul patungan minimal 3 karakter.');
    }
    const totalAmount = Number(body.totalAmount);
    const rawMembers = Array.isArray(body.memberUids) ? body.memberUids : [];
    const candidateUids = Array.from(new Set([uid, ...rawMembers.map((x) => (typeof x === 'string' ? x.trim() : ''))].filter((x) => p2pEconomy_1.SAFE_P2P_ID_RE.test(x))));
    if (candidateUids.length < p2pEconomy_1.P2P_CONFIG.splitBill.minParticipants ||
        candidateUids.length > p2pEconomy_1.P2P_CONFIG.splitBill.maxParticipants) {
        throw new https_1.HttpsError('invalid-argument', `Peserta patungan harus ${p2pEconomy_1.P2P_CONFIG.splitBill.minParticipants}–${p2pEconomy_1.P2P_CONFIG.splitBill.maxParticipants} warga.`);
    }
    const nowMs = Date.now();
    const splitId = `spl_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
    const splitRef = firebase_1.db.collection('p2p_split_bills').doc(splitId);
    const myCharRef = firebase_1.db.collection('characters').doc(uid);
    const mySentRef = firebase_1.db.collection('sentences').doc(uid);
    const activeSplitsQuery = firebase_1.db
        .collection('p2p_split_bills')
        .where('creatorUid', '==', uid)
        .where('status', '==', 'open')
        .limit(p2pEconomy_1.P2P_CONFIG.maxActiveSplitBills + 1);
    const otherUids = candidateUids.filter((id) => id !== uid);
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const [myCharSnap, mySentSnap, activeSplitsSnap, ...otherSnaps] = await Promise.all([
            tx.get(myCharRef),
            tx.get(mySentRef),
            tx.get(activeSplitsQuery),
            ...otherUids.flatMap((oid) => [
                tx.get(firebase_1.db.collection('characters').doc(oid)),
                tx.get(firebase_1.db.collection('blocks').doc(uid).collection('blocked').doc(oid)),
                tx.get(firebase_1.db.collection('blocks').doc(oid).collection('blocked').doc(uid)),
            ]),
        ]);
        if (!myCharSnap.exists)
            throw new https_1.HttpsError('not-found', 'Karakter belum dibuat.');
        const myChar = myCharSnap.data();
        assertNotJailedData(myChar, mySentSnap, nowMs, 'Kamu');
        assertP2pCooldown(myChar, nowMs);
        const activeCount = activeSplitsSnap.docs.filter((d) => Number(d.data().expiresAtMs || 0) > nowMs).length;
        if (activeCount >= p2pEconomy_1.P2P_CONFIG.maxActiveSplitBills) {
            throw new https_1.HttpsError('failed-precondition', `Maksimal ${p2pEconomy_1.P2P_CONFIG.maxActiveSplitBills} patungan aktif.`);
        }
        const memberInputs = [
            {
                uid,
                name: String(myChar.name || 'Warga'),
                ...(myChar.username ? { username: String(myChar.username) } : {}),
            },
        ];
        for (let i = 0; i < otherUids.length; i++) {
            const oid = otherUids[i];
            const oCharSnap = otherSnaps[i * 3];
            const myBlkSnap = otherSnaps[i * 3 + 1];
            const theirBlkSnap = otherSnaps[i * 3 + 2];
            if (!oCharSnap.exists) {
                throw new https_1.HttpsError('not-found', 'Salah satu peserta patungan tidak ditemukan.');
            }
            if (myBlkSnap.exists || theirBlkSnap.exists) {
                throw new https_1.HttpsError('failed-precondition', 'Ada peserta yang memiliki status blokir.');
            }
            const oData = oCharSnap.data();
            memberInputs.push({
                uid: oid,
                name: String(oData.name || 'Warga'),
                ...(oData.username ? { username: String(oData.username) } : {}),
            });
        }
        const shareRes = (0, p2pEconomy_1.computeSplitBillShares)(totalAmount, memberInputs, uid);
        if (!shareRes.ok) {
            throw new https_1.HttpsError('invalid-argument', shareRes.error);
        }
        const sharesMap = {};
        let creatorShareAmount = 0;
        for (const s of shareRes.shares) {
            if (s.isCreator)
                creatorShareAmount = s.amount;
            sharesMap[s.uid] = {
                uid: s.uid,
                name: s.name,
                ...(s.username ? { username: s.username } : {}),
                amount: s.amount,
                status: s.isCreator ? 'paid' : 'pending',
                paidAtMs: s.isCreator ? nowMs : null,
                source: null,
            };
        }
        const docPayload = {
            id: splitId,
            creatorUid: uid,
            creatorName: String(myChar.name || 'Warga'),
            ...(myChar.username ? { creatorUsername: String(myChar.username) } : {}),
            title: cleanTitle,
            totalAmount: shareRes.totalAmount,
            memberUids: candidateUids,
            shares: sharesMap,
            paidCount: 1,
            totalCollected: creatorShareAmount,
            status: 'open',
            createdAtMs: nowMs,
            expiresAtMs: nowMs + p2pEconomy_1.P2P_CONFIG.splitBill.expireMs,
            updatedAtMs: nowMs,
        };
        tx.set(splitRef, docPayload);
        tx.update(myCharRef, { p2pLastActionAtMs: nowMs, updatedAt: firestore_1.Timestamp.fromMillis(nowMs) });
        return { splitBill: docPayload };
    });
    return { ok: true, ...result };
});
// 5. Respon Patungan (Bayar Porsi / Tolak / Batalkan)
exports.respondSplitBill = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const body = (request.data || {});
    const splitId = typeof body.splitId === 'string' ? body.splitId.trim() : '';
    const action = body.action === 'pay' || body.action === 'reject' || body.action === 'cancel' ? body.action : null;
    const source = body.source === 'bank' ? 'bank' : 'wallet';
    if (!p2pEconomy_1.SAFE_P2P_ID_RE.test(splitId) || !action) {
        throw new https_1.HttpsError('invalid-argument', 'Permintaan respon patungan tidak valid.');
    }
    const nowMs = Date.now();
    const now = firestore_1.Timestamp.fromMillis(nowMs);
    const splitRef = firebase_1.db.collection('p2p_split_bills').doc(splitId);
    const preSnap = await splitRef.get();
    if (!preSnap.exists)
        throw new https_1.HttpsError('not-found', 'Patungan tidak ditemukan.');
    const preData = preSnap.data();
    const creatorUid = String(preData.creatorUid);
    const members = Array.isArray(preData.memberUids) ? preData.memberUids : [];
    if (!members.includes(uid)) {
        throw new https_1.HttpsError('permission-denied', 'Kamu bukan peserta patungan ini.');
    }
    const myCharRef = firebase_1.db.collection('characters').doc(uid);
    const creatorCharRef = firebase_1.db.collection('characters').doc(creatorUid);
    const mySentRef = firebase_1.db.collection('sentences').doc(uid);
    const myAccRef = firebase_1.db.collection('accounts').doc(uid);
    const creatorAccRef = firebase_1.db.collection('accounts').doc(creatorUid);
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const [splitSnap, myCharSnap, creatorCharSnap, mySentSnap, myAccSnap, creatorAccSnap] = await Promise.all([
            tx.get(splitRef),
            tx.get(myCharRef),
            tx.get(creatorCharRef),
            tx.get(mySentRef),
            tx.get(myAccRef),
            tx.get(creatorAccRef),
        ]);
        if (!splitSnap.exists)
            throw new https_1.HttpsError('not-found', 'Patungan tidak ditemukan.');
        const split = splitSnap.data();
        if (split.status !== 'open') {
            throw new https_1.HttpsError('failed-precondition', `Patungan sudah berstatus ${String(split.status)}.`);
        }
        if (nowMs > Number(split.expiresAtMs || 0)) {
            tx.update(splitRef, { status: 'expired', updatedAtMs: nowMs });
            throw new https_1.HttpsError('failed-precondition', 'Patungan sudah kedaluwarsa.');
        }
        const shares = { ...(split.shares || {}) };
        if (action === 'cancel') {
            if (uid !== creatorUid) {
                throw new https_1.HttpsError('permission-denied', 'Hanya pembuat patungan yang dapat membatalkan.');
            }
            const othersPaid = Object.values(shares).some((s) => s.uid !== creatorUid && s.status === 'paid');
            if (othersPaid) {
                throw new https_1.HttpsError('failed-precondition', 'Tidak dapat membatalkan patungan karena sudah ada peserta lain yang membayar.');
            }
            tx.update(splitRef, { status: 'cancelled', updatedAtMs: nowMs });
            return { splitId, status: 'cancelled' };
        }
        const myShare = shares[uid];
        if (!myShare || uid === creatorUid) {
            throw new https_1.HttpsError('failed-precondition', 'Porsi patungan Anda tidak ditemukan atau sudah dicatat.');
        }
        if (myShare.status !== 'pending') {
            throw new https_1.HttpsError('failed-precondition', `Porsi Anda sudah berstatus ${myShare.status}.`);
        }
        if (action === 'reject') {
            shares[uid] = { ...myShare, status: 'rejected', paidAtMs: null, source: null };
            tx.update(splitRef, { shares, updatedAtMs: nowMs });
            return { splitId, status: 'open', myStatus: 'rejected' };
        }
        // action === 'pay'
        if (!myCharSnap.exists || !creatorCharSnap.exists) {
            throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
        }
        const myChar = myCharSnap.data();
        const creatorChar = creatorCharSnap.data();
        assertNotJailedData(myChar, mySentSnap, nowMs, 'Kamu');
        const shareAmount = Number(myShare.amount || 0);
        let nextMyMoney = Number(myChar.money || 0);
        let nextMyBank = myAccSnap.exists ? Number(myAccSnap.data().balance || 0) : 0;
        if (source === 'bank') {
            if (!myAccSnap.exists)
                throw new https_1.HttpsError('failed-precondition', 'Kamu belum punya rekening bank.');
            if (!creatorAccSnap.exists) {
                throw new https_1.HttpsError('failed-precondition', `${String(split.creatorName)} belum punya rekening bank.`);
            }
            if (nextMyBank < shareAmount) {
                throw new https_1.HttpsError('failed-precondition', 'Saldo rekening bank tidak cukup.');
            }
            nextMyBank -= shareAmount;
            const nextCreatorBank = Number(creatorAccSnap.data().balance || 0) + shareAmount;
            tx.update(myAccRef, { balance: nextMyBank, updatedAtMs: nowMs });
            tx.update(creatorAccRef, { balance: nextCreatorBank, updatedAtMs: nowMs });
        }
        else {
            if (nextMyMoney < shareAmount) {
                throw new https_1.HttpsError('failed-precondition', 'Uang tunai dompet tidak cukup.');
            }
            nextMyMoney -= shareAmount;
            const nextCreatorMoney = Number(creatorChar.money || 0) + shareAmount;
            tx.update(myCharRef, { money: nextMyMoney, updatedAt: now });
            tx.update(creatorCharRef, { money: nextCreatorMoney, updatedAt: now });
            (0, phase2_1.appendTransaction)(tx, firebase_1.db, uid, {
                type: 'expense',
                category: 'p2p_split_pay',
                amount: shareAmount,
                balanceAfter: nextMyMoney,
                description: `Patungan "${String(split.title)}" ke ${String(split.creatorName)}`,
                nowMs,
            });
            (0, phase2_1.appendTransaction)(tx, firebase_1.db, creatorUid, {
                type: 'income',
                category: 'p2p_split_receive',
                amount: shareAmount,
                balanceAfter: nextCreatorMoney,
                description: `Terima patungan "${String(split.title)}" dari ${myShare.name}`,
                nowMs,
            });
        }
        shares[uid] = { ...myShare, status: 'paid', paidAtMs: nowMs, source };
        const allShares = Object.values(shares);
        const paidCount = allShares.filter((s) => s.status === 'paid').length;
        const totalCollected = allShares
            .filter((s) => s.status === 'paid')
            .reduce((acc, s) => acc + Number(s.amount || 0), 0);
        const allSettled = allShares.every((s) => s.status === 'paid');
        const nextStatus = allSettled ? 'completed' : 'open';
        tx.update(splitRef, {
            shares,
            paidCount,
            totalCollected,
            status: nextStatus,
            updatedAtMs: nowMs,
        });
        (0, ledger_1.appendLedger)(tx, firebase_1.db, {
            from: uid,
            to: creatorUid,
            amount: shareAmount,
            reason: source === 'bank' ? 'p2p_split_bank' : 'p2p_split_wallet',
            refId: splitId,
            nowMs,
        });
        return {
            splitId,
            status: nextStatus,
            myStatus: 'paid',
            amount: shareAmount,
            money: nextMyMoney,
            bankBalance: nextMyBank,
        };
    });
    return { ok: true, ...result };
});
// 6. Kirim Hadiah (Uang Tunai &/atau Barang Inventaris)
exports.sendPlayerGift = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    const { uid } = (0, authGuard_1.requireGoogleAuth)(request);
    const body = (request.data || {});
    const rawMoney = Number(body.moneyAmount || 0);
    let moneyAmount = 0;
    if (rawMoney !== 0) {
        const moneyRes = (0, p2pEconomy_1.parsePositiveRupiah)(rawMoney, p2pEconomy_1.P2P_CONFIG.gift.minMoney, p2pEconomy_1.P2P_CONFIG.gift.maxMoney, 'Nominal hadiah');
        if (!moneyRes.ok)
            throw new https_1.HttpsError('invalid-argument', moneyRes.error);
        moneyAmount = moneyRes.amount;
    }
    const itemsRes = (0, p2pEconomy_1.normalizeP2pItemEntries)(body.items, p2pEconomy_1.P2P_CONFIG.gift.maxItemStacks, p2pEconomy_1.P2P_CONFIG.gift.maxItemQtyPerStack);
    if (!itemsRes.ok)
        throw new https_1.HttpsError('invalid-argument', itemsRes.error);
    if (moneyAmount === 0 && itemsRes.items.length === 0) {
        throw new https_1.HttpsError('invalid-argument', 'Pilih minimal uang tunai atau barang untuk dikirim sebagai hadiah.');
    }
    const noteRes = (0, p2pEconomy_1.sanitizeP2pNote)(body.note);
    if (!noteRes.ok)
        throw new https_1.HttpsError('invalid-argument', noteRes.error);
    const targetUid = await resolveTargetUid(uid, body.targetUid, body.targetUsername);
    const nowMs = Date.now();
    const now = firestore_1.Timestamp.fromMillis(nowMs);
    const giftId = `gft_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
    const senderCharRef = firebase_1.db.collection('characters').doc(uid);
    const targetCharRef = firebase_1.db.collection('characters').doc(targetUid);
    const senderSentRef = firebase_1.db.collection('sentences').doc(uid);
    const targetSentRef = firebase_1.db.collection('sentences').doc(targetUid);
    const myBlockRef = firebase_1.db.collection('blocks').doc(uid).collection('blocked').doc(targetUid);
    const theirBlockRef = firebase_1.db.collection('blocks').doc(targetUid).collection('blocked').doc(uid);
    const giftRef = firebase_1.db.collection('p2p_gifts').doc(giftId);
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const [senderCharSnap, targetCharSnap, senderSentSnap, targetSentSnap, myBlockSnap, theirBlockSnap, senderInvMap, targetInvMap, pairCtx,] = await Promise.all([
            tx.get(senderCharRef),
            tx.get(targetCharRef),
            tx.get(senderSentRef),
            tx.get(targetSentRef),
            tx.get(myBlockRef),
            tx.get(theirBlockRef),
            readInventorySlotsForItems(tx, uid, itemsRes.items),
            readRecipientInventoryDocs(tx, targetUid, itemsRes.items.map((x) => x.itemId)),
            (0, p2pAntiAbuse_1.readPairStatInTx)(tx, firebase_1.db, uid, targetUid),
        ]);
        if (!senderCharSnap.exists)
            throw new https_1.HttpsError('not-found', 'Karakter belum dibuat.');
        if (!targetCharSnap.exists)
            throw new https_1.HttpsError('not-found', 'Warga penerima tidak ditemukan.');
        if (myBlockSnap.exists || theirBlockSnap.exists) {
            throw new https_1.HttpsError('failed-precondition', 'Hadiah ditolak karena ada status blokir.');
        }
        const senderChar = senderCharSnap.data();
        const targetChar = targetCharSnap.data();
        assertNotJailedData(senderChar, senderSentSnap, nowMs, 'Kamu');
        assertNotJailedData(targetChar, targetSentSnap, nowMs, 'Penerima');
        (0, p2pAntiAbuse_1.assertNotP2pRestricted)(senderChar, nowMs, 'Akunmu');
        assertP2pCooldown(senderChar, nowMs);
        const limits = (0, p2pEconomy_1.getEffectiveP2pLimits)(senderChar, nowMs);
        const daily = getDailyTracker(senderChar, nowMs);
        if (daily.giftCount + 1 > limits.maxDailyGifts) {
            throw new https_1.HttpsError('failed-precondition', `Batas kirim hadiah harian (${limits.maxDailyGifts}x) tercapai.`);
        }
        if (moneyAmount > limits.maxTransferAmount) {
            throw new https_1.HttpsError('failed-precondition', `Nominal hadiah tunai dibatasi maksimal Rp ${limits.maxTransferAmount.toLocaleString('id-ID')} untuk akun baru.`);
        }
        await (0, p2pAntiAbuse_1.applyPairActivityCheckInTx)(tx, firebase_1.db, pairCtx, {
            fromUid: uid,
            toUid: targetUid,
            amount: moneyAmount,
            kind: 'gift',
            nowMs,
            actorCharRef: senderCharRef,
            actorCharData: senderChar,
        });
        let nextSenderMoney = Number(senderChar.money || 0);
        let nextTargetMoney = Number(targetChar.money || 0);
        if (moneyAmount > 0) {
            if (nextSenderMoney < moneyAmount) {
                throw new https_1.HttpsError('failed-precondition', 'Uang tunai dompet tidak cukup.');
            }
            nextSenderMoney -= moneyAmount;
            nextTargetMoney += moneyAmount;
        }
        const resolvedItems = [];
        for (const reqItem of itemsRes.items) {
            const slot = senderInvMap.get(reqItem.itemId);
            if (!slot || slot.availableQty < reqItem.qty) {
                throw new https_1.HttpsError('failed-precondition', `Stok ${slot?.name || reqItem.itemId} tidak cukup untuk dihadiahkan.`);
            }
            resolvedItems.push({
                itemId: reqItem.itemId,
                name: slot.name,
                category: slot.category,
                qty: reqItem.qty,
            });
        }
        // Semua validasi & pembacaan selesai — lakukan mutasi atomik
        for (const item of resolvedItems) {
            debitInventorySlot(tx, senderInvMap.get(item.itemId), item.qty, nowMs);
            creditRecipientInventory(tx, targetUid, targetInvMap, item, nowMs);
        }
        const senderName = String(senderChar.name || 'Warga');
        const targetName = String(targetChar.name || 'Warga');
        tx.update(senderCharRef, {
            money: nextSenderMoney,
            p2pLastActionAtMs: nowMs,
            p2pDailyTracker: {
                ...daily,
                giftCount: daily.giftCount + 1,
            },
            updatedAt: now,
        });
        if (moneyAmount > 0) {
            tx.update(targetCharRef, { money: nextTargetMoney, updatedAt: now });
            (0, phase2_1.appendTransaction)(tx, firebase_1.db, uid, {
                type: 'expense',
                category: 'p2p_gift_out',
                amount: moneyAmount,
                balanceAfter: nextSenderMoney,
                description: `Hadiah tunai ke ${targetName}`,
                nowMs,
            });
            (0, phase2_1.appendTransaction)(tx, firebase_1.db, targetUid, {
                type: 'income',
                category: 'p2p_gift_in',
                amount: moneyAmount,
                balanceAfter: nextTargetMoney,
                description: `Hadiah tunai dari ${senderName}`,
                nowMs,
            });
        }
        const giftDoc = {
            id: giftId,
            fromUid: uid,
            fromName: senderName,
            ...(senderChar.username ? { fromUsername: String(senderChar.username) } : {}),
            toUid: targetUid,
            toName: targetName,
            ...(targetChar.username ? { toUsername: String(targetChar.username) } : {}),
            moneyAmount,
            items: resolvedItems,
            note: noteRes.note || 'Hadiah warga',
            createdAtMs: nowMs,
        };
        tx.set(giftRef, giftDoc);
        (0, ledger_1.appendLedger)(tx, firebase_1.db, {
            from: uid,
            to: targetUid,
            amount: moneyAmount,
            reason: 'p2p_gift',
            refId: giftId,
            nowMs,
        });
        return { gift: giftDoc, money: nextSenderMoney };
    });
    return { ok: true, ...result };
});
// 7. Buat Ruang Barter / Trade Escrow 2-Arah
exports.proposeP2pTrade = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const body = (request.data || {});
    const noteRes = (0, p2pEconomy_1.sanitizeP2pNote)(body.note);
    if (!noteRes.ok)
        throw new https_1.HttpsError('invalid-argument', noteRes.error);
    const targetUid = await resolveTargetUid(uid, body.targetUid, body.targetUsername);
    const nowMs = Date.now();
    const tradeId = `trd_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
    const myCharRef = firebase_1.db.collection('characters').doc(uid);
    const targetCharRef = firebase_1.db.collection('characters').doc(targetUid);
    const mySentRef = firebase_1.db.collection('sentences').doc(uid);
    const targetSentRef = firebase_1.db.collection('sentences').doc(targetUid);
    const myBlockRef = firebase_1.db.collection('blocks').doc(uid).collection('blocked').doc(targetUid);
    const theirBlockRef = firebase_1.db.collection('blocks').doc(targetUid).collection('blocked').doc(uid);
    const activeTradesQuery = firebase_1.db
        .collection('p2p_trades')
        .where('uids', 'array-contains', uid)
        .where('status', '==', 'open')
        .limit(p2pEconomy_1.P2P_CONFIG.maxActiveTrades + 1);
    const tradeRef = firebase_1.db.collection('p2p_trades').doc(tradeId);
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const [myCharSnap, targetCharSnap, mySentSnap, targetSentSnap, myBlockSnap, theirBlockSnap, activeTradesSnap] = await Promise.all([
            tx.get(myCharRef),
            tx.get(targetCharRef),
            tx.get(mySentRef),
            tx.get(targetSentRef),
            tx.get(myBlockRef),
            tx.get(theirBlockRef),
            tx.get(activeTradesQuery),
        ]);
        if (!myCharSnap.exists)
            throw new https_1.HttpsError('not-found', 'Karakter belum dibuat.');
        if (!targetCharSnap.exists)
            throw new https_1.HttpsError('not-found', 'Warga tujuan tidak ditemukan.');
        if (myBlockSnap.exists || theirBlockSnap.exists) {
            throw new https_1.HttpsError('failed-precondition', 'Trade diblokir karena status blokir.');
        }
        const myChar = myCharSnap.data();
        const targetChar = targetCharSnap.data();
        assertNotJailedData(myChar, mySentSnap, nowMs, 'Kamu');
        assertNotJailedData(targetChar, targetSentSnap, nowMs, 'Partner trade');
        (0, p2pAntiAbuse_1.assertNotP2pRestricted)(myChar, nowMs, 'Akunmu');
        assertP2pCooldown(myChar, nowMs);
        const activeOpen = activeTradesSnap.docs.filter((d) => Number(d.data().expiresAtMs || 0) > nowMs).length;
        if (activeOpen >= p2pEconomy_1.P2P_CONFIG.maxActiveTrades) {
            throw new https_1.HttpsError('failed-precondition', `Maksimal ${p2pEconomy_1.P2P_CONFIG.maxActiveTrades} sesi trade aktif bersamaan.`);
        }
        const tradeDoc = {
            id: tradeId,
            uids: [uid, targetUid],
            initiatorUid: uid,
            initiatorName: String(myChar.name || 'Warga'),
            ...(myChar.username ? { initiatorUsername: String(myChar.username) } : {}),
            partnerUid: targetUid,
            partnerName: String(targetChar.name || 'Warga'),
            ...(targetChar.username ? { partnerUsername: String(targetChar.username) } : {}),
            offers: {
                [uid]: { money: 0, items: [] },
                [targetUid]: { money: 0, items: [] },
            },
            confirmedUids: [],
            revision: 1,
            status: 'open',
            note: noteRes.note || 'Barter & Trade Warga',
            createdAtMs: nowMs,
            expiresAtMs: nowMs + p2pEconomy_1.P2P_CONFIG.trade.expireMs,
            updatedAtMs: nowMs,
            completedAtMs: null,
        };
        tx.set(tradeRef, tradeDoc);
        tx.update(myCharRef, { p2pLastActionAtMs: nowMs, updatedAt: firestore_1.Timestamp.fromMillis(nowMs) });
        return { trade: tradeDoc };
    });
    return { ok: true, ...result };
});
// 8. Ubah Penawaran Trade (Otomatis Reset Kedua Konfirmasi & Naikkan Revisi)
exports.updateP2pTradeOffer = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const body = (request.data || {});
    const tradeId = typeof body.tradeId === 'string' ? body.tradeId.trim() : '';
    if (!p2pEconomy_1.SAFE_P2P_ID_RE.test(tradeId)) {
        throw new https_1.HttpsError('invalid-argument', 'ID trade tidak valid.');
    }
    const rawMoney = Number(body.money || 0);
    if (!Number.isFinite(rawMoney) || !Number.isInteger(rawMoney) || rawMoney < 0 || rawMoney > p2pEconomy_1.P2P_CONFIG.trade.maxMoneyPerSide) {
        throw new https_1.HttpsError('invalid-argument', `Uang tawaran harus 0–Rp ${p2pEconomy_1.P2P_CONFIG.trade.maxMoneyPerSide.toLocaleString('id-ID')}.`);
    }
    const itemsRes = (0, p2pEconomy_1.normalizeP2pItemEntries)(body.items, p2pEconomy_1.P2P_CONFIG.trade.maxItemsPerSide, p2pEconomy_1.P2P_CONFIG.trade.maxItemQtyPerStack);
    if (!itemsRes.ok)
        throw new https_1.HttpsError('invalid-argument', itemsRes.error);
    const nowMs = Date.now();
    const tradeRef = firebase_1.db.collection('p2p_trades').doc(tradeId);
    const charRef = firebase_1.db.collection('characters').doc(uid);
    const sentRef = firebase_1.db.collection('sentences').doc(uid);
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const [tradeSnap, charSnap, sentSnap, invMap] = await Promise.all([
            tx.get(tradeRef),
            tx.get(charRef),
            tx.get(sentRef),
            readInventorySlotsForItems(tx, uid, itemsRes.items),
        ]);
        if (!tradeSnap.exists)
            throw new https_1.HttpsError('not-found', 'Sesi trade tidak ditemukan.');
        if (!charSnap.exists)
            throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
        assertNotJailedData(charSnap.data(), sentSnap, nowMs, 'Kamu');
        const trade = tradeSnap.data();
        const uids = Array.isArray(trade.uids) ? trade.uids : [];
        if (!uids.includes(uid))
            throw new https_1.HttpsError('permission-denied', 'Bukan sesi trade milikmu.');
        if (trade.status !== 'open') {
            throw new https_1.HttpsError('failed-precondition', `Sesi trade sudah ${String(trade.status)}.`);
        }
        if (nowMs > Number(trade.expiresAtMs || 0)) {
            tx.update(tradeRef, { status: 'expired', updatedAtMs: nowMs });
            throw new https_1.HttpsError('failed-precondition', 'Sesi trade sudah kedaluwarsa.');
        }
        const charMoney = Number(charSnap.data().money || 0);
        if (charMoney < rawMoney) {
            throw new https_1.HttpsError('failed-precondition', 'Uang tunai dompet tidak mencukupi penawaran ini.');
        }
        const resolvedItems = [];
        for (const it of itemsRes.items) {
            const slot = invMap.get(it.itemId);
            if (!slot || slot.availableQty < it.qty) {
                throw new https_1.HttpsError('failed-precondition', `Stok ${slot?.name || it.itemId} tidak mencukupi penawaran.`);
            }
            resolvedItems.push({
                itemId: it.itemId,
                name: slot.name,
                category: slot.category,
                qty: it.qty,
            });
        }
        const nextOffers = {
            ...(trade.offers || {}),
            [uid]: { money: rawMoney, items: resolvedItems },
        };
        const nextRevision = Number(trade.revision || 1) + 1;
        tx.update(tradeRef, {
            offers: nextOffers,
            confirmedUids: [],
            revision: nextRevision,
            updatedAtMs: nowMs,
        });
        return { tradeId, revision: nextRevision, offers: nextOffers };
    });
    return { ok: true, ...result };
});
// 9. Konfirmasi Trade (Kunci Revisi + Eksekusi Tukar Atomik Jika Kedua Pihak Mengunci)
exports.confirmP2pTrade = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    const { uid } = (0, authGuard_1.requireGoogleAuth)(request);
    const body = (request.data || {});
    const tradeId = typeof body.tradeId === 'string' ? body.tradeId.trim() : '';
    const expectedRevision = Math.floor(Number(body.expectedRevision));
    if (!p2pEconomy_1.SAFE_P2P_ID_RE.test(tradeId) || !Number.isFinite(expectedRevision) || expectedRevision < 1) {
        throw new https_1.HttpsError('invalid-argument', 'Parameter konfirmasi trade tidak valid.');
    }
    const nowMs = Date.now();
    const now = firestore_1.Timestamp.fromMillis(nowMs);
    const tradeRef = firebase_1.db.collection('p2p_trades').doc(tradeId);
    const preSnap = await tradeRef.get();
    if (!preSnap.exists)
        throw new https_1.HttpsError('not-found', 'Sesi trade tidak ditemukan.');
    const preTrade = preSnap.data();
    const initUid = String(preTrade.initiatorUid);
    const partUid = String(preTrade.partnerUid);
    if (uid !== initUid && uid !== partUid) {
        throw new https_1.HttpsError('permission-denied', 'Bukan peserta trade ini.');
    }
    const preOffers = (preTrade.offers || {});
    const initReqItems = (preOffers[initUid]?.items || []).map((x) => ({
        itemId: String(x.itemId),
        qty: Number(x.qty || 0),
    }));
    const partReqItems = (preOffers[partUid]?.items || []).map((x) => ({
        itemId: String(x.itemId),
        qty: Number(x.qty || 0),
    }));
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const [tradeSnap, initCharSnap, partCharSnap, initSentSnap, partSentSnap, blkABSnap, blkBASnap, initSrcInv, partSrcInv, initDstInv, partDstInv, pairCtx,] = await Promise.all([
            tx.get(tradeRef),
            tx.get(firebase_1.db.collection('characters').doc(initUid)),
            tx.get(firebase_1.db.collection('characters').doc(partUid)),
            tx.get(firebase_1.db.collection('sentences').doc(initUid)),
            tx.get(firebase_1.db.collection('sentences').doc(partUid)),
            tx.get(firebase_1.db.collection('blocks').doc(initUid).collection('blocked').doc(partUid)),
            tx.get(firebase_1.db.collection('blocks').doc(partUid).collection('blocked').doc(initUid)),
            readInventorySlotsForItems(tx, initUid, initReqItems),
            readInventorySlotsForItems(tx, partUid, partReqItems),
            readRecipientInventoryDocs(tx, initUid, partReqItems.map((x) => x.itemId)),
            readRecipientInventoryDocs(tx, partUid, initReqItems.map((x) => x.itemId)),
            (0, p2pAntiAbuse_1.readPairStatInTx)(tx, firebase_1.db, initUid, partUid),
        ]);
        if (!tradeSnap.exists)
            throw new https_1.HttpsError('not-found', 'Sesi trade tidak ditemukan.');
        const trade = tradeSnap.data();
        if (trade.status !== 'open') {
            throw new https_1.HttpsError('failed-precondition', `Sesi trade sudah ${String(trade.status)}.`);
        }
        if (nowMs > Number(trade.expiresAtMs || 0)) {
            tx.update(tradeRef, { status: 'expired', updatedAtMs: nowMs });
            throw new https_1.HttpsError('failed-precondition', 'Sesi trade sudah kedaluwarsa.');
        }
        if (Number(trade.revision || 1) !== expectedRevision) {
            throw new https_1.HttpsError('failed-precondition', 'Isi penawaran baru saja berubah. Periksa ulang kesepakatan sebelum mengonfirmasi.');
        }
        if (!initCharSnap.exists || !partCharSnap.exists) {
            throw new https_1.HttpsError('not-found', 'Karakter peserta trade tidak ditemukan.');
        }
        if (blkABSnap.exists || blkBASnap.exists) {
            throw new https_1.HttpsError('failed-precondition', 'Trade diblokir karena status blokir antar pemain.');
        }
        const initChar = initCharSnap.data();
        const partChar = partCharSnap.data();
        assertNotJailedData(initChar, initSentSnap, nowMs, String(trade.initiatorName || 'Pemrakarsa'));
        assertNotJailedData(partChar, partSentSnap, nowMs, String(trade.partnerName || 'Partner'));
        (0, p2pAntiAbuse_1.assertNotP2pRestricted)(initChar, nowMs, String(trade.initiatorName || 'Pemrakarsa'));
        (0, p2pAntiAbuse_1.assertNotP2pRestricted)(partChar, nowMs, String(trade.partnerName || 'Partner'));
        const offers = (trade.offers || {});
        const initOffer = offers[initUid] || { money: 0, items: [] };
        const partOffer = offers[partUid] || { money: 0, items: [] };
        const initMoney = Math.max(0, Math.floor(Number(initOffer.money || 0)));
        const partMoney = Math.max(0, Math.floor(Number(partOffer.money || 0)));
        const initItems = Array.isArray(initOffer.items) ? initOffer.items : [];
        const partItems = Array.isArray(partOffer.items) ? partOffer.items : [];
        if (initMoney === 0 && partMoney === 0 && initItems.length === 0 && partItems.length === 0) {
            throw new https_1.HttpsError('failed-precondition', 'Minimal salah satu pihak harus menawarkan uang atau barang sebelum konfirmasi.');
        }
        const prevConfirmed = Array.isArray(trade.confirmedUids) ? trade.confirmedUids : [];
        const nextConfirmed = Array.from(new Set([...prevConfirmed, uid]));
        // Jika baru 1 pihak yang mengonfirmasi, simpan lock sementara
        if (!nextConfirmed.includes(initUid) || !nextConfirmed.includes(partUid)) {
            tx.update(tradeRef, {
                confirmedUids: nextConfirmed,
                updatedAtMs: nowMs,
            });
            return { tradeId, status: 'open', confirmedUids: nextConfirmed };
        }
        // Kedua pihak konfirmasi! Validasi penuh ulang kepemilikan & saldo sebelum pertukaran atomik
        const curInitMoney = Number(initChar.money || 0);
        const curPartMoney = Number(partChar.money || 0);
        if (curInitMoney < initMoney) {
            throw new https_1.HttpsError('failed-precondition', `Uang tunai ${String(trade.initiatorName)} tidak cukup.`);
        }
        if (curPartMoney < partMoney) {
            throw new https_1.HttpsError('failed-precondition', `Uang tunai ${String(trade.partnerName)} tidak cukup.`);
        }
        for (const item of initItems) {
            const slot = initSrcInv.get(item.itemId);
            if (!slot || slot.availableQty < item.qty) {
                throw new https_1.HttpsError('failed-precondition', `Stok ${item.name} milik ${String(trade.initiatorName)} tidak mencukupi.`);
            }
        }
        for (const item of partItems) {
            const slot = partSrcInv.get(item.itemId);
            if (!slot || slot.availableQty < item.qty) {
                throw new https_1.HttpsError('failed-precondition', `Stok ${item.name} milik ${String(trade.partnerName)} tidak mencukupi.`);
            }
        }
        if (initMoney > 0 || partMoney > 0) {
            (0, p2pAntiAbuse_1.applyPairActivityCheckInTx)(tx, firebase_1.db, pairCtx, {
                fromUid: initMoney >= partMoney ? initUid : partUid,
                toUid: initMoney >= partMoney ? partUid : initUid,
                amount: Math.max(initMoney, partMoney),
                kind: 'trade',
                nowMs,
            });
        }
        // Eksekusi pertukaran barang dua arah
        for (const item of initItems) {
            debitInventorySlot(tx, initSrcInv.get(item.itemId), item.qty, nowMs);
            creditRecipientInventory(tx, partUid, partDstInv, item, nowMs);
        }
        for (const item of partItems) {
            debitInventorySlot(tx, partSrcInv.get(item.itemId), item.qty, nowMs);
            creditRecipientInventory(tx, initUid, initDstInv, item, nowMs);
        }
        // Eksekusi pertukaran uang bersih
        const nextInitMoney = curInitMoney - initMoney + partMoney;
        const nextPartMoney = curPartMoney - partMoney + initMoney;
        if (initMoney !== partMoney || initMoney > 0 || partMoney > 0) {
            tx.update(firebase_1.db.collection('characters').doc(initUid), { money: nextInitMoney, updatedAt: now });
            tx.update(firebase_1.db.collection('characters').doc(partUid), { money: nextPartMoney, updatedAt: now });
        }
        if (initMoney > 0) {
            (0, phase2_1.appendTransaction)(tx, firebase_1.db, initUid, {
                type: 'expense',
                category: 'p2p_trade_out',
                amount: initMoney,
                balanceAfter: nextInitMoney,
                description: `Trade dengan ${String(trade.partnerName)}`,
                nowMs,
            });
            (0, phase2_1.appendTransaction)(tx, firebase_1.db, partUid, {
                type: 'income',
                category: 'p2p_trade_in',
                amount: initMoney,
                balanceAfter: nextPartMoney,
                description: `Terima uang trade dari ${String(trade.initiatorName)}`,
                nowMs,
            });
            (0, ledger_1.appendLedger)(tx, firebase_1.db, {
                from: initUid,
                to: partUid,
                amount: initMoney,
                reason: 'p2p_trade_settlement',
                refId: tradeId,
                nowMs,
            });
        }
        if (partMoney > 0) {
            (0, phase2_1.appendTransaction)(tx, firebase_1.db, partUid, {
                type: 'expense',
                category: 'p2p_trade_out',
                amount: partMoney,
                balanceAfter: nextPartMoney,
                description: `Trade dengan ${String(trade.initiatorName)}`,
                nowMs,
            });
            (0, phase2_1.appendTransaction)(tx, firebase_1.db, initUid, {
                type: 'income',
                category: 'p2p_trade_in',
                amount: partMoney,
                balanceAfter: nextInitMoney,
                description: `Terima uang trade dari ${String(trade.partnerName)}`,
                nowMs,
            });
            (0, ledger_1.appendLedger)(tx, firebase_1.db, {
                from: partUid,
                to: initUid,
                amount: partMoney,
                reason: 'p2p_trade_settlement',
                refId: tradeId,
                nowMs,
            });
        }
        if (initMoney === 0 && partMoney === 0) {
            (0, ledger_1.appendLedger)(tx, firebase_1.db, {
                from: initUid,
                to: partUid,
                amount: 0,
                reason: 'p2p_barter_settlement',
                refId: tradeId,
                nowMs,
            });
        }
        tx.update(tradeRef, {
            confirmedUids: nextConfirmed,
            status: 'completed',
            completedAtMs: nowMs,
            updatedAtMs: nowMs,
        });
        return {
            tradeId,
            status: 'completed',
            confirmedUids: nextConfirmed,
            money: uid === initUid ? nextInitMoney : nextPartMoney,
        };
    });
    return { ok: true, ...result };
});
// 10. Batalkan Trade Escrow
exports.cancelP2pTrade = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const body = (request.data || {});
    const tradeId = typeof body.tradeId === 'string' ? body.tradeId.trim() : '';
    if (!p2pEconomy_1.SAFE_P2P_ID_RE.test(tradeId)) {
        throw new https_1.HttpsError('invalid-argument', 'ID trade tidak valid.');
    }
    const nowMs = Date.now();
    const tradeRef = firebase_1.db.collection('p2p_trades').doc(tradeId);
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const tradeSnap = await tx.get(tradeRef);
        if (!tradeSnap.exists)
            throw new https_1.HttpsError('not-found', 'Sesi trade tidak ditemukan.');
        const trade = tradeSnap.data();
        const uids = Array.isArray(trade.uids) ? trade.uids : [];
        if (!uids.includes(uid))
            throw new https_1.HttpsError('permission-denied', 'Bukan sesi trade milikmu.');
        if (trade.status !== 'open') {
            throw new https_1.HttpsError('failed-precondition', `Sesi trade sudah ${String(trade.status)}.`);
        }
        tx.update(tradeRef, { status: 'cancelled', updatedAtMs: nowMs });
        return { tradeId, status: 'cancelled' };
    });
    return { ok: true, ...result };
});
//# sourceMappingURL=p2pEconomy.js.map