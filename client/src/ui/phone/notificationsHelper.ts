import socialJson from '../../../../functions/src/config/social.json';
import { formatRupiah } from '../../firebase/gameTime';
import type { VehicleNotificationItem } from '../../firebase/vehicleNotifications';
import type {
  BillDoc,
  BusinessPartnershipDoc,
  CharacterDoc,
  DmThreadDoc,
  FriendRequestDoc,
  GroupMemberDoc,
  OfferDoc,
  P2pInvoiceDoc,
  P2pLoanDoc,
  P2pSplitBillDoc,
  P2pTradeDoc,
  PhoneNotificationCategory,
  PhoneNotificationItem,
  PlayerGigDoc,
  PlayerQuestLogDoc,
} from '../../types/game';

const VALID_CATEGORIES = new Set<PhoneNotificationCategory>(
  (socialJson.notificationCategories || []) as PhoneNotificationCategory[]
);

export const NOTIFICATION_CATEGORY_LABELS: Record<PhoneNotificationCategory, string> = {
  friend_requests: 'Pertemanan',
  messages: 'Pesan & Grup',
  bills: 'Tagihan',
  property: 'Properti & Sewa',
  vehicles: 'Kendaraan',
  quests: 'Quest Warga',
  law: 'Hukum',
  p2p: 'Ekonomi P2P',
};

export interface BuildPhoneNotificationsInput {
  character: CharacterDoc;
  friendRequests: FriendRequestDoc[];
  dmThreads: DmThreadDoc[];
  myGroupMemberships: GroupMemberDoc[];
  bills: BillDoc[];
  offers: OfferDoc[];
  vehicleNotifications: VehicleNotificationItem[];
  questLogs: PlayerQuestLogDoc[];
  p2pInvoices?: P2pInvoiceDoc[];
  p2pSplitBills?: P2pSplitBillDoc[];
  p2pTrades?: P2pTradeDoc[];
  p2pLoans?: P2pLoanDoc[];
  p2pGigs?: PlayerGigDoc[];
  businessPartnerships?: BusinessPartnershipDoc[];
  isJailed: boolean;
  wantedLevel: number;
  nowMs: number;
}

export function buildPhoneNotifications(
  input: BuildPhoneNotificationsInput
): PhoneNotificationItem[] {
  const {
    character,
    friendRequests,
    dmThreads,
    myGroupMemberships,
    bills,
    offers,
    vehicleNotifications,
    questLogs,
    p2pInvoices = [],
    p2pSplitBills = [],
    p2pTrades = [],
    p2pLoans = [],
    p2pGigs = [],
    businessPartnerships = [],
    isJailed,
    wantedLevel,
    nowMs,
  } = input;

  const items: PhoneNotificationItem[] = [];
  const uid = character.uid;

  // 1. Permintaan teman masuk
  for (const req of friendRequests) {
    if (req.status !== 'pending' || req.toUid !== uid) continue;
    items.push({
      id: `fr_${req.id}`,
      category: 'friend_requests',
      severity: 'info',
      title: `Permintaan teman dari ${req.fromName}`,
      detail: req.fromUsername
        ? `@${req.fromUsername} ingin berteman dengan Anda.`
        : 'Ingin ditambahkan ke daftar teman.',
      timestampMs: req.updatedAtMs || req.createdAtMs || nowMs,
      actionType: 'phone_contacts',
      actionLabel: 'Buka Kontak',
    });
  }

  // 2. Pesan DM & Grup yang belum dibaca
  for (const thread of dmThreads) {
    const unread = Math.max(0, Number(thread.unreadCounts?.[uid] || 0));
    if (unread <= 0) continue;
    const peerUid = thread.memberUids.find((u) => u !== uid) || '';
    const peerMeta = thread.memberMeta?.[peerUid];
    const peerName = peerMeta?.name || 'Warga';
    items.push({
      id: `dm_${thread.id}_${thread.lastMessageAtMs}`,
      category: 'messages',
      severity: 'info',
      title: `${unread} pesan baru dari ${peerName}`,
      detail: thread.lastMessageText || 'Pesan pribadi masuk',
      timestampMs: thread.lastMessageAtMs || nowMs,
      actionType: 'phone_messages',
      actionLabel: 'Balas DM',
      targetChat: {
        kind: 'dm',
        targetId: peerUid,
        peerName,
        peerUsername: peerMeta?.username,
      },
    });
  }

  for (const grp of myGroupMemberships) {
    const unread = Math.max(0, Number(grp.unreadCount || 0));
    if (unread <= 0) continue;
    items.push({
      id: `grp_${grp.groupId}_${grp.lastMessageAtMs}`,
      category: 'messages',
      severity: 'info',
      title: `${unread} pesan baru di ${grp.groupName}`,
      detail: grp.lastSenderName
        ? `${grp.lastSenderName}: ${grp.lastMessageText}`
        : grp.lastMessageText || 'Pesan grup baru',
      timestampMs: grp.lastMessageAtMs || nowMs,
      actionType: 'phone_messages',
      actionLabel: 'Buka Grup',
      targetChat: {
        kind: 'group',
        targetId: grp.groupId,
      },
    });
  }

  // 3. Tagihan belum dibayar (non-kendaraan agar tidak ganda dengan vehicleNotifications, atau ringkasan)
  for (const bill of bills) {
    if (bill.status === 'paid') continue;
    const isVehicleBill =
      bill.billType === 'vehicle_lease_installment' ||
      bill.billType === 'vehicle_ticket_fine' ||
      bill.billType === 'vehicle_tax';
    if (isVehicleBill) continue;
    const overdue = bill.status === 'defaulted' || nowMs > bill.dueAtMs;
    items.push({
      id: `bill_${bill.id}_${overdue ? 'overdue' : 'due'}`,
      category: 'bills',
      severity: overdue ? 'critical' : 'warning',
      title: overdue ? `Tunggakan: ${bill.title}` : `Tagihan: ${bill.title}`,
      detail: `Total bayar ${formatRupiah(bill.totalDue)}. Segera lunasi di Dompet.`,
      timestampMs: bill.dueAtMs || nowMs,
      actionType: 'modal_bills',
      actionLabel: 'Bayar',
    });
  }

  // 4. Penawaran properti aktif yang menunggu respon
  for (const offer of offers) {
    const needsOwnerAction = offer.ownerId === uid && offer.status === 'pending';
    const needsBuyerAction = offer.buyerId === uid && offer.status === 'countered';
    if (!needsOwnerAction && !needsBuyerAction) continue;
    items.push({
      id: `offer_${offer.id}_${offer.status}`,
      category: 'property',
      severity: 'info',
      title: needsOwnerAction
        ? `Penawaran baru untuk ${offer.propertyName}`
        : `Harga tawar balik: ${offer.propertyName}`,
      detail: needsOwnerAction
        ? `${offer.buyerName} menawar ${formatRupiah(offer.amount)}.`
        : `Pemilik menawar ${formatRupiah(offer.counterAmount ?? offer.amount)}.`,
      timestampMs: offer.createdAtMs || nowMs,
      actionType: 'modal_offers',
      actionLabel: 'Tinjau',
    });
  }

  // 5. Peringatan Kendaraan (STNK, BBM, Derek, Cicilan, Tilang)
  for (const vn of vehicleNotifications) {
    const actionType =
      vn.actionTarget === 'garage'
        ? 'modal_garage'
        : vn.actionTarget === 'samsat_sim'
          ? 'modal_samsat'
          : vn.actionTarget === 'spbu'
            ? 'modal_spbu'
            : 'modal_bills';
    items.push({
      id: `veh_${vn.id}`,
      category: 'vehicles',
      severity: vn.severity,
      title: vn.title,
      detail: vn.detail,
      timestampMs: nowMs,
      actionType,
      actionLabel: vn.actionLabel,
    });
  }

  // 6. Quest Aktif
  for (const q of questLogs) {
    if (q.status !== 'active') continue;
    items.push({
      id: `quest_${q.id}`,
      category: 'quests',
      severity: 'info',
      title: `Misi Aktif: ${q.title}`,
      detail: `Progres ${q.progress}/${q.targetCount} · Dari ${q.npcName}`,
      timestampMs: q.acceptedAtMs || nowMs,
      actionType: 'modal_quests',
      actionLabel: 'Detail Quest',
    });
  }

  // 7. Status Hukum
  if (isJailed) {
    items.push({
      id: 'law_jailed',
      category: 'law',
      severity: 'critical',
      title: 'Sedang Menjalani Masa Tahanan',
      detail: 'Buka aplikasi Hukum untuk kerja bakti, banding, atau bayar jaminan.',
      timestampMs: nowMs,
      actionType: 'modal_law',
      actionLabel: 'Buka Hukum',
    });
  } else if (wantedLevel > 0) {
    items.push({
      id: `law_wanted_${wantedLevel}`,
      category: 'law',
      severity: 'warning',
      title: `Status Buronan Level ${wantedLevel}`,
      detail: 'Ada catatan pelanggaran aktif. Anda dapat membayar denda di Polsek.',
      timestampMs: nowMs,
      actionType: 'modal_law',
      actionLabel: 'Cek Hukum',
    });
  }

  // 8. Ekonomi P2P (Tagihan masuk, Patungan belum dibayar, Trade terbuka)
  for (const inv of p2pInvoices) {
    if (inv.toUid !== uid || inv.status !== 'pending' || nowMs > inv.expiresAtMs) continue;
    items.push({
      id: `p2p_inv_${inv.id}`,
      category: 'p2p',
      severity: 'warning',
      title: `Tagihan dari ${inv.fromName}: ${formatRupiah(inv.amount)}`,
      detail: inv.note || 'Buka Pay & Trade untuk membayar atau menolak.',
      timestampMs: inv.createdAtMs || nowMs,
      actionType: 'phone_p2p',
      actionLabel: 'Tinjau Tagihan',
      targetP2p: { tab: 'invoice', refId: inv.id },
    });
  }

  for (const spl of p2pSplitBills) {
    if (spl.status !== 'open' || nowMs > spl.expiresAtMs) continue;
    const myShare = spl.shares?.[uid];
    if (!myShare || myShare.status !== 'pending') continue;
    items.push({
      id: `p2p_spl_${spl.id}`,
      category: 'p2p',
      severity: 'info',
      title: `Patungan "${spl.title}" (${formatRupiah(myShare.amount)})`,
      detail: `Diajak oleh ${spl.creatorName} · ${spl.paidCount}/${spl.memberUids.length} sudah lunas.`,
      timestampMs: spl.createdAtMs || nowMs,
      actionType: 'phone_p2p',
      actionLabel: 'Bayar Porsi',
      targetP2p: { tab: 'split', refId: spl.id },
    });
  }

  for (const trd of p2pTrades) {
    if (trd.status !== 'open' || nowMs > trd.expiresAtMs) continue;
    if (trd.confirmedUids.includes(uid)) continue;
    const peerName = trd.initiatorUid === uid ? trd.partnerName : trd.initiatorName;
    items.push({
      id: `p2p_trd_${trd.id}_r${trd.revision}`,
      category: 'p2p',
      severity: 'info',
      title: `Sesi Trade dengan ${peerName}`,
      detail: trd.note || 'Atur tawaran dan konfirmasi pertukaran barang/uang.',
      timestampMs: trd.updatedAtMs || trd.createdAtMs || nowMs,
      actionType: 'phone_p2p',
      actionLabel: 'Buka Trade',
      targetP2p: { tab: 'trade', refId: trd.id },
    });
  }

  for (const loan of p2pLoans) {
    if (loan.status === 'pending' && nowMs <= loan.expiresAtMs && loan.proposerUid !== uid) {
      const peerName = loan.proposerUid === loan.lenderUid ? loan.lenderName : loan.borrowerName;
      items.push({
        id: `p2p_loan_pending_${loan.id}`,
        category: 'p2p',
        severity: 'warning',
        title:
          loan.mode === 'lender_offer'
            ? `Tawaran Pinjaman dari ${peerName}: ${formatRupiah(loan.principal)}`
            : `Permintaan Pinjaman dari ${peerName}: ${formatRupiah(loan.principal)}`,
        detail: `${loan.termCycles} cicilan · Bunga ${Math.round(loan.interestRate * 100)}%.`,
        timestampMs: loan.createdAtMs || nowMs,
        actionType: 'phone_p2p',
        actionLabel: 'Tinjau Pinjaman',
        targetP2p: { tab: 'loans', refId: loan.id },
      });
    } else if (
      (loan.status === 'active' || loan.status === 'defaulted') &&
      loan.borrowerUid === uid &&
      (loan.status === 'defaulted' || (loan.nextDueAtMs && nowMs > loan.nextDueAtMs))
    ) {
      items.push({
        id: `p2p_loan_due_${loan.id}_${loan.paidCycles}`,
        category: 'p2p',
        severity: loan.status === 'defaulted' ? 'critical' : 'warning',
        title:
          loan.status === 'defaulted'
            ? `Pinjaman P2P Macet: ${loan.lenderName}`
            : `Cicilan Pinjaman P2P Jatuh Tempo`,
        detail: `Sisa ${formatRupiah(loan.remaining)} ke ${loan.lenderName}. Segera bayar agar skor kredit aman.`,
        timestampMs: loan.nextDueAtMs || loan.updatedAtMs || nowMs,
        actionType: 'phone_p2p',
        actionLabel: 'Bayar Pinjaman',
        targetP2p: { tab: 'loans', refId: loan.id },
      });
    }
  }

  for (const gig of p2pGigs) {
    if (gig.status === 'submitted' && gig.posterUid === uid) {
      items.push({
        id: `p2p_gig_sub_${gig.id}`,
        category: 'p2p',
        severity: 'warning',
        title: `Hasil Jasa Siap Ditinjau: ${gig.title}`,
        detail: `${gig.workerName || 'Pekerja'} mengirim hasil kerja. Setujui untuk mencairkan escrow.`,
        timestampMs: gig.submittedAtMs || gig.updatedAtMs || nowMs,
        actionType: 'phone_p2p',
        actionLabel: 'Tinjau Jasa',
        targetP2p: { tab: 'gigs', refId: gig.id },
      });
    } else if (gig.status === 'in_progress' && gig.workerUid === uid) {
      items.push({
        id: `p2p_gig_wip_${gig.id}`,
        category: 'p2p',
        severity: 'info',
        title: `Order Jasa Aktif: ${gig.title}`,
        detail: `Upah bersih ${formatRupiah(gig.netPayout)} dari ${gig.posterName}.`,
        timestampMs: gig.acceptedAtMs || gig.updatedAtMs || nowMs,
        actionType: 'phone_p2p',
        actionLabel: 'Buka Jasa',
        targetP2p: { tab: 'gigs', refId: gig.id },
      });
    }
  }

  for (const part of businessPartnerships) {
    if (part.status === 'pending' && nowMs <= part.expiresAtMs && part.partnerUid === uid) {
      items.push({
        id: `p2p_part_${part.id}`,
        category: 'p2p',
        severity: 'info',
        title: `Undangan Mitra Bisnis: ${part.businessName}`,
        detail: `${part.ownerName} menawarkan bagi hasil ${part.sharePercent}% sebagai ${part.roleTitle}.`,
        timestampMs: part.createdAtMs || nowMs,
        actionType: 'phone_p2p',
        actionLabel: 'Tinjau Mitra',
        targetP2p: { tab: 'loans', refId: part.id },
      });
    }
  }

  const sevRank = { critical: 0, warning: 1, info: 2 };
  items.sort((a, b) => {
    if (sevRank[a.severity] !== sevRank[b.severity]) {
      return sevRank[a.severity] - sevRank[b.severity];
    }
    return b.timestampMs - a.timestampMs;
  });

  return items;
}

export function countUnmutedUnreadNotifications(
  items: PhoneNotificationItem[],
  mutedCategories: PhoneNotificationCategory[],
  seenIds: string[]
): number {
  const mutedSet = new Set(mutedCategories);
  const seenSet = new Set(seenIds);
  return items.filter((item) => !mutedSet.has(item.category) && !seenSet.has(item.id)).length;
}

function getMutedStorageKey(uid: string): string {
  return `ccl_phone_muted_cats_${uid}`;
}

function getSeenStorageKey(uid: string): string {
  return `ccl_phone_seen_notifs_${uid}`;
}

export function loadMutedNotificationCategories(uid: string): PhoneNotificationCategory[] {
  if (typeof window === 'undefined' || !window.localStorage || !uid) return [];
  try {
    const raw = window.localStorage.getItem(getMutedStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((c): c is PhoneNotificationCategory => VALID_CATEGORIES.has(c));
  } catch {
    return [];
  }
}

export function saveMutedNotificationCategories(
  uid: string,
  cats: PhoneNotificationCategory[]
): void {
  if (typeof window === 'undefined' || !window.localStorage || !uid) return;
  try {
    const clean = Array.from(new Set(cats.filter((c) => VALID_CATEGORIES.has(c))));
    window.localStorage.setItem(getMutedStorageKey(uid), JSON.stringify(clean));
  } catch {
    // Abaikan kuota penyimpanan browser penuh
  }
}

export function loadSeenNotificationIds(uid: string): string[] {
  if (typeof window === 'undefined' || !window.localStorage || !uid) return [];
  try {
    const raw = window.localStorage.getItem(getSeenStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is string => typeof x === 'string')
      .slice(-socialJson.maxLocalNotificationsReadKeys);
  } catch {
    return [];
  }
}

export function saveSeenNotificationIds(uid: string, ids: string[]): void {
  if (typeof window === 'undefined' || !window.localStorage || !uid) return;
  try {
    const trimmed = Array.from(new Set(ids)).slice(-socialJson.maxLocalNotificationsReadKeys);
    window.localStorage.setItem(getSeenStorageKey(uid), JSON.stringify(trimmed));
  } catch {
    // Abaikan kuota penyimpanan browser penuh
  }
}
