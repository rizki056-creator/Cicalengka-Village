import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  computeP2pInvoiceQuote,
  computeP2pLoanLateFee,
  computeP2pLoanSchedule,
  computeP2pTransferQuote,
  computePlayerGigQuote,
  computeSplitBillShares,
  evaluatePairFarmingRisk,
  getEffectiveP2pLimits,
  normalizeP2pItemEntries,
  P2P_CONFIG,
  sanitizeP2pNote,
  validatePartnershipSharePercent,
} from '../../../../functions/src/helpers/p2pEconomy';
import bankJson from '../../../../functions/src/config/bank.json';
import { getPhoneAppAccess, getPhoneAppById } from '../../ui/phone/appRegistry';
import { buildPhoneNotifications } from '../../ui/phone/notificationsHelper';
import { localSimulation, PREVIEW_SHOP_MENU, type LocalSimulationState } from '../localSimulation';

function setupAliceWithPeers() {
  localSimulation.reset();
  localSimulation.activateNewCharacter('uid_alice', {
    name: 'Teh Alice',
    username: 'alice.ccl',
    gender: 'perempuan',
    skinColor: '#e0ac69',
    hairColor: '#1e1b18',
    shirtColor: '#2563eb',
    pantsColor: '#1e293b',
  });
  localSimulation.setSocialDirectoryForTest([
    {
      uid: 'uid_bob',
      username: 'bob.ccl',
      characterName: 'Bob',
      money: 500_000,
      bankBalance: 1_000_000,
      inventory: [
        {
          id: 'kopi_ccl',
          uid: 'uid_bob',
          itemId: 'kopi_ccl',
          category: 'food',
          name: 'Kopi Tubruk Cicalengka',
          quantity: 3,
          updatedAtMs: 1000,
        },
      ],
    },
    {
      uid: 'uid_citra',
      username: 'citra.ccl',
      characterName: 'Citra',
      money: 400_000,
      bankBalance: 400_000,
      inventory: [],
    },
    {
      uid: 'uid_jailed',
      username: 'napi.ccl',
      characterName: 'Warga Ditahan',
      money: 100_000,
      isJailed: true,
    },
  ]);
}

describe('Ekonomi P2P Antar Pemain (Langkah 6)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T10:00:00+07:00'));
    localSimulation.reset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('menghitung quote transfer, tagihan, pembagian patungan ganjil, catatan, dan normalisasi barang', () => {
    const cashQuote = computeP2pTransferQuote(100_000, 'wallet');
    expect(cashQuote).toEqual({
      ok: true,
      amount: 100_000,
      fee: 0,
      totalDebit: 100_000,
    });

    const bankQuote = computeP2pTransferQuote(100_000, 'bank');
    expect(bankQuote.ok).toBe(true);
    if (bankQuote.ok) {
      expect(bankQuote.fee).toBe(
        Math.min(
          P2P_CONFIG.transfer.bankFeeMax,
          P2P_CONFIG.transfer.bankFeeFlat + Math.round(100_000 * P2P_CONFIG.transfer.bankFeeRate)
        )
      );
      expect(bankQuote.totalDebit).toBe(100_000 + bankQuote.fee);
    }

    const invQuote = computeP2pInvoiceQuote(200_000);
    expect(invQuote.ok).toBe(true);
    if (invQuote.ok) {
      expect(invQuote.fee).toBe(Math.round(200_000 * P2P_CONFIG.invoice.feeRate));
      expect(invQuote.netRecipient).toBe(200_000 - invQuote.fee);
    }

    // Pembagian ganjil 100.000 / 3 harus tepat berjumlah 100.000 dengan sisa di pembuat
    const splitRes = computeSplitBillShares(
      100_000,
      [
        { uid: 'uid_alice', name: 'Alice' },
        { uid: 'uid_bob', name: 'Bob' },
        { uid: 'uid_citra', name: 'Citra' },
      ],
      'uid_alice'
    );
    expect(splitRes.ok).toBe(true);
    if (splitRes.ok) {
      const sum = splitRes.shares.reduce((acc, s) => acc + s.amount, 0);
      expect(sum).toBe(100_000);
      const aliceShare = splitRes.shares.find((s) => s.uid === 'uid_alice')!;
      const bobShare = splitRes.shares.find((s) => s.uid === 'uid_bob')!;
      expect(aliceShare.amount).toBe(33_334);
      expect(bobShare.amount).toBe(33_333);
    }

    expect(() => {
      const n = sanitizeP2pNote('https://spam.id promo');
      expect(n.ok).toBe(false);
    }).not.toThrow();

    const norm = normalizeP2pItemEntries(
      [
        { itemId: 'nasi_goreng', qty: 2 },
        { itemId: 'nasi_goreng', qty: 3 },
      ],
      3,
      20
    );
    expect(norm).toEqual({ ok: true, items: [{ itemId: 'nasi_goreng', qty: 5 }] });
  });

  it('menjalankan transfer tunai & bank dengan biaya admin, idempotensi clientTxId, cooldown, dan batas harian', () => {
    setupAliceWithPeers();
    let state!: LocalSimulationState;
    const unsub = localSimulation.subscribe((s) => {
      state = s;
    });

    const initialMoney = state.character!.money;
    const resCash = localSimulation.transferMoney({
      targetUid: 'uid_bob',
      amount: 30_000,
      source: 'wallet',
      note: 'Bayar bakso',
      clientTxId: 'tx_dedup_1',
    });
    expect(resCash.ok).toBe(true);
    expect(resCash.fee).toBe(0);
    expect(state.character!.money).toBe(initialMoney - 30_000);
    expect(state.socialDirectory.find((p) => p.uid === 'uid_bob')?.money).toBe(530_000);

    // Replay clientTxId yang sama tidak memotong ulang saldo
    const replay = localSimulation.transferMoney({
      targetUid: 'uid_bob',
      amount: 30_000,
      source: 'wallet',
      clientTxId: 'tx_dedup_1',
    });
    expect(replay.deduped).toBe(true);
    expect(state.character!.money).toBe(initialMoney - 30_000);

    // Terlalu cepat tanpa tunggu cooldown -> gagal
    expect(() =>
      localSimulation.transferMoney({
        targetUid: 'uid_bob',
        amount: 10_000,
        source: 'wallet',
      })
    ).toThrow(/terlalu cepat/i);

    vi.advanceTimersByTime(P2P_CONFIG.cooldownMs + 100);

    // Buka rekening bank & setor untuk uji transfer bank
    localSimulation.openAccount(60_000);
    const bankBefore = state.bankAccount!.balance;
    const treasuryBefore = state.treasury.balance;

    vi.advanceTimersByTime(P2P_CONFIG.cooldownMs + 100);
    const resBank = localSimulation.transferMoney({
      targetUsername: 'bob.ccl',
      amount: 30_000,
      source: 'bank',
      note: 'Transfer rekening',
    });
    expect(resBank.ok).toBe(true);
    expect(resBank.fee).toBeGreaterThan(0);
    expect(state.bankAccount!.balance).toBe(bankBefore - 30_000 - resBank.fee);
    expect(state.treasury.balance).toBe(treasuryBefore + resBank.fee);

    // Tidak boleh transfer ke pemain ditahan
    vi.advanceTimersByTime(P2P_CONFIG.cooldownMs + 100);
    expect(() =>
      localSimulation.transferMoney({
        targetUid: 'uid_jailed',
        amount: 10_000,
        source: 'wallet',
      })
    ).toThrow(/tahanan/i);

    // Uji validasi nominal di atas batas per transaksi
    vi.advanceTimersByTime(P2P_CONFIG.cooldownMs + 100);
    expect(() =>
      localSimulation.transferMoney({
        targetUid: 'uid_bob',
        amount: P2P_CONFIG.transfer.maxAmount + 1,
        source: 'wallet',
      })
    ).toThrow(/maksimal/i);

    unsub();
  });

  it('memproses tagihan antar warga (buat, batal, bayar tunai/bank, tolak, dan kedaluwarsa)', () => {
    setupAliceWithPeers();
    let state!: LocalSimulationState;
    const unsub = localSimulation.subscribe((s) => {
      state = s;
    });

    // Buat tagihan keluar lalu batalkan
    const outRes = localSimulation.createP2pInvoice({
      targetUid: 'uid_bob',
      amount: 30_000,
      note: 'Beli bahan bangunan',
    });
    expect(outRes.invoice.status).toBe('pending');
    const cancelRes = localSimulation.respondP2pInvoice({
      invoiceId: outRes.invoice.id,
      action: 'cancel',
    });
    expect(cancelRes.status).toBe('cancelled');

    // Tagihan masuk dibayar tunai
    const in1 = localSimulation.injectIncomingP2pInvoiceForTest(
      { uid: 'uid_bob', name: 'Bob', username: 'bob.ccl' },
      40_000,
      'Jasa antar barang'
    );
    const moneyBefore = state.character!.money;
    const payRes = localSimulation.respondP2pInvoice({
      invoiceId: in1.id,
      action: 'pay',
      source: 'wallet',
    });
    expect(payRes.status).toBe('paid');
    expect(state.character!.money).toBe(moneyBefore - 40_000);

    // Bayar ulang dicegah
    expect(() =>
      localSimulation.respondP2pInvoice({ invoiceId: in1.id, action: 'pay', source: 'wallet' })
    ).toThrow(/sudah berstatus paid/i);

    // Tagihan masuk ditolak
    const in2 = localSimulation.injectIncomingP2pInvoiceForTest(
      { uid: 'uid_citra', name: 'Citra', username: 'citra.ccl' },
      25_000,
      'Tagihan salah'
    );
    const rejRes = localSimulation.respondP2pInvoice({ invoiceId: in2.id, action: 'reject' });
    expect(rejRes.status).toBe('rejected');

    // Tagihan kedaluwarsa
    const in3 = localSimulation.injectIncomingP2pInvoiceForTest(
      { uid: 'uid_bob', name: 'Bob', username: 'bob.ccl' },
      15_000,
      'Tagihan telat'
    );
    vi.advanceTimersByTime(P2P_CONFIG.invoice.expireMs + 1000);
    expect(() =>
      localSimulation.respondP2pInvoice({ invoiceId: in3.id, action: 'pay', source: 'wallet' })
    ).toThrow(/kedaluwarsa/i);

    unsub();
  });

  it('memproses patungan (split bill) hingga selesai otomatis saat semua peserta membayar', () => {
    setupAliceWithPeers();
    let state!: LocalSimulationState;
    const unsub = localSimulation.subscribe((s) => {
      state = s;
    });

    // Alice membuat patungan dengan Bob dan Citra
    const created = localSimulation.createSplitBill({
      title: 'Patungan Makan Siang',
      totalAmount: 90_000,
      memberUids: ['uid_alice', 'uid_bob', 'uid_citra'],
    });
    expect(created.splitBill.status).toBe('open');
    expect(created.splitBill.shares.uid_alice.status).toBe('paid');
    expect(created.splitBill.shares.uid_bob.status).toBe('pending');
    expect(created.splitBill.paidCount).toBe(1);

    // Alice dapat membatalkan selama belum ada peserta lain yang membayar
    const cancelled = localSimulation.respondSplitBill({
      splitId: created.splitBill.id,
      action: 'cancel',
    });
    expect(cancelled.status).toBe('cancelled');

    // Patungan masuk dari Bob (hanya Bob & Alice -> selesai otomatis saat Alice membayar)
    const incoming = localSimulation.injectIncomingSplitBillForTest(
      { uid: 'uid_bob', name: 'Bob', username: 'bob.ccl' },
      'Patungan Kopi',
      60_000,
      []
    );
    expect(incoming.shares.uid_alice.amount).toBe(30_000);
    const moneyBefore = state.character!.money;
    const paid = localSimulation.respondSplitBill({
      splitId: incoming.id,
      action: 'pay',
      source: 'wallet',
    });
    expect(paid.status).toBe('completed');
    expect(state.character!.money).toBe(moneyBefore - 30_000);

    unsub();
  });

  it('mengirim hadiah uang & barang inventaris dengan validasi stok dan kuota harian', () => {
    setupAliceWithPeers();
    let state!: LocalSimulationState;
    const unsub = localSimulation.subscribe((s) => {
      state = s;
    });

    const foodItem = PREVIEW_SHOP_MENU[0];
    localSimulation.buyFood(foodItem.id);
    localSimulation.buyFood(foodItem.id);
    const qtyBefore = state.inventory.find((i) => i.itemId === foodItem.id)?.quantity || 0;
    expect(qtyBefore).toBeGreaterThanOrEqual(2);

    const moneyBefore = state.character!.money;
    const giftRes = localSimulation.sendPlayerGift({
      targetUid: 'uid_bob',
      moneyAmount: 20_000,
      items: [{ itemId: foodItem.id, qty: 2 }],
      note: 'Traktiran!',
    });
    expect(giftRes.ok).toBe(true);
    expect(state.character!.money).toBe(moneyBefore - 20_000);
    expect(state.inventory.find((i) => i.itemId === foodItem.id)?.quantity || 0).toBe(qtyBefore - 2);
    expect(
      state.socialDirectory
        .find((p) => p.uid === 'uid_bob')
        ?.inventory?.find((i) => i.itemId === foodItem.id)?.quantity
    ).toBe(2);

    unsub();
  });

  it('menjalankan barter escrow dengan proteksi revisi, reset konfirmasi saat edit, dan pertukaran atomik', () => {
    setupAliceWithPeers();
    let state!: LocalSimulationState;
    const unsub = localSimulation.subscribe((s) => {
      state = s;
    });

    const foodItem = PREVIEW_SHOP_MENU[0];
    localSimulation.buyFood(foodItem.id);

    const proposed = localSimulation.proposeP2pTrade({
      targetUid: 'uid_bob',
      note: 'Tukar bekal & kopi',
    });
    const tradeId = proposed.trade.id;
    expect(proposed.trade.revision).toBe(1);

    // Alice menaruh 10.000 + 1 makanan -> revisi 2
    const upd1 = localSimulation.updateP2pTradeOffer({
      tradeId,
      money: 10_000,
      items: [{ itemId: foodItem.id, qty: 1 }],
    });
    expect(upd1.revision).toBe(2);

    // Bob menaruh 25.000 + 2 kopi -> revisi 3
    const rev3 = localSimulation.simulatePeerTradeOfferForTest(tradeId, 'uid_bob', 25_000, [
      {
        itemId: 'kopi_ccl',
        name: 'Kopi Tubruk Cicalengka',
        category: 'food',
        qty: 2,
      },
    ]);
    expect(rev3).toBe(3);

    // Alice mengonfirmasi revisi 3
    const conf1 = localSimulation.confirmP2pTrade({ tradeId, expectedRevision: 3 });
    expect(conf1.status).toBe('open');
    expect(conf1.confirmedUids).toEqual(['uid_alice']);

    // Bob tiba-tiba mengubah tawaran -> revisi 4 & confirmedUids direset kosong!
    const rev4 = localSimulation.simulatePeerTradeOfferForTest(tradeId, 'uid_bob', 5_000, [
      {
        itemId: 'kopi_ccl',
        name: 'Kopi Tubruk Cicalengka',
        category: 'food',
        qty: 1,
      },
    ]);
    expect(rev4).toBe(4);
    expect(state.p2pTrades.find((t) => t.id === tradeId)?.confirmedUids).toEqual([]);

    // Konfirmasi memakai revisi lama (3) harus ditolak!
    expect(() =>
      localSimulation.confirmP2pTrade({ tradeId, expectedRevision: 3 })
    ).toThrow(/berubah/i);

    // Kedua pihak mengonfirmasi revisi 4 -> pertukaran atomik selesai
    const aliceMoneyBefore = state.character!.money;
    const aliceFoodBefore = state.inventory.find((i) => i.itemId === foodItem.id)?.quantity || 0;
    const bobMoneyBefore = state.socialDirectory.find((p) => p.uid === 'uid_bob')!.money!;

    localSimulation.confirmP2pTrade({ tradeId, expectedRevision: 4 });
    const done = localSimulation.simulatePeerTradeConfirmForTest(tradeId, 'uid_bob');
    expect(done.status).toBe('completed');

    // Alice bayar 10.000, terima 5.000 -> netto -5.000 + dapat 1 kopi_ccl, kehilangan 1 foodItem
    expect(state.character!.money).toBe(aliceMoneyBefore - 10_000 + 5_000);
    expect(state.inventory.find((i) => i.itemId === 'kopi_ccl')?.quantity).toBe(1);
    expect(state.inventory.find((i) => i.itemId === foodItem.id)?.quantity || 0).toBe(
      aliceFoodBefore - 1
    );

    // Bob bayar 5.000, terima 10.000 -> netto +5.000 + dapat 1 foodItem, kopi_ccl berkurang 1
    const bobAfter = state.socialDirectory.find((p) => p.uid === 'uid_bob')!;
    expect(bobAfter.money).toBe(bobMoneyBefore - 5_000 + 10_000);
    expect(bobAfter.inventory?.find((i) => i.itemId === 'kopi_ccl')?.quantity).toBe(2);
    expect(bobAfter.inventory?.find((i) => i.itemId === foodItem.id)?.quantity).toBe(1);

    // Trade baru dapat dibatalkan dengan aman
    vi.advanceTimersByTime(P2P_CONFIG.cooldownMs + 100);
    const prop2 = localSimulation.proposeP2pTrade({ targetUid: 'uid_citra' });
    const canc = localSimulation.cancelP2pTrade(prop2.trade.id);
    expect(canc.status).toBe('cancelled');

    unsub();
  });

  it('mengirim notifikasi HP P2P dan mengunci aplikasi Pay & Trade saat tahanan atau berkendara', () => {
    setupAliceWithPeers();
    const inv = localSimulation.injectIncomingP2pInvoiceForTest(
      { uid: 'uid_bob', name: 'Bob', username: 'bob.ccl' },
      50_000,
      'Bayar mie ayam'
    );
    const sb = localSimulation.injectIncomingSplitBillForTest(
      { uid: 'uid_bob', name: 'Bob', username: 'bob.ccl' },
      'Patungan Villa',
      80_000,
      []
    );
    const tr = localSimulation.proposeP2pTrade({ targetUid: 'uid_bob', note: 'Barter' }).trade;

    let state!: LocalSimulationState;
    const unsub = localSimulation.subscribe((s) => {
      state = s;
    });
    unsub();

    const items = buildPhoneNotifications({
      character: state.character!,
      friendRequests: [],
      dmThreads: [],
      myGroupMemberships: [],
      bills: [],
      offers: [],
      vehicleNotifications: [],
      questLogs: [],
      p2pInvoices: [inv],
      p2pSplitBills: [sb],
      p2pTrades: [tr],
      isJailed: false,
      wantedLevel: 0,
      nowMs: Date.now() + 1000,
    });

    const p2pItems = items.filter((it) => it.category === 'p2p');
    expect(p2pItems.length).toBe(3);
    expect(p2pItems.every((it) => it.actionType === 'phone_p2p')).toBe(true);

    const p2pApp = getPhoneAppById('p2p')!;
    expect(p2pApp).toBeDefined();
    expect(
      getPhoneAppAccess(p2pApp, { isJailed: true, isDriving: false, isShiftLocked: false }).allowed
    ).toBe(false);
    expect(
      getPhoneAppAccess(p2pApp, { isJailed: false, isDriving: true, isShiftLocked: false }).allowed
    ).toBe(false);
    expect(
      getPhoneAppAccess(p2pApp, { isJailed: false, isDriving: false, isShiftLocked: false }).allowed
    ).toBe(true);
  });
});

describe('Ekonomi P2P Prioritas 2 & Anti-Penyalahgunaan (Langkah 7)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T10:00:00+07:00'));
    localSimulation.reset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('menghitung jadwal pinjaman P2P, denda terlambat, quote pekerjaan lepas, batas bagi hasil, dan deteksi farming bolak-balik', () => {
    const sched = computeP2pLoanSchedule(200_000, 0.1, 2);
    expect(sched.ok).toBe(true);
    if (sched.ok) {
      expect(sched.totalRepayable).toBe(220_000);
      expect(sched.installment).toBe(110_000);
    }

    const dueAtMs = 1_000_000;
    expect(computeP2pLoanLateFee(100_000, dueAtMs, dueAtMs + 1000, 'unpaid')).toBe(0);
    expect(
      computeP2pLoanLateFee(100_000, dueAtMs, dueAtMs + P2P_CONFIG.loan.graceMs + 5000, 'unpaid')
    ).toBe(Math.round(100_000 * P2P_CONFIG.loan.lateFeeRate));

    const gigQuote = computePlayerGigQuote(100_000);
    expect(gigQuote.ok).toBe(true);
    if (gigQuote.ok) {
      expect(gigQuote.platformFee).toBe(Math.round(100_000 * P2P_CONFIG.gig.platformFeeRate));
      expect(gigQuote.netPayout).toBe(100_000 - gigQuote.platformFee);
    }

    expect(validatePartnershipSharePercent(25, 20).ok).toBe(true);
    expect(validatePartnershipSharePercent(35, 20).ok).toBe(false);

    // Simulasi transaksi bolak-balik A->B->A->B->A mendeteksi closed_loop_farming
    let samples = [
      { fromUid: 'uid_a', toUid: 'uid_b', amount: 50_000, atMs: 10_000, kind: 'transfer' },
      { fromUid: 'uid_b', toUid: 'uid_a', amount: 50_000, atMs: 20_000, kind: 'transfer' },
      { fromUid: 'uid_a', toUid: 'uid_b', amount: 50_000, atMs: 30_000, kind: 'transfer' },
    ];
    const risk = evaluatePairFarmingRisk(samples, {
      fromUid: 'uid_b',
      toUid: 'uid_a',
      amount: 50_000,
      atMs: 40_000,
      kind: 'transfer',
    });
    expect(risk.flagged).toBe(true);
    expect(risk.shouldThrottle).toBe(true);
    expect(risk.reason).toBe('closed_loop_farming');
    samples = risk.nextSamples;
    expect(samples.length).toBe(4);
  });

  it('menjalankan pinjaman antar pemain (terima, cicil tepat waktu menaikkan skor kredit, dan lunasi penuh)', () => {
    setupAliceWithPeers();
    localSimulation.setCharacterCreatedAndShiftsForTest(Date.now() - 2 * 86_400_000, 5);
    let state!: LocalSimulationState;
    const unsub = localSimulation.subscribe((s) => {
      state = s;
    });

    const initialMoney = state.character!.money;
    const initialScore = state.character!.creditScore ?? bankJson.creditScore.defaultScore;
    const initialRep = state.character!.reputation ?? 50;

    // Bob menawarkan pinjaman Rp 200.000 bunga 10% (total Rp 220.000, 2 siklus)
    const incoming = localSimulation.injectIncomingP2pLoanForTest(
      { uid: 'uid_bob', name: 'Bob', username: 'bob.ccl' },
      200_000,
      0.1,
      2
    );
    expect(incoming.status).toBe('pending');

    const accRes = localSimulation.respondP2pLoan({ loanId: incoming.id, action: 'accept' });
    expect(accRes.status).toBe('active');
    expect(state.character!.money).toBe(initialMoney + 200_000);
    expect(state.socialDirectory.find((p) => p.uid === 'uid_bob')?.money).toBe(300_000);

    // Bayar cicilan pertama tepat waktu
    const pay1 = localSimulation.repayP2pLoan({ loanId: incoming.id, mode: 'installment', source: 'wallet' });
    expect(pay1.status).toBe('active');
    expect(pay1.lateFee).toBe(0);
    expect(pay1.remaining).toBe(110_000);
    expect(state.character!.creditScore).toBe(initialScore + P2P_CONFIG.loan.onTimeCreditBonus);
    expect(state.character!.reputation).toBe(
      Math.min(100, initialRep + P2P_CONFIG.loan.onTimeRepDelta)
    );

    // Lunasi sisa pinjaman
    const pay2 = localSimulation.repayP2pLoan({ loanId: incoming.id, mode: 'full', source: 'wallet' });
    expect(pay2.status).toBe('paid');
    expect(pay2.remaining).toBe(0);
    expect(state.character!.creditScore).toBe(
      initialScore + P2P_CONFIG.loan.onTimeCreditBonus * 2 + P2P_CONFIG.loan.paidOffCreditBonus
    );
    expect(state.socialDirectory.find((p) => p.uid === 'uid_bob')?.money).toBe(520_000);
    expect(state.ledger.some((l) => l.reason === 'p2p_loan_paid_off' && l.refId === incoming.id)).toBe(true);

    unsub();
  });

  it('menjalankan pekerjaan lepas (escrow tahan & refund batal, ambil order, lapor selesai, dan auto-release)', () => {
    setupAliceWithPeers();
    localSimulation.setCharacterCreatedAndShiftsForTest(Date.now() - 2 * 86_400_000, 5);
    let state!: LocalSimulationState;
    const unsub = localSimulation.subscribe((s) => {
      state = s;
    });

    const moneyStart = state.character!.money;
    const created = localSimulation.createPlayerGig({
      title: 'Kirim Paket ke Pasar',
      description: 'Bawa 2 kardus stok ke Ruko Blok A',
      category: 'antar_barang',
      reward: 50_000,
    });
    expect(created.gig.status).toBe('open');
    expect(created.gig.escrowHeld).toBe(50_000);
    expect(state.character!.money).toBe(moneyStart - 50_000);

    // Batalkan order terbuka -> refund penuh escrow
    const cancelled = localSimulation.resolvePlayerGig({ gigId: created.gig.id, action: 'cancel' });
    expect(cancelled.status).toBe('cancelled');
    expect(state.character!.money).toBe(moneyStart);

    // Order dari Bob diambil oleh Alice lalu diserahkan dan cair lewat auto-release
    const extGig = localSimulation.injectIncomingGigForTest(
      { uid: 'uid_bob', name: 'Bob', username: 'bob.ccl' },
      'Bantu Jaga Warung',
      100_000,
      'bantu_bisnis'
    );
    const acc = localSimulation.acceptPlayerGig(extGig.id);
    expect(acc.status).toBe('in_progress');

    const sub = localSimulation.submitPlayerGig({
      gigId: extGig.id,
      submissionNote: 'Shift dan stok sudah beres.',
    });
    expect(sub.status).toBe('submitted');

    // Sebelum masa tunggu review selesai, auto_release ditolak
    expect(() => localSimulation.resolvePlayerGig({ gigId: extGig.id, action: 'auto_release' })).toThrow(
      /tunggu tinjauan/i
    );

    vi.advanceTimersByTime(P2P_CONFIG.gig.reviewAutoReleaseMs + 1000);
    const treasuryBefore = state.treasury.balance;
    const repBefore = state.character!.reputation ?? 50;
    const paid = localSimulation.resolvePlayerGig({ gigId: extGig.id, action: 'auto_release' });
    expect(paid.status).toBe('completed');
    expect(state.character!.money).toBe(moneyStart + extGig.netPayout);
    expect(state.treasury.balance).toBe(treasuryBefore + extGig.platformFee);
    expect(state.character!.reputation).toBe(Math.min(100, repBefore + P2P_CONFIG.gig.completionRepDelta));

    unsub();
  });

  it('menjalankan kemitraan bisnis bagi hasil, rekrut @username, dan kas bersama (group saving)', () => {
    setupAliceWithPeers();
    localSimulation.setCharacterCreatedAndShiftsForTest(Date.now() - 2 * 86_400_000, 5);
    localSimulation.setCharacterMoneyForTest(1_000_000);
    let state!: LocalSimulationState;
    const unsub = localSimulation.subscribe((s) => {
      state = s;
    });

    // Sewa ruko & buka bisnis
    localSimulation.createLease('prop_ruko_pasar_1');
    const bizRes = localSimulation.createBusiness('warung', 'Warung Sunda Alice', 'prop_ruko_pasar_1', 200_000);
    const bizId = bizRes.business.id;

    // Rekrut karyawan langsung memakai @username
    const hired = localSimulation.hireEmployee(bizId, 'player', '@bob.ccl', 30_000, { roleTitle: 'Kasir' });
    expect(hired.name).toBe('Bob');

    // Ajukan kemitraan 25% ke @citra.ccl lalu terima
    const partRes = localSimulation.proposeBusinessPartnership({
      businessId: bizId,
      targetUsername: 'citra.ccl',
      roleTitle: 'Investor',
      sharePercent: 25,
    });
    expect(partRes.partnership.status).toBe('pending');
    const accepted = localSimulation.simulatePeerAcceptPartnershipForTest(partRes.partnership.id);
    expect(accepted.status).toBe('active');

    // Tarik laba Rp 100.000 (sisa kas 200.000 - 100.000 >= minReserveCash)
    const citraBefore = state.socialDirectory.find((p) => p.uid === 'uid_citra')!.money!;
    const aliceBefore = state.character!.money;
    const wd = localSimulation.withdrawBusinessProfit(bizId, 100_000);
    // Pajak usaha 8% = 8.000 -> net 92.000 -> mitra 25% = 23.000, pemilik = 69.000
    expect(wd.tax).toBe(8_000);
    expect(wd.partnerSharedTotal).toBe(23_000);
    expect(wd.netReceived).toBe(69_000);
    expect(state.character!.money).toBe(aliceBefore + 69_000);
    expect(state.socialDirectory.find((p) => p.uid === 'uid_citra')!.money).toBe(citraBefore + 23_000);

    // Kas bersama (Group Saving): buat, setor, dan cairkan
    const sav = localSimulation.createGroupSaving({
      title: 'Kas Piknik Kampung',
      targetAmount: 100_000,
      memberUids: ['uid_bob'],
    });
    localSimulation.contributeGroupSaving({ savingId: sav.saving.id, amount: 40_000 });
    const moneyBeforeOut = state.character!.money;
    const out = localSimulation.withdrawGroupSaving({ savingId: sav.saving.id, action: 'withdraw' });
    expect(out.status).toBe('withdrawn');
    expect(out.withdrawnAmount).toBe(40_000);
    expect(state.character!.money).toBe(moneyBeforeOut + 40_000);

    // Kas baru dibatalkan -> mengembalikan dana penyetor
    const sav2 = localSimulation.createGroupSaving({ title: 'Kas Batal', targetAmount: 50_000 });
    localSimulation.contributeGroupSaving({ savingId: sav2.saving.id, amount: 20_000 });
    const canc = localSimulation.withdrawGroupSaving({ savingId: sav2.saving.id, action: 'cancel' });
    expect(canc.status).toBe('cancelled');
    expect(state.character!.money).toBe(moneyBeforeOut + 40_000);

    unsub();
  });

  it('menegakkan batas akun baru, pembatasan otomatis dari 2 laporan warga berbeda, dan deteksi farming pasangan', () => {
    setupAliceWithPeers();
    let state!: LocalSimulationState;
    const unsub = localSimulation.subscribe((s) => {
      state = s;
    });

    // Akun baru (usia < 24 jam & shift < 3) mendapat limit ketat
    const limits = getEffectiveP2pLimits(state.character!, Date.now());
    expect(limits.isNewAccount).toBe(true);
    expect(limits.maxTransferAmount).toBe(P2P_CONFIG.newAccountLimits.maxTransferAmount);

    localSimulation.setCharacterMoneyForTest(2_000_000);
    expect(() =>
      localSimulation.transferMoney({
        targetUid: 'uid_bob',
        amount: P2P_CONFIG.newAccountLimits.maxTransferAmount + 10_000,
        source: 'wallet',
      })
    ).toThrow();

    // Loloskan syarat akun mapan agar bisa uji anti-farming & laporan komunitas
    localSimulation.setCharacterCreatedAndShiftsForTest(Date.now() - 2 * 86_400_000, 5);

    // 2 pelapor unik melaporkan Bob -> status autoRestricted & p2pAbuseFlags tercatat
    localSimulation.simulatePeerReportForTest('uid_citra', 'Citra', 'uid_bob', 'Escrow palsu');
    const repRes = localSimulation.reportP2pTransaction({
      targetUid: 'uid_bob',
      targetType: 'transfer',
      reason: 'Indikasi penipuan transfer',
    });
    expect(repRes.autoRestricted).toBe(true);
    expect(state.p2pAbuseFlags.some((f) => f.targetUid === 'uid_bob' && f.flagType === 'community_reports')).toBe(
      true
    );

    unsub();
  });
});
