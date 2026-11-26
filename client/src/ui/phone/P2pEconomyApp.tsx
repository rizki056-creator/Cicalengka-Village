import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  AtSign,
  Ban,
  Briefcase,
  Check,
  CheckCircle2,
  Coins,
  Flag,
  Gift,
  Handshake,
  Landmark,
  Package,
  PiggyBank,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import {
  computeP2pInvoiceQuote,
  computeP2pLoanSchedule,
  computeP2pTransferQuote,
  computePlayerGigQuote,
  computeSplitBillShares,
  getEffectiveP2pLimits,
  getWibDayKey,
  P2P_CONFIG,
} from '../../../../functions/src/helpers/p2pEconomy';
import {
  callAcceptPlayerGig,
  callCancelP2pTrade,
  callConfirmP2pTrade,
  callContributeGroupSaving,
  callCreateGroupSaving,
  callCreateP2pInvoice,
  callCreatePlayerGig,
  callCreateSplitBill,
  callProposeP2pLoan,
  callProposeP2pTrade,
  callRepayP2pLoan,
  callReportP2pTransaction,
  callResolvePlayerGig,
  callRespondBusinessPartnership,
  callRespondP2pInvoice,
  callRespondP2pLoan,
  callRespondSplitBill,
  callSearchPlayers,
  callSendPlayerGift,
  callSubmitPlayerGig,
  callTransferMoney,
  callUpdateP2pTradeOffer,
  callWithdrawGroupSaving,
} from '../../firebase/api';
import { formatRupiah } from '../../firebase/gameTime';
import type {
  ActivePhoneP2pTarget,
  BankAccountDoc,
  BusinessPartnershipDoc,
  CharacterDoc,
  FriendDoc,
  GroupSavingDoc,
  InventoryItemDoc,
  P2pGiftDoc,
  P2pInvoiceDoc,
  P2pLoanDoc,
  P2pReportTargetType,
  P2pSplitBillDoc,
  P2pTabId,
  P2pTradeDoc,
  PlayerGigCategory,
  PlayerGigDoc,
  PropertyDoc,
  UsernameLookupResult,
  VehicleDoc,
} from '../../types/game';

export interface P2pPeerChoice {
  uid: string;
  name: string;
  username?: string;
  hint?: string;
}

interface P2pEconomyAppProps {
  character: CharacterDoc;
  bankAccount: BankAccountDoc | null;
  inventory: InventoryItemDoc[];
  friends: FriendDoc[];
  onlinePlayers?: Array<{ uid: string; name: string; currentZone?: string }>;
  p2pInvoices: P2pInvoiceDoc[];
  p2pSplitBills: P2pSplitBillDoc[];
  p2pGifts: P2pGiftDoc[];
  p2pTrades: P2pTradeDoc[];
  p2pLoans?: P2pLoanDoc[];
  p2pGigs?: PlayerGigDoc[];
  businessPartnerships?: BusinessPartnershipDoc[];
  groupSavings?: GroupSavingDoc[];
  properties?: PropertyDoc[];
  vehicles?: VehicleDoc[];
  serverNowMs: number;
  readOnly?: boolean;
  initialTarget?: ActivePhoneP2pTarget | null;
  onConsumeTarget?: () => void;
  onNotify: (msg: string) => void;
}

const TAB_ITEMS: Array<{ id: P2pTabId; label: string; icon: React.ReactNode }> = [
  { id: 'transfer', label: 'Transfer', icon: <Send className="h-3.5 w-3.5" /> },
  { id: 'invoice', label: 'Tagihan', icon: <ReceiptText className="h-3.5 w-3.5" /> },
  { id: 'split', label: 'Patungan', icon: <Users className="h-3.5 w-3.5" /> },
  { id: 'gift', label: 'Hadiah', icon: <Gift className="h-3.5 w-3.5" /> },
  { id: 'trade', label: 'Trade', icon: <ArrowLeftRight className="h-3.5 w-3.5" /> },
  { id: 'loans', label: 'Pinjaman', icon: <Handshake className="h-3.5 w-3.5" /> },
  { id: 'gigs', label: 'Jasa', icon: <Briefcase className="h-3.5 w-3.5" /> },
  { id: 'savings', label: 'Kas Grup', icon: <PiggyBank className="h-3.5 w-3.5" /> },
];

const GIG_CATEGORY_LABELS: Record<PlayerGigCategory, string> = {
  antar_barang: 'Antar Barang',
  bantu_bisnis: 'Bantu Bisnis',
  jasa_renovasi: 'Renovasi & Dekor',
  umum: 'Jasa Umum',
};

const QUICK_AMOUNTS = [10_000, 50_000, 100_000, 250_000];

function statusBadgeStyle(status: string): string {
  switch (status) {
    case 'paid':
    case 'completed':
    case 'withdrawn':
      return 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200';
    case 'active':
    case 'in_progress':
    case 'submitted':
      return 'bg-sky-500/20 border-sky-400/40 text-sky-200';
    case 'pending':
    case 'open':
      return 'bg-amber-500/20 border-amber-400/40 text-amber-200';
    case 'rejected':
    case 'cancelled':
    case 'expired':
    case 'defaulted':
    case 'terminated':
      return 'bg-rose-500/20 border-rose-400/35 text-rose-200';
    default:
      return 'bg-white/10 border-white/20 text-slate-300';
  }
}

function statusLabel(status: string): string {
  switch (status) {
    case 'pending':
      return 'Menunggu';
    case 'open':
      return 'Terbuka';
    case 'active':
      return 'Aktif';
    case 'in_progress':
      return 'Dikerjakan';
    case 'submitted':
      return 'Siap Tinjau';
    case 'paid':
      return 'Lunas';
    case 'completed':
      return 'Selesai';
    case 'withdrawn':
      return 'Dicairkan';
    case 'defaulted':
      return 'Macet';
    case 'rejected':
      return 'Ditolak';
    case 'cancelled':
      return 'Dibatalkan';
    case 'terminated':
      return 'Diakhiri';
    case 'expired':
      return 'Kedaluwarsa';
    default:
      return status;
  }
}

export const P2pEconomyApp: React.FC<P2pEconomyAppProps> = ({
  character,
  bankAccount,
  inventory,
  friends,
  onlinePlayers = [],
  p2pInvoices,
  p2pSplitBills,
  p2pGifts,
  p2pTrades,
  p2pLoans = [],
  p2pGigs = [],
  businessPartnerships = [],
  groupSavings = [],
  properties = [],
  vehicles = [],
  serverNowMs,
  readOnly = false,
  initialTarget = null,
  onConsumeTarget,
  onNotify,
}) => {
  const [tab, setTab] = useState<P2pTabId>('transfer');
  const [selectedPeer, setSelectedPeer] = useState<P2pPeerChoice | null>(null);
  const [peerSearchInput, setPeerSearchInput] = useState('');
  const [peerSearching, setPeerSearching] = useState(false);
  const [peerSearchResults, setPeerSearchResults] = useState<UsernameLookupResult[] | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Tab 1: Transfer state
  const [transferSource, setTransferSource] = useState<'wallet' | 'bank'>('wallet');
  const [transferAmountStr, setTransferAmountStr] = useState('25000');
  const [transferNote, setTransferNote] = useState('');

  // Tab 2: Invoice state
  const [invoiceAmountStr, setInvoiceAmountStr] = useState('50000');
  const [invoiceNote, setInvoiceNote] = useState('');
  const [invoicePaySource, setInvoicePaySource] = useState<'wallet' | 'bank'>('wallet');

  // Tab 3: Split Bill state
  const [splitTitle, setSplitTitle] = useState('Patungan Nongkrong');
  const [splitTotalStr, setSplitTotalStr] = useState('60000');
  const [splitSelectedPeers, setSplitSelectedPeers] = useState<P2pPeerChoice[]>([]);
  const [splitPaySource, setSplitPaySource] = useState<'wallet' | 'bank'>('wallet');

  // Tab 4: Gift state
  const [giftMoneyStr, setGiftMoneyStr] = useState('0');
  const [giftNote, setGiftNote] = useState('');
  const [giftItemQtys, setGiftItemQtys] = useState<Record<string, number>>({});

  // Tab 5: Trade state
  const [tradeNote, setTradeNote] = useState('');
  const [selectedTradeId, setSelectedTradeId] = useState<string | null>(null);
  const [tradeDraftMoneyStr, setTradeDraftMoneyStr] = useState('0');
  const [tradeDraftItems, setTradeDraftItems] = useState<Record<string, number>>({});

  // Tab 6: Pinjaman P2P state
  const [loanMode, setLoanMode] = useState<'borrower_request' | 'lender_offer'>('borrower_request');
  const [loanPrincipalStr, setLoanPrincipalStr] = useState('100000');
  const [loanRatePctStr, setLoanRatePctStr] = useState('5');
  const [loanTermStr, setLoanTermStr] = useState('3');
  const [loanCollateralType, setLoanCollateralType] = useState<'none' | 'property' | 'vehicle'>('none');
  const [loanCollateralRefId, setLoanCollateralRefId] = useState('');
  const [loanCollateralNote, setLoanCollateralNote] = useState('');
  const [loanNote, setLoanNote] = useState('');
  const [loanPaySource, setLoanPaySource] = useState<'wallet' | 'bank'>('wallet');

  // Tab 7: Pekerjaan Lepas (Gigs) state
  const [gigTitle, setGigTitle] = useState('');
  const [gigCategory, setGigCategory] = useState<PlayerGigCategory>('antar_barang');
  const [gigRewardStr, setGigRewardStr] = useState('35000');
  const [gigDesc, setGigDesc] = useState('');
  const [gigSubmitNotes, setGigSubmitNotes] = useState<Record<string, string>>({});

  // Tab 8: Kas Grup state
  const [savingTitle, setSavingTitle] = useState('Kas Arisan Warga');
  const [savingTargetStr, setSavingTargetStr] = useState('300000');
  const [savingSelectedPeers, setSavingSelectedPeers] = useState<P2pPeerChoice[]>([]);
  const [savingDepositStrs, setSavingDepositStrs] = useState<Record<string, string>>({});

  // Anti-Abuse Report drawer state
  const [reportTarget, setReportTarget] = useState<{
    targetUid: string;
    targetName: string;
    targetType: P2pReportTargetType;
    targetRefId: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');

  useEffect(() => {
    if (!initialTarget) return;
    setTab(initialTarget.tab || 'transfer');
    if (initialTarget.peerUid) {
      setSelectedPeer({
        uid: initialTarget.peerUid,
        name: initialTarget.peerName || 'Warga',
        username: initialTarget.peerUsername,
      });
    }
    if (initialTarget.tab === 'trade' && initialTarget.refId) {
      setSelectedTradeId(initialTarget.refId);
    }
    onConsumeTarget?.();
  }, [initialTarget, onConsumeTarget]);

  const hasBank = Boolean(bankAccount);
  useEffect(() => {
    if (!hasBank) {
      if (transferSource === 'bank') setTransferSource('wallet');
      if (invoicePaySource === 'bank') setInvoicePaySource('wallet');
      if (splitPaySource === 'bank') setSplitPaySource('wallet');
      if (loanPaySource === 'bank') setLoanPaySource('wallet');
    }
  }, [hasBank, transferSource, invoicePaySource, splitPaySource, loanPaySource]);

  const quickPeers = useMemo<P2pPeerChoice[]>(() => {
    const map = new Map<string, P2pPeerChoice>();
    for (const f of friends) {
      if (f.friendUid === character.uid) continue;
      map.set(f.friendUid, {
        uid: f.friendUid,
        name: f.friendName,
        username: f.friendUsername,
        hint: 'Teman',
      });
    }
    for (const op of onlinePlayers) {
      if (!op.uid || op.uid === character.uid) continue;
      if (!map.has(op.uid)) {
        map.set(op.uid, {
          uid: op.uid,
          name: op.name,
          hint: op.currentZone ? `Online · ${op.currentZone}` : 'Online',
        });
      }
    }
    return Array.from(map.values());
  }, [friends, onlinePlayers, character.uid]);

  const aggregatedInventory = useMemo(() => {
    const map = new Map<string, { itemId: string; name: string; category: string; qty: number }>();
    for (const item of inventory) {
      const avail =
        item.category === 'furniture'
          ? Math.max(0, Number(item.quantity || 0) - Number(item.placedCount || 0))
          : Math.max(0, Number(item.quantity || 0));
      if (avail <= 0) continue;
      const existing = map.get(item.itemId);
      if (existing) {
        existing.qty += avail;
      } else {
        map.set(item.itemId, {
          itemId: item.itemId,
          name: item.name || item.itemId,
          category: item.category || 'misc',
          qty: avail,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [inventory]);

  const todayKey = useMemo(() => getWibDayKey(serverNowMs), [serverNowMs]);
  const transferUsedToday = useMemo(() => {
    const t = character.p2pDailyTracker;
    if (!t || t.dayKey !== todayKey) return 0;
    return Math.max(0, Number(t.transferTotal || 0));
  }, [character.p2pDailyTracker, todayKey]);
  const giftsUsedToday = useMemo(() => {
    const t = character.p2pDailyTracker;
    if (!t || t.dayKey !== todayKey) return 0;
    return Math.max(0, Number(t.giftCount || 0));
  }, [character.p2pDailyTracker, todayKey]);

  const effectiveLimits = useMemo(
    () => getEffectiveP2pLimits(character, serverNowMs),
    [character, serverNowMs]
  );

  const isP2pRestricted = (character.p2pRestrictedUntilMs || 0) > serverNowMs;

  const transferQuote = useMemo(() => {
    const num = Number(transferAmountStr.replace(/[^\d]/g, '') || 0);
    return computeP2pTransferQuote(num, transferSource, P2P_CONFIG, effectiveLimits.maxTransferAmount);
  }, [transferAmountStr, transferSource, effectiveLimits.maxTransferAmount]);

  const invoiceQuote = useMemo(() => {
    const num = Number(invoiceAmountStr.replace(/[^\d]/g, '') || 0);
    return computeP2pInvoiceQuote(num);
  }, [invoiceAmountStr]);

  const loanScheduleQuote = useMemo(() => {
    const principal = Number(loanPrincipalStr.replace(/[^\d]/g, '') || 0);
    const rateDecimal = Math.max(0, Number(loanRatePctStr || 0)) / 100;
    const term = Math.floor(Number(loanTermStr || 0));
    return computeP2pLoanSchedule(
      principal,
      rateDecimal,
      term,
      P2P_CONFIG,
      loanMode === 'borrower_request' ? effectiveLimits.maxLoanPrincipal : undefined
    );
  }, [loanPrincipalStr, loanRatePctStr, loanTermStr, loanMode, effectiveLimits.maxLoanPrincipal]);

  const gigQuote = useMemo(() => {
    const num = Number(gigRewardStr.replace(/[^\d]/g, '') || 0);
    return computePlayerGigQuote(num, P2P_CONFIG, effectiveLimits.maxGigEscrow);
  }, [gigRewardStr, effectiveLimits.maxGigEscrow]);

  const splitPreview = useMemo(() => {
    const total = Number(splitTotalStr.replace(/[^\d]/g, '') || 0);
    const members = [
      { uid: character.uid, name: character.name, username: character.username },
      ...splitSelectedPeers.map((p) => ({ uid: p.uid, name: p.name, username: p.username })),
    ];
    return computeSplitBillShares(total, members, character.uid);
  }, [splitTotalStr, splitSelectedPeers, character.uid, character.name, character.username]);

  const incomingInvoices = useMemo(
    () =>
      p2pInvoices
        .filter((inv) => inv.toUid === character.uid)
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)),
    [p2pInvoices, character.uid]
  );

  const outgoingInvoices = useMemo(
    () =>
      p2pInvoices
        .filter((inv) => inv.fromUid === character.uid)
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)),
    [p2pInvoices, character.uid]
  );

  const sortedSplitBills = useMemo(
    () => [...p2pSplitBills].sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)),
    [p2pSplitBills]
  );

  const sortedGifts = useMemo(
    () => [...p2pGifts].sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)).slice(0, 15),
    [p2pGifts]
  );

  const sortedTrades = useMemo(
    () => [...p2pTrades].sort((a, b) => (b.updatedAtMs || b.createdAtMs || 0) - (a.updatedAtMs || a.createdAtMs || 0)),
    [p2pTrades]
  );

  const activeTrade = useMemo(
    () => sortedTrades.find((t) => t.id === selectedTradeId) || null,
    [sortedTrades, selectedTradeId]
  );

  // Sync draft when switching trade room or when our server offer changes externally
  useEffect(() => {
    if (!activeTrade) return;
    const mySide = activeTrade.offers?.[character.uid];
    setTradeDraftMoneyStr(String(Math.max(0, Number(mySide?.money || 0))));
    const itemMap: Record<string, number> = {};
    for (const it of mySide?.items || []) {
      itemMap[it.itemId] = it.qty;
    }
    setTradeDraftItems(itemMap);
  }, [activeTrade?.id, activeTrade?.revision, character.uid]);

  const pendingInvoiceBadge = useMemo(
    () =>
      p2pInvoices.filter(
        (i) => i.toUid === character.uid && i.status === 'pending' && serverNowMs <= i.expiresAtMs
      ).length,
    [p2pInvoices, character.uid, serverNowMs]
  );

  const pendingSplitBadge = useMemo(
    () =>
      p2pSplitBills.filter(
        (sb) =>
          sb.status === 'open' &&
          serverNowMs <= sb.expiresAtMs &&
          sb.shares?.[character.uid]?.status === 'pending'
      ).length,
    [p2pSplitBills, character.uid, serverNowMs]
  );

  const openTradeBadge = useMemo(
    () =>
      p2pTrades.filter(
        (t) =>
          t.status === 'open' &&
          serverNowMs <= t.expiresAtMs &&
          !t.confirmedUids?.includes(character.uid)
      ).length,
    [p2pTrades, character.uid, serverNowMs]
  );

  const pendingLoanBadge = useMemo(() => {
    const loanCount = p2pLoans.filter(
      (l) =>
        (l.status === 'pending' && serverNowMs <= l.expiresAtMs && l.proposerUid !== character.uid) ||
        ((l.status === 'active' || l.status === 'defaulted') &&
          l.borrowerUid === character.uid &&
          (l.status === 'defaulted' || (l.nextDueAtMs !== null && serverNowMs > l.nextDueAtMs)))
    ).length;
    const partCount = businessPartnerships.filter(
      (p) => p.status === 'pending' && serverNowMs <= p.expiresAtMs && p.partnerUid === character.uid
    ).length;
    return loanCount + partCount;
  }, [p2pLoans, businessPartnerships, character.uid, serverNowMs]);

  const activeGigBadge = useMemo(
    () =>
      p2pGigs.filter(
        (g) =>
          (g.status === 'submitted' && g.posterUid === character.uid) ||
          (g.status === 'in_progress' && g.workerUid === character.uid)
      ).length,
    [p2pGigs, character.uid]
  );

  const ownedCollateralProps = useMemo(
    () => properties.filter((p) => p.ownerId === character.uid),
    [properties, character.uid]
  );

  const ownedCollateralVehicles = useMemo(
    () => vehicles.filter((v) => v.ownerId === character.uid),
    [vehicles, character.uid]
  );

  const sortedLoans = useMemo(
    () =>
      [...p2pLoans].sort(
        (a, b) => (b.updatedAtMs || b.createdAtMs || 0) - (a.updatedAtMs || a.createdAtMs || 0)
      ),
    [p2pLoans]
  );

  const sortedPartnerships = useMemo(
    () =>
      [...businessPartnerships].sort(
        (a, b) => (b.updatedAtMs || b.createdAtMs || 0) - (a.updatedAtMs || a.createdAtMs || 0)
      ),
    [businessPartnerships]
  );

  const openMarketGigs = useMemo(
    () =>
      p2pGigs
        .filter((g) => g.status === 'open' && serverNowMs <= g.expiresAtMs && g.posterUid !== character.uid)
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)),
    [p2pGigs, serverNowMs, character.uid]
  );

  const myGigs = useMemo(
    () =>
      p2pGigs
        .filter((g) => g.posterUid === character.uid || g.workerUid === character.uid)
        .sort((a, b) => (b.updatedAtMs || b.createdAtMs || 0) - (a.updatedAtMs || a.createdAtMs || 0)),
    [p2pGigs, character.uid]
  );

  const sortedGroupSavings = useMemo(
    () =>
      [...groupSavings].sort(
        (a, b) => (b.updatedAtMs || b.createdAtMs || 0) - (a.updatedAtMs || a.createdAtMs || 0)
      ),
    [groupSavings]
  );

  const handleSearchPeers = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = peerSearchInput.trim().replace(/^@+/, '');
    if (clean.length < 2) {
      onNotify('Ketik minimal 2 karakter username untuk mencari.');
      return;
    }
    setPeerSearching(true);
    try {
      const res = await callSearchPlayers(clean);
      setPeerSearchResults((res.results || []).filter((r) => r.uid !== character.uid));
    } catch (err) {
      onNotify((err as Error).message || 'Gagal mencari warga.');
    } finally {
      setPeerSearching(false);
    }
  };

  const handleSendTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onNotify('Hentikan kendaraan terlebih dahulu untuk melakukan transfer.');
      return;
    }
    if (!selectedPeer) {
      onNotify('Pilih penerima transfer terlebih dahulu.');
      return;
    }
    if (!transferQuote.ok) {
      onNotify(transferQuote.error);
      return;
    }
    setBusyKey('transfer_send');
    try {
      const clientTxId = `trf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const res = await callTransferMoney({
        targetUid: selectedPeer.uid,
        amount: transferQuote.amount,
        source: transferSource,
        note: transferNote.trim() || undefined,
        clientTxId,
      });
      onNotify(
        `Berhasil mengirim ${formatRupiah(res.amount)} ke ${res.targetName}${
          res.fee > 0 ? ` (admin ${formatRupiah(res.fee)})` : ''
        }.`
      );
      setTransferNote('');
    } catch (err) {
      onNotify((err as Error).message || 'Transfer P2P gagal.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onNotify('Hentikan kendaraan terlebih dahulu.');
      return;
    }
    if (!selectedPeer) {
      onNotify('Pilih warga yang akan ditagih.');
      return;
    }
    if (!invoiceQuote.ok) {
      onNotify(invoiceQuote.error);
      return;
    }
    setBusyKey('invoice_create');
    try {
      await callCreateP2pInvoice({
        targetUid: selectedPeer.uid,
        amount: invoiceQuote.amount,
        note: invoiceNote.trim() || undefined,
      });
      onNotify(`Tagihan ${formatRupiah(invoiceQuote.amount)} dikirim ke ${selectedPeer.name}.`);
      setInvoiceNote('');
    } catch (err) {
      onNotify((err as Error).message || 'Gagal membuat tagihan.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRespondInvoice = async (invoice: P2pInvoiceDoc, action: 'pay' | 'reject' | 'cancel') => {
    if (readOnly) {
      onNotify('Hentikan kendaraan terlebih dahulu.');
      return;
    }
    setBusyKey(`inv_${invoice.id}_${action}`);
    try {
      await callRespondP2pInvoice({
        invoiceId: invoice.id,
        action,
        ...(action === 'pay' ? { source: invoicePaySource } : {}),
      });
      if (action === 'pay') {
        onNotify(`Tagihan ${formatRupiah(invoice.amount)} ke ${invoice.fromName} dibayar lunas!`);
      } else if (action === 'reject') {
        onNotify('Tagihan ditolak.');
      } else {
        onNotify('Tagihan dibatalkan.');
      }
    } catch (err) {
      onNotify((err as Error).message || 'Gagal memproses tagihan.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleSplitPeer = (peer: P2pPeerChoice) => {
    setSplitSelectedPeers((prev) => {
      const exists = prev.some((p) => p.uid === peer.uid);
      if (exists) return prev.filter((p) => p.uid !== peer.uid);
      if (prev.length >= P2P_CONFIG.splitBill.maxParticipants - 1) {
        onNotify(`Maksimal ${P2P_CONFIG.splitBill.maxParticipants} peserta termasuk Anda.`);
        return prev;
      }
      return [...prev, peer];
    });
  };

  const handleCreateSplitBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onNotify('Hentikan kendaraan terlebih dahulu.');
      return;
    }
    if (splitSelectedPeers.length === 0) {
      onNotify('Pilih minimal 1 teman/warga untuk patungan.');
      return;
    }
    if (!splitPreview.ok) {
      onNotify(splitPreview.error);
      return;
    }
    setBusyKey('split_create');
    try {
      await callCreateSplitBill({
        title: splitTitle.trim() || 'Patungan Warga',
        totalAmount: splitPreview.totalAmount,
        memberUids: [character.uid, ...splitSelectedPeers.map((p) => p.uid)],
      });
      onNotify(`Patungan "${splitTitle.trim() || 'Patungan Warga'}" dibuat!`);
      setSplitSelectedPeers([]);
    } catch (err) {
      onNotify((err as Error).message || 'Gagal membuat patungan.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRespondSplit = async (splitId: string, action: 'pay' | 'reject' | 'cancel') => {
    if (readOnly) {
      onNotify('Hentikan kendaraan terlebih dahulu.');
      return;
    }
    setBusyKey(`sb_${splitId}_${action}`);
    try {
      const res = await callRespondSplitBill({
        splitId,
        action,
        ...(action === 'pay' ? { source: splitPaySource } : {}),
      });
      if (action === 'pay') {
        onNotify(
          res.status === 'completed'
            ? 'Bagian patungan Anda dibayar — patungan kini lunas semua!'
            : 'Bagian patungan Anda berhasil dibayar.'
        );
      } else if (action === 'reject') {
        onNotify('Anda menolak bagian patungan.');
      } else {
        onNotify('Patungan dibatalkan.');
      }
    } catch (err) {
      onNotify((err as Error).message || 'Gagal memproses patungan.');
    } finally {
      setBusyKey(null);
    }
  };

  const adjustItemStepper = (
    setter: React.Dispatch<React.SetStateAction<Record<string, number>>>,
    itemId: string,
    delta: number,
    maxAvailable: number,
    maxStacks: number,
    maxPerStack: number
  ) => {
    setter((prev) => {
      const current = prev[itemId] || 0;
      const nextVal = Math.max(0, Math.min(maxAvailable, maxPerStack, current + delta));
      const copy = { ...prev };
      if (nextVal === 0) {
        delete copy[itemId];
        return copy;
      }
      if (current === 0 && Object.keys(copy).length >= maxStacks) {
        onNotify(`Maksimal ${maxStacks} jenis barang sekaligus.`);
        return prev;
      }
      copy[itemId] = nextVal;
      return copy;
    });
  };

  const handleSendGift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onNotify('Hentikan kendaraan terlebih dahulu.');
      return;
    }
    if (!selectedPeer) {
      onNotify('Pilih penerima hadiah terlebih dahulu.');
      return;
    }
    const moneyAmount = Math.max(0, Number(giftMoneyStr.replace(/[^\d]/g, '') || 0));
    const items = Object.entries(giftItemQtys)
      .filter(([, qty]) => qty > 0)
      .map(([itemId, qty]) => ({ itemId, qty }));
    if (moneyAmount === 0 && items.length === 0) {
      onNotify('Isi nominal uang atau pilih minimal 1 barang untuk hadiah.');
      return;
    }
    setBusyKey('gift_send');
    try {
      await callSendPlayerGift({
        targetUid: selectedPeer.uid,
        moneyAmount,
        items,
        note: giftNote.trim() || undefined,
      });
      onNotify(`Hadiah dikirim ke ${selectedPeer.name}!`);
      setGiftMoneyStr('0');
      setGiftNote('');
      setGiftItemQtys({});
    } catch (err) {
      onNotify((err as Error).message || 'Gagal mengirim hadiah.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleProposeTrade = async () => {
    if (readOnly) {
      onNotify('Hentikan kendaraan terlebih dahulu.');
      return;
    }
    if (!selectedPeer) {
      onNotify('Pilih partner barter terlebih dahulu.');
      return;
    }
    setBusyKey('trade_propose');
    try {
      const res = await callProposeP2pTrade({
        targetUid: selectedPeer.uid,
        note: tradeNote.trim() || undefined,
      });
      setSelectedTradeId(res.trade.id);
      setTradeNote('');
      onNotify(`Ruang barter dibuka dengan ${selectedPeer.name}.`);
    } catch (err) {
      onNotify((err as Error).message || 'Gagal membuat ruang barter.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveTradeOffer = async () => {
    if (!activeTrade || readOnly) return;
    const money = Math.max(0, Number(tradeDraftMoneyStr.replace(/[^\d]/g, '') || 0));
    const items = Object.entries(tradeDraftItems)
      .filter(([, qty]) => qty > 0)
      .map(([itemId, qty]) => ({ itemId, qty }));
    setBusyKey(`trade_save_${activeTrade.id}`);
    try {
      const res = await callUpdateP2pTradeOffer({
        tradeId: activeTrade.id,
        money,
        items,
      });
      onNotify(`Tawaran diperbarui (Revisi #${res.revision}). Konfirmasi direset.`);
    } catch (err) {
      onNotify((err as Error).message || 'Gagal memperbarui tawaran trade.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmTrade = async () => {
    if (!activeTrade || readOnly) return;
    setBusyKey(`trade_confirm_${activeTrade.id}`);
    try {
      const res = await callConfirmP2pTrade({
        tradeId: activeTrade.id,
        expectedRevision: activeTrade.revision,
      });
      if (res.status === 'completed') {
        onNotify('Barter selesai! Uang dan barang telah ditukar secara atomik.');
      } else {
        onNotify('Tawaran dikunci & dikonfirmasi! Menunggu konfirmasi partner.');
      }
    } catch (err) {
      onNotify((err as Error).message || 'Gagal mengkonfirmasi trade.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCancelTrade = async (tradeId: string) => {
    if (readOnly) return;
    setBusyKey(`trade_cancel_${tradeId}`);
    try {
      await callCancelP2pTrade(tradeId);
      onNotify('Ruang barter dibatalkan.');
    } catch (err) {
      onNotify((err as Error).message || 'Gagal membatalkan trade.');
    } finally {
      setBusyKey(null);
    }
  };

  // --- Step 7 Handlers ---

  const handleProposeLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onNotify('Transaksi P2P dikunci sementara.');
      return;
    }
    if (!selectedPeer) {
      onNotify('Pilih warga lawan kontrak terlebih dahulu.');
      return;
    }
    if (!loanScheduleQuote.ok) {
      onNotify(loanScheduleQuote.error);
      return;
    }
    setBusyKey('loan_propose');
    try {
      await callProposeP2pLoan({
        targetUid: selectedPeer.uid,
        mode: loanMode,
        principal: loanScheduleQuote.principal,
        interestRate: loanScheduleQuote.interestRate,
        termCycles: loanScheduleQuote.termCycles,
        collateralType: loanCollateralType,
        ...(loanCollateralType !== 'none' && loanCollateralRefId
          ? { collateralRefId: loanCollateralRefId }
          : {}),
        collateralNote: loanCollateralNote.trim() || undefined,
        note: loanNote.trim() || undefined,
      });
      onNotify(
        loanMode === 'lender_offer'
          ? `Tawaran pinjaman ${formatRupiah(loanScheduleQuote.principal)} dikirim ke ${selectedPeer.name}.`
          : `Permintaan pinjaman ${formatRupiah(loanScheduleQuote.principal)} dikirim ke ${selectedPeer.name}.`
      );
      setLoanNote('');
      setLoanCollateralNote('');
    } catch (err) {
      onNotify((err as Error).message || 'Gagal mengajukan kontrak pinjaman P2P.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRespondLoan = async (loanId: string, action: 'accept' | 'reject' | 'cancel') => {
    if (readOnly) return;
    setBusyKey(`loan_${loanId}_${action}`);
    try {
      await callRespondP2pLoan({ loanId, action });
      if (action === 'accept') onNotify('Pinjaman P2P resmi aktif dan dana telah dicairkan!');
      else if (action === 'reject') onNotify('Kontrak pinjaman ditolak.');
      else onNotify('Pengajuan pinjaman dibatalkan.');
    } catch (err) {
      onNotify((err as Error).message || 'Gagal memproses kontrak pinjaman.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRepayLoan = async (loanId: string, mode: 'installment' | 'full') => {
    if (readOnly) return;
    setBusyKey(`loan_repay_${loanId}_${mode}`);
    try {
      const res = await callRepayP2pLoan({ loanId, mode, source: loanPaySource });
      onNotify(
        res.status === 'paid'
          ? `Pinjaman P2P LUNAS (${formatRupiah(res.paidAmount)})! Skor kredit: ${res.creditScore}.`
          : `Cicilan dibayar ${formatRupiah(res.paidAmount)}. Sisa pinjaman: ${formatRupiah(res.remaining)}.`
      );
    } catch (err) {
      onNotify((err as Error).message || 'Gagal membayar pinjaman P2P.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRespondPartnership = async (
    partnershipId: string,
    action: 'accept' | 'reject' | 'cancel' | 'terminate'
  ) => {
    if (readOnly) return;
    setBusyKey(`part_${partnershipId}_${action}`);
    try {
      await callRespondBusinessPartnership({ partnershipId, action });
      if (action === 'accept') onNotify('Selamat! Anda resmi bergabung sebagai mitra bagi hasil bisnis.');
      else if (action === 'reject') onNotify('Undangan kemitraan ditolak.');
      else if (action === 'cancel') onNotify('Undangan kemitraan dibatalkan.');
      else onNotify('Kemitraan bisnis diakhiri.');
    } catch (err) {
      onNotify((err as Error).message || 'Gagal memproses kemitraan.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateGig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    if (gigTitle.trim().length < 4) {
      onNotify('Judul pekerjaan lepas minimal 4 karakter.');
      return;
    }
    if (!gigQuote.ok) {
      onNotify(gigQuote.error);
      return;
    }
    setBusyKey('gig_create');
    try {
      await callCreatePlayerGig({
        title: gigTitle.trim(),
        description: gigDesc.trim() || undefined,
        category: gigCategory,
        reward: gigQuote.reward,
      });
      onNotify(`Order jasa "${gigTitle.trim()}" dipublikasikan (escrow ${formatRupiah(gigQuote.reward)}).`);
      setGigTitle('');
      setGigDesc('');
    } catch (err) {
      onNotify((err as Error).message || 'Gagal membuat order jasa.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleAcceptGig = async (gigId: string) => {
    if (readOnly) return;
    setBusyKey(`gig_accept_${gigId}`);
    try {
      await callAcceptPlayerGig(gigId);
      onNotify('Order jasa diambil! Selesaikan pekerjaan lalu kirim laporan selesai.');
    } catch (err) {
      onNotify((err as Error).message || 'Gagal mengambil order jasa.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSubmitGig = async (gigId: string) => {
    if (readOnly) return;
    setBusyKey(`gig_submit_${gigId}`);
    try {
      await callSubmitPlayerGig({
        gigId,
        submissionNote: (gigSubmitNotes[gigId] || '').trim() || undefined,
      });
      onNotify('Hasil pekerjaan dikirim untuk ditinjau pemberi order!');
    } catch (err) {
      onNotify((err as Error).message || 'Gagal mengirim laporan pekerjaan.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleResolveGig = async (
    gigId: string,
    action: 'approve' | 'cancel' | 'auto_release' | 'abandon'
  ) => {
    if (readOnly) return;
    setBusyKey(`gig_res_${gigId}_${action}`);
    try {
      await callResolvePlayerGig({ gigId, action });
      if (action === 'approve' || action === 'auto_release') {
        onNotify('Escrow dicairkan ke pekerja dan jasa dinyatakan selesai!');
      } else if (action === 'cancel') {
        onNotify('Order jasa dibatalkan dan dana escrow dikembalikan ke dompet.');
      } else {
        onNotify('Order jasa dilepas kembali ke bursa terbuka.');
      }
    } catch (err) {
      onNotify((err as Error).message || 'Gagal menyelesaikan aksi jasa.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleSavingPeer = (peer: P2pPeerChoice) => {
    setSavingSelectedPeers((prev) => {
      const exists = prev.some((p) => p.uid === peer.uid);
      if (exists) return prev.filter((p) => p.uid !== peer.uid);
      if (prev.length >= P2P_CONFIG.groupSaving.maxMembers - 1) {
        onNotify(`Maksimal ${P2P_CONFIG.groupSaving.maxMembers} anggota termasuk Anda.`);
        return prev;
      }
      return [...prev, peer];
    });
  };

  const handleCreateGroupSaving = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const targetAmount = Math.floor(Number(savingTargetStr.replace(/[^\d]/g, '') || 0));
    if (savingTitle.trim().length < 3) {
      onNotify('Nama kas kelompok minimal 3 karakter.');
      return;
    }
    setBusyKey('saving_create');
    try {
      await callCreateGroupSaving({
        title: savingTitle.trim(),
        targetAmount,
        memberUids: [character.uid, ...savingSelectedPeers.map((p) => p.uid)],
      });
      onNotify(`Kas kelompok "${savingTitle.trim()}" berhasil dibuat!`);
      setSavingSelectedPeers([]);
    } catch (err) {
      onNotify((err as Error).message || 'Gagal membuat kas kelompok.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleContributeSaving = async (savingId: string) => {
    if (readOnly) return;
    const raw = savingDepositStrs[savingId] || String(P2P_CONFIG.groupSaving.minContribution);
    const amount = Math.floor(Number(raw.replace(/[^\d]/g, '') || 0));
    setBusyKey(`saving_dep_${savingId}`);
    try {
      await callContributeGroupSaving({ savingId, amount });
      onNotify(`Berhasil setor ${formatRupiah(amount)} ke kas kelompok!`);
    } catch (err) {
      onNotify((err as Error).message || 'Gagal menyetor ke kas kelompok.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleWithdrawSaving = async (savingId: string, action: 'withdraw' | 'cancel') => {
    if (readOnly) return;
    setBusyKey(`saving_${savingId}_${action}`);
    try {
      await callWithdrawGroupSaving({ savingId, action });
      onNotify(
        action === 'cancel'
          ? 'Kas kelompok dibubarkan dan seluruh setoran anggota dikembalikan.'
          : 'Dana kas kelompok berhasil dicairkan ke dompet pembuat!'
      );
    } catch (err) {
      onNotify((err as Error).message || 'Gagal memproses kas kelompok.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    if (reportReason.trim().length < 4) {
      onNotify('Tulis alasan laporan minimal 4 karakter.');
      return;
    }
    setBusyKey('p2p_report_send');
    try {
      const res = await callReportP2pTransaction({
        targetUid: reportTarget.targetUid,
        targetType: reportTarget.targetType,
        targetRefId: reportTarget.targetRefId,
        reason: reportReason.trim(),
        details: reportDetails.trim() || undefined,
      });
      onNotify(
        res.autoRestricted
          ? `Laporan tercatat! Akun ${reportTarget.targetName} otomatis dibatasi sementara.`
          : `Laporan terhadap ${reportTarget.targetName} telah disimpan beserta bukti.`
      );
      setReportTarget(null);
      setReportReason('');
      setReportDetails('');
    } catch (err) {
      onNotify((err as Error).message || 'Gagal mengirim laporan penipuan.');
    } finally {
      setBusyKey(null);
    }
  };

  const renderReportButton = (
    targetUid: string,
    targetName: string,
    targetType: P2pReportTargetType,
    targetRefId: string
  ) => {
    if (!targetUid || targetUid === character.uid) return null;
    return (
      <button
        type="button"
        onClick={() => {
          setReportTarget({ targetUid, targetName, targetType, targetRefId });
          setReportReason('');
          setReportDetails('');
        }}
        className="inline-flex items-center gap-1 rounded-md border border-rose-400/30 bg-rose-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
        title="Laporkan aktivitas P2P mencurigakan"
      >
        <Flag className="h-2.5 w-2.5" />
        Laporkan
      </button>
    );
  };

  const renderPeerSelector = (title: string) => (
    <section className="rounded-2xl border border-[#F5EFE0]/15 bg-[#182140] p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-slate-200">{title}</span>
        {selectedPeer && (
          <button
            type="button"
            onClick={() => setSelectedPeer(null)}
            className="text-[10px] font-semibold text-[#7BC4EB] hover:underline cursor-pointer"
          >
            Ganti
          </button>
        )}
      </div>

      {selectedPeer ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#3BA9A4]/45 bg-[#10172C] px-3 py-2">
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#FFFDF8] truncate">{selectedPeer.name}</div>
            <div className="text-[10px] text-[#7ECBA1] truncate">
              {selectedPeer.username ? `@${selectedPeer.username}` : `ID: ${selectedPeer.uid.slice(0, 10)}...`}
            </div>
          </div>
          <CheckCircle2 className="h-4 w-4 text-[#7ECBA1] shrink-0" />
        </div>
      ) : (
        <div className="space-y-2">
          {quickPeers.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {quickPeers.slice(0, 8).map((peer) => (
                <button
                  key={peer.uid}
                  type="button"
                  onClick={() => setSelectedPeer(peer)}
                  className="min-h-[32px] rounded-xl border border-white/15 bg-[#11182F] px-2.5 py-1 text-[10px] font-semibold text-slate-200 hover:border-[#3BA9A4] hover:bg-[#1E2A4D] cursor-pointer"
                >
                  {peer.name}
                  {peer.username ? ` (@${peer.username})` : ''}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={handleSearchPeers} className="flex gap-1.5">
            <div className="relative flex-1">
              <AtSign className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={peerSearchInput}
                onChange={(e) => setPeerSearchInput(e.target.value)}
                placeholder="Cari @username warga..."
                className="w-full min-h-[36px] rounded-xl border border-white/15 bg-[#10172C] pl-7 pr-2.5 text-xs text-[#FFFDF8] placeholder:text-slate-500 focus:border-[#7BC4EB] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={peerSearching}
              className="min-h-[36px] rounded-xl bg-[#7BC4EB] px-2.5 text-[11px] font-bold text-[#0F162B] hover:bg-[#97d3f2] disabled:opacity-50 cursor-pointer shrink-0 flex items-center gap-1"
            >
              <Search className="h-3.5 w-3.5" />
              {peerSearching ? '...' : 'Cari'}
            </button>
          </form>

          {peerSearchResults !== null && (
            <div className="space-y-1">
              {peerSearchResults.length === 0 ? (
                <div className="text-[10px] text-slate-400">Tidak ada warga yang cocok.</div>
              ) : (
                peerSearchResults.map((res) => (
                  <button
                    key={res.uid}
                    type="button"
                    onClick={() => {
                      setSelectedPeer({
                        uid: res.uid,
                        name: res.characterName,
                        username: res.username,
                      });
                      setPeerSearchResults(null);
                    }}
                    className="w-full flex items-center justify-between rounded-xl border border-white/10 bg-[#10172C] px-2.5 py-1.5 text-left hover:border-[#3BA9A4] cursor-pointer"
                  >
                    <span className="text-xs font-bold text-[#FFFDF8] truncate">{res.characterName}</span>
                    <span className="text-[10px] text-[#7ECBA1]">@{res.username}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );

  return (
    <div className="flex h-full flex-col bg-[#121931] text-[#FFFDF8]">
      {/* Ringkasan Saldo Wallet & Bank */}
      <div className="grid grid-cols-2 gap-2 border-b border-white/10 bg-[#0F162B] px-3 py-2 shrink-0">
        <div className="rounded-xl border border-white/10 bg-[#161F3B] px-2.5 py-1.5">
          <div className="flex items-center gap-1 text-[10px] text-slate-300">
            <Wallet className="h-3 w-3 text-[#F7D166]" />
            <span>Dompet Tunai</span>
          </div>
          <div className="mt-0.5 text-xs font-extrabold font-mono text-[#F7D166] tabular-nums truncate">
            {formatRupiah(character.money)}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#161F3B] px-2.5 py-1.5">
          <div className="flex items-center gap-1 text-[10px] text-slate-300">
            <Landmark className="h-3 w-3 text-[#7BC4EB]" />
            <span>Saldo Bank</span>
          </div>
          <div className="mt-0.5 text-xs font-extrabold font-mono text-[#7BC4EB] tabular-nums truncate">
            {bankAccount ? formatRupiah(bankAccount.balance) : 'Belum ada rekening'}
          </div>
        </div>
      </div>

      {/* Tab Navigasi 8 Fitur P2P */}
      <div className="grid grid-cols-4 gap-1 border-b border-white/10 bg-[#151E3A] px-2 py-1.5 shrink-0">
        {TAB_ITEMS.map((item) => {
          const isActive = tab === item.id;
          const badge =
            item.id === 'invoice'
              ? pendingInvoiceBadge
              : item.id === 'split'
                ? pendingSplitBadge
                : item.id === 'trade'
                  ? openTradeBadge
                  : item.id === 'loans'
                    ? pendingLoanBadge
                    : item.id === 'gigs'
                      ? activeGigBadge
                      : 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative min-h-[34px] rounded-xl px-1 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#F2B84B] text-[#0E162B]'
                  : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              {item.icon}
              <span className="truncate max-w-full">{item.label}</span>
              {badge > 0 && (
                <span className="absolute -top-1 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#EC7C70] text-[9px] font-extrabold text-white flex items-center justify-center">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Body Scrollable */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-3">
        {readOnly && (
          <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-[11px] font-semibold text-amber-200">
            Transaksi P2P dikunci sementara saat berkendara atau di dalam sel Polsek.
          </div>
        )}

        {isP2pRestricted && (
          <div className="rounded-xl border border-rose-400/45 bg-rose-500/15 px-3 py-2 text-[11px] font-semibold text-rose-200 flex items-start gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-rose-300" />
            <div>
              <div>Akun P2P dibatasi sementara oleh sistem pengaman anti-penyalahgunaan.</div>
              <div className="text-[10px] text-rose-300/90 mt-0.5">
                {character.p2pRestrictionReason || 'Tunggu hingga masa pendinginan selesai.'}
              </div>
            </div>
          </div>
        )}

        {effectiveLimits.isNewAccount && (
          <div className="rounded-xl border border-[#7BC4EB]/35 bg-[#7BC4EB]/10 px-3 py-2 text-[10px] text-[#BEE6FA] flex items-start gap-2">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#7BC4EB]" />
            <div>
              <strong className="text-white">Mode Akun Baru:</strong> Batas pengamanan aktif — maks transfer{' '}
              {formatRupiah(effectiveLimits.maxTransferAmount)}/tx (harian {formatRupiah(effectiveLimits.maxDailyTransferTotal)}),
              pinjaman {formatRupiah(effectiveLimits.maxLoanPrincipal)}, jasa {formatRupiah(effectiveLimits.maxGigEscrow)}.
              Selesaikan {P2P_CONFIG.newAccountLimits.minCompletedShifts} shift untuk membuka limit penuh.
            </div>
          </div>
        )}

        {reportTarget && (
          <form
            onSubmit={handleSubmitReport}
            className="rounded-2xl border border-rose-400/50 bg-[#1B1429] p-3 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-rose-200">
                <Flag className="h-3.5 w-3.5 text-rose-400" />
                Laporkan {reportTarget.targetName}
              </div>
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="text-[10px] text-slate-300 hover:underline cursor-pointer"
              >
                Tutup
              </button>
            </div>
            <input
              type="text"
              maxLength={80}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Alasan singkat (mis. penipuan jasa / barter curang)..."
              className="w-full min-h-[34px] rounded-xl border border-rose-400/35 bg-[#10172C] px-2.5 text-xs text-[#FFFDF8]"
            />
            <input
              type="text"
              maxLength={200}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Detail tambahan (opsional, bukti tercatat otomatis)..."
              className="w-full min-h-[34px] rounded-xl border border-white/15 bg-[#10172C] px-2.5 text-[11px] text-[#FFFDF8]"
            />
            <button
              type="submit"
              disabled={busyKey === 'p2p_report_send'}
              className="w-full min-h-[34px] rounded-xl bg-rose-500 text-xs font-extrabold text-white hover:bg-rose-400 disabled:opacity-50 cursor-pointer"
            >
              {busyKey === 'p2p_report_send' ? 'Mengirim Bukti...' : 'Kirim Laporan + Rekam Bukti'}
            </button>
          </form>
        )}

        {/* ==================== TAB 1: TRANSFER ==================== */}
        {tab === 'transfer' && (
          <div className="space-y-3">
            {renderPeerSelector('Penerima Transfer')}

            <form
              onSubmit={handleSendTransfer}
              className="rounded-2xl border border-[#F5EFE0]/15 bg-[#182140] p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-slate-200">Sumber Dana</span>
                <span className="text-[10px] text-slate-400">
                  Kuota harian: {formatRupiah(transferUsedToday)} / {formatRupiah(effectiveLimits.maxDailyTransferTotal)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setTransferSource('wallet')}
                  className={`min-h-[38px] rounded-xl border px-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                    transferSource === 'wallet'
                      ? 'border-[#F7D166] bg-[#F7D166]/20 text-[#F7D166]'
                      : 'border-white/15 bg-[#10172C] text-slate-300'
                  }`}
                >
                  <Wallet className="h-3.5 w-3.5" />
                  Tunai (Bebas Biaya)
                </button>
                <button
                  type="button"
                  disabled={!hasBank}
                  onClick={() => setTransferSource('bank')}
                  className={`min-h-[38px] rounded-xl border px-2 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer ${
                    transferSource === 'bank'
                      ? 'border-[#7BC4EB] bg-[#7BC4EB]/20 text-[#7BC4EB]'
                      : 'border-white/15 bg-[#10172C] text-slate-300'
                  }`}
                >
                  <Landmark className="h-3.5 w-3.5" />
                  Transfer Bank
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Nominal (Rp)
                </label>
                <input
                  type="number"
                  min={P2P_CONFIG.transfer.minAmount}
                  max={P2P_CONFIG.transfer.maxAmount}
                  value={transferAmountStr}
                  onChange={(e) => setTransferAmountStr(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-white/20 bg-[#10172C] px-3 text-sm font-mono font-bold text-[#FFFDF8] focus:border-[#F2B84B] focus:outline-none"
                />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {QUICK_AMOUNTS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setTransferAmountStr(String(amt))}
                      className="rounded-lg border border-white/15 bg-[#10172C] px-2 py-1 text-[10px] font-bold text-slate-200 hover:border-[#F2B84B] cursor-pointer"
                    >
                      {amt >= 1000 ? `${amt / 1000}rb` : amt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Catatan (opsional)
                </label>
                <input
                  type="text"
                  maxLength={P2P_CONFIG.noteMaxLength}
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                  placeholder="Mis. bayar gorengan / ongkos..."
                  className="w-full min-h-[38px] rounded-xl border border-white/15 bg-[#10172C] px-3 text-xs text-[#FFFDF8] placeholder:text-slate-500 focus:border-[#3BA9A4] focus:outline-none"
                />
              </div>

              {transferQuote.ok ? (
                <div className="rounded-xl border border-white/10 bg-[#10172C] px-3 py-2 text-[11px] space-y-1">
                  <div className="flex justify-between text-slate-300">
                    <span>Diterima {selectedPeer?.name || 'penerima'}</span>
                    <span className="font-mono font-bold text-[#FFFDF8]">
                      {formatRupiah(transferQuote.amount)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Biaya admin kas kota</span>
                    <span className="font-mono">{formatRupiah(transferQuote.fee)}</span>
                  </div>
                  <div className="flex justify-between border-t border-white/10 pt-1 font-bold text-[#F7D166]">
                    <span>Total Dipotong</span>
                    <span className="font-mono">{formatRupiah(transferQuote.totalDebit)}</span>
                  </div>
                </div>
              ) : (
                <div className="text-[11px] text-[#EC7C70]">{transferQuote.error}</div>
              )}

              <button
                type="submit"
                disabled={readOnly || !selectedPeer || !transferQuote.ok || busyKey === 'transfer_send'}
                className="w-full min-h-[42px] rounded-xl bg-[#F2B84B] text-xs font-extrabold text-[#0E162B] hover:bg-[#f7c86c] disabled:opacity-45 cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Send className="h-3.5 w-3.5" />
                {busyKey === 'transfer_send' ? 'Mengirim...' : 'Kirim Uang Sekarang'}
              </button>
            </form>
          </div>
        )}

        {/* ==================== TAB 2: TAGIHAN (INVOICE) ==================== */}
        {tab === 'invoice' && (
          <div className="space-y-3">
            {renderPeerSelector('Buat Tagihan ke Warga')}

            <form
              onSubmit={handleCreateInvoice}
              className="rounded-2xl border border-[#F5EFE0]/15 bg-[#182140] p-3 space-y-2"
            >
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-300 mb-1">
                    Nominal Tagihan
                  </label>
                  <input
                    type="number"
                    min={P2P_CONFIG.invoice.minAmount}
                    max={P2P_CONFIG.invoice.maxAmount}
                    value={invoiceAmountStr}
                    onChange={(e) => setInvoiceAmountStr(e.target.value)}
                    className="w-full min-h-[38px] rounded-xl border border-white/20 bg-[#10172C] px-2.5 text-xs font-mono font-bold text-[#FFFDF8] focus:border-[#F2B84B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-300 mb-1">
                    Keterangan
                  </label>
                  <input
                    type="text"
                    maxLength={P2P_CONFIG.noteMaxLength}
                    value={invoiceNote}
                    onChange={(e) => setInvoiceNote(e.target.value)}
                    placeholder="Jasa / barang..."
                    className="w-full min-h-[38px] rounded-xl border border-white/15 bg-[#10172C] px-2.5 text-xs text-[#FFFDF8] placeholder:text-slate-500 focus:border-[#3BA9A4] focus:outline-none"
                  />
                </div>
              </div>
              {invoiceQuote.ok && (
                <div className="text-[10px] text-slate-300">
                  Anda menerima bersih <strong className="text-[#7ECBA1]">{formatRupiah(invoiceQuote.netRecipient)}</strong>{' '}
                  (biaya layanan {formatRupiah(invoiceQuote.fee)} saat dibayar).
                </div>
              )}
              <button
                type="submit"
                disabled={readOnly || !selectedPeer || !invoiceQuote.ok || busyKey === 'invoice_create'}
                className="w-full min-h-[38px] rounded-xl bg-[#3BA9A4] text-xs font-extrabold text-[#0E162B] hover:bg-[#4ec0ba] disabled:opacity-45 cursor-pointer"
              >
                {busyKey === 'invoice_create' ? 'Mengirim Tagihan...' : 'Kirim Tagihan'}
              </button>
            </form>

            {/* Sumber Bayar untuk Tagihan Masuk */}
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#151E3A] px-3 py-2 text-[11px]">
              <span className="font-semibold text-slate-300">Bayar Tagihan Masuk Pakai:</span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setInvoicePaySource('wallet')}
                  className={`rounded-lg px-2 py-1 text-[10px] font-bold cursor-pointer ${
                    invoicePaySource === 'wallet'
                      ? 'bg-[#F7D166] text-[#0E162B]'
                      : 'bg-white/10 text-slate-300'
                  }`}
                >
                  Tunai
                </button>
                <button
                  type="button"
                  disabled={!hasBank}
                  onClick={() => setInvoicePaySource('bank')}
                  className={`rounded-lg px-2 py-1 text-[10px] font-bold disabled:opacity-40 cursor-pointer ${
                    invoicePaySource === 'bank'
                      ? 'bg-[#7BC4EB] text-[#0E162B]'
                      : 'bg-white/10 text-slate-300'
                  }`}
                >
                  Bank
                </button>
              </div>
            </div>

            {/* Tagihan Masuk */}
            <section className="space-y-1.5">
              <div className="text-[11px] font-bold text-[#F7D166]">
                Tagihan Masuk ({incomingInvoices.length})
              </div>
              {incomingInvoices.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 py-4 text-center text-[11px] text-slate-400">
                  Tidak ada tagihan masuk.
                </div>
              ) : (
                incomingInvoices.map((inv) => {
                  const isExpired = inv.status === 'pending' && serverNowMs > inv.expiresAtMs;
                  const effectiveStatus = isExpired ? 'expired' : inv.status;
                  return (
                    <div
                      key={inv.id}
                      className="rounded-xl border border-white/10 bg-[#182140] p-2.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#FFFDF8] truncate">
                            Dari {inv.fromName}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {inv.note || 'Tanpa catatan'}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs font-extrabold font-mono text-[#F7D166]">
                            {formatRupiah(inv.amount)}
                          </div>
                          <div className="flex items-center justify-end gap-1 mt-0.5">
                            <span
                              className={`inline-block rounded-md border px-1.5 py-0.5 text-[9px] font-bold ${statusBadgeStyle(
                                effectiveStatus
                              )}`}
                            >
                              {statusLabel(effectiveStatus)}
                            </span>
                            {renderReportButton(inv.fromUid, inv.fromName, 'invoice', inv.id)}
                          </div>
                        </div>
                      </div>
                      {effectiveStatus === 'pending' && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={readOnly || busyKey === `inv_${inv.id}_pay`}
                            onClick={() => void handleRespondInvoice(inv, 'pay')}
                            className="flex-1 min-h-[34px] rounded-lg bg-[#56C25E] text-[11px] font-extrabold text-[#0E162B] hover:bg-[#6cd473] disabled:opacity-45 cursor-pointer"
                          >
                            Bayar ({invoicePaySource === 'bank' ? 'Bank' : 'Tunai'})
                          </button>
                          <button
                            type="button"
                            disabled={readOnly || busyKey === `inv_${inv.id}_reject`}
                            onClick={() => void handleRespondInvoice(inv, 'reject')}
                            className="min-h-[34px] rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 text-[11px] font-bold text-rose-200 hover:bg-rose-500/35 disabled:opacity-45 cursor-pointer"
                          >
                            Tolak
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </section>

            {/* Tagihan Terkirim */}
            <section className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-300">
                Tagihan Terkirim ({outgoingInvoices.length})
              </div>
              {outgoingInvoices.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 py-3 text-center text-[11px] text-slate-400">
                  Belum ada tagihan terkirim.
                </div>
              ) : (
                outgoingInvoices.map((inv) => {
                  const isExpired = inv.status === 'pending' && serverNowMs > inv.expiresAtMs;
                  const effectiveStatus = isExpired ? 'expired' : inv.status;
                  return (
                    <div
                      key={inv.id}
                      className="rounded-xl border border-white/10 bg-[#151E3A] p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">Ke {inv.toName}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {formatRupiah(inv.amount)} {inv.note ? `· ${inv.note}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`rounded-md border px-1.5 py-0.5 text-[9px] font-bold ${statusBadgeStyle(
                            effectiveStatus
                          )}`}
                        >
                          {statusLabel(effectiveStatus)}
                        </span>
                        {effectiveStatus === 'pending' && (
                          <button
                            type="button"
                            disabled={readOnly || busyKey === `inv_${inv.id}_cancel`}
                            onClick={() => void handleRespondInvoice(inv, 'cancel')}
                            className="min-h-[30px] rounded-lg border border-white/20 bg-white/10 px-2 text-[10px] font-semibold hover:bg-white/20 cursor-pointer"
                          >
                            Batal
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </section>
          </div>
        )}

        {/* ==================== TAB 3: PATUNGAN (SPLIT BILL) ==================== */}
        {tab === 'split' && (
          <div className="space-y-3">
            <form
              onSubmit={handleCreateSplitBill}
              className="rounded-2xl border border-[#F5EFE0]/15 bg-[#182140] p-3 space-y-2.5"
            >
              <div className="text-[11px] font-bold text-[#7BC4EB]">Buat Patungan Baru</div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  maxLength={40}
                  value={splitTitle}
                  onChange={(e) => setSplitTitle(e.target.value)}
                  placeholder="Judul patungan..."
                  className="min-h-[38px] rounded-xl border border-white/15 bg-[#10172C] px-2.5 text-xs text-[#FFFDF8] focus:border-[#7BC4EB] focus:outline-none"
                />
                <input
                  type="number"
                  min={P2P_CONFIG.splitBill.minTotalAmount}
                  max={P2P_CONFIG.splitBill.maxTotalAmount}
                  value={splitTotalStr}
                  onChange={(e) => setSplitTotalStr(e.target.value)}
                  placeholder="Total Rp..."
                  className="min-h-[38px] rounded-xl border border-white/20 bg-[#10172C] px-2.5 text-xs font-mono font-bold text-[#FFFDF8] focus:border-[#F2B84B] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <div className="text-[10px] font-semibold text-slate-300">
                  Pilih Peserta ({splitSelectedPeers.length + 1}/{P2P_CONFIG.splitBill.maxParticipants}, Anda otomatis ikut):
                </div>
                {quickPeers.length === 0 && !selectedPeer ? (
                  <div className="text-[10px] text-slate-400">
                    Tambah teman dulu atau pilih warga di tab Transfer untuk diajak patungan.
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {(selectedPeer && !quickPeers.some((q) => q.uid === selectedPeer.uid)
                      ? [selectedPeer, ...quickPeers]
                      : quickPeers
                    ).map((peer) => {
                      const checked = splitSelectedPeers.some((p) => p.uid === peer.uid);
                      return (
                        <button
                          key={peer.uid}
                          type="button"
                          onClick={() => handleToggleSplitPeer(peer)}
                          className={`min-h-[30px] rounded-xl border px-2.5 text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                            checked
                              ? 'border-[#3BA9A4] bg-[#3BA9A4]/25 text-[#7ECBA1]'
                              : 'border-white/15 bg-[#10172C] text-slate-300'
                          }`}
                        >
                          {checked ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                          {peer.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {splitSelectedPeers.length > 0 && (
                <div className="rounded-xl border border-white/10 bg-[#10172C] px-2.5 py-1.5 text-[10px] text-slate-300">
                  {splitPreview.ok ? (
                    <>
                      Patungan {splitPreview.shares.length} orang · rata-rata{' '}
                      <strong className="text-[#F7D166]">
                        {formatRupiah(
                          splitPreview.shares.find((s) => !s.isCreator)?.amount || 0
                        )}
                      </strong>
                      /orang (porsi Anda otomatis berstatus lunas).
                    </>
                  ) : (
                    <span className="text-[#EC7C70]">{splitPreview.error}</span>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={readOnly || !splitPreview.ok || busyKey === 'split_create'}
                className="w-full min-h-[38px] rounded-xl bg-[#7BC4EB] text-xs font-extrabold text-[#0E162B] hover:bg-[#95d1f0] disabled:opacity-45 cursor-pointer"
              >
                {busyKey === 'split_create' ? 'Membuat...' : 'Bagikan Tagihan Patungan'}
              </button>
            </form>

            {/* Sumber Pembayaran Patungan */}
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#151E3A] px-3 py-2 text-[11px]">
              <span className="font-semibold text-slate-300">Bayar Bagian Anda Pakai:</span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setSplitPaySource('wallet')}
                  className={`rounded-lg px-2 py-1 text-[10px] font-bold cursor-pointer ${
                    splitPaySource === 'wallet'
                      ? 'bg-[#F7D166] text-[#0E162B]'
                      : 'bg-white/10 text-slate-300'
                  }`}
                >
                  Tunai
                </button>
                <button
                  type="button"
                  disabled={!hasBank}
                  onClick={() => setSplitPaySource('bank')}
                  className={`rounded-lg px-2 py-1 text-[10px] font-bold disabled:opacity-40 cursor-pointer ${
                    splitPaySource === 'bank'
                      ? 'bg-[#7BC4EB] text-[#0E162B]'
                      : 'bg-white/10 text-slate-300'
                  }`}
                >
                  Bank
                </button>
              </div>
            </div>

            {/* Daftar Patungan */}
            <section className="space-y-2">
              <div className="text-[11px] font-bold text-slate-200">
                Daftar Patungan ({sortedSplitBills.length})
              </div>
              {sortedSplitBills.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 py-4 text-center text-[11px] text-slate-400">
                  Belum ada catatan patungan.
                </div>
              ) : (
                sortedSplitBills.map((sb) => {
                  const isExpired = sb.status === 'open' && serverNowMs > sb.expiresAtMs;
                  const effectiveStatus = isExpired ? 'expired' : sb.status;
                  const myShare = sb.shares?.[character.uid];
                  const isCreator = sb.creatorUid === character.uid;
                  const anyoneElsePaid = Object.values(sb.shares || {}).some(
                    (s) => s.uid !== sb.creatorUid && s.status === 'paid'
                  );

                  return (
                    <div
                      key={sb.id}
                      className="rounded-2xl border border-white/10 bg-[#182140] p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-[#FFFDF8] truncate">
                            {sb.title}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Dibuat {sb.creatorName} · {sb.paidCount}/{sb.memberUids.length} lunas
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs font-mono font-bold text-[#F7D166]">
                            {formatRupiah(sb.totalAmount)}
                          </div>
                          <span
                            className={`inline-block mt-0.5 rounded-md border px-1.5 py-0.5 text-[9px] font-bold ${statusBadgeStyle(
                              effectiveStatus
                            )}`}
                          >
                            {statusLabel(effectiveStatus)}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1 border-t border-white/10 pt-2">
                        {Object.values(sb.shares || {}).map((sh) => (
                          <div
                            key={sh.uid}
                            className="flex items-center justify-between text-[10px]"
                          >
                            <span className="text-slate-200 truncate">
                              {sh.name}
                              {sh.uid === character.uid ? ' (Anda)' : ''}
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono text-slate-300">
                                {formatRupiah(sh.amount)}
                              </span>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[9px] font-bold border ${statusBadgeStyle(
                                  sh.status
                                )}`}
                              >
                                {statusLabel(sh.status)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>

                      {effectiveStatus === 'open' && myShare?.status === 'pending' && (
                        <div className="flex gap-1.5 pt-1">
                          <button
                            type="button"
                            disabled={readOnly || busyKey === `sb_${sb.id}_pay`}
                            onClick={() => void handleRespondSplit(sb.id, 'pay')}
                            className="flex-1 min-h-[34px] rounded-lg bg-[#56C25E] text-[11px] font-extrabold text-[#0E162B] hover:bg-[#6cd473] disabled:opacity-45 cursor-pointer"
                          >
                            Bayar Porsi ({formatRupiah(myShare.amount)})
                          </button>
                          <button
                            type="button"
                            disabled={readOnly || busyKey === `sb_${sb.id}_reject`}
                            onClick={() => void handleRespondSplit(sb.id, 'reject')}
                            className="min-h-[34px] rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 text-[11px] font-bold text-rose-200 cursor-pointer"
                          >
                            Tolak
                          </button>
                        </div>
                      )}

                      {effectiveStatus === 'open' && isCreator && !anyoneElsePaid && (
                        <button
                          type="button"
                          disabled={readOnly || busyKey === `sb_${sb.id}_cancel`}
                          onClick={() => void handleRespondSplit(sb.id, 'cancel')}
                          className="w-full min-h-[32px] rounded-lg border border-white/20 bg-white/10 text-[10px] font-semibold text-slate-200 hover:bg-white/20 cursor-pointer"
                        >
                          Batalkan Patungan
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </section>
          </div>
        )}

        {/* ==================== TAB 4: HADIAH (GIFT) ==================== */}
        {tab === 'gift' && (
          <div className="space-y-3">
            {renderPeerSelector('Penerima Hadiah')}

            <form
              onSubmit={handleSendGift}
              className="rounded-2xl border border-[#F5EFE0]/15 bg-[#182140] p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-slate-200">Isi Hadiah</span>
                <span className="text-[10px] text-slate-400">
                  Hari ini: {giftsUsedToday}/{P2P_CONFIG.maxDailyGifts} hadiah
                </span>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-slate-300 mb-1">
                  Uang Tunai (Rp, opsional)
                </label>
                <input
                  type="number"
                  min={0}
                  max={P2P_CONFIG.gift.maxMoney}
                  value={giftMoneyStr}
                  onChange={(e) => setGiftMoneyStr(e.target.value)}
                  className="w-full min-h-[38px] rounded-xl border border-white/20 bg-[#10172C] px-2.5 text-xs font-mono font-bold text-[#FFFDF8] focus:border-[#F2B84B] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-semibold text-slate-300">
                  <span className="flex items-center gap-1">
                    <Package className="h-3 w-3 text-[#7ECBA1]" />
                    Barang Inventaris (maks. {P2P_CONFIG.gift.maxItemStacks} jenis)
                  </span>
                  <span>
                    {Object.keys(giftItemQtys).length}/{P2P_CONFIG.gift.maxItemStacks}
                  </span>
                </div>
                {aggregatedInventory.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/15 py-3 text-center text-[10px] text-slate-400">
                    Tas inventaris Anda kosong.
                  </div>
                ) : (
                  <div className="max-h-[150px] overflow-y-auto space-y-1 pr-1">
                    {aggregatedInventory.map((item) => {
                      const picked = giftItemQtys[item.itemId] || 0;
                      return (
                        <div
                          key={item.itemId}
                          className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#10172C] px-2.5 py-1.5"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold truncate">{item.name}</div>
                            <div className="text-[9px] text-slate-400">Tersedia: {item.qty}</div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                adjustItemStepper(
                                  setGiftItemQtys,
                                  item.itemId,
                                  -1,
                                  item.qty,
                                  P2P_CONFIG.gift.maxItemStacks,
                                  P2P_CONFIG.gift.maxItemQtyPerStack
                                )
                              }
                              className="h-7 w-7 rounded-lg bg-white/10 text-xs font-bold hover:bg-white/20 cursor-pointer"
                            >
                              -
                            </button>
                            <span className="w-6 text-center text-xs font-mono font-bold">
                              {picked}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                adjustItemStepper(
                                  setGiftItemQtys,
                                  item.itemId,
                                  1,
                                  item.qty,
                                  P2P_CONFIG.gift.maxItemStacks,
                                  P2P_CONFIG.gift.maxItemQtyPerStack
                                )
                              }
                              className="h-7 w-7 rounded-lg bg-[#3BA9A4]/30 text-xs font-bold text-[#7ECBA1] hover:bg-[#3BA9A4]/50 cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <input
                type="text"
                maxLength={P2P_CONFIG.noteMaxLength}
                value={giftNote}
                onChange={(e) => setGiftNote(e.target.value)}
                placeholder="Ucapan / catatan hadiah..."
                className="w-full min-h-[36px] rounded-xl border border-white/15 bg-[#10172C] px-2.5 text-xs text-[#FFFDF8] placeholder:text-slate-500 focus:border-[#3BA9A4] focus:outline-none"
              />

              <button
                type="submit"
                disabled={readOnly || !selectedPeer || busyKey === 'gift_send'}
                className="w-full min-h-[40px] rounded-xl bg-[#7ECBA1] text-xs font-extrabold text-[#0E162B] hover:bg-[#95d8b4] disabled:opacity-45 cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Gift className="h-3.5 w-3.5" />
                {busyKey === 'gift_send' ? 'Mengirim Hadiah...' : 'Kirim Hadiah'}
              </button>
            </form>

            {/* Riwayat Hadiah */}
            <section className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-300">
                Riwayat Hadiah ({sortedGifts.length})
              </div>
              {sortedGifts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 py-3 text-center text-[11px] text-slate-400">
                  Belum ada riwayat hadiah P2P.
                </div>
              ) : (
                sortedGifts.map((g) => {
                  const isIncoming = g.toUid === character.uid;
                  return (
                    <div
                      key={g.id}
                      className="rounded-xl border border-white/10 bg-[#151E3A] p-2.5 space-y-1"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-[#FFFDF8]">
                          {isIncoming ? `Dari ${g.fromName}` : `Untuk ${g.toName}`}
                        </span>
                        <span
                          className={`text-[10px] font-bold ${
                            isIncoming ? 'text-emerald-300' : 'text-amber-300'
                          }`}
                        >
                          {isIncoming ? 'Diterima' : 'Terkirim'}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-300">
                        {g.moneyAmount > 0 && (
                          <span className="font-mono font-bold text-[#F7D166]">
                            {formatRupiah(g.moneyAmount)}
                          </span>
                        )}
                        {g.moneyAmount > 0 && g.items.length > 0 && ' + '}
                        {g.items.map((it) => `${it.name} ×${it.qty}`).join(', ')}
                      </div>
                      {g.note && <div className="text-[10px] italic text-slate-400">"{g.note}"</div>}
                    </div>
                  );
                })
              )}
            </section>
          </div>
        )}

        {/* ==================== TAB 5: TRADE / BARTER ==================== */}
        {tab === 'trade' && (
          <div className="space-y-3">
            {activeTrade ? (
              <div className="space-y-2.5">
                {(() => {
                  const isExpired =
                    activeTrade.status === 'open' && serverNowMs > activeTrade.expiresAtMs;
                  const effectiveStatus = isExpired ? 'expired' : activeTrade.status;
                  const isOpen = effectiveStatus === 'open';
                  const partnerUid =
                    activeTrade.initiatorUid === character.uid
                      ? activeTrade.partnerUid
                      : activeTrade.initiatorUid;
                  const partnerName =
                    activeTrade.initiatorUid === character.uid
                      ? activeTrade.partnerName
                      : activeTrade.initiatorName;
                  const mySide = activeTrade.offers?.[character.uid] || { money: 0, items: [] };
                  const partnerSide = activeTrade.offers?.[partnerUid] || { money: 0, items: [] };
                  const myConfirmed = activeTrade.confirmedUids?.includes(character.uid);
                  const partnerConfirmed = activeTrade.confirmedUids?.includes(partnerUid);

                  return (
                    <>
                      {/* Header Ruang Trade */}
                      <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#F2B84B]/35 bg-[#182140] px-3 py-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedTradeId(null)}
                              className="rounded-lg bg-white/10 px-2 py-0.5 text-[10px] font-bold hover:bg-white/20 cursor-pointer"
                            >
                              Daftar
                            </button>
                            <span className="text-xs font-extrabold truncate">
                              Trade · {partnerName}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-400">
                            {activeTrade.note || 'Barter langsung dengan escrow aman'}
                          </div>
                        </div>
                        <div className="text-right shrink-0 space-y-0.5">
                          <div className="rounded-md bg-[#F2B84B]/20 border border-[#F2B84B]/40 px-1.5 py-0.5 text-[9px] font-mono font-bold text-[#F7D166]">
                            Revisi #{activeTrade.revision}
                          </div>
                          <div
                            className={`rounded-md border px-1.5 py-0.5 text-[9px] font-bold ${statusBadgeStyle(
                              effectiveStatus
                            )}`}
                          >
                            {statusLabel(effectiveStatus)}
                          </div>
                        </div>
                      </div>

                      {/* Tawaran Partner */}
                      <section className="rounded-2xl border border-white/10 bg-[#151E3A] p-3 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-[#7BC4EB]">
                            Tawaran {partnerName}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                              partnerConfirmed
                                ? 'bg-emerald-500/20 text-emerald-200'
                                : 'bg-white/10 text-slate-400'
                            }`}
                          >
                            {partnerConfirmed ? 'Sudah Konfirmasi' : 'Belum Konfirmasi'}
                          </span>
                        </div>
                        <div className="text-xs font-mono font-bold text-[#F7D166]">
                          Uang: {formatRupiah(partnerSide.money || 0)}
                        </div>
                        {partnerSide.items && partnerSide.items.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {partnerSide.items.map((it) => (
                              <span
                                key={it.itemId}
                                className="rounded-lg border border-white/15 bg-[#10172C] px-2 py-0.5 text-[10px] text-slate-200"
                              >
                                {it.name} ×{it.qty}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <div className="text-[10px] text-slate-400">Tidak ada barang ditawarkan.</div>
                        )}
                      </section>

                      {/* Tawaran Saya */}
                      <section className="rounded-2xl border border-[#3BA9A4]/35 bg-[#182140] p-3 space-y-2">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-[#7ECBA1]">Tawaran Anda</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                              myConfirmed
                                ? 'bg-emerald-500/20 text-emerald-200'
                                : 'bg-white/10 text-slate-400'
                            }`}
                          >
                            {myConfirmed ? 'Sudah Konfirmasi' : 'Draft / Belum Kunci'}
                          </span>
                        </div>

                        {isOpen ? (
                          <>
                            <div className="flex items-center gap-2">
                              <Coins className="h-4 w-4 text-[#F7D166] shrink-0" />
                              <input
                                type="number"
                                min={0}
                                max={P2P_CONFIG.trade.maxMoneyPerSide}
                                value={tradeDraftMoneyStr}
                                onChange={(e) => setTradeDraftMoneyStr(e.target.value)}
                                placeholder="Uang Rp..."
                                className="flex-1 min-h-[36px] rounded-xl border border-white/20 bg-[#10172C] px-2.5 text-xs font-mono font-bold text-[#FFFDF8]"
                              />
                            </div>

                            <div className="text-[10px] font-semibold text-slate-300">
                              Barang Anda ({Object.keys(tradeDraftItems).length}/{P2P_CONFIG.trade.maxItemsPerSide}):
                            </div>
                            {aggregatedInventory.length === 0 ? (
                              <div className="text-[10px] text-slate-400">
                                Tidak ada barang di tas.
                              </div>
                            ) : (
                              <div className="max-h-[120px] overflow-y-auto space-y-1 pr-1">
                                {aggregatedInventory.map((item) => {
                                  const picked = tradeDraftItems[item.itemId] || 0;
                                  return (
                                    <div
                                      key={item.itemId}
                                      className="flex items-center justify-between gap-2 rounded-lg bg-[#10172C] px-2 py-1 text-[10px]"
                                    >
                                      <span className="truncate font-semibold">
                                        {item.name} ({item.qty})
                                      </span>
                                      <div className="flex items-center gap-1 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            adjustItemStepper(
                                              setTradeDraftItems,
                                              item.itemId,
                                              -1,
                                              item.qty,
                                              P2P_CONFIG.trade.maxItemsPerSide,
                                              P2P_CONFIG.trade.maxItemQtyPerStack
                                            )
                                          }
                                          className="h-6 w-6 rounded bg-white/10 font-bold cursor-pointer"
                                        >
                                          -
                                        </button>
                                        <span className="w-5 text-center font-mono font-bold">
                                          {picked}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            adjustItemStepper(
                                              setTradeDraftItems,
                                              item.itemId,
                                              1,
                                              item.qty,
                                              P2P_CONFIG.trade.maxItemsPerSide,
                                              P2P_CONFIG.trade.maxItemQtyPerStack
                                            )
                                          }
                                          className="h-6 w-6 rounded bg-[#3BA9A4]/30 font-bold text-[#7ECBA1] cursor-pointer"
                                        >
                                          +
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            <button
                              type="button"
                              disabled={readOnly || busyKey === `trade_save_${activeTrade.id}`}
                              onClick={() => void handleSaveTradeOffer()}
                              className="w-full min-h-[36px] rounded-xl border border-[#3BA9A4]/60 bg-[#3BA9A4]/20 text-[11px] font-bold text-[#7ECBA1] hover:bg-[#3BA9A4]/35 disabled:opacity-45 cursor-pointer flex items-center justify-center gap-1"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              {busyKey === `trade_save_${activeTrade.id}`
                                ? 'Menyimpan...'
                                : 'Simpan Tawaran (Reset Konfirmasi)'}
                            </button>
                          </>
                        ) : (
                          <div className="space-y-1 text-xs">
                            <div className="font-mono font-bold text-[#F7D166]">
                              Uang: {formatRupiah(mySide.money || 0)}
                            </div>
                            <div className="text-[10px] text-slate-300">
                              {mySide.items?.length
                                ? mySide.items.map((it) => `${it.name} ×${it.qty}`).join(', ')
                                : 'Tanpa barang'}
                            </div>
                          </div>
                        )}
                      </section>

                      {isOpen && (
                        <div className="space-y-1.5">
                          <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-2.5 py-1.5 text-[10px] text-amber-200 flex items-center gap-1.5">
                            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              Pastikan tawaran di atas sudah sesuai sebelum mengunci Revisi #{activeTrade.revision}.
                            </span>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              disabled={
                                readOnly ||
                                myConfirmed ||
                                busyKey === `trade_confirm_${activeTrade.id}`
                              }
                              onClick={() => void handleConfirmTrade()}
                              className="flex-1 min-h-[40px] rounded-xl bg-[#56C25E] text-xs font-extrabold text-[#0E162B] hover:bg-[#6cd473] disabled:opacity-45 cursor-pointer flex items-center justify-center gap-1"
                            >
                              <Check className="h-4 w-4" />
                              {myConfirmed
                                ? 'Menunggu Partner...'
                                : `Kunci & Konfirmasi (#${activeTrade.revision})`}
                            </button>
                            <button
                              type="button"
                              disabled={readOnly || busyKey === `trade_cancel_${activeTrade.id}`}
                              onClick={() => void handleCancelTrade(activeTrade.id)}
                              className="min-h-[40px] rounded-xl border border-rose-400/40 bg-rose-500/20 px-3 text-xs font-bold text-rose-200 hover:bg-rose-500/35 disabled:opacity-45 cursor-pointer flex items-center gap-1"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              Batal
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            ) : (
              <>
                {renderPeerSelector('Mulai Barter / Trade Baru')}

                <div className="rounded-2xl border border-[#F5EFE0]/15 bg-[#182140] p-3 space-y-2">
                  <input
                    type="text"
                    maxLength={P2P_CONFIG.noteMaxLength}
                    value={tradeNote}
                    onChange={(e) => setTradeNote(e.target.value)}
                    placeholder="Topik barter (opsional, mis. Tukar bahan bangunan)..."
                    className="w-full min-h-[36px] rounded-xl border border-white/15 bg-[#10172C] px-2.5 text-xs text-[#FFFDF8] placeholder:text-slate-500 focus:border-[#F2B84B] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={readOnly || !selectedPeer || busyKey === 'trade_propose'}
                    onClick={() => void handleProposeTrade()}
                    className="w-full min-h-[38px] rounded-xl bg-[#F2B84B] text-xs font-extrabold text-[#0E162B] hover:bg-[#f7c86c] disabled:opacity-45 cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    {busyKey === 'trade_propose' ? 'Membuka Ruang...' : 'Buka Ruang Trade Escrow'}
                  </button>
                </div>

                <section className="space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-200">
                    Ruang Barter Anda ({sortedTrades.length})
                  </div>
                  {sortedTrades.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/15 py-5 text-center text-[11px] text-slate-400">
                      Belum ada ruang barter. Pilih partner di atas untuk memulai trade aman.
                    </div>
                  ) : (
                    sortedTrades.map((t) => {
                      const isExpired = t.status === 'open' && serverNowMs > t.expiresAtMs;
                      const effectiveStatus = isExpired ? 'expired' : t.status;
                      const partnerName =
                        t.initiatorUid === character.uid ? t.partnerName : t.initiatorName;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setSelectedTradeId(t.id)}
                          className="w-full flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#182140] px-3 py-2.5 text-left hover:border-[#F2B84B]/60 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#FFFDF8] truncate">
                              Trade dengan {partnerName}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              Revisi #{t.revision} {t.note ? `· ${t.note}` : ''}
                            </div>
                          </div>
                          <span
                            className={`rounded-md border px-1.5 py-0.5 text-[9px] font-bold shrink-0 ${statusBadgeStyle(
                              effectiveStatus
                            )}`}
                          >
                            {statusLabel(effectiveStatus)}
                          </span>
                        </button>
                      );
                    })
                  )}
                </section>
              </>
            )}
          </div>
        )}

        {/* ==================== TAB 6: PINJAMAN P2P & KEMITRAAN ==================== */}
        {tab === 'loans' && (
          <div className="space-y-3">
            {/* Undangan & Status Kemitraan Bisnis */}
            {sortedPartnerships.length > 0 && (
              <section className="rounded-2xl border border-emerald-400/35 bg-[#152238] p-3 space-y-2">
                <div className="text-[11px] font-extrabold text-emerald-300">
                  Kemitraan Bisnis Bagi Hasil ({sortedPartnerships.length})
                </div>
                {sortedPartnerships.map((p) => {
                  const isPartner = p.partnerUid === character.uid;
                  const isOwner = p.ownerUid === character.uid;
                  const peerUid = isPartner ? p.ownerUid : p.partnerUid;
                  const peerName = isPartner ? p.ownerName : p.partnerName;
                  const expired = p.status === 'pending' && serverNowMs > p.expiresAtMs;
                  const eff = expired ? 'expired' : p.status;
                  return (
                    <div
                      key={p.id}
                      className="rounded-xl border border-white/10 bg-[#10172C] p-2.5 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            {p.businessName} · {p.sharePercent}% laba
                          </div>
                          <div className="text-[10px] text-slate-300 truncate">
                            {isPartner ? `Dari ${p.ownerName}` : `Mitra: ${p.partnerName}`} ({p.roleTitle})
                          </div>
                          {Number(p.totalProfitShared || 0) > 0 && (
                            <div className="text-[10px] font-mono text-emerald-300">
                              Total bagi hasil diterima: {formatRupiah(p.totalProfitShared || 0)}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className={`rounded-md border px-1.5 py-0.5 text-[9px] font-bold ${statusBadgeStyle(eff)}`}>
                            {statusLabel(eff)}
                          </span>
                          {renderReportButton(peerUid, peerName, 'partnership', p.id)}
                        </div>
                      </div>
                      {eff === 'pending' && isPartner && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={readOnly || busyKey === `part_${p.id}_accept`}
                            onClick={() => void handleRespondPartnership(p.id, 'accept')}
                            className="flex-1 min-h-[32px] rounded-lg bg-[#56C25E] text-[11px] font-extrabold text-[#0E162B] cursor-pointer"
                          >
                            Terima Kemitraan
                          </button>
                          <button
                            type="button"
                            disabled={readOnly || busyKey === `part_${p.id}_reject`}
                            onClick={() => void handleRespondPartnership(p.id, 'reject')}
                            className="min-h-[32px] rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 text-[11px] font-bold text-rose-200 cursor-pointer"
                          >
                            Tolak
                          </button>
                        </div>
                      )}
                      {eff === 'pending' && isOwner && (
                        <button
                          type="button"
                          disabled={readOnly || busyKey === `part_${p.id}_cancel`}
                          onClick={() => void handleRespondPartnership(p.id, 'cancel')}
                          className="w-full min-h-[30px] rounded-lg border border-white/20 bg-white/10 text-[10px] font-semibold cursor-pointer"
                        >
                          Batalkan Undangan
                        </button>
                      )}
                      {eff === 'active' && (
                        <button
                          type="button"
                          disabled={readOnly || busyKey === `part_${p.id}_terminate`}
                          onClick={() => void handleRespondPartnership(p.id, 'terminate')}
                          className="w-full min-h-[30px] rounded-lg border border-rose-400/35 bg-rose-500/15 text-[10px] font-bold text-rose-200 cursor-pointer"
                        >
                          Akhiri Kemitraan
                        </button>
                      )}
                    </div>
                  );
                })}
              </section>
            )}

            {renderPeerSelector('Buat Kontrak Pinjaman P2P')}

            <form
              onSubmit={handleProposeLoan}
              className="rounded-2xl border border-[#F5EFE0]/15 bg-[#182140] p-3 space-y-2.5"
            >
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setLoanMode('borrower_request')}
                  className={`min-h-[34px] rounded-xl border text-[11px] font-bold cursor-pointer ${
                    loanMode === 'borrower_request'
                      ? 'border-[#F2B84B] bg-[#F2B84B]/20 text-[#F7D166]'
                      : 'border-white/15 bg-[#10172C] text-slate-300'
                  }`}
                >
                  Ajukan Pinjaman
                </button>
                <button
                  type="button"
                  onClick={() => setLoanMode('lender_offer')}
                  className={`min-h-[34px] rounded-xl border text-[11px] font-bold cursor-pointer ${
                    loanMode === 'lender_offer'
                      ? 'border-[#7ECBA1] bg-[#3BA9A4]/25 text-[#7ECBA1]'
                      : 'border-white/15 bg-[#10172C] text-slate-300'
                  }`}
                >
                  Tawarkan Pinjaman
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] text-slate-300 mb-1">Pokok (Rp)</label>
                  <input
                    type="number"
                    min={P2P_CONFIG.loan.minPrincipal}
                    max={loanMode === 'borrower_request' ? effectiveLimits.maxLoanPrincipal : P2P_CONFIG.loan.maxPrincipal}
                    value={loanPrincipalStr}
                    onChange={(e) => setLoanPrincipalStr(e.target.value)}
                    className="w-full min-h-[36px] rounded-xl border border-white/20 bg-[#10172C] px-2 text-xs font-mono font-bold text-[#FFFDF8]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-300 mb-1">
                    Bunga ({Math.round(P2P_CONFIG.loan.minInterestRate * 100)}–{Math.round(P2P_CONFIG.loan.maxInterestRate * 100)}%)
                  </label>
                  <input
                    type="number"
                    min={Math.round(P2P_CONFIG.loan.minInterestRate * 100)}
                    max={Math.round(P2P_CONFIG.loan.maxInterestRate * 100)}
                    value={loanRatePctStr}
                    onChange={(e) => setLoanRatePctStr(e.target.value)}
                    className="w-full min-h-[36px] rounded-xl border border-white/20 bg-[#10172C] px-2 text-xs font-mono font-bold text-[#FFFDF8]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-300 mb-1">
                    Tenor ({P2P_CONFIG.loan.minTermCycles}–{P2P_CONFIG.loan.maxTermCycles})
                  </label>
                  <input
                    type="number"
                    min={P2P_CONFIG.loan.minTermCycles}
                    max={P2P_CONFIG.loan.maxTermCycles}
                    value={loanTermStr}
                    onChange={(e) => setLoanTermStr(e.target.value)}
                    className="w-full min-h-[36px] rounded-xl border border-white/20 bg-[#10172C] px-2 text-xs font-mono font-bold text-[#FFFDF8]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={loanCollateralType}
                  onChange={(e) => {
                    const next = e.target.value as 'none' | 'property' | 'vehicle';
                    setLoanCollateralType(next);
                    setLoanCollateralRefId('');
                  }}
                  className="min-h-[34px] rounded-xl border border-white/15 bg-[#10172C] px-2 text-[11px] text-slate-200"
                >
                  <option value="none">Tanpa Jaminan</option>
                  <option value="property">Jaminan Properti</option>
                  <option value="vehicle">Jaminan Kendaraan</option>
                </select>
                {loanCollateralType === 'property' && (
                  <select
                    value={loanCollateralRefId}
                    onChange={(e) => setLoanCollateralRefId(e.target.value)}
                    className="min-h-[34px] rounded-xl border border-white/15 bg-[#10172C] px-2 text-[11px] text-slate-200"
                  >
                    <option value="">Pilih properti...</option>
                    {ownedCollateralProps.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                )}
                {loanCollateralType === 'vehicle' && (
                  <select
                    value={loanCollateralRefId}
                    onChange={(e) => setLoanCollateralRefId(e.target.value)}
                    className="min-h-[34px] rounded-xl border border-white/15 bg-[#10172C] px-2 text-[11px] text-slate-200"
                  >
                    <option value="">Pilih kendaraan...</option>
                    {ownedCollateralVehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.plateNumber})
                      </option>
                    ))}
                  </select>
                )}
                {loanCollateralType === 'none' && (
                  <input
                    type="text"
                    maxLength={80}
                    value={loanCollateralNote}
                    onChange={(e) => setLoanCollateralNote(e.target.value)}
                    placeholder="Jaminan/catatan (opsional)..."
                    className="min-h-[34px] rounded-xl border border-white/15 bg-[#10172C] px-2.5 text-[11px] text-[#FFFDF8]"
                  />
                )}
              </div>

              <input
                type="text"
                maxLength={P2P_CONFIG.noteMaxLength}
                value={loanNote}
                onChange={(e) => setLoanNote(e.target.value)}
                placeholder="Tujuan pinjaman (mis. tambah modal usaha)..."
                className="w-full min-h-[34px] rounded-xl border border-white/15 bg-[#10172C] px-2.5 text-xs text-[#FFFDF8]"
              />

              {loanScheduleQuote.ok ? (
                <div className="rounded-xl border border-white/10 bg-[#10172C] px-2.5 py-1.5 text-[10px] text-slate-300 flex justify-between">
                  <span>
                    Total Kembali: <strong className="text-[#F7D166]">{formatRupiah(loanScheduleQuote.totalDue)}</strong>
                  </span>
                  <span>
                    Cicilan: <strong className="text-[#7ECBA1]">{formatRupiah(loanScheduleQuote.installmentAmount)}</strong>/siklus
                  </span>
                </div>
              ) : (
                <div className="text-[10px] text-[#EC7C70]">{loanScheduleQuote.error}</div>
              )}

              <button
                type="submit"
                disabled={readOnly || !selectedPeer || !loanScheduleQuote.ok || busyKey === 'loan_propose'}
                className="w-full min-h-[38px] rounded-xl bg-[#F2B84B] text-xs font-extrabold text-[#0E162B] hover:bg-[#f7c86c] disabled:opacity-45 cursor-pointer"
              >
                {busyKey === 'loan_propose'
                  ? 'Mengirim Kontrak...'
                  : loanMode === 'lender_offer'
                    ? 'Kirim Tawaran Pinjaman'
                    : 'Ajukan Kontrak Pinjaman'}
              </button>
            </form>

            {/* Sumber Bayar Cicilan Pinjaman */}
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#151E3A] px-3 py-2 text-[11px]">
              <span className="font-semibold text-slate-300">Bayar Cicilan Pakai:</span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setLoanPaySource('wallet')}
                  className={`rounded-lg px-2 py-1 text-[10px] font-bold cursor-pointer ${
                    loanPaySource === 'wallet' ? 'bg-[#F7D166] text-[#0E162B]' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  Tunai
                </button>
                <button
                  type="button"
                  disabled={!hasBank}
                  onClick={() => setLoanPaySource('bank')}
                  className={`rounded-lg px-2 py-1 text-[10px] font-bold disabled:opacity-40 cursor-pointer ${
                    loanPaySource === 'bank' ? 'bg-[#7BC4EB] text-[#0E162B]' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  Bank
                </button>
              </div>
            </div>

            {/* Daftar Pinjaman P2P */}
            <section className="space-y-2">
              <div className="text-[11px] font-bold text-slate-200">
                Kontrak Pinjaman P2P ({sortedLoans.length})
              </div>
              {sortedLoans.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 py-4 text-center text-[11px] text-slate-400">
                  Belum ada kontrak pinjaman antar pemain.
                </div>
              ) : (
                sortedLoans.map((loan) => {
                  const isBorrower = loan.borrowerUid === character.uid;
                  const peerUid = isBorrower ? loan.lenderUid : loan.borrowerUid;
                  const peerName = isBorrower ? loan.lenderName : loan.borrowerName;
                  const expired = loan.status === 'pending' && serverNowMs > loan.expiresAtMs;
                  const eff = expired ? 'expired' : loan.status;
                  const isProposer = loan.proposerUid === character.uid;
                  return (
                    <div
                      key={loan.id}
                      className="rounded-2xl border border-white/10 bg-[#182140] p-2.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            {isBorrower ? `Pinjam dari ${loan.lenderName}` : `Pinjami ${loan.borrowerName}`}
                          </div>
                          <div className="text-[10px] text-slate-300">
                            Pokok {formatRupiah(loan.principal)} · Bunga {Math.round(loan.interestRate * 100)}% ·{' '}
                            {loan.paidCycles}/{loan.termCycles} siklus
                          </div>
                          {(eff === 'active' || eff === 'defaulted') && (
                            <div className="text-[10px] font-mono text-[#F7D166]">
                              Sisa: {formatRupiah(loan.remaining)} (Cicilan {formatRupiah(loan.installment)})
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className={`rounded-md border px-1.5 py-0.5 text-[9px] font-bold ${statusBadgeStyle(eff)}`}>
                            {statusLabel(eff)}
                          </span>
                          {renderReportButton(peerUid, peerName, 'loan', loan.id)}
                        </div>
                      </div>

                      {eff === 'pending' && !isProposer && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={readOnly || busyKey === `loan_${loan.id}_accept`}
                            onClick={() => void handleRespondLoan(loan.id, 'accept')}
                            className="flex-1 min-h-[32px] rounded-lg bg-[#56C25E] text-[11px] font-extrabold text-[#0E162B] cursor-pointer"
                          >
                            {isBorrower ? 'Terima & Cairkan' : 'Setujui & Cairkan'}
                          </button>
                          <button
                            type="button"
                            disabled={readOnly || busyKey === `loan_${loan.id}_reject`}
                            onClick={() => void handleRespondLoan(loan.id, 'reject')}
                            className="min-h-[32px] rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 text-[11px] font-bold text-rose-200 cursor-pointer"
                          >
                            Tolak
                          </button>
                        </div>
                      )}

                      {eff === 'pending' && isProposer && (
                        <button
                          type="button"
                          disabled={readOnly || busyKey === `loan_${loan.id}_cancel`}
                          onClick={() => void handleRespondLoan(loan.id, 'cancel')}
                          className="w-full min-h-[30px] rounded-lg border border-white/20 bg-white/10 text-[10px] font-semibold cursor-pointer"
                        >
                          Batalkan Pengajuan
                        </button>
                      )}

                      {(eff === 'active' || eff === 'defaulted') && isBorrower && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={readOnly || busyKey === `loan_repay_${loan.id}_installment`}
                            onClick={() => void handleRepayLoan(loan.id, 'installment')}
                            className="flex-1 min-h-[32px] rounded-lg bg-[#7BC4EB] text-[11px] font-extrabold text-[#0E162B] cursor-pointer"
                          >
                            Bayar Cicilan
                          </button>
                          <button
                            type="button"
                            disabled={readOnly || busyKey === `loan_repay_${loan.id}_full`}
                            onClick={() => void handleRepayLoan(loan.id, 'full')}
                            className="min-h-[32px] rounded-lg bg-[#56C25E] px-3 text-[11px] font-extrabold text-[#0E162B] cursor-pointer"
                          >
                            Lunasi
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </section>
          </div>
        )}

        {/* ==================== TAB 7: PEKERJAAN LEPAS (GIGS ESCROW) ==================== */}
        {tab === 'gigs' && (
          <div className="space-y-3">
            <form
              onSubmit={handleCreateGig}
              className="rounded-2xl border border-[#F5EFE0]/15 bg-[#182140] p-3 space-y-2"
            >
              <div className="text-[11px] font-bold text-[#7BC4EB]">Buat Order Pekerjaan Lepas (Escrow)</div>
              <input
                type="text"
                maxLength={60}
                value={gigTitle}
                onChange={(e) => setGigTitle(e.target.value)}
                placeholder="Judul tugas (mis. Antar 5 semen ke kavling C-2)..."
                className="w-full min-h-[36px] rounded-xl border border-white/15 bg-[#10172C] px-2.5 text-xs text-[#FFFDF8]"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={gigCategory}
                  onChange={(e) => setGigCategory(e.target.value as PlayerGigCategory)}
                  className="min-h-[36px] rounded-xl border border-white/15 bg-[#10172C] px-2 text-xs text-slate-200"
                >
                  {(P2P_CONFIG.gig.categories as PlayerGigCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {GIG_CATEGORY_LABELS[cat] || cat}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={P2P_CONFIG.gig.minReward}
                  max={effectiveLimits.maxGigEscrow}
                  value={gigRewardStr}
                  onChange={(e) => setGigRewardStr(e.target.value)}
                  placeholder="Imbalan Rp..."
                  className="min-h-[36px] rounded-xl border border-white/20 bg-[#10172C] px-2.5 text-xs font-mono font-bold text-[#FFFDF8]"
                />
              </div>
              <input
                type="text"
                maxLength={160}
                value={gigDesc}
                onChange={(e) => setGigDesc(e.target.value)}
                placeholder="Rincian pekerjaan (opsional)..."
                className="w-full min-h-[34px] rounded-xl border border-white/15 bg-[#10172C] px-2.5 text-[11px] text-[#FFFDF8]"
              />
              {gigQuote.ok ? (
                <div className="text-[10px] text-slate-300">
                  Ditahan escrow <strong className="text-[#F7D166]">{formatRupiah(gigQuote.reward)}</strong> · pekerja
                  terima <strong className="text-[#7ECBA1]">{formatRupiah(gigQuote.netPayout)}</strong> (biaya platform{' '}
                  {formatRupiah(gigQuote.feeAmount)}).
                </div>
              ) : (
                <div className="text-[10px] text-[#EC7C70]">{gigQuote.error}</div>
              )}
              <button
                type="submit"
                disabled={readOnly || !gigQuote.ok || busyKey === 'gig_create'}
                className="w-full min-h-[38px] rounded-xl bg-[#3BA9A4] text-xs font-extrabold text-[#0E162B] hover:bg-[#4ec0ba] disabled:opacity-45 cursor-pointer"
              >
                {busyKey === 'gig_create' ? 'Menahan Escrow...' : 'Pasang Order Jasa'}
              </button>
            </form>

            {/* Bursa Order Terbuka */}
            <section className="space-y-1.5">
              <div className="text-[11px] font-bold text-[#F7D166]">
                Bursa Order Terbuka ({openMarketGigs.length})
              </div>
              {openMarketGigs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 py-3 text-center text-[11px] text-slate-400">
                  Belum ada order jasa terbuka dari warga lain.
                </div>
              ) : (
                openMarketGigs.map((g) => (
                  <div
                    key={g.id}
                    className="rounded-xl border border-white/10 bg-[#182140] p-2.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{g.title}</div>
                        <div className="text-[10px] text-slate-400">
                          {GIG_CATEGORY_LABELS[g.category] || g.category} · Dari {g.posterName}
                        </div>
                        {g.description && (
                          <div className="text-[10px] text-slate-300 mt-0.5">{g.description}</div>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-mono font-extrabold text-[#7ECBA1]">
                          {formatRupiah(g.netPayout)}
                        </div>
                        <div className="text-[9px] text-slate-400">Escrow terjamin</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={readOnly || busyKey === `gig_accept_${g.id}`}
                      onClick={() => void handleAcceptGig(g.id)}
                      className="w-full min-h-[32px] rounded-lg bg-[#F2B84B] text-[11px] font-extrabold text-[#0E162B] cursor-pointer"
                    >
                      Ambil &amp; Kerjakan Order
                    </button>
                  </div>
                ))
              )}
            </section>

            {/* Order Saya (Sebagai Pemberi / Pekerja) */}
            <section className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-200">
                Aktivitas Jasa Anda ({myGigs.length})
              </div>
              {myGigs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 py-3 text-center text-[11px] text-slate-400">
                  Belum ada order jasa yang Anda buat atau kerjakan.
                </div>
              ) : (
                myGigs.map((g) => {
                  const isPoster = g.posterUid === character.uid;
                  const isWorker = g.workerUid === character.uid;
                  const peerUid = isPoster ? g.workerUid || '' : g.posterUid;
                  const peerName = isPoster ? g.workerName || 'Warga' : g.posterName;
                  const expired = g.status === 'open' && serverNowMs > g.expiresAtMs;
                  const eff = expired ? 'expired' : g.status;
                  const canAutoRelease =
                    isWorker &&
                    eff === 'submitted' &&
                    g.reviewAutoReleaseAtMs &&
                    serverNowMs >= g.reviewAutoReleaseAtMs;

                  return (
                    <div
                      key={g.id}
                      className="rounded-xl border border-white/10 bg-[#151E3A] p-2.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{g.title}</div>
                          <div className="text-[10px] text-slate-400">
                            {isPoster
                              ? `Order Anda · Pekerja: ${g.workerName || 'Belum ada'}`
                              : `Dikerjakan untuk ${g.posterName}`}
                          </div>
                          {g.submissionNote && (
                            <div className="text-[10px] italic text-[#7BC4EB] mt-0.5">
                              Laporan: "{g.submissionNote}"
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <div className="text-xs font-mono font-bold text-[#F7D166]">
                            {formatRupiah(g.reward)}
                          </div>
                          <span className={`rounded-md border px-1.5 py-0.5 text-[9px] font-bold ${statusBadgeStyle(eff)}`}>
                            {statusLabel(eff)}
                          </span>
                          {peerUid && renderReportButton(peerUid, peerName, 'gig', g.id)}
                        </div>
                      </div>

                      {isPoster && eff === 'open' && (
                        <button
                          type="button"
                          disabled={readOnly || busyKey === `gig_res_${g.id}_cancel`}
                          onClick={() => void handleResolveGig(g.id, 'cancel')}
                          className="w-full min-h-[30px] rounded-lg border border-white/20 bg-white/10 text-[10px] font-semibold cursor-pointer"
                        >
                          Batalkan &amp; Refund Escrow
                        </button>
                      )}

                      {isPoster && (eff === 'in_progress' || eff === 'submitted') && (
                        <button
                          type="button"
                          disabled={readOnly || busyKey === `gig_res_${g.id}_approve`}
                          onClick={() => void handleResolveGig(g.id, 'approve')}
                          className="w-full min-h-[34px] rounded-lg bg-[#56C25E] text-[11px] font-extrabold text-[#0E162B] cursor-pointer"
                        >
                          Setujui Hasil &amp; Cairkan Escrow ({formatRupiah(g.netPayout)})
                        </button>
                      )}

                      {isWorker && eff === 'in_progress' && (
                        <div className="space-y-1.5">
                          <input
                            type="text"
                            maxLength={120}
                            value={gigSubmitNotes[g.id] || ''}
                            onChange={(e) =>
                              setGigSubmitNotes((prev) => ({ ...prev, [g.id]: e.target.value }))
                            }
                            placeholder="Catatan hasil kerja (opsional)..."
                            className="w-full min-h-[32px] rounded-lg border border-white/15 bg-[#10172C] px-2 text-[11px] text-[#FFFDF8]"
                          />
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              disabled={readOnly || busyKey === `gig_submit_${g.id}`}
                              onClick={() => void handleSubmitGig(g.id)}
                              className="flex-1 min-h-[32px] rounded-lg bg-[#7BC4EB] text-[11px] font-extrabold text-[#0E162B] cursor-pointer"
                            >
                              Kirim Hasil Kerja
                            </button>
                            <button
                              type="button"
                              disabled={readOnly || busyKey === `gig_res_${g.id}_abandon`}
                              onClick={() => void handleResolveGig(g.id, 'abandon')}
                              className="min-h-[32px] rounded-lg border border-rose-400/40 bg-rose-500/20 px-2.5 text-[10px] font-bold text-rose-200 cursor-pointer"
                            >
                              Lepas
                            </button>
                          </div>
                        </div>
                      )}

                      {isWorker && eff === 'submitted' && (
                        <div className="space-y-1">
                          <div className="text-[10px] text-slate-300">
                            Menunggu persetujuan {g.posterName} (atau auto-release bila lewat batas tinjau).
                          </div>
                          {canAutoRelease && (
                            <button
                              type="button"
                              disabled={readOnly || busyKey === `gig_res_${g.id}_auto_release`}
                              onClick={() => void handleResolveGig(g.id, 'auto_release')}
                              className="w-full min-h-[32px] rounded-lg bg-[#56C25E] text-[11px] font-extrabold text-[#0E162B] cursor-pointer"
                            >
                              Cairkan Escrow Otomatis
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </section>
          </div>
        )}

        {/* ==================== TAB 8: KAS GRUP (GROUP SAVING) ==================== */}
        {tab === 'savings' && (
          <div className="space-y-3">
            <form
              onSubmit={handleCreateGroupSaving}
              className="rounded-2xl border border-[#F5EFE0]/15 bg-[#182140] p-3 space-y-2.5"
            >
              <div className="text-[11px] font-bold text-[#7ECBA1]">Buat Kas Kelompok / Arisan Warga</div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  maxLength={60}
                  value={savingTitle}
                  onChange={(e) => setSavingTitle(e.target.value)}
                  placeholder="Nama kas kelompok..."
                  className="min-h-[36px] rounded-xl border border-white/15 bg-[#10172C] px-2.5 text-xs text-[#FFFDF8]"
                />
                <input
                  type="number"
                  min={P2P_CONFIG.groupSaving.minTargetAmount}
                  max={P2P_CONFIG.groupSaving.maxTargetAmount}
                  value={savingTargetStr}
                  onChange={(e) => setSavingTargetStr(e.target.value)}
                  placeholder="Target Rp..."
                  className="min-h-[36px] rounded-xl border border-white/20 bg-[#10172C] px-2.5 text-xs font-mono font-bold text-[#FFFDF8]"
                />
              </div>

              {quickPeers.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10px] text-slate-300">
                    Undang Anggota ({savingSelectedPeers.length + 1}/{P2P_CONFIG.groupSaving.maxMembers}):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {quickPeers.slice(0, 8).map((peer) => {
                      const picked = savingSelectedPeers.some((p) => p.uid === peer.uid);
                      return (
                        <button
                          key={peer.uid}
                          type="button"
                          onClick={() => handleToggleSavingPeer(peer)}
                          className={`min-h-[28px] rounded-lg border px-2 text-[10px] font-bold cursor-pointer ${
                            picked
                              ? 'border-[#3BA9A4] bg-[#3BA9A4]/25 text-[#7ECBA1]'
                              : 'border-white/15 bg-[#10172C] text-slate-300'
                          }`}
                        >
                          {picked ? '✓ ' : '+ '}
                          {peer.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={readOnly || busyKey === 'saving_create'}
                className="w-full min-h-[36px] rounded-xl bg-[#7ECBA1] text-xs font-extrabold text-[#0E162B] hover:bg-[#95d8b4] disabled:opacity-45 cursor-pointer"
              >
                {busyKey === 'saving_create' ? 'Membuat Kas...' : 'Buka Kas Kelompok'}
              </button>
            </form>

            <section className="space-y-2">
              <div className="text-[11px] font-bold text-slate-200">
                Kas Kelompok Anda ({sortedGroupSavings.length})
              </div>
              {sortedGroupSavings.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 py-4 text-center text-[11px] text-slate-400">
                  Belum ada kas kelompok. Buat pot tabungan bersama teman untuk proyek atau arisan.
                </div>
              ) : (
                sortedGroupSavings.map((s) => {
                  const isCreator = s.creatorUid === character.uid;
                  const pct = Math.min(100, Math.round((s.currentAmount / Math.max(1, s.targetAmount)) * 100));
                  const contribs = Object.values(s.contributions || {});
                  return (
                    <div
                      key={s.id}
                      className="rounded-2xl border border-white/10 bg-[#182140] p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-white truncate">{s.title}</div>
                          <div className="text-[10px] text-slate-400">
                            Ketua: {s.creatorName} · {s.memberUids.length} anggota
                          </div>
                        </div>
                        <span className={`rounded-md border px-1.5 py-0.5 text-[9px] font-bold shrink-0 ${statusBadgeStyle(s.status)}`}>
                          {statusLabel(s.status)}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[10px] font-mono">
                          <span className="text-[#7ECBA1] font-bold">{formatRupiah(s.currentAmount)}</span>
                          <span className="text-slate-400">Target {formatRupiah(s.targetAmount)} ({pct}%)</span>
                        </div>
                        <div className="h-2 rounded-full bg-[#10172C] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#3BA9A4] to-[#7ECBA1]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      {contribs.length > 0 && (
                        <div className="space-y-0.5 border-t border-white/10 pt-1.5 text-[10px]">
                          {contribs.map((c) => (
                            <div key={c.uid} className="flex justify-between text-slate-300">
                              <span>{c.name}</span>
                              <span className="font-mono text-[#F7D166]">{formatRupiah(c.contributed)}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {s.status === 'open' && (
                        <div className="space-y-1.5 pt-1">
                          <div className="flex gap-1.5">
                            <input
                              type="number"
                              min={P2P_CONFIG.groupSaving.minContribution}
                              value={savingDepositStrs[s.id] ?? String(P2P_CONFIG.groupSaving.minContribution)}
                              onChange={(e) =>
                                setSavingDepositStrs((prev) => ({ ...prev, [s.id]: e.target.value }))
                              }
                              className="flex-1 min-h-[32px] rounded-lg border border-white/20 bg-[#10172C] px-2 text-xs font-mono font-bold text-[#FFFDF8]"
                            />
                            <button
                              type="button"
                              disabled={readOnly || busyKey === `saving_dep_${s.id}`}
                              onClick={() => void handleContributeSaving(s.id)}
                              className="min-h-[32px] rounded-lg bg-[#F2B84B] px-3 text-[11px] font-extrabold text-[#0E162B] cursor-pointer"
                            >
                              Setor
                            </button>
                          </div>

                          {isCreator && (
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                disabled={readOnly || s.currentAmount <= 0 || busyKey === `saving_${s.id}_withdraw`}
                                onClick={() => void handleWithdrawSaving(s.id, 'withdraw')}
                                className="flex-1 min-h-[30px] rounded-lg bg-[#56C25E] text-[10px] font-extrabold text-[#0E162B] disabled:opacity-45 cursor-pointer"
                              >
                                Cairkan Dana
                              </button>
                              <button
                                type="button"
                                disabled={readOnly || busyKey === `saving_${s.id}_cancel`}
                                onClick={() => void handleWithdrawSaving(s.id, 'cancel')}
                                className="min-h-[30px] rounded-lg border border-rose-400/35 bg-rose-500/15 px-2.5 text-[10px] font-bold text-rose-200 cursor-pointer"
                              >
                                Bubarkan
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
};

export default P2pEconomyApp;
