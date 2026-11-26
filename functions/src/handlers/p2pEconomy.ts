import { Timestamp, type DocumentReference, type DocumentSnapshot, type Transaction } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db, ENFORCE_APP_CHECK, FUNCTIONS_REGION } from '../helpers/firebase';
import { requireGoogleAuth } from '../helpers/authGuard';
import { appendLedger, applyTreasuryCredit } from '../helpers/ledger';
import { appendTransaction } from '../helpers/phase2';
import {
  applyPairActivityCheckInTx,
  assertNotP2pRestricted,
  readPairStatInTx,
} from '../helpers/p2pAntiAbuse';
import {
  computeP2pInvoiceQuote,
  computeP2pTransferQuote,
  computeSplitBillShares,
  getEffectiveP2pLimits,
  getWibDayKey,
  normalizeP2pItemEntries,
  P2P_CONFIG,
  parsePositiveRupiah,
  SAFE_P2P_ID_RE,
  sanitizeP2pNote,
  type P2pItemInput,
} from '../helpers/p2pEconomy';
import { sanitizeAndFilterMessage } from '../helpers/profanity';
import { normalizeUsername } from '../helpers/social';

interface StoredTradeItem {
  itemId: string;
  name: string;
  category: string;
  qty: number;
}

interface StoredDailyTracker {
  dayKey: string;
  transferTotal: number;
  giftCount: number;
}

function getDailyTracker(charData: Record<string, unknown>, nowMs: number): StoredDailyTracker {
  const todayKey = getWibDayKey(nowMs);
  const raw = (charData.p2pDailyTracker || {}) as Partial<StoredDailyTracker>;
  if (raw.dayKey !== todayKey) {
    return { dayKey: todayKey, transferTotal: 0, giftCount: 0 };
  }
  return {
    dayKey: todayKey,
    transferTotal: Math.max(0, Number(raw.transferTotal || 0)),
    giftCount: Math.max(0, Number(raw.giftCount || 0)),
  };
}

function assertNotJailedData(
  charData: Record<string, unknown>,
  sentenceSnap: DocumentSnapshot | null,
  nowMs: number,
  label = 'Kamu'
): void {
  const sData = sentenceSnap?.exists ? sentenceSnap.data() : null;
  const charSentence = (charData.sentence || {}) as {
    active?: boolean;
    endAtMs?: number;
    endsAtMs?: number;
  };
  const sentenceServing = Boolean(sData && sData.status === 'serving' && Number(sData.endAtMs || 0) > nowMs);
  const charJailed = Boolean(
    charSentence.active && Number(charSentence.endAtMs ?? charSentence.endsAtMs ?? 0) > nowMs
  );
  if (sentenceServing || charJailed) {
    throw new HttpsError(
      'failed-precondition',
      `${label} sedang menjalani masa tahanan Polsek dan tidak dapat bertransaksi P2P.`
    );
  }
}

function assertP2pCooldown(charData: Record<string, unknown>, nowMs: number): void {
  const lastAt = Number(charData.p2pLastActionAtMs || 0);
  if (lastAt > 0 && nowMs - lastAt < P2P_CONFIG.cooldownMs) {
    throw new HttpsError('resource-exhausted', 'Terlalu cepat. Tunggu sebentar sebelum transaksi berikutnya.');
  }
}

async function resolveTargetUid(
  callerUid: string,
  rawTargetUid: unknown,
  rawTargetUsername: unknown
): Promise<string> {
  let targetUid = typeof rawTargetUid === 'string' ? rawTargetUid.trim() : '';
  const cleanUsername = normalizeUsername(rawTargetUsername);

  if (!targetUid && cleanUsername) {
    const unameSnap = await db.collection('usernames').doc(cleanUsername).get();
    if (!unameSnap.exists) {
      throw new HttpsError('not-found', `Pemain @${cleanUsername} tidak ditemukan.`);
    }
    targetUid = String(unameSnap.data()?.uid || '');
  }

  if (!SAFE_P2P_ID_RE.test(targetUid)) {
    throw new HttpsError('invalid-argument', 'Target pemain tidak valid.');
  }
  if (targetUid === callerUid) {
    throw new HttpsError('invalid-argument', 'Tidak dapat bertransaksi P2P dengan diri sendiri.');
  }
  return targetUid;
}

interface InventorySlotInfo {
  itemId: string;
  name: string;
  category: string;
  primaryRef: DocumentReference;
  primarySnap: DocumentSnapshot;
  legacyRef: DocumentReference;
  legacySnap: DocumentSnapshot;
  availableQty: number;
}

async function readInventorySlotsForItems(
  tx: Transaction,
  ownerUid: string,
  items: P2pItemInput[]
): Promise<Map<string, InventorySlotInfo>> {
  const map = new Map<string, InventorySlotInfo>();
  if (items.length === 0) return map;

  const ownerRef = db.collection('characters').doc(ownerUid);
  const refs = items.map((it) => ({
    itemId: it.itemId,
    primaryRef: ownerRef.collection('inventory').doc(it.itemId),
    legacyRef: db.collection('items').doc(`${ownerUid}_${it.itemId}`),
  }));

  const snaps = await Promise.all(
    refs.flatMap((r) => [tx.get(r.primaryRef), tx.get(r.legacyRef)])
  );

  for (let i = 0; i < refs.length; i++) {
    const primarySnap = snaps[i * 2];
    const legacySnap = snaps[i * 2 + 1];
    const primaryData = primarySnap.exists ? primarySnap.data()! : null;
    const legacyData = legacySnap.exists ? legacySnap.data()! : null;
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

async function readRecipientInventoryDocs(
  tx: Transaction,
  recipientUid: string,
  itemIds: string[]
): Promise<Map<string, { ref: DocumentReference; snap: DocumentSnapshot }>> {
  const uniqueIds = Array.from(new Set(itemIds));
  const map = new Map<string, { ref: DocumentReference; snap: DocumentSnapshot }>();
  if (uniqueIds.length === 0) return map;
  const invCol = db.collection('characters').doc(recipientUid).collection('inventory');
  const refs = uniqueIds.map((id) => ({ id, ref: invCol.doc(id) }));
  const snaps = await Promise.all(refs.map((r) => tx.get(r.ref)));
  for (let i = 0; i < refs.length; i++) {
    map.set(refs[i].id, { ref: refs[i].ref, snap: snaps[i] });
  }
  return map;
}

function debitInventorySlot(tx: Transaction, slot: InventorySlotInfo, qtyNeeded: number, nowMs: number): void {
  let remainingToTake = qtyNeeded;
  const pData = slot.primarySnap.exists ? slot.primarySnap.data()! : null;
  const pQty = pData ? Math.max(0, Number(pData.quantity ?? pData.qty ?? 0)) : 0;

  if (pQty > 0) {
    const takePrimary = Math.min(pQty, remainingToTake);
    const nextPrimary = pQty - takePrimary;
    remainingToTake -= takePrimary;
    if (nextPrimary <= 0) {
      tx.delete(slot.primaryRef);
    } else {
      tx.update(slot.primaryRef, { quantity: nextPrimary, updatedAtMs: nowMs });
    }
  }

  if (remainingToTake > 0 && slot.legacySnap.exists) {
    const lQty = Math.max(0, Number(slot.legacySnap.data()!.quantity || 0));
    const takeLegacy = Math.min(lQty, remainingToTake);
    const nextLegacy = lQty - takeLegacy;
    remainingToTake -= takeLegacy;
    if (nextLegacy <= 0) {
      tx.delete(slot.legacyRef);
    } else {
      tx.update(slot.legacyRef, { quantity: nextLegacy, updatedAt: Timestamp.fromMillis(nowMs) });
    }
  }

  if (remainingToTake > 0) {
    throw new HttpsError('failed-precondition', `Stok ${slot.name} tidak mencukupi.`);
  }
}

function creditRecipientInventory(
  tx: Transaction,
  recipientUid: string,
  targetMap: Map<string, { ref: DocumentReference; snap: DocumentSnapshot }>,
  item: { itemId: string; name: string; category: string; qty: number },
  nowMs: number
): void {
  const entry = targetMap.get(item.itemId);
  if (!entry) return;
  const existingData = entry.snap.exists ? entry.snap.data()! : null;
  const oldQty = existingData ? Math.max(0, Number(existingData.quantity ?? existingData.qty ?? 0)) : 0;
  tx.set(
    entry.ref,
    {
      uid: recipientUid,
      itemId: item.itemId,
      category: String(existingData?.category || item.category || 'misc'),
      name: String(existingData?.name || item.name || item.itemId),
      quantity: oldQty + item.qty,
      updatedAtMs: nowMs,
    },
    { merge: true }
  );
}

// 1. Transfer Uang P2P Langsung (Tunai atau Bank)
export const transferMoney = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    const { uid } = requireGoogleAuth(request);
    const body = (request.data || {}) as {
      targetUid?: unknown;
      targetUsername?: unknown;
      amount?: unknown;
      source?: unknown;
      note?: unknown;
      clientTxId?: unknown;
    };

    const source: 'wallet' | 'bank' = body.source === 'bank' ? 'bank' : 'wallet';
    const quote = computeP2pTransferQuote(body.amount, source);
    if (!quote.ok) {
      throw new HttpsError('invalid-argument', quote.error);
    }
    const noteRes = sanitizeP2pNote(body.note);
    if (!noteRes.ok) {
      throw new HttpsError('invalid-argument', noteRes.error);
    }
    const clientTxIdRaw = typeof body.clientTxId === 'string' ? body.clientTxId.trim() : '';
    const clientTxId = SAFE_P2P_ID_RE.test(clientTxIdRaw) ? clientTxIdRaw : '';

    const targetUid = await resolveTargetUid(uid, body.targetUid, body.targetUsername);
    const nowMs = Date.now();
    const now = Timestamp.fromMillis(nowMs);

    const senderCharRef = db.collection('characters').doc(uid);
    const targetCharRef = db.collection('characters').doc(targetUid);
    const senderSentRef = db.collection('sentences').doc(uid);
    const targetSentRef = db.collection('sentences').doc(targetUid);
    const myBlockRef = db.collection('blocks').doc(uid).collection('blocked').doc(targetUid);
    const theirBlockRef = db.collection('blocks').doc(targetUid).collection('blocked').doc(uid);
    const senderAccRef = db.collection('accounts').doc(uid);
    const targetAccRef = db.collection('accounts').doc(targetUid);
    const treasuryRef = db.collection('state').doc('treasury');
    const dedupRef = clientTxId ? senderCharRef.collection('p2p_dedup').doc(clientTxId) : null;

    const result = await db.runTransaction(async (tx) => {
      const [
        senderCharSnap,
        targetCharSnap,
        senderSentSnap,
        targetSentSnap,
        myBlockSnap,
        theirBlockSnap,
        senderAccSnap,
        targetAccSnap,
        treasurySnap,
        dedupSnap,
        pairCtx,
      ] = await Promise.all([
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
        readPairStatInTx(tx, db, uid, targetUid),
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

      if (!senderCharSnap.exists) throw new HttpsError('not-found', 'Karakter belum dibuat.');
      if (!targetCharSnap.exists) throw new HttpsError('not-found', 'Warga penerima tidak ditemukan.');
      if (myBlockSnap.exists || theirBlockSnap.exists) {
        throw new HttpsError('failed-precondition', 'Transfer diblokir karena status blokir antar pemain.');
      }

      const senderChar = senderCharSnap.data()!;
      const targetChar = targetCharSnap.data()!;
      assertNotJailedData(senderChar, senderSentSnap, nowMs, 'Kamu');
      assertNotJailedData(targetChar, targetSentSnap, nowMs, 'Penerima');
      assertNotP2pRestricted(senderChar, nowMs, 'Akunmu');
      assertNotP2pRestricted(targetChar, nowMs, 'Akun penerima');
      assertP2pCooldown(senderChar, nowMs);

      const limits = getEffectiveP2pLimits(senderChar, nowMs);
      if (quote.amount > limits.maxTransferAmount) {
        throw new HttpsError(
          'failed-precondition',
          limits.isNewAccount
            ? `Akun baru dibatasi maksimal Rp ${limits.maxTransferAmount.toLocaleString('id-ID')} per transfer (selesaikan ${P2P_CONFIG.newAccountLimits.minCompletedShifts} shift & umur akun 24 jam).`
            : `Nominal transfer melebihi batas.`
        );
      }

      const daily = getDailyTracker(senderChar, nowMs);
      if (daily.transferTotal + quote.amount > limits.maxDailyTransferTotal) {
        throw new HttpsError(
          'failed-precondition',
          `Batas transfer harian Rp ${limits.maxDailyTransferTotal.toLocaleString('id-ID')} tercapai.`
        );
      }

      const senderName = String(senderChar.name || 'Warga');
      const targetName = String(targetChar.name || 'Warga');
      let nextSenderMoney = Number(senderChar.money || 0);
      let nextSenderBank = senderAccSnap.exists ? Number(senderAccSnap.data()!.balance || 0) : 0;

      if (source === 'bank') {
        if (!senderAccSnap.exists) {
          throw new HttpsError('failed-precondition', 'Kamu belum memiliki rekening Bank Priangan.');
        }
        if (!targetAccSnap.exists) {
          throw new HttpsError('failed-precondition', `${targetName} belum memiliki rekening bank.`);
        }
        if (nextSenderBank < quote.totalDebit) {
          throw new HttpsError(
            'failed-precondition',
            `Saldo rekening kurang. Butuh Rp ${quote.totalDebit.toLocaleString('id-ID')}.`
          );
        }
        nextSenderBank -= quote.totalDebit;
        const nextTargetBank = Number(targetAccSnap.data()!.balance || 0) + quote.amount;
        tx.update(senderAccRef, { balance: nextSenderBank, updatedAtMs: nowMs });
        tx.update(targetAccRef, { balance: nextTargetBank, updatedAtMs: nowMs });
      } else {
        if (nextSenderMoney < quote.totalDebit) {
          throw new HttpsError(
            'failed-precondition',
            `Uang tunai kurang. Butuh Rp ${quote.totalDebit.toLocaleString('id-ID')}.`
          );
        }
        nextSenderMoney -= quote.totalDebit;
        const nextTargetMoney = Number(targetChar.money || 0) + quote.amount;
        tx.update(targetCharRef, { money: nextTargetMoney, updatedAt: now });

        appendTransaction(tx, db, uid, {
          type: 'expense',
          category: 'p2p_transfer_out',
          amount: quote.totalDebit,
          balanceAfter: nextSenderMoney,
          description: `Kirim ke ${targetName}${noteRes.note ? ` (${noteRes.note})` : ''}`,
          nowMs,
        });
        appendTransaction(tx, db, targetUid, {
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

      await applyPairActivityCheckInTx(tx, db, pairCtx, {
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
        applyTreasuryCredit(tx, db, treasurySnap, quote.fee, 'bank', nowMs);
      }
      appendLedger(tx, db, {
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
  }
);

// 2. Buat Tagihan (Invoice) ke Pemain Lain
export const createP2pInvoice = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    const { uid } = requireGoogleAuth(request);
    const body = (request.data || {}) as {
      targetUid?: unknown;
      targetUsername?: unknown;
      amount?: unknown;
      note?: unknown;
    };

    const quote = computeP2pInvoiceQuote(body.amount);
    if (!quote.ok) throw new HttpsError('invalid-argument', quote.error);
    const noteRes = sanitizeP2pNote(body.note);
    if (!noteRes.ok) throw new HttpsError('invalid-argument', noteRes.error);

    const targetUid = await resolveTargetUid(uid, body.targetUid, body.targetUsername);
    const nowMs = Date.now();
    const invoiceId = `inv_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;

    const myCharRef = db.collection('characters').doc(uid);
    const targetCharRef = db.collection('characters').doc(targetUid);
    const mySentRef = db.collection('sentences').doc(uid);
    const myBlockRef = db.collection('blocks').doc(uid).collection('blocked').doc(targetUid);
    const theirBlockRef = db.collection('blocks').doc(targetUid).collection('blocked').doc(uid);
    const pendingSentQuery = db
      .collection('p2p_invoices')
      .where('fromUid', '==', uid)
      .where('status', '==', 'pending')
      .limit(P2P_CONFIG.maxActiveInvoicesSent + 1);
    const invoiceRef = db.collection('p2p_invoices').doc(invoiceId);

    const result = await db.runTransaction(async (tx) => {
      const [myCharSnap, targetCharSnap, mySentSnap, myBlockSnap, theirBlockSnap, pendingSnap] =
        await Promise.all([
          tx.get(myCharRef),
          tx.get(targetCharRef),
          tx.get(mySentRef),
          tx.get(myBlockRef),
          tx.get(theirBlockRef),
          tx.get(pendingSentQuery),
        ]);

      if (!myCharSnap.exists) throw new HttpsError('not-found', 'Karakter belum dibuat.');
      if (!targetCharSnap.exists) throw new HttpsError('not-found', 'Warga tujuan tidak ditemukan.');
      if (myBlockSnap.exists || theirBlockSnap.exists) {
        throw new HttpsError('failed-precondition', 'Tidak dapat menagih pemain yang diblokir.');
      }

      const myChar = myCharSnap.data()!;
      const targetChar = targetCharSnap.data()!;
      assertNotJailedData(myChar, mySentSnap, nowMs, 'Kamu');
      assertP2pCooldown(myChar, nowMs);

      const activePendingCount = pendingSnap.docs.filter(
        (d) => Number(d.data().expiresAtMs || 0) > nowMs
      ).length;
      if (activePendingCount >= P2P_CONFIG.maxActiveInvoicesSent) {
        throw new HttpsError(
          'failed-precondition',
          `Maksimal ${P2P_CONFIG.maxActiveInvoicesSent} tagihan aktif menunggu dibayar.`
        );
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
        expiresAtMs: nowMs + P2P_CONFIG.invoice.expireMs,
        updatedAtMs: nowMs,
        paidAtMs: null,
      };

      tx.set(invoiceRef, docPayload);
      tx.update(myCharRef, { p2pLastActionAtMs: nowMs, updatedAt: Timestamp.fromMillis(nowMs) });

      return { invoice: docPayload };
    });

    return { ok: true, ...result };
  }
);

// 3. Respon Tagihan P2P (Bayar / Tolak / Batalkan)
export const respondP2pInvoice = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    const { uid } = requireGoogleAuth(request);
    const body = (request.data || {}) as {
      invoiceId?: unknown;
      action?: unknown;
      source?: unknown;
    };

    const invoiceId = typeof body.invoiceId === 'string' ? body.invoiceId.trim() : '';
    const action = body.action === 'pay' || body.action === 'reject' || body.action === 'cancel' ? body.action : null;
    const source: 'wallet' | 'bank' = body.source === 'bank' ? 'bank' : 'wallet';

    if (!SAFE_P2P_ID_RE.test(invoiceId) || !action) {
      throw new HttpsError('invalid-argument', 'Permintaan respon tagihan tidak valid.');
    }

    const nowMs = Date.now();
    const now = Timestamp.fromMillis(nowMs);
    const invRef = db.collection('p2p_invoices').doc(invoiceId);

    const invPre = await invRef.get();
    if (!invPre.exists) throw new HttpsError('not-found', 'Tagihan tidak ditemukan.');
    const invPreData = invPre.data()!;
    const fromUid = String(invPreData.fromUid);
    const toUid = String(invPreData.toUid);
    if (uid !== fromUid && uid !== toUid) {
      throw new HttpsError('permission-denied', 'Bukan tagihan milikmu.');
    }

    const payerCharRef = db.collection('characters').doc(toUid);
    const recipientCharRef = db.collection('characters').doc(fromUid);
    const payerSentRef = db.collection('sentences').doc(toUid);
    const payerAccRef = db.collection('accounts').doc(toUid);
    const recipientAccRef = db.collection('accounts').doc(fromUid);
    const treasuryRef = db.collection('state').doc('treasury');

    const result = await db.runTransaction(async (tx) => {
      const [invSnap, payerCharSnap, recipientCharSnap, payerSentSnap, payerAccSnap, recipientAccSnap, treasurySnap, pairCtx] =
        await Promise.all([
          tx.get(invRef),
          tx.get(payerCharRef),
          tx.get(recipientCharRef),
          tx.get(payerSentRef),
          tx.get(payerAccRef),
          tx.get(recipientAccRef),
          tx.get(treasuryRef),
          readPairStatInTx(tx, db, toUid, fromUid),
        ]);

      if (!invSnap.exists) throw new HttpsError('not-found', 'Tagihan tidak ditemukan.');
      const inv = invSnap.data()!;
      if (inv.status !== 'pending') {
        throw new HttpsError('failed-precondition', `Tagihan sudah berstatus ${String(inv.status)}.`);
      }

      if (nowMs > Number(inv.expiresAtMs || 0)) {
        tx.update(invRef, { status: 'expired', updatedAtMs: nowMs });
        throw new HttpsError('failed-precondition', 'Tagihan sudah kedaluwarsa.');
      }

      if (action === 'cancel') {
        if (uid !== fromUid) throw new HttpsError('permission-denied', 'Hanya penagih yang dapat membatalkan.');
        tx.update(invRef, { status: 'cancelled', updatedAtMs: nowMs });
        return { invoiceId, status: 'cancelled' as const };
      }

      if (action === 'reject') {
        if (uid !== toUid) throw new HttpsError('permission-denied', 'Hanya tertagih yang dapat menolak.');
        tx.update(invRef, { status: 'rejected', updatedAtMs: nowMs });
        return { invoiceId, status: 'rejected' as const };
      }

      // action === 'pay'
      if (uid !== toUid) throw new HttpsError('permission-denied', 'Hanya tertagih yang dapat membayar.');
      if (!payerCharSnap.exists || !recipientCharSnap.exists) {
        throw new HttpsError('not-found', 'Data karakter tidak ditemukan.');
      }
      const payerChar = payerCharSnap.data()!;
      const recipientChar = recipientCharSnap.data()!;
      assertNotJailedData(payerChar, payerSentSnap, nowMs, 'Kamu');
      assertNotP2pRestricted(payerChar, nowMs, 'Akunmu');

      const amount = Number(inv.amount || 0);
      const feeAmount = Math.max(0, Number(inv.feeAmount || 0));
      const netRecipient = Math.max(0, amount - feeAmount);

      await applyPairActivityCheckInTx(tx, db, pairCtx, {
        fromUid: toUid,
        toUid: fromUid,
        amount,
        kind: 'invoice_pay',
        nowMs,
        actorCharRef: payerCharRef,
        actorCharData: payerChar,
      });

      let nextPayerMoney = Number(payerChar.money || 0);
      let nextPayerBank = payerAccSnap.exists ? Number(payerAccSnap.data()!.balance || 0) : 0;

      if (source === 'bank') {
        if (!payerAccSnap.exists) {
          throw new HttpsError('failed-precondition', 'Kamu belum membuka rekening Bank Priangan.');
        }
        if (!recipientAccSnap.exists) {
          throw new HttpsError('failed-precondition', `${String(inv.fromName)} belum memiliki rekening bank.`);
        }
        if (nextPayerBank < amount) {
          throw new HttpsError('failed-precondition', 'Saldo rekening bank tidak cukup.');
        }
        nextPayerBank -= amount;
        const nextRecBank = Number(recipientAccSnap.data()!.balance || 0) + netRecipient;
        tx.update(payerAccRef, { balance: nextPayerBank, updatedAtMs: nowMs });
        tx.update(recipientAccRef, { balance: nextRecBank, updatedAtMs: nowMs });
      } else {
        if (nextPayerMoney < amount) {
          throw new HttpsError('failed-precondition', 'Uang tunai dompet tidak cukup.');
        }
        nextPayerMoney -= amount;
        const nextRecMoney = Number(recipientChar.money || 0) + netRecipient;
        tx.update(payerCharRef, { money: nextPayerMoney, updatedAt: now });
        tx.update(recipientCharRef, { money: nextRecMoney, updatedAt: now });

        appendTransaction(tx, db, toUid, {
          type: 'expense',
          category: 'p2p_invoice_pay',
          amount,
          balanceAfter: nextPayerMoney,
          description: `Bayar tagihan ke ${String(inv.fromName)}: ${String(inv.note || '')}`,
          nowMs,
        });
        appendTransaction(tx, db, fromUid, {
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
        applyTreasuryCredit(tx, db, treasurySnap, feeAmount, 'bank', nowMs);
      }
      appendLedger(tx, db, {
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
        status: 'paid' as const,
        amount,
        source,
        money: nextPayerMoney,
        bankBalance: nextPayerBank,
      };
    });

    return { ok: true, ...result };
  }
);

// 4. Buat Patungan (Split Bill)
export const createSplitBill = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const body = (request.data || {}) as {
      title?: unknown;
      totalAmount?: unknown;
      memberUids?: unknown;
    };

    let cleanTitle: string;
    try {
      cleanTitle = sanitizeAndFilterMessage(body.title, {
        maxLength: 60,
        blockLinks: true,
        rejectAnyLink: true,
      });
    } catch (err) {
      throw new HttpsError('invalid-argument', (err as Error).message || 'Judul patungan tidak valid.');
    }
    if (cleanTitle.length < 3) {
      throw new HttpsError('invalid-argument', 'Judul patungan minimal 3 karakter.');
    }

    const totalAmount = Number(body.totalAmount);
    const rawMembers = Array.isArray(body.memberUids) ? body.memberUids : [];
    const candidateUids = Array.from(
      new Set(
        [uid, ...rawMembers.map((x) => (typeof x === 'string' ? x.trim() : ''))].filter((x) =>
          SAFE_P2P_ID_RE.test(x)
        )
      )
    );

    if (
      candidateUids.length < P2P_CONFIG.splitBill.minParticipants ||
      candidateUids.length > P2P_CONFIG.splitBill.maxParticipants
    ) {
      throw new HttpsError(
        'invalid-argument',
        `Peserta patungan harus ${P2P_CONFIG.splitBill.minParticipants}–${P2P_CONFIG.splitBill.maxParticipants} warga.`
      );
    }

    const nowMs = Date.now();
    const splitId = `spl_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
    const splitRef = db.collection('p2p_split_bills').doc(splitId);
    const myCharRef = db.collection('characters').doc(uid);
    const mySentRef = db.collection('sentences').doc(uid);
    const activeSplitsQuery = db
      .collection('p2p_split_bills')
      .where('creatorUid', '==', uid)
      .where('status', '==', 'open')
      .limit(P2P_CONFIG.maxActiveSplitBills + 1);

    const otherUids = candidateUids.filter((id) => id !== uid);

    const result = await db.runTransaction(async (tx) => {
      const [myCharSnap, mySentSnap, activeSplitsSnap, ...otherSnaps] = await Promise.all([
        tx.get(myCharRef),
        tx.get(mySentRef),
        tx.get(activeSplitsQuery),
        ...otherUids.flatMap((oid) => [
          tx.get(db.collection('characters').doc(oid)),
          tx.get(db.collection('blocks').doc(uid).collection('blocked').doc(oid)),
          tx.get(db.collection('blocks').doc(oid).collection('blocked').doc(uid)),
        ]),
      ]);

      if (!myCharSnap.exists) throw new HttpsError('not-found', 'Karakter belum dibuat.');
      const myChar = myCharSnap.data()!;
      assertNotJailedData(myChar, mySentSnap, nowMs, 'Kamu');
      assertP2pCooldown(myChar, nowMs);

      const activeCount = activeSplitsSnap.docs.filter(
        (d) => Number(d.data().expiresAtMs || 0) > nowMs
      ).length;
      if (activeCount >= P2P_CONFIG.maxActiveSplitBills) {
        throw new HttpsError(
          'failed-precondition',
          `Maksimal ${P2P_CONFIG.maxActiveSplitBills} patungan aktif.`
        );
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
          throw new HttpsError('not-found', 'Salah satu peserta patungan tidak ditemukan.');
        }
        if (myBlkSnap.exists || theirBlkSnap.exists) {
          throw new HttpsError('failed-precondition', 'Ada peserta yang memiliki status blokir.');
        }
        const oData = oCharSnap.data()!;
        memberInputs.push({
          uid: oid,
          name: String(oData.name || 'Warga'),
          ...(oData.username ? { username: String(oData.username) } : {}),
        });
      }

      const shareRes = computeSplitBillShares(totalAmount, memberInputs, uid);
      if (!shareRes.ok) {
        throw new HttpsError('invalid-argument', shareRes.error);
      }

      const sharesMap: Record<
        string,
        {
          uid: string;
          name: string;
          username?: string;
          amount: number;
          status: 'paid' | 'pending' | 'rejected';
          paidAtMs: number | null;
          source: 'wallet' | 'bank' | null;
        }
      > = {};

      let creatorShareAmount = 0;
      for (const s of shareRes.shares) {
        if (s.isCreator) creatorShareAmount = s.amount;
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
        expiresAtMs: nowMs + P2P_CONFIG.splitBill.expireMs,
        updatedAtMs: nowMs,
      };

      tx.set(splitRef, docPayload);
      tx.update(myCharRef, { p2pLastActionAtMs: nowMs, updatedAt: Timestamp.fromMillis(nowMs) });

      return { splitBill: docPayload };
    });

    return { ok: true, ...result };
  }
);

// 5. Respon Patungan (Bayar Porsi / Tolak / Batalkan)
export const respondSplitBill = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const body = (request.data || {}) as {
      splitId?: unknown;
      action?: unknown;
      source?: unknown;
    };

    const splitId = typeof body.splitId === 'string' ? body.splitId.trim() : '';
    const action = body.action === 'pay' || body.action === 'reject' || body.action === 'cancel' ? body.action : null;
    const source: 'wallet' | 'bank' = body.source === 'bank' ? 'bank' : 'wallet';

    if (!SAFE_P2P_ID_RE.test(splitId) || !action) {
      throw new HttpsError('invalid-argument', 'Permintaan respon patungan tidak valid.');
    }

    const nowMs = Date.now();
    const now = Timestamp.fromMillis(nowMs);
    const splitRef = db.collection('p2p_split_bills').doc(splitId);

    const preSnap = await splitRef.get();
    if (!preSnap.exists) throw new HttpsError('not-found', 'Patungan tidak ditemukan.');
    const preData = preSnap.data()!;
    const creatorUid = String(preData.creatorUid);
    const members = Array.isArray(preData.memberUids) ? (preData.memberUids as string[]) : [];
    if (!members.includes(uid)) {
      throw new HttpsError('permission-denied', 'Kamu bukan peserta patungan ini.');
    }

    const myCharRef = db.collection('characters').doc(uid);
    const creatorCharRef = db.collection('characters').doc(creatorUid);
    const mySentRef = db.collection('sentences').doc(uid);
    const myAccRef = db.collection('accounts').doc(uid);
    const creatorAccRef = db.collection('accounts').doc(creatorUid);

    const result = await db.runTransaction(async (tx) => {
      const [splitSnap, myCharSnap, creatorCharSnap, mySentSnap, myAccSnap, creatorAccSnap] =
        await Promise.all([
          tx.get(splitRef),
          tx.get(myCharRef),
          tx.get(creatorCharRef),
          tx.get(mySentRef),
          tx.get(myAccRef),
          tx.get(creatorAccRef),
        ]);

      if (!splitSnap.exists) throw new HttpsError('not-found', 'Patungan tidak ditemukan.');
      const split = splitSnap.data()!;
      if (split.status !== 'open') {
        throw new HttpsError('failed-precondition', `Patungan sudah berstatus ${String(split.status)}.`);
      }
      if (nowMs > Number(split.expiresAtMs || 0)) {
        tx.update(splitRef, { status: 'expired', updatedAtMs: nowMs });
        throw new HttpsError('failed-precondition', 'Patungan sudah kedaluwarsa.');
      }

      const shares = { ...(split.shares || {}) } as Record<
        string,
        {
          uid: string;
          name: string;
          username?: string;
          amount: number;
          status: 'paid' | 'pending' | 'rejected';
          paidAtMs: number | null;
          source: 'wallet' | 'bank' | null;
        }
      >;

      if (action === 'cancel') {
        if (uid !== creatorUid) {
          throw new HttpsError('permission-denied', 'Hanya pembuat patungan yang dapat membatalkan.');
        }
        const othersPaid = Object.values(shares).some((s) => s.uid !== creatorUid && s.status === 'paid');
        if (othersPaid) {
          throw new HttpsError(
            'failed-precondition',
            'Tidak dapat membatalkan patungan karena sudah ada peserta lain yang membayar.'
          );
        }
        tx.update(splitRef, { status: 'cancelled', updatedAtMs: nowMs });
        return { splitId, status: 'cancelled' as const };
      }

      const myShare = shares[uid];
      if (!myShare || uid === creatorUid) {
        throw new HttpsError('failed-precondition', 'Porsi patungan Anda tidak ditemukan atau sudah dicatat.');
      }
      if (myShare.status !== 'pending') {
        throw new HttpsError('failed-precondition', `Porsi Anda sudah berstatus ${myShare.status}.`);
      }

      if (action === 'reject') {
        shares[uid] = { ...myShare, status: 'rejected', paidAtMs: null, source: null };
        tx.update(splitRef, { shares, updatedAtMs: nowMs });
        return { splitId, status: 'open' as const, myStatus: 'rejected' as const };
      }

      // action === 'pay'
      if (!myCharSnap.exists || !creatorCharSnap.exists) {
        throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
      }
      const myChar = myCharSnap.data()!;
      const creatorChar = creatorCharSnap.data()!;
      assertNotJailedData(myChar, mySentSnap, nowMs, 'Kamu');

      const shareAmount = Number(myShare.amount || 0);
      let nextMyMoney = Number(myChar.money || 0);
      let nextMyBank = myAccSnap.exists ? Number(myAccSnap.data()!.balance || 0) : 0;

      if (source === 'bank') {
        if (!myAccSnap.exists) throw new HttpsError('failed-precondition', 'Kamu belum punya rekening bank.');
        if (!creatorAccSnap.exists) {
          throw new HttpsError('failed-precondition', `${String(split.creatorName)} belum punya rekening bank.`);
        }
        if (nextMyBank < shareAmount) {
          throw new HttpsError('failed-precondition', 'Saldo rekening bank tidak cukup.');
        }
        nextMyBank -= shareAmount;
        const nextCreatorBank = Number(creatorAccSnap.data()!.balance || 0) + shareAmount;
        tx.update(myAccRef, { balance: nextMyBank, updatedAtMs: nowMs });
        tx.update(creatorAccRef, { balance: nextCreatorBank, updatedAtMs: nowMs });
      } else {
        if (nextMyMoney < shareAmount) {
          throw new HttpsError('failed-precondition', 'Uang tunai dompet tidak cukup.');
        }
        nextMyMoney -= shareAmount;
        const nextCreatorMoney = Number(creatorChar.money || 0) + shareAmount;
        tx.update(myCharRef, { money: nextMyMoney, updatedAt: now });
        tx.update(creatorCharRef, { money: nextCreatorMoney, updatedAt: now });

        appendTransaction(tx, db, uid, {
          type: 'expense',
          category: 'p2p_split_pay',
          amount: shareAmount,
          balanceAfter: nextMyMoney,
          description: `Patungan "${String(split.title)}" ke ${String(split.creatorName)}`,
          nowMs,
        });
        appendTransaction(tx, db, creatorUid, {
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

      appendLedger(tx, db, {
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
        myStatus: 'paid' as const,
        amount: shareAmount,
        money: nextMyMoney,
        bankBalance: nextMyBank,
      };
    });

    return { ok: true, ...result };
  }
);

// 6. Kirim Hadiah (Uang Tunai &/atau Barang Inventaris)
export const sendPlayerGift = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    const { uid } = requireGoogleAuth(request);
    const body = (request.data || {}) as {
      targetUid?: unknown;
      targetUsername?: unknown;
      moneyAmount?: unknown;
      items?: unknown;
      note?: unknown;
    };

    const rawMoney = Number(body.moneyAmount || 0);
    let moneyAmount = 0;
    if (rawMoney !== 0) {
      const moneyRes = parsePositiveRupiah(
        rawMoney,
        P2P_CONFIG.gift.minMoney,
        P2P_CONFIG.gift.maxMoney,
        'Nominal hadiah'
      );
      if (!moneyRes.ok) throw new HttpsError('invalid-argument', moneyRes.error);
      moneyAmount = moneyRes.amount;
    }

    const itemsRes = normalizeP2pItemEntries(
      body.items,
      P2P_CONFIG.gift.maxItemStacks,
      P2P_CONFIG.gift.maxItemQtyPerStack
    );
    if (!itemsRes.ok) throw new HttpsError('invalid-argument', itemsRes.error);
    if (moneyAmount === 0 && itemsRes.items.length === 0) {
      throw new HttpsError('invalid-argument', 'Pilih minimal uang tunai atau barang untuk dikirim sebagai hadiah.');
    }

    const noteRes = sanitizeP2pNote(body.note);
    if (!noteRes.ok) throw new HttpsError('invalid-argument', noteRes.error);

    const targetUid = await resolveTargetUid(uid, body.targetUid, body.targetUsername);
    const nowMs = Date.now();
    const now = Timestamp.fromMillis(nowMs);
    const giftId = `gft_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;

    const senderCharRef = db.collection('characters').doc(uid);
    const targetCharRef = db.collection('characters').doc(targetUid);
    const senderSentRef = db.collection('sentences').doc(uid);
    const targetSentRef = db.collection('sentences').doc(targetUid);
    const myBlockRef = db.collection('blocks').doc(uid).collection('blocked').doc(targetUid);
    const theirBlockRef = db.collection('blocks').doc(targetUid).collection('blocked').doc(uid);
    const giftRef = db.collection('p2p_gifts').doc(giftId);

    const result = await db.runTransaction(async (tx) => {
      const [
        senderCharSnap,
        targetCharSnap,
        senderSentSnap,
        targetSentSnap,
        myBlockSnap,
        theirBlockSnap,
        senderInvMap,
        targetInvMap,
        pairCtx,
      ] = await Promise.all([
        tx.get(senderCharRef),
        tx.get(targetCharRef),
        tx.get(senderSentRef),
        tx.get(targetSentRef),
        tx.get(myBlockRef),
        tx.get(theirBlockRef),
        readInventorySlotsForItems(tx, uid, itemsRes.items),
        readRecipientInventoryDocs(
          tx,
          targetUid,
          itemsRes.items.map((x) => x.itemId)
        ),
        readPairStatInTx(tx, db, uid, targetUid),
      ]);

      if (!senderCharSnap.exists) throw new HttpsError('not-found', 'Karakter belum dibuat.');
      if (!targetCharSnap.exists) throw new HttpsError('not-found', 'Warga penerima tidak ditemukan.');
      if (myBlockSnap.exists || theirBlockSnap.exists) {
        throw new HttpsError('failed-precondition', 'Hadiah ditolak karena ada status blokir.');
      }

      const senderChar = senderCharSnap.data()!;
      const targetChar = targetCharSnap.data()!;
      assertNotJailedData(senderChar, senderSentSnap, nowMs, 'Kamu');
      assertNotJailedData(targetChar, targetSentSnap, nowMs, 'Penerima');
      assertNotP2pRestricted(senderChar, nowMs, 'Akunmu');
      assertP2pCooldown(senderChar, nowMs);

      const limits = getEffectiveP2pLimits(senderChar, nowMs);
      const daily = getDailyTracker(senderChar, nowMs);
      if (daily.giftCount + 1 > limits.maxDailyGifts) {
        throw new HttpsError(
          'failed-precondition',
          `Batas kirim hadiah harian (${limits.maxDailyGifts}x) tercapai.`
        );
      }
      if (moneyAmount > limits.maxTransferAmount) {
        throw new HttpsError(
          'failed-precondition',
          `Nominal hadiah tunai dibatasi maksimal Rp ${limits.maxTransferAmount.toLocaleString('id-ID')} untuk akun baru.`
        );
      }

      await applyPairActivityCheckInTx(tx, db, pairCtx, {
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
          throw new HttpsError('failed-precondition', 'Uang tunai dompet tidak cukup.');
        }
        nextSenderMoney -= moneyAmount;
        nextTargetMoney += moneyAmount;
      }

      const resolvedItems: StoredTradeItem[] = [];
      for (const reqItem of itemsRes.items) {
        const slot = senderInvMap.get(reqItem.itemId);
        if (!slot || slot.availableQty < reqItem.qty) {
          throw new HttpsError(
            'failed-precondition',
            `Stok ${slot?.name || reqItem.itemId} tidak cukup untuk dihadiahkan.`
          );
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
        debitInventorySlot(tx, senderInvMap.get(item.itemId)!, item.qty, nowMs);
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
        appendTransaction(tx, db, uid, {
          type: 'expense',
          category: 'p2p_gift_out',
          amount: moneyAmount,
          balanceAfter: nextSenderMoney,
          description: `Hadiah tunai ke ${targetName}`,
          nowMs,
        });
        appendTransaction(tx, db, targetUid, {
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

      appendLedger(tx, db, {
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
  }
);

// 7. Buat Ruang Barter / Trade Escrow 2-Arah
export const proposeP2pTrade = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const body = (request.data || {}) as {
      targetUid?: unknown;
      targetUsername?: unknown;
      note?: unknown;
    };

    const noteRes = sanitizeP2pNote(body.note);
    if (!noteRes.ok) throw new HttpsError('invalid-argument', noteRes.error);

    const targetUid = await resolveTargetUid(uid, body.targetUid, body.targetUsername);
    const nowMs = Date.now();
    const tradeId = `trd_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;

    const myCharRef = db.collection('characters').doc(uid);
    const targetCharRef = db.collection('characters').doc(targetUid);
    const mySentRef = db.collection('sentences').doc(uid);
    const targetSentRef = db.collection('sentences').doc(targetUid);
    const myBlockRef = db.collection('blocks').doc(uid).collection('blocked').doc(targetUid);
    const theirBlockRef = db.collection('blocks').doc(targetUid).collection('blocked').doc(uid);
    const activeTradesQuery = db
      .collection('p2p_trades')
      .where('uids', 'array-contains', uid)
      .where('status', '==', 'open')
      .limit(P2P_CONFIG.maxActiveTrades + 1);
    const tradeRef = db.collection('p2p_trades').doc(tradeId);

    const result = await db.runTransaction(async (tx) => {
      const [myCharSnap, targetCharSnap, mySentSnap, targetSentSnap, myBlockSnap, theirBlockSnap, activeTradesSnap] =
        await Promise.all([
          tx.get(myCharRef),
          tx.get(targetCharRef),
          tx.get(mySentRef),
          tx.get(targetSentRef),
          tx.get(myBlockRef),
          tx.get(theirBlockRef),
          tx.get(activeTradesQuery),
        ]);

      if (!myCharSnap.exists) throw new HttpsError('not-found', 'Karakter belum dibuat.');
      if (!targetCharSnap.exists) throw new HttpsError('not-found', 'Warga tujuan tidak ditemukan.');
      if (myBlockSnap.exists || theirBlockSnap.exists) {
        throw new HttpsError('failed-precondition', 'Trade diblokir karena status blokir.');
      }

      const myChar = myCharSnap.data()!;
      const targetChar = targetCharSnap.data()!;
      assertNotJailedData(myChar, mySentSnap, nowMs, 'Kamu');
      assertNotJailedData(targetChar, targetSentSnap, nowMs, 'Partner trade');
      assertNotP2pRestricted(myChar, nowMs, 'Akunmu');
      assertP2pCooldown(myChar, nowMs);

      const activeOpen = activeTradesSnap.docs.filter(
        (d) => Number(d.data().expiresAtMs || 0) > nowMs
      ).length;
      if (activeOpen >= P2P_CONFIG.maxActiveTrades) {
        throw new HttpsError(
          'failed-precondition',
          `Maksimal ${P2P_CONFIG.maxActiveTrades} sesi trade aktif bersamaan.`
        );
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
        expiresAtMs: nowMs + P2P_CONFIG.trade.expireMs,
        updatedAtMs: nowMs,
        completedAtMs: null,
      };

      tx.set(tradeRef, tradeDoc);
      tx.update(myCharRef, { p2pLastActionAtMs: nowMs, updatedAt: Timestamp.fromMillis(nowMs) });
      return { trade: tradeDoc };
    });

    return { ok: true, ...result };
  }
);

// 8. Ubah Penawaran Trade (Otomatis Reset Kedua Konfirmasi & Naikkan Revisi)
export const updateP2pTradeOffer = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const body = (request.data || {}) as {
      tradeId?: unknown;
      money?: unknown;
      items?: unknown;
    };

    const tradeId = typeof body.tradeId === 'string' ? body.tradeId.trim() : '';
    if (!SAFE_P2P_ID_RE.test(tradeId)) {
      throw new HttpsError('invalid-argument', 'ID trade tidak valid.');
    }

    const rawMoney = Number(body.money || 0);
    if (!Number.isFinite(rawMoney) || !Number.isInteger(rawMoney) || rawMoney < 0 || rawMoney > P2P_CONFIG.trade.maxMoneyPerSide) {
      throw new HttpsError(
        'invalid-argument',
        `Uang tawaran harus 0–Rp ${P2P_CONFIG.trade.maxMoneyPerSide.toLocaleString('id-ID')}.`
      );
    }

    const itemsRes = normalizeP2pItemEntries(
      body.items,
      P2P_CONFIG.trade.maxItemsPerSide,
      P2P_CONFIG.trade.maxItemQtyPerStack
    );
    if (!itemsRes.ok) throw new HttpsError('invalid-argument', itemsRes.error);

    const nowMs = Date.now();
    const tradeRef = db.collection('p2p_trades').doc(tradeId);
    const charRef = db.collection('characters').doc(uid);
    const sentRef = db.collection('sentences').doc(uid);

    const result = await db.runTransaction(async (tx) => {
      const [tradeSnap, charSnap, sentSnap, invMap] = await Promise.all([
        tx.get(tradeRef),
        tx.get(charRef),
        tx.get(sentRef),
        readInventorySlotsForItems(tx, uid, itemsRes.items),
      ]);

      if (!tradeSnap.exists) throw new HttpsError('not-found', 'Sesi trade tidak ditemukan.');
      if (!charSnap.exists) throw new HttpsError('not-found', 'Karakter tidak ditemukan.');

      assertNotJailedData(charSnap.data()!, sentSnap, nowMs, 'Kamu');

      const trade = tradeSnap.data()!;
      const uids = Array.isArray(trade.uids) ? (trade.uids as string[]) : [];
      if (!uids.includes(uid)) throw new HttpsError('permission-denied', 'Bukan sesi trade milikmu.');
      if (trade.status !== 'open') {
        throw new HttpsError('failed-precondition', `Sesi trade sudah ${String(trade.status)}.`);
      }
      if (nowMs > Number(trade.expiresAtMs || 0)) {
        tx.update(tradeRef, { status: 'expired', updatedAtMs: nowMs });
        throw new HttpsError('failed-precondition', 'Sesi trade sudah kedaluwarsa.');
      }

      const charMoney = Number(charSnap.data()!.money || 0);
      if (charMoney < rawMoney) {
        throw new HttpsError('failed-precondition', 'Uang tunai dompet tidak mencukupi penawaran ini.');
      }

      const resolvedItems: StoredTradeItem[] = [];
      for (const it of itemsRes.items) {
        const slot = invMap.get(it.itemId);
        if (!slot || slot.availableQty < it.qty) {
          throw new HttpsError(
            'failed-precondition',
            `Stok ${slot?.name || it.itemId} tidak mencukupi penawaran.`
          );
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
  }
);

// 9. Konfirmasi Trade (Kunci Revisi + Eksekusi Tukar Atomik Jika Kedua Pihak Mengunci)
export const confirmP2pTrade = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    const { uid } = requireGoogleAuth(request);
    const body = (request.data || {}) as { tradeId?: unknown; expectedRevision?: unknown };

    const tradeId = typeof body.tradeId === 'string' ? body.tradeId.trim() : '';
    const expectedRevision = Math.floor(Number(body.expectedRevision));
    if (!SAFE_P2P_ID_RE.test(tradeId) || !Number.isFinite(expectedRevision) || expectedRevision < 1) {
      throw new HttpsError('invalid-argument', 'Parameter konfirmasi trade tidak valid.');
    }

    const nowMs = Date.now();
    const now = Timestamp.fromMillis(nowMs);
    const tradeRef = db.collection('p2p_trades').doc(tradeId);

    const preSnap = await tradeRef.get();
    if (!preSnap.exists) throw new HttpsError('not-found', 'Sesi trade tidak ditemukan.');
    const preTrade = preSnap.data()!;
    const initUid = String(preTrade.initiatorUid);
    const partUid = String(preTrade.partnerUid);
    if (uid !== initUid && uid !== partUid) {
      throw new HttpsError('permission-denied', 'Bukan peserta trade ini.');
    }

    const preOffers = (preTrade.offers || {}) as Record<string, { money?: number; items?: StoredTradeItem[] }>;
    const initReqItems: P2pItemInput[] = (preOffers[initUid]?.items || []).map((x) => ({
      itemId: String(x.itemId),
      qty: Number(x.qty || 0),
    }));
    const partReqItems: P2pItemInput[] = (preOffers[partUid]?.items || []).map((x) => ({
      itemId: String(x.itemId),
      qty: Number(x.qty || 0),
    }));

    const result = await db.runTransaction(async (tx) => {
      const [
        tradeSnap,
        initCharSnap,
        partCharSnap,
        initSentSnap,
        partSentSnap,
        blkABSnap,
        blkBASnap,
        initSrcInv,
        partSrcInv,
        initDstInv,
        partDstInv,
        pairCtx,
      ] = await Promise.all([
        tx.get(tradeRef),
        tx.get(db.collection('characters').doc(initUid)),
        tx.get(db.collection('characters').doc(partUid)),
        tx.get(db.collection('sentences').doc(initUid)),
        tx.get(db.collection('sentences').doc(partUid)),
        tx.get(db.collection('blocks').doc(initUid).collection('blocked').doc(partUid)),
        tx.get(db.collection('blocks').doc(partUid).collection('blocked').doc(initUid)),
        readInventorySlotsForItems(tx, initUid, initReqItems),
        readInventorySlotsForItems(tx, partUid, partReqItems),
        readRecipientInventoryDocs(tx, initUid, partReqItems.map((x) => x.itemId)),
        readRecipientInventoryDocs(tx, partUid, initReqItems.map((x) => x.itemId)),
        readPairStatInTx(tx, db, initUid, partUid),
      ]);

      if (!tradeSnap.exists) throw new HttpsError('not-found', 'Sesi trade tidak ditemukan.');
      const trade = tradeSnap.data()!;
      if (trade.status !== 'open') {
        throw new HttpsError('failed-precondition', `Sesi trade sudah ${String(trade.status)}.`);
      }
      if (nowMs > Number(trade.expiresAtMs || 0)) {
        tx.update(tradeRef, { status: 'expired', updatedAtMs: nowMs });
        throw new HttpsError('failed-precondition', 'Sesi trade sudah kedaluwarsa.');
      }
      if (Number(trade.revision || 1) !== expectedRevision) {
        throw new HttpsError(
          'failed-precondition',
          'Isi penawaran baru saja berubah. Periksa ulang kesepakatan sebelum mengonfirmasi.'
        );
      }
      if (!initCharSnap.exists || !partCharSnap.exists) {
        throw new HttpsError('not-found', 'Karakter peserta trade tidak ditemukan.');
      }
      if (blkABSnap.exists || blkBASnap.exists) {
        throw new HttpsError('failed-precondition', 'Trade diblokir karena status blokir antar pemain.');
      }

      const initChar = initCharSnap.data()!;
      const partChar = partCharSnap.data()!;
      assertNotJailedData(initChar, initSentSnap, nowMs, String(trade.initiatorName || 'Pemrakarsa'));
      assertNotJailedData(partChar, partSentSnap, nowMs, String(trade.partnerName || 'Partner'));
      assertNotP2pRestricted(initChar, nowMs, String(trade.initiatorName || 'Pemrakarsa'));
      assertNotP2pRestricted(partChar, nowMs, String(trade.partnerName || 'Partner'));

      const offers = (trade.offers || {}) as Record<string, { money?: number; items?: StoredTradeItem[] }>;
      const initOffer = offers[initUid] || { money: 0, items: [] };
      const partOffer = offers[partUid] || { money: 0, items: [] };
      const initMoney = Math.max(0, Math.floor(Number(initOffer.money || 0)));
      const partMoney = Math.max(0, Math.floor(Number(partOffer.money || 0)));
      const initItems = Array.isArray(initOffer.items) ? initOffer.items : [];
      const partItems = Array.isArray(partOffer.items) ? partOffer.items : [];

      if (initMoney === 0 && partMoney === 0 && initItems.length === 0 && partItems.length === 0) {
        throw new HttpsError(
          'failed-precondition',
          'Minimal salah satu pihak harus menawarkan uang atau barang sebelum konfirmasi.'
        );
      }

      const prevConfirmed = Array.isArray(trade.confirmedUids) ? (trade.confirmedUids as string[]) : [];
      const nextConfirmed = Array.from(new Set([...prevConfirmed, uid]));

      // Jika baru 1 pihak yang mengonfirmasi, simpan lock sementara
      if (!nextConfirmed.includes(initUid) || !nextConfirmed.includes(partUid)) {
        tx.update(tradeRef, {
          confirmedUids: nextConfirmed,
          updatedAtMs: nowMs,
        });
        return { tradeId, status: 'open' as const, confirmedUids: nextConfirmed };
      }

      // Kedua pihak konfirmasi! Validasi penuh ulang kepemilikan & saldo sebelum pertukaran atomik
      const curInitMoney = Number(initChar.money || 0);
      const curPartMoney = Number(partChar.money || 0);
      if (curInitMoney < initMoney) {
        throw new HttpsError('failed-precondition', `Uang tunai ${String(trade.initiatorName)} tidak cukup.`);
      }
      if (curPartMoney < partMoney) {
        throw new HttpsError('failed-precondition', `Uang tunai ${String(trade.partnerName)} tidak cukup.`);
      }

      for (const item of initItems) {
        const slot = initSrcInv.get(item.itemId);
        if (!slot || slot.availableQty < item.qty) {
          throw new HttpsError(
            'failed-precondition',
            `Stok ${item.name} milik ${String(trade.initiatorName)} tidak mencukupi.`
          );
        }
      }
      for (const item of partItems) {
        const slot = partSrcInv.get(item.itemId);
        if (!slot || slot.availableQty < item.qty) {
          throw new HttpsError(
            'failed-precondition',
            `Stok ${item.name} milik ${String(trade.partnerName)} tidak mencukupi.`
          );
        }
      }

      if (initMoney > 0 || partMoney > 0) {
        applyPairActivityCheckInTx(tx, db, pairCtx, {
          fromUid: initMoney >= partMoney ? initUid : partUid,
          toUid: initMoney >= partMoney ? partUid : initUid,
          amount: Math.max(initMoney, partMoney),
          kind: 'trade',
          nowMs,
        });
      }

      // Eksekusi pertukaran barang dua arah
      for (const item of initItems) {
        debitInventorySlot(tx, initSrcInv.get(item.itemId)!, item.qty, nowMs);
        creditRecipientInventory(tx, partUid, partDstInv, item, nowMs);
      }
      for (const item of partItems) {
        debitInventorySlot(tx, partSrcInv.get(item.itemId)!, item.qty, nowMs);
        creditRecipientInventory(tx, initUid, initDstInv, item, nowMs);
      }

      // Eksekusi pertukaran uang bersih
      const nextInitMoney = curInitMoney - initMoney + partMoney;
      const nextPartMoney = curPartMoney - partMoney + initMoney;
      if (initMoney !== partMoney || initMoney > 0 || partMoney > 0) {
        tx.update(db.collection('characters').doc(initUid), { money: nextInitMoney, updatedAt: now });
        tx.update(db.collection('characters').doc(partUid), { money: nextPartMoney, updatedAt: now });
      }

      if (initMoney > 0) {
        appendTransaction(tx, db, initUid, {
          type: 'expense',
          category: 'p2p_trade_out',
          amount: initMoney,
          balanceAfter: nextInitMoney,
          description: `Trade dengan ${String(trade.partnerName)}`,
          nowMs,
        });
        appendTransaction(tx, db, partUid, {
          type: 'income',
          category: 'p2p_trade_in',
          amount: initMoney,
          balanceAfter: nextPartMoney,
          description: `Terima uang trade dari ${String(trade.initiatorName)}`,
          nowMs,
        });
        appendLedger(tx, db, {
          from: initUid,
          to: partUid,
          amount: initMoney,
          reason: 'p2p_trade_settlement',
          refId: tradeId,
          nowMs,
        });
      }
      if (partMoney > 0) {
        appendTransaction(tx, db, partUid, {
          type: 'expense',
          category: 'p2p_trade_out',
          amount: partMoney,
          balanceAfter: nextPartMoney,
          description: `Trade dengan ${String(trade.initiatorName)}`,
          nowMs,
        });
        appendTransaction(tx, db, initUid, {
          type: 'income',
          category: 'p2p_trade_in',
          amount: partMoney,
          balanceAfter: nextInitMoney,
          description: `Terima uang trade dari ${String(trade.partnerName)}`,
          nowMs,
        });
        appendLedger(tx, db, {
          from: partUid,
          to: initUid,
          amount: partMoney,
          reason: 'p2p_trade_settlement',
          refId: tradeId,
          nowMs,
        });
      }
      if (initMoney === 0 && partMoney === 0) {
        appendLedger(tx, db, {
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
        status: 'completed' as const,
        confirmedUids: nextConfirmed,
        money: uid === initUid ? nextInitMoney : nextPartMoney,
      };
    });

    return { ok: true, ...result };
  }
);

// 10. Batalkan Trade Escrow
export const cancelP2pTrade = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const body = (request.data || {}) as { tradeId?: unknown };
    const tradeId = typeof body.tradeId === 'string' ? body.tradeId.trim() : '';
    if (!SAFE_P2P_ID_RE.test(tradeId)) {
      throw new HttpsError('invalid-argument', 'ID trade tidak valid.');
    }

    const nowMs = Date.now();
    const tradeRef = db.collection('p2p_trades').doc(tradeId);
    const result = await db.runTransaction(async (tx) => {
      const tradeSnap = await tx.get(tradeRef);
      if (!tradeSnap.exists) throw new HttpsError('not-found', 'Sesi trade tidak ditemukan.');
      const trade = tradeSnap.data()!;
      const uids = Array.isArray(trade.uids) ? (trade.uids as string[]) : [];
      if (!uids.includes(uid)) throw new HttpsError('permission-denied', 'Bukan sesi trade milikmu.');
      if (trade.status !== 'open') {
        throw new HttpsError('failed-precondition', `Sesi trade sudah ${String(trade.status)}.`);
      }
      tx.update(tradeRef, { status: 'cancelled', updatedAtMs: nowMs });
      return { tradeId, status: 'cancelled' as const };
    });

    return { ok: true, ...result };
  }
);
