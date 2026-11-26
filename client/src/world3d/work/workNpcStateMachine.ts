import workSystemJson from '../../../../functions/src/config/workSystem.json';
import {
  getKasirTokoVariantConfig,
  normalizeMinimarketStationStates,
} from '../../../../functions/src/helpers/kasirMinimarketRuntime';
import {
  getLapakConfig,
  getLapakWorkplaceVariant,
  normalizeLapakStationStates,
} from '../../../../functions/src/helpers/lapakNiagaRuntime';
import {
  getProduksiVariantConfig,
  isProduksiWorkplace,
  normalizeProduksiStationStates,
} from '../../../../functions/src/helpers/produksiTeknisRuntime';
import {
  getGuruConfig,
  isGuruWorkplace,
  normalizeGuruStationStates,
  type GuruDeskId,
} from '../../../../functions/src/helpers/guruKelasRuntime';
import {
  getRuteWorkplaceConfig,
  isRuteArmadaWorkplace,
  normalizeRuteBatch,
} from '../../../../functions/src/helpers/ruteArmadaRuntime';
import {
  getPolisiConfig,
  isPolisiWorkplace,
  normalizePolisiStationStates,
} from '../../../../functions/src/helpers/polisiPatroliRuntime';
import {
  getPropertiConfig,
  isPropertiWorkplace,
  normalizeGedungSateArchive,
  normalizePropertiTour,
} from '../../../../functions/src/helpers/administrasiPropertiRuntime';
import {
  generateDeterministicQueueUnits,
  getWorkplaceSlotContext,
  hashWorkplaceSeed,
} from '../../../../functions/src/helpers/workRuntime';
import type {
  DeterministicQueueUnit,
  Gender,
  WorkRuntimeFamily,
  WorkplaceDoc,
  WorkSessionDoc,
} from '../../types/game';
import type { HairStyleId, OutfitPresetId } from '../assets/CharacterLowPoly';
import type { WorkBossNpcState, WorkNpcAgentState, WorkQueueVisualSnapshot } from './workTypes';

const SKIN_TONES = ['#F6D2B5', '#E8B88E', '#D2996C', '#B87A4B'] as const;
const HAIR_COLORS = ['#1E1B18', '#2E231D', '#4A382E', '#111827'] as const;
const SHIRT_COLORS = ['#2E7AC4', '#D64937', '#2D7A4E', '#C98A2B', '#6D4C9E', '#334155'] as const;
const PANTS_COLORS = ['#334155', '#1E293B', '#475569', '#57534E'] as const;
const MALE_HAIR: HairStyleId[] = ['spiky', 'neat_part'];
const FEMALE_HAIR: HairStyleId[] = ['wavy_lob', 'bob', 'ponytail', 'hijab_clean', 'hijab_motif'];

const BOSS_BY_WORKPLACE: Record<
  string,
  { name: string; roleTitle: string; x: number; z: number; rotY: number; shirt: string; outfit: OutfitPresetId }
> = {
  minimarket: {
    name: 'Teh Rini (Kepala Toko)',
    roleTitle: 'Kepala Toko Minimarket',
    x: -4.1,
    z: -0.7,
    rotY: 0.4,
    shirt: '#4588AF',
    outfit: 'kasual',
  },
  ruko_dangdeur: {
    name: 'Kang Hendra (Kepala Ruko)',
    roleTitle: 'Kepala Toko Ruko',
    x: -2.6,
    z: 2.85,
    rotY: Math.PI,
    shirt: '#4588AF',
    outfit: 'kasual',
  },
  koridor_braga: {
    name: 'Mba Nadia (Head Barista)',
    roleTitle: 'Head Barista Kafe',
    x: -1.6,
    z: -2.9,
    rotY: 0,
    shirt: '#B87842',
    outfit: 'kasual',
  },
  pasar: {
    name: 'Mang Oding (Bandar Pasar)',
    roleTitle: 'Bandar Grosir & Pengurus Pasar',
    x: 0,
    z: -4.1,
    rotY: 0,
    shirt: '#2D7A4E',
    outfit: 'kebaya',
  },
  kios_oleh_oleh_nagreg: {
    name: 'Kang Asep (Pemilik Kios)',
    roleTitle: 'Pemilik Kios Oleh-Oleh Nagreg',
    x: -4.1,
    z: -0.7,
    rotY: 0.4,
    shirt: '#B87842',
    outfit: 'batik',
  },
  factory_rancaekek: {
    name: 'Pak Maman (Mandor Shift)',
    roleTitle: 'Mandor Lantai Produksi',
    x: 5.0,
    z: -4.05,
    rotY: 0,
    shirt: '#EB6D26',
    outfit: 'proyek',
  },
  gudang_ekspedisi_rancaekek: {
    name: 'Pak Dadan (Kepala Gudang)',
    roleTitle: 'Kepala Gudang Ekspedisi',
    x: 5.0,
    z: -4.05,
    rotY: 0,
    shirt: '#EB6D26',
    outfit: 'proyek',
  },
  bengkel_nagreg: {
    name: 'Mang Ade (Kepala Montir)',
    roleTitle: 'Kepala Montir Bengkel',
    x: 3.2,
    z: -3.95,
    rotY: 0,
    shirt: '#C95534',
    outfit: 'proyek',
  },
  school_bandung: {
    name: 'Bu Ratna (Kepala Sekolah)',
    roleTitle: 'Kepala Sekolah SDN Harapan',
    x: 2.9,
    z: -3.35,
    rotY: 0,
    shirt: '#28644B',
    outfit: 'batik',
  },
  sekolah: {
    name: 'Pak Budi (Koordinator Kelas)',
    roleTitle: 'Koordinator Balai Kursus',
    x: 2.9,
    z: -3.35,
    rotY: 0,
    shirt: '#28644B',
    outfit: 'batik',
  },
  polsek: {
    name: 'Aiptu Wawan (Kanit Piket)',
    roleTitle: 'Kanit Piket Polsek',
    x: -2.4,
    z: -3.15,
    rotY: 0,
    shirt: '#3B342D',
    outfit: 'polisi',
  },
  kantor_agen: {
    name: 'Bu Siska (Manajer Agen)',
    roleTitle: 'Manajer Kantor Agen Properti',
    x: -2.0,
    z: -3.2,
    rotY: 0,
    shirt: '#28644B',
    outfit: 'dinas',
  },
  gedung_sate: {
    name: 'Pak Irwan (Kabag Administrasi)',
    roleTitle: 'Kepala Bagian Pelayanan',
    x: -2.0,
    z: -3.2,
    rotY: 0,
    shirt: '#28644B',
    outfit: 'dinas',
  },
  pos_kurir: {
    name: 'Kang Dedi (Kepala Pos)',
    roleTitle: 'Kepala Dispatch Pos Kurir',
    x: -2.5,
    z: -33.6,
    rotY: 0,
    shirt: '#EA580C',
    outfit: 'kasual',
  },
  pangkalan_ojek: {
    name: 'Bang Jaja (Koordinator CikOjek)',
    roleTitle: 'Koordinator Pangkalan CikOjek',
    x: 9.1,
    z: -43.8,
    rotY: 0,
    shirt: '#10B981',
    outfit: 'kasual',
  },
  terminal_angkot: {
    name: 'Mandor Yayat (Mandor Trayek)',
    roleTitle: 'Mandor Terminal Angkot',
    x: 1.2,
    z: -44.2,
    rotY: 0,
    shirt: '#0284C7',
    outfit: 'kasual',
  },
  pasar_grosir: {
    name: 'Pak Hendar (Kepala Gudang)',
    roleTitle: 'Kepala Muat Pasar Grosir',
    x: 41.2,
    z: -17.6,
    rotY: 0,
    shirt: '#D97706',
    outfit: 'proyek',
  },
};

function getQueueSlotsForWorkplace(workplaceId: string): Array<{ x: number; z: number; rotY: number }> {
  switch (workplaceId) {
    case 'minimarket':
    case 'ruko_dangdeur':
    case 'kios_oleh_oleh_nagreg':
      return [
        { x: -1.35, z: 1.35, rotY: -Math.PI / 2 },
        { x: -0.25, z: 1.55, rotY: -Math.PI / 2 },
        { x: 0.9, z: 1.75, rotY: -Math.PI / 2 },
        { x: 1.85, z: 2.2, rotY: -2.1 },
      ];
    case 'koridor_braga':
      return [
        { x: -1.4, z: -0.6, rotY: Math.PI },
        { x: -0.3, z: 0.2, rotY: -2.4 },
        { x: 0.7, z: 0.9, rotY: -2.4 },
      ];
    case 'pasar':
      return [
        { x: -3.0, z: 0.25, rotY: Math.PI },
        { x: -1.9, z: 1.05, rotY: -2.4 },
        { x: 2.8, z: 0.35, rotY: Math.PI },
        { x: 1.9, z: 1.2, rotY: 2.4 },
      ];
    case 'school_bandung':
    case 'sekolah':
      return [
        { x: -2.2, z: -0.05, rotY: Math.PI },
        { x: 0.2, z: -0.05, rotY: Math.PI },
        { x: 2.6, z: -0.05, rotY: Math.PI },
        { x: 0.2, z: 1.75, rotY: Math.PI },
        { x: 2.6, z: 1.75, rotY: Math.PI },
      ];
    case 'polsek':
      return [
        { x: -1.6, z: 0.45, rotY: -Math.PI / 3 },
        { x: -0.5, z: 1.35, rotY: -Math.PI / 3 },
        { x: 0.5, z: 2.0, rotY: -Math.PI / 3 },
      ];
    case 'kantor_agen':
    case 'gedung_sate':
      return [
        { x: 1.7, z: 0.35, rotY: 0 },
        { x: -1.1, z: -0.3, rotY: Math.PI },
        { x: -0.2, z: 0.85, rotY: Math.PI },
      ];
    case 'bengkel_nagreg':
      return [
        { x: -0.5, z: 0.6, rotY: -Math.PI / 2 },
        { x: 1.5, z: 1.5, rotY: -Math.PI / 2 },
      ];
    case 'factory_rancaekek':
    case 'gudang_ekspedisi_rancaekek':
      return [
        { x: -2.6, z: 0.65, rotY: Math.PI },
        { x: -0.2, z: 0.65, rotY: Math.PI },
        { x: 2.0, z: 0.65, rotY: Math.PI },
      ];
    case 'pos_kurir':
      return [
        { x: 2.9, z: -33.5, rotY: -Math.PI / 2 },
        { x: 3.8, z: -33.8, rotY: -Math.PI / 2 },
      ];
    case 'pangkalan_ojek':
      return [
        { x: 13.4, z: -43.5, rotY: -Math.PI / 2 },
        { x: 14.3, z: -43.9, rotY: -Math.PI / 2 },
      ];
    case 'terminal_angkot':
      return [
        { x: 6.9, z: -43.9, rotY: -Math.PI / 2 },
        { x: 7.9, z: -44.2, rotY: -Math.PI / 2 },
      ];
    case 'pasar_grosir':
      return [
        { x: 50.8, z: -17.3, rotY: -Math.PI / 2 },
        { x: 51.8, z: -17.7, rotY: -Math.PI / 2 },
      ];
    default:
      return [
        { x: -1.2, z: 0.8, rotY: Math.PI },
        { x: 0.2, z: 1.4, rotY: Math.PI },
      ];
  }
}

function buildSupervisorBubble(params: {
  workplaceId: string;
  workplace?: WorkplaceDoc | null;
  session: WorkSessionDoc | null | undefined;
  rankIndex: number;
  nowMs: number;
}): string {
  const { workplaceId, workplace, session, rankIndex, nowMs } = params;
  const isKasirToko =
    workplaceId === 'minimarket' ||
    workplaceId === 'ruko_dangdeur' ||
    workplaceId === 'koridor_braga';
  const isLapakNiaga =
    workplaceId === 'pasar' || workplaceId === 'kios_oleh_oleh_nagreg';

  if (isKasirToko) {
    const msgs = getKasirTokoVariantConfig(workplaceId).supervisorMessages;
    if (!session) return msgs.preShift;
    if (session.status === 'awaiting_claim') return msgs.awaitingClaim;
    if (session.mode === 'break') return msgs.onBreak;
    if (workplace?.stationStates?.[workplaceId]) {
      const mkState = normalizeMinimarketStationStates(workplace.stationStates[workplaceId]);
      if (mkState.spillIncident.active) return msgs.spillAlert;
      if (mkState.returnBasketCount >= Number(workSystemJson.kasirMinimarket.returnBasketCapacity ?? 3)) {
        return msgs.returnFullAlert;
      }
    }
    if (session.counters.errors >= 2) return msgs.errorWarning;
    const idleSec = Math.max(
      0,
      (nowMs - (session.lastEventAtMs || session.lastActiveAtMs || session.clockInAtMs)) / 1000
    );
    if (idleSec > 45 && session.counters.unitsDone === 0) return msgs.afkNudge;
    if (rankIndex >= 2) return msgs.seniorPraise;
    return `Semangat! Sudah ${session.counters.unitsDone} unit selesai (${session.wagePreview.qualityScore}%).`;
  }

  if (isLapakNiaga) {
    const msgs = getLapakWorkplaceVariant(workplaceId).supervisorMessages;
    const lapakCfg = getLapakConfig();
    if (!session) return msgs.preShift;
    if (session.status === 'awaiting_claim') return msgs.awaitingClaim;
    if (session.mode === 'break') return msgs.onBreak;
    if (workplace?.stationStates?.[workplaceId]) {
      const lapakState = normalizeLapakStationStates(workplace.stationStates[workplaceId]);
      if (lapakState.priceSurgeActive) return msgs.priceSurgeAlert;
      if (lapakState.wasteBasketCount >= Number(lapakCfg.wasteBinCapacity ?? 3)) {
        return msgs.wasteAlert;
      }
    }
    if (session.counters.errors >= 2) return msgs.errorWarning;
    const idleSec = Math.max(
      0,
      (nowMs - (session.lastEventAtMs || session.lastActiveAtMs || session.clockInAtMs)) / 1000
    );
    if (idleSec > 45 && session.counters.unitsDone === 0) return msgs.afkNudge;
    if (rankIndex >= 2) return msgs.seniorPraise;
    return `Laris! Sudah ${session.counters.unitsDone} transaksi selesai (${session.wagePreview.qualityScore}%).`;
  }

  if (isProduksiWorkplace(workplaceId)) {
    const msgs = getProduksiVariantConfig(workplaceId).supervisorMessages;
    if (!session) return msgs.preShift;
    if (session.status === 'awaiting_claim') return msgs.awaitingClaim;
    if (session.mode === 'break') return msgs.onBreak;
    if (workplace?.stationStates?.[workplaceId]) {
      const pState = normalizeProduksiStationStates(workplace.stationStates[workplaceId], workplaceId);
      const machines = Object.values(pState.machines);
      if (machines.some((m) => m.status === 'overheat')) return msgs.overheatAlert;
      if (machines.some((m) => m.status === 'jammed')) return msgs.jamAlert;
      if (pState.rawMaterialMoldyActive) return msgs.moldyAlert;
    }
    if (session.counters.errors >= 2) return msgs.errorWarning;
    const idleSec = Math.max(
      0,
      (nowMs - (session.lastEventAtMs || session.lastActiveAtMs || session.clockInAtMs)) / 1000
    );
    if (idleSec > 45 && session.counters.unitsDone === 0) return msgs.afkNudge;
    if (rankIndex >= 2) return msgs.seniorPraise;
    return `Produksi lancar! ${session.counters.unitsDone} unit selesai (${session.wagePreview.qualityScore}%).`;
  }

  if (isGuruWorkplace(workplaceId)) {
    const msgs = getGuruConfig().supervisorMessages;
    if (!session) return msgs.preShift;
    if (session.status === 'awaiting_claim') return msgs.awaitingClaim;
    if (session.mode === 'break') return msgs.onBreak;
    if (workplace?.stationStates?.[workplaceId]) {
      const gState = normalizeGuruStationStates(
        workplace.stationStates[workplaceId],
        workplaceId,
        workplace.seed,
        rankIndex
      );
      if (gState.chalkEmpty) return msgs.chalkEmptyAlert;
      if (gState.boardDirty) return msgs.dirtyBoardAlert;
      if (gState.rowdyIncidentActive) return msgs.rowdyAlert;
      if (gState.principalInspectionActive) return msgs.principalVisit;
    }
    if (session.counters.errors >= 2) return msgs.errorWarning;
    const idleSec = Math.max(
      0,
      (nowMs - (session.lastEventAtMs || session.lastActiveAtMs || session.clockInAtMs)) / 1000
    );
    if (idleSec > 45 && session.counters.unitsDone === 0) return msgs.afkNudge;
    if (rankIndex >= 2) return msgs.seniorPraise;
    return `Kelas kondusif! ${session.counters.unitsDone} aktivitas selesai (${session.wagePreview.qualityScore}%).`;
  }

  if (isRuteArmadaWorkplace(workplaceId)) {
    const msgs = getRuteWorkplaceConfig(workplaceId).supervisorMessages;
    if (!session) return msgs.preShift;
    if (session.status === 'awaiting_claim') return msgs.awaitingClaim;
    if (session.mode === 'break') return msgs.onBreak;
    const batch = normalizeRuteBatch(session.state?.ruteBatch);
    if (batch?.stops.some((s) => s.status === 'needs_return') && 'returnPendingAlert' in msgs) {
      return (msgs as { returnPendingAlert: string }).returnPendingAlert;
    }
    if (!batch || batch.stops.every((s) => s.status === 'delivered' || s.status === 'returned')) {
      if ((session.codCash || 0) > 0) return msgs.codPendingAlert;
      return msgs.loadReminder;
    }
    if (session.counters.errors >= 2) return msgs.errorWarning;
    if (rankIndex >= 2) return msgs.seniorPraise;
    const remainingStops = batch.stops.filter((s) => s.status === 'pending').length;
    return `Rute berjalan lancar! Sisa ${remainingStops} titik pada batch ini (${session.wagePreview.qualityScore}%).`;
  }

  if (isPolisiWorkplace(workplaceId)) {
    const msgs = getPolisiConfig().supervisorMessages;
    if (!session) return msgs.preShift;
    if (session.status === 'awaiting_claim') return msgs.awaitingClaim;
    if (session.mode === 'break') return msgs.onBreak;
    if (!session.state?.gearEquipped) return msgs.equipGearReminder;
    const polState = workplace?.stationStates?.[workplaceId]
      ? normalizePolisiStationStates(workplace.stationStates[workplaceId])
      : null;
    if (polState?.cellInspectionNeeded) return msgs.cellAlert;
    const bribes = Number(session.state?.bribesAccepted ?? 0);
    if (bribes > 0) return msgs.bribeWarning;
    if (session.counters.errors >= 2) return msgs.errorWarning;
    if (rankIndex >= 2) return msgs.seniorPraise;
    return `Siaga Polsek! ${session.counters.unitsDone} kasus & patroli selesai (Integritas ${Math.round(Number(session.state?.integrityScore ?? 100))}%).`;
  }

  if (isPropertiWorkplace(workplaceId)) {
    const msgs = getPropertiConfig().supervisorMessages;
    if (!session) return msgs.preShift;
    if (session.status === 'awaiting_claim') return msgs.awaitingClaim;
    if (session.mode === 'break') return msgs.onBreak;
    if (workplaceId === 'kantor_agen') {
      const tour = normalizePropertiTour(session.state?.propertiTour);
      if (!tour) return msgs.pickFileReminder;
      if (!tour.readyToClose) return msgs.tourReminder;
      return msgs.closingReminder;
    }
    const arc = normalizeGedungSateArchive(session.state?.gedungSateArchive);
    if (!arc?.pickedFromRack) return msgs.pickFileReminder;
    if (session.counters.errors >= 2) return msgs.errorWarning;
    if (rankIndex >= 2) return msgs.seniorPraise;
    return `Berkas ${arc.dossierCode} siap diverifikasi di Meja Konsultasi.`;
  }

  if (!session) {
    return 'Silakan absen masuk di papan absen untuk memulai shift.';
  }
  if (session.status === 'awaiting_claim') {
    return 'Shift selesai! Ambil slip gaji untuk klaim upah.';
  }
  if (session.mode === 'break') {
    return 'Selamat beristirahat sebentar. Lanjutkan kerja kalau sudah siap!';
  }
  if (session.counters.errors >= 2) {
    return 'Pelan-pelan saja, pastikan barang & nominal dicek teliti.';
  }
  const idleSec = Math.max(
    0,
    (nowMs - (session.lastEventAtMs || session.lastActiveAtMs || session.clockInAtMs)) / 1000
  );
  if (idleSec > 45 && session.counters.unitsDone === 0) {
    return 'Ayo mulai layani antrean — diam saja tidak dihitung gaji.';
  }
  if (rankIndex >= 2) {
    return 'Mantap, kerjaan senior rapi dan cepat!';
  }
  return `Semangat! Sudah ${session.counters.unitsDone} unit selesai (${session.wagePreview.qualityScore}%).`;
}

export function buildWorkQueueVisualSnapshot(params: {
  workplaceId: string;
  runtimeFamily: WorkRuntimeFamily;
  workplace?: WorkplaceDoc | null;
  session?: WorkSessionDoc | null;
  localUid: string;
  rankIndex?: number;
  nowMs: number;
  dayDurationMs?: number;
  epochMs?: number;
  maxVisibleQueue?: number;
}): WorkQueueVisualSnapshot {
  const {
    workplaceId,
    runtimeFamily,
    workplace,
    session,
    localUid,
    rankIndex = 0,
    nowMs,
    dayDurationMs = 24 * 60 * 1000,
    epochMs = 0,
    maxVisibleQueue = 4,
  } = params;

  const slotCtx = getWorkplaceSlotContext(workplaceId, nowMs, dayDurationMs, epochMs);
  const seed = workplace?.seed ?? slotCtx.seed;
  const startCursor = workplace?.queueCursor ?? 0;

  const units: DeterministicQueueUnit[] = generateDeterministicQueueUnits({
    workplaceId,
    runtimeFamily,
    seed,
    startCursor,
    count: maxVisibleQueue,
  });

  const bossMeta = BOSS_BY_WORKPLACE[workplaceId];
  const boss: WorkBossNpcState | null = bossMeta
    ? {
        id: `work_boss_${workplaceId}`,
        name: bossMeta.name,
        roleTitle: bossMeta.roleTitle,
        x: bossMeta.x,
        y: 0.02,
        z: bossMeta.z,
        rotY: bossMeta.rotY,
        gender: bossMeta.name.startsWith('Bu') || bossMeta.name.startsWith('Teh') || bossMeta.name.startsWith('Mba')
          ? 'perempuan'
          : 'laki-laki',
        skinColor: '#E8B88E',
        hairColor: '#1E1B18',
        shirtColor: bossMeta.shirt,
        pantsColor: '#1E293B',
        outfitPreset: bossMeta.outfit,
        bubbleText: buildSupervisorBubble({ workplaceId, workplace, session, rankIndex, nowMs }),
      }
    : null;

  const slots = getQueueSlotsForWorkplace(workplaceId);
  const claims = workplace?.claimedUnits ?? {};

  if (isGuruWorkplace(workplaceId)) {
    const guruCfg = getGuruConfig();
    const guruState = normalizeGuruStationStates(
      workplace?.stationStates?.[workplaceId],
      workplaceId,
      seed,
      rankIndex
    );
    const deskIds = guruCfg.deskIds as GuruDeskId[];
    const queueNpcs: WorkNpcAgentState[] = [];
    deskIds.forEach((deskId, idx) => {
      const desk = guruState.desks[deskId];
      const slot = slots[idx];
      if (!desk || !slot || desk.attendance === 'izin') return;

      const h = hashWorkplaceSeed(workplaceId, seed, idx + guruState.lessonIndex * 7);
      const gender: Gender = h % 2 === 0 ? 'perempuan' : 'laki-laki';
      const skinColor = SKIN_TONES[(h >>> 3) % SKIN_TONES.length];
      const hairColor = HAIR_COLORS[(h >>> 6) % HAIR_COLORS.length];
      const shirtColor = '#F8FAFC';
      const pantsColor = '#7F1D1D';
      const hairStyle =
        gender === 'perempuan'
          ? FEMALE_HAIR[(h >>> 14) % FEMALE_HAIR.length]
          : MALE_HAIR[(h >>> 14) % MALE_HAIR.length];

      const bubbleText =
        desk.status === 'raising_hand'
          ? 'Angkat tangan!'
          : desk.status === 'sleepy'
            ? 'Hoaaam... ngantuk'
            : desk.status === 'chatting'
              ? 'Bisik-bisik...'
              : desk.status === 'ready_to_collect'
                ? 'LKS siap!'
                : desk.status === 'doing_exercise'
                  ? 'Mengerjakan LKS'
                  : null;

      queueNpcs.push({
        id: `guru_student_${deskId}`,
        unitKey: `${workplaceId}_${deskId}`,
        queueIndex: idx,
        name: desk.studentName,
        roleLabel: 'Murid Kelas',
        status:
          desk.status === 'raising_hand' || desk.status === 'chatting' || desk.status === 'sleepy'
            ? 'at_counter'
            : 'queuing',
        x: slot.x,
        y: 0.02,
        z: slot.z,
        rotY: slot.rotY,
        anim: 'idle',
        gender,
        skinColor,
        hairColor,
        shirtColor,
        pantsColor,
        hairStyle,
        outfitPreset: 'pelajar',
        heldProp: desk.status === 'ready_to_collect' ? 'buku' : 'none',
        patienceRatio: Math.max(0.25, desk.focusScore / 100),
        isClaimedByOther: Boolean(desk.assistedByUid && desk.assistedByUid !== localUid),
        claimedByUid: desk.assistedByUid,
        orderHint: desk.questionPrompt || `${desk.studentName} · ${desk.status}`,
        bubbleText,
      });
    });

    return {
      workplaceId,
      runtimeFamily,
      boss,
      queueNpcs,
    };
  }

  const queueNpcs: WorkNpcAgentState[] = units.slice(0, slots.length).map((unit, idx) => {
    const h = hashWorkplaceSeed(workplaceId, seed, unit.unitIndex);
    const gender: Gender = h % 2 === 0 ? 'perempuan' : 'laki-laki';
    const skinColor = SKIN_TONES[(h >>> 3) % SKIN_TONES.length];
    const hairColor = HAIR_COLORS[(h >>> 6) % HAIR_COLORS.length];
    const shirtColor = SHIRT_COLORS[(h >>> 9) % SHIRT_COLORS.length];
    const pantsColor = PANTS_COLORS[(h >>> 12) % PANTS_COLORS.length];
    const hairStyle =
      gender === 'perempuan'
        ? FEMALE_HAIR[(h >>> 14) % FEMALE_HAIR.length]
        : MALE_HAIR[(h >>> 14) % MALE_HAIR.length];
    const outfitPreset: OutfitPresetId =
      runtimeFamily === 'guru_kelas'
        ? 'pelajar'
        : isProduksiWorkplace(workplaceId) && workplaceId !== 'bengkel_nagreg'
          ? 'proyek'
          : idx % 3 === 0
            ? 'batik'
            : 'kasual';

    const claim = claims[unit.unitKey];
    const isClaimedActive = Boolean(claim && claim.status === 'claimed');
    const isClaimedByOther = Boolean(isClaimedActive && claim!.uid !== localUid);
    const isBeingServedByMe = Boolean(isClaimedActive && claim!.uid === localUid);

    const status: WorkNpcAgentState['status'] = isBeingServedByMe
      ? 'being_served'
      : idx === 0
        ? 'at_counter'
        : 'queuing';

    // Hitung kesabaran deterministik berdasarkan slot antrean
    const patienceRatio =
      idx === 0 && session?.status === 'working' && session.mode === 'active'
        ? Math.max(0.15, 1 - ((nowMs / 1000) % 45) / 60)
        : 1;

    const slot = slots[idx];
    const bubbleText =
      isClaimedByOther
        ? 'Sedang dilayani rekan kerja'
        : isBeingServedByMe
          ? 'Diproses...'
          : idx === 0
            ? unit.label
            : null;

    return {
      id: `queue_npc_${unit.unitKey}`,
      unitKey: unit.unitKey,
      queueIndex: unit.unitIndex,
      name: unit.npcName,
      roleLabel:
        runtimeFamily === 'guru_kelas'
          ? 'Murid'
          : isProduksiWorkplace(workplaceId) && workplaceId !== 'bengkel_nagreg'
            ? 'Rekan Lini'
            : 'Pelanggan',
      status,
      x: slot.x,
      y: 0.02,
      z: slot.z,
      rotY: slot.rotY,
      anim: 'idle',
      gender,
      skinColor,
      hairColor,
      shirtColor,
      pantsColor,
      hairStyle,
      outfitPreset,
      heldProp: runtimeFamily === 'kasir_toko' && idx === 0 ? 'keranjang' : 'none',
      patienceRatio,
      isClaimedByOther,
      claimedByUid: claim?.uid ?? null,
      orderHint: unit.label,
      bubbleText,
    };
  });

  return {
    workplaceId,
    runtimeFamily,
    boss,
    queueNpcs,
  };
}
