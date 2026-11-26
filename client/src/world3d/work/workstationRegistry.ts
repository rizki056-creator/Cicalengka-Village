import {
  getKasirTokoVariantConfig,
  normalizeMinimarketStationStates,
  type MinimarketShelfId,
} from '../../../../functions/src/helpers/kasirMinimarketRuntime';
import {
  getLapakWorkplaceVariant,
  normalizeLapakStationStates,
} from '../../../../functions/src/helpers/lapakNiagaRuntime';
import {
  isProduksiWorkplace,
  normalizeProduksiStationStates,
  type ProduksiMachineId,
} from '../../../../functions/src/helpers/produksiTeknisRuntime';
import {
  getGuruConfig,
  isGuruWorkplace,
  normalizeGuruStationStates,
  type GuruDeskId,
} from '../../../../functions/src/helpers/guruKelasRuntime';
import {
  getNextActionableStop,
  getRuteWorkplaceConfig,
  isRuteArmadaWorkplace,
  normalizeRuteBatch,
  type RuteBatchStop,
} from '../../../../functions/src/helpers/ruteArmadaRuntime';
import {
  isPolisiWorkplace,
  normalizePolisiSpktCase,
  normalizePolisiStationStates,
  normalizePolisiTkpTask,
  normalizePolisiTrafficTask,
} from '../../../../functions/src/helpers/polisiPatroliRuntime';
import {
  isPropertiWorkplace,
  normalizeGedungSateArchive,
  normalizePropertiClientBrief,
  normalizePropertiTour,
} from '../../../../functions/src/helpers/administrasiPropertiRuntime';
import type { WorkplaceDoc, WorkSessionDoc } from '../../types/game';
import type { InteractionSensor } from '../interactions/sensorTypes';
import { canAcceptCarriedItem } from './workCarrySystem';
import type { CarriedWorkObject, WorkstationDef } from './workTypes';

const MINIMARKET_STATIONS: Omit<WorkstationDef, 'workplaceId'>[] = [
  {
    id: 'clock_board',
    locationScope: 'interior',
    role: 'clock_board',
    actionKind: 'clock_toggle',
    objectName: 'Papan Absen Minimarket',
    label: 'Absen Masuk / Pulang Shift',
    x: -4.4,
    y: 1.0,
    z: 3.0,
    radius: 1.75,
    accentColor: '#4588AF',
  },
  {
    id: 'pos_kasir',
    locationScope: 'interior',
    role: 'counter_pos',
    actionKind: 'serve_unit',
    objectName: 'Mesin Kasir & Scanner',
    label: 'Layani Pelanggan di Kasir',
    x: -2.6,
    y: 1.0,
    z: 2.1,
    radius: 2.05,
    accentColor: '#F2BC2E',
    acceptedCarryKinds: ['grocery_bag'],
  },
  {
    id: 'rak_stok',
    locationScope: 'interior',
    role: 'shelf',
    actionKind: 'pick_item',
    objectName: 'Gudang Kardus Stok Minimarket',
    label: 'Ambil Kardus Stok Barang',
    x: -4.2,
    y: 1.0,
    z: -1.85,
    radius: 1.85,
    accentColor: '#2D7A4E',
    givesCarryKind: 'stock_box',
  },
  {
    id: 'lorong_rak_1',
    locationScope: 'interior',
    role: 'shelf',
    actionKind: 'deliver_item',
    objectName: 'Lorong Rak 1 (Sembako & Snack)',
    label: 'Isi Ulang Lorong Rak 1',
    x: -1.8,
    y: 1.0,
    z: 0.25,
    radius: 1.75,
    accentColor: '#C95534',
    acceptedCarryKinds: ['stock_box'],
  },
  {
    id: 'lorong_rak_2',
    locationScope: 'interior',
    role: 'shelf',
    actionKind: 'deliver_item',
    objectName: 'Lorong Rak 2 (Rumah Tangga & Minuman)',
    label: 'Isi Ulang Lorong Rak 2',
    x: 2.0,
    y: 1.0,
    z: 0.25,
    radius: 1.75,
    accentColor: '#4588AF',
    acceptedCarryKinds: ['stock_box'],
  },
  {
    id: 'rak_pendingin',
    locationScope: 'interior',
    role: 'shelf',
    actionKind: 'deliver_item',
    objectName: 'Kulkas Minuman & Telur',
    label: 'Isi Ulang Kulkas Pendingin',
    x: -1.2,
    y: 1.0,
    z: -2.85,
    radius: 1.9,
    accentColor: '#5EB3D6',
    acceptedCarryKinds: ['stock_box'],
  },
];

const TOKO_KAFE_STATIONS: Omit<WorkstationDef, 'workplaceId'>[] = [
  {
    id: 'clock_board',
    locationScope: 'interior',
    role: 'clock_board',
    actionKind: 'clock_toggle',
    objectName: 'Papan Jadwal Barista Braga',
    label: 'Absen Masuk / Pulang Shift',
    x: -3.55,
    y: 1.0,
    z: 2.35,
    radius: 1.55,
    accentColor: '#B87842',
  },
  {
    id: 'pos_kasir',
    locationScope: 'interior',
    role: 'counter_pos',
    actionKind: 'serve_unit',
    objectName: 'Konter Mesin Espresso & Kasir Braga',
    label: 'Racik & Tagih Pelanggan Kafe',
    x: -1.6,
    y: 1.0,
    z: -1.1,
    radius: 1.8,
    accentColor: '#F2BC2E',
    acceptedCarryKinds: ['coffee_tray'],
  },
  {
    id: 'rak_stok',
    locationScope: 'interior',
    role: 'shelf',
    actionKind: 'pick_item',
    objectName: 'Stok Biji Kopi & Bahan Minuman',
    label: 'Ambil Nampan Stok Kopi & Pastry',
    x: -2.9,
    y: 1.0,
    z: -1.35,
    radius: 1.65,
    accentColor: '#2D7A4E',
    givesCarryKind: 'coffee_tray',
  },
  {
    id: 'lorong_rak_1',
    locationScope: 'interior',
    role: 'shelf',
    actionKind: 'deliver_item',
    objectName: 'Etalase Pastry & Roti Kafe',
    label: 'Isi Ulang Etalase Pastry',
    x: 1.8,
    y: 1.0,
    z: 0.7,
    radius: 1.6,
    accentColor: '#C95534',
    acceptedCarryKinds: ['coffee_tray', 'stock_box'],
  },
  {
    id: 'lorong_rak_2',
    locationScope: 'interior',
    role: 'shelf',
    actionKind: 'deliver_item',
    objectName: 'Rak Biji Kopi & Sirup',
    label: 'Isi Ulang Rak Kopi & Sirup',
    x: 1.8,
    y: 1.0,
    z: -1.1,
    radius: 1.6,
    accentColor: '#B87842',
    acceptedCarryKinds: ['coffee_tray', 'stock_box'],
  },
  {
    id: 'rak_pendingin',
    locationScope: 'interior',
    role: 'shelf',
    actionKind: 'deliver_item',
    objectName: 'Kulkas Susu & Es Kafe',
    label: 'Isi Ulang Kulkas Kafe',
    x: 3.0,
    y: 1.0,
    z: -2.2,
    radius: 1.65,
    accentColor: '#5EB3D6',
    acceptedCarryKinds: ['coffee_tray', 'stock_box'],
  },
];

const PASAR_STATIONS: Omit<WorkstationDef, 'workplaceId'>[] = [
  {
    id: 'clock_board',
    locationScope: 'interior',
    role: 'clock_board',
    actionKind: 'clock_toggle',
    objectName: 'Pos Retribusi Kepala Pasar',
    label: 'Absen Masuk / Pulang Lapak',
    x: 0,
    y: 1.0,
    z: -2.25,
    radius: 1.85,
    accentColor: '#2D7A4E',
  },
  {
    id: 'gudang_peti',
    locationScope: 'interior',
    role: 'shelf',
    actionKind: 'pick_item',
    objectName: 'Tumpukan Peti Hasil Bumi',
    label: 'Angkat Peti Sayur / Sembako',
    x: -4.4,
    y: 1.0,
    z: 1.7,
    radius: 1.9,
    accentColor: '#B87842',
    givesCarryKind: 'produce_crate',
  },
  {
    id: 'timbangan_lapak',
    locationScope: 'interior',
    role: 'scale',
    actionKind: 'serve_unit',
    objectName: 'Lapak Timbangan & Tawar-Menawar',
    label: 'Timbang & Layani Pembeli',
    x: -3.6,
    y: 1.0,
    z: -0.6,
    radius: 2.0,
    accentColor: '#F2BC2E',
    acceptedCarryKinds: ['produce_crate'],
  },
  {
    id: 'lapak_grosir',
    locationScope: 'interior',
    role: 'counter_pos',
    actionKind: 'deliver_item',
    objectName: 'Lapak Sembako Timur',
    label: 'Isi Ulang Stok Lapak Sembako',
    x: 3.6,
    y: 1.0,
    z: -0.6,
    radius: 2.0,
    accentColor: '#C95534',
    acceptedCarryKinds: ['produce_crate'],
  },
];

const KIOS_NAGREG_STATIONS: Omit<WorkstationDef, 'workplaceId'>[] = [
  {
    id: 'clock_board',
    locationScope: 'interior',
    role: 'clock_board',
    actionKind: 'clock_toggle',
    objectName: 'Papan Absen Kios Nagreg',
    label: 'Absen Masuk / Pulang Kios',
    x: -4.4,
    y: 1.0,
    z: 3.0,
    radius: 1.75,
    accentColor: '#B87842',
  },
  {
    id: 'gudang_peti',
    locationScope: 'interior',
    role: 'shelf',
    actionKind: 'pick_item',
    objectName: 'Gudang Peti Kopi & Oleh-Oleh',
    label: 'Angkat Peti Oleh-Oleh Sunda',
    x: -4.2,
    y: 1.0,
    z: -1.85,
    radius: 1.85,
    accentColor: '#B87842',
    givesCarryKind: 'produce_crate',
  },
  {
    id: 'timbangan_lapak',
    locationScope: 'interior',
    role: 'scale',
    actionKind: 'serve_unit',
    objectName: 'Meja Timbang & Paket Oleh-Oleh',
    label: 'Timbang & Layani Wisatawan',
    x: -2.6,
    y: 1.0,
    z: 2.1,
    radius: 2.05,
    accentColor: '#F2BC2E',
    acceptedCarryKinds: ['produce_crate'],
  },
  {
    id: 'lapak_grosir',
    locationScope: 'interior',
    role: 'counter_pos',
    actionKind: 'deliver_item',
    objectName: 'Rak Pajangan Oleh-Oleh & Teh',
    label: 'Isi Ulang Rak Oleh-Oleh',
    x: 2.0,
    y: 1.0,
    z: 0.25,
    radius: 1.85,
    accentColor: '#C95534',
    acceptedCarryKinds: ['produce_crate'],
  },
];

const PABRIK_STATIONS: Omit<WorkstationDef, 'workplaceId'>[] = [
  {
    id: 'clock_board',
    locationScope: 'interior',
    role: 'clock_board',
    actionKind: 'clock_toggle',
    objectName: 'Meja Absen Mandor Pabrik',
    label: 'Absen Masuk / Pulang Shift',
    x: 4.5,
    y: 1.0,
    z: -2.0,
    radius: 1.9,
    accentColor: '#F2BC2E',
  },
  {
    id: 'rak_bahan_pabrik',
    locationScope: 'interior',
    role: 'shelf',
    actionKind: 'pick_item',
    objectName: 'Tumpukan Bahan & Gulungan Kain',
    label: 'Ambil Gulungan Kain / Peti',
    x: 4.2,
    y: 1.0,
    z: 1.9,
    radius: 2.0,
    accentColor: '#B87842',
    givesCarryKind: 'fabric_roll',
  },
  {
    id: 'mesin_press_1',
    locationScope: 'interior',
    role: 'loom_machine',
    actionKind: 'operate_tool',
    objectName: 'Mesin Tenun / Press #1',
    label: 'Muat Bahan & Operasikan Mesin #1',
    x: -4.2,
    y: 1.0,
    z: -2.3,
    radius: 2.1,
    accentColor: '#C95534',
    acceptedCarryKinds: ['fabric_roll'],
  },
  {
    id: 'mesin_press_2',
    locationScope: 'interior',
    role: 'loom_machine',
    actionKind: 'operate_tool',
    objectName: 'Mesin Tenun / Press #2',
    label: 'Muat Bahan & Operasikan Mesin #2',
    x: 1.2,
    y: 1.0,
    z: -2.3,
    radius: 2.1,
    accentColor: '#2E7AC4',
    acceptedCarryKinds: ['fabric_roll'],
  },
  {
    id: 'konveyor_qc',
    locationScope: 'interior',
    role: 'qc_table',
    actionKind: 'inspect_unit',
    objectName: 'Meja Inspeksi & Lini Konveyor',
    label: 'Periksa Kualitas & Kemas Unit',
    x: 0.8,
    y: 1.0,
    z: -0.1,
    radius: 2.2,
    accentColor: '#2E7AC4',
  },
];

const BENGKEL_STATIONS: Omit<WorkstationDef, 'workplaceId'>[] = [
  {
    id: 'clock_board',
    locationScope: 'interior',
    role: 'clock_board',
    actionKind: 'clock_toggle',
    objectName: 'Meja Kepala Montir',
    label: 'Absen Masuk / Pulang Shift',
    x: 3.0,
    y: 1.0,
    z: -1.9,
    radius: 1.8,
    accentColor: '#C95534',
  },
  {
    id: 'rak_perkakas',
    locationScope: 'interior',
    role: 'tool_rack',
    actionKind: 'pick_item',
    objectName: 'Rak Perkakas & Oli',
    label: 'Ambil Oli & Kunci Servis',
    x: -4.4,
    y: 1.0,
    z: -2.4,
    radius: 1.9,
    accentColor: '#F2BC2E',
    givesCarryKind: 'machine_oil',
  },
  {
    id: 'area_servis',
    locationScope: 'interior',
    role: 'service_bay',
    actionKind: 'operate_tool',
    objectName: 'Bay Servis Kendaraan',
    label: 'Kerjakan Servis Kendaraan',
    x: -2.5,
    y: 1.0,
    z: 0.4,
    radius: 2.2,
    accentColor: '#2E7AC4',
    acceptedCarryKinds: ['machine_oil'],
  },
  {
    id: 'meja_montir',
    locationScope: 'interior',
    role: 'qc_table',
    actionKind: 'inspect_unit',
    objectName: 'Meja Uji & Kalibrasi Rem',
    label: 'Uji Kualitas & Selesaikan Servis',
    x: 1.8,
    y: 1.0,
    z: -1.9,
    radius: 1.9,
    accentColor: '#2D7A4E',
  },
];

const KELAS_STATIONS: Omit<WorkstationDef, 'workplaceId'>[] = [
  {
    id: 'clock_board',
    locationScope: 'interior',
    role: 'clock_board',
    actionKind: 'clock_toggle',
    objectName: 'Meja Piket & Agenda Guru',
    label: 'Absen Masuk / Pulang Mengajar',
    x: 1.8,
    y: 1.0,
    z: -1.7,
    radius: 1.8,
    accentColor: '#28644B',
  },
  {
    id: 'meja_guru',
    locationScope: 'interior',
    role: 'podium',
    actionKind: 'inspect_unit',
    objectName: 'Meja Guru & Tumpukan LKS',
    label: 'Koreksi Buku & LKS Murid',
    x: 1.8,
    y: 1.0,
    z: -1.7,
    radius: 1.85,
    accentColor: '#D64937',
  },
  {
    id: 'rak_buku_kelas',
    locationScope: 'interior',
    role: 'shelf',
    actionKind: 'pick_item',
    objectName: 'Rak Buku & Modul Kelas',
    label: 'Ambil Buku Materi & Daftar Hadir',
    x: -3.5,
    y: 1.0,
    z: -2.6,
    radius: 1.85,
    accentColor: '#B87842',
    givesCarryKind: 'textbook_stack',
  },
  {
    id: 'papan_tulis',
    locationScope: 'interior',
    role: 'blackboard',
    actionKind: 'serve_unit',
    objectName: 'Papan Tulis & Podium Kelas',
    label: 'Jelaskan Materi di Papan Tulis',
    x: -0.2,
    y: 1.0,
    z: -3.0,
    radius: 1.95,
    accentColor: '#28644B',
    acceptedCarryKinds: ['textbook_stack'],
  },
  {
    id: 'meja_murid_1',
    locationScope: 'interior',
    role: 'podium',
    actionKind: 'serve_unit',
    objectName: 'Bangku Murid 1',
    label: 'Bimbing Murid Bangku 1',
    x: -2.2,
    y: 1.0,
    z: 0.25,
    radius: 1.55,
    accentColor: '#CFA261',
  },
  {
    id: 'meja_murid_2',
    locationScope: 'interior',
    role: 'podium',
    actionKind: 'serve_unit',
    objectName: 'Bangku Murid 2',
    label: 'Bimbing Murid Bangku 2',
    x: 0.2,
    y: 1.0,
    z: 0.25,
    radius: 1.55,
    accentColor: '#CFA261',
  },
  {
    id: 'meja_murid_3',
    locationScope: 'interior',
    role: 'podium',
    actionKind: 'serve_unit',
    objectName: 'Bangku Murid 3',
    label: 'Bimbing Murid Bangku 3',
    x: 2.6,
    y: 1.0,
    z: 0.25,
    radius: 1.55,
    accentColor: '#CFA261',
  },
  {
    id: 'meja_murid_4',
    locationScope: 'interior',
    role: 'podium',
    actionKind: 'serve_unit',
    objectName: 'Bangku Murid 4',
    label: 'Bimbing Murid Bangku 4',
    x: 0.2,
    y: 1.0,
    z: 2.05,
    radius: 1.55,
    accentColor: '#CFA261',
  },
  {
    id: 'meja_murid_5',
    locationScope: 'interior',
    role: 'podium',
    actionKind: 'serve_unit',
    objectName: 'Bangku Murid 5',
    label: 'Bimbing Murid Bangku 5',
    x: 2.6,
    y: 1.0,
    z: 2.05,
    radius: 1.55,
    accentColor: '#CFA261',
  },
];

const POLSEK_STATIONS: Omit<WorkstationDef, 'workplaceId'>[] = [
  {
    id: 'clock_board',
    locationScope: 'interior',
    role: 'clock_board',
    actionKind: 'clock_toggle',
    objectName: 'Meja Piket SPKT Polsek',
    label: 'Apel Masuk / Selesai Dinas',
    x: -2.4,
    y: 1.0,
    z: -1.15,
    radius: 1.9,
    accentColor: '#F2BC2E',
  },
  {
    id: 'lemari_berkas',
    locationScope: 'interior',
    role: 'archive_rack',
    actionKind: 'pick_item',
    objectName: 'Lemari Perlengkapan & Bukti',
    label: 'Ambil Tas Pemeriksaan / Surat Tugas',
    x: -4.1,
    y: 1.0,
    z: -2.8,
    radius: 1.8,
    accentColor: '#4A3C31',
    givesCarryKind: 'evidence_kit',
  },
  {
    id: 'meja_penyidik',
    locationScope: 'interior',
    role: 'evidence_desk',
    actionKind: 'serve_unit',
    objectName: 'Meja Penyidik & Berita Acara',
    label: 'Proses Laporan / Tutup Kasus',
    x: -2.3,
    y: 1.0,
    z: 0.85,
    radius: 1.8,
    accentColor: '#2E7AC4',
    acceptedCarryKinds: ['evidence_kit'],
  },
  {
    id: 'sel_tahanan',
    locationScope: 'interior',
    role: 'patrol_post',
    actionKind: 'handle_incident',
    objectName: 'Ruang Sel Tahanan Polsek',
    label: 'Periksa Kondisi Sel Tahanan',
    x: 3.6,
    y: 1.0,
    z: 0.25,
    radius: 1.9,
    accentColor: '#EF4444',
  },
];

const KANTOR_ADMIN_STATIONS: Omit<WorkstationDef, 'workplaceId'>[] = [
  {
    id: 'clock_board',
    locationScope: 'interior',
    role: 'clock_board',
    actionKind: 'clock_toggle',
    objectName: 'Loket Absensi Pelayanan',
    label: 'Absen Masuk / Pulang Dinas',
    x: -2.0,
    y: 1.0,
    z: -1.25,
    radius: 1.85,
    accentColor: '#28644B',
  },
  {
    id: 'rak_arsip_1',
    locationScope: 'interior',
    role: 'archive_rack',
    actionKind: 'pick_item',
    objectName: 'Rak Arsip & Berkas Properti',
    label: 'Ambil Map Berkas Klien / Arsip',
    x: -3.6,
    y: 1.0,
    z: -2.6,
    radius: 1.85,
    accentColor: '#744A2D',
    givesCarryKind: 'property_dossier',
  },
  {
    id: 'meja_konsultasi',
    locationScope: 'interior',
    role: 'client_desk',
    actionKind: 'serve_unit',
    objectName: 'Meja Konsultasi & Penandatanganan',
    label: 'Verifikasi Berkas & Layani Klien',
    x: 2.3,
    y: 1.0,
    z: -0.7,
    radius: 1.9,
    accentColor: '#F2BC2E',
    acceptedCarryKinds: ['property_dossier'],
  },
];

function buildRuteExteriorStations(workplaceId: string): WorkstationDef[] {
  if (!isRuteArmadaWorkplace(workplaceId)) return [];
  const cfg = getRuteWorkplaceConfig(workplaceId);
  const { clock_board: cb, loading_bay: lb } = cfg.stations;

  const isKurir = workplaceId === 'pos_kurir';
  const isOjek = workplaceId === 'pangkalan_ojek';
  const isAngkot = workplaceId === 'terminal_angkot';
  const isLogistik = workplaceId === 'pasar_grosir';

  const clockName = isKurir
    ? 'Loket Dispatch Pos Kurir'
    : isOjek
      ? 'Pos Koordinator CikOjek'
      : isAngkot
        ? 'Pos Mandor Terminal Angkot'
        : 'Loket Absen Gudang Pasar Grosir';

  const clockLabel = isKurir
    ? 'Absen Masuk / Pulang Kurir'
    : isOjek
      ? 'Absen Masuk / Pulang CikOjek'
      : isAngkot
        ? 'Absen Masuk / Pulang Angkot'
        : 'Absen Masuk / Pulang Logistik';

  const bayName = isKurir
    ? 'Rak Sortir Paket Pos Kurir'
    : isOjek
      ? 'Meja Order Pangkalan CikOjek'
      : isAngkot
        ? 'Loket Kartu Trayek Angkot'
        : 'Dermaga Muat Kargo Grosir';

  const bayLabel = isKurir
    ? 'Muat Batch Paket Pengiriman'
    : isOjek
      ? 'Ambil Order Penumpang CikOjek'
      : isAngkot
        ? 'Ambil Kartu Trayek Angkot'
        : 'Susun Muatan & Surat Jalan';

  const accentColor = isKurir
    ? '#EA580C'
    : isOjek
      ? '#10B981'
      : isAngkot
        ? '#0284C7'
        : '#D97706';

  return [
    {
      id: 'clock_board',
      workplaceId,
      locationScope: 'exterior',
      zone: 'cicalengka',
      role: 'clock_board',
      actionKind: 'clock_toggle',
      objectName: clockName,
      label: clockLabel,
      x: cb.x,
      y: 1.0,
      z: cb.z,
      radius: 2.35,
      accentColor,
    },
    {
      id: 'loading_bay',
      workplaceId,
      locationScope: 'exterior',
      zone: 'cicalengka',
      role: isOjek || isAngkot ? 'dispatch_desk' : 'loading_bay',
      actionKind: 'operate_tool',
      objectName: bayName,
      label: bayLabel,
      x: lb.x,
      y: 1.0,
      z: lb.z,
      radius: isLogistik ? 3.0 : 2.45,
      accentColor: '#F2BC2E',
      givesCarryKind: isKurir ? 'parcel_box' : isLogistik ? 'produce_crate' : undefined,
    },
  ];
}

function bindStations(workplaceId: string, raw: Omit<WorkstationDef, 'workplaceId'>[]): WorkstationDef[] {
  return raw.map((st) => ({ ...st, workplaceId }));
}

export function getWorkstationsForWorkplace(
  workplaceId: string,
  locationScope: 'interior' | 'exterior' = 'interior'
): WorkstationDef[] {
  if (locationScope === 'exterior') {
    if (isRuteArmadaWorkplace(workplaceId)) {
      return buildRuteExteriorStations(workplaceId);
    }
    return [];
  }

  switch (workplaceId) {
    case 'minimarket':
    case 'ruko_dangdeur':
      return bindStations(workplaceId, MINIMARKET_STATIONS);
    case 'koridor_braga':
      return bindStations(workplaceId, TOKO_KAFE_STATIONS);
    case 'pasar':
      return bindStations(workplaceId, PASAR_STATIONS);
    case 'kios_oleh_oleh_nagreg':
      return bindStations(workplaceId, KIOS_NAGREG_STATIONS);
    case 'factory_rancaekek':
    case 'gudang_ekspedisi_rancaekek':
      return bindStations(workplaceId, PABRIK_STATIONS);
    case 'bengkel_nagreg':
      return bindStations(workplaceId, BENGKEL_STATIONS);
    case 'school_bandung':
    case 'sekolah':
      return bindStations(workplaceId, KELAS_STATIONS);
    case 'polsek':
      return bindStations(workplaceId, POLSEK_STATIONS);
    case 'kantor_agen':
    case 'gedung_sate':
      return bindStations(workplaceId, KANTOR_ADMIN_STATIONS);
    default:
      return [];
  }
}

export function buildWorkstationSensors(params: {
  workplaceId: string;
  locationScope: 'interior' | 'exterior';
  playerJobId: string | null | undefined;
  playerJobWorkplaceId: string | null | undefined;
  playerJobWorkMode: 'legacy' | 'embodied' | null | undefined;
  activeSession: WorkSessionDoc | null | undefined;
  carriedObject: CarriedWorkObject | null | undefined;
  workplace?: WorkplaceDoc | null;
  rankIndex?: number;
}): InteractionSensor[] {
  const {
    workplaceId,
    locationScope,
    playerJobWorkplaceId,
    playerJobWorkMode,
    activeSession,
    carriedObject,
    workplace,
    rankIndex = 0,
  } = params;

  // Aktifkan sensor stasiun kerja embodied jika pekerjaan pemain bertipe embodied dan cocok tempat kerjanya,
  // atau jika sudah ada workSession aktif di workplace ini.
  const hasActiveSessionHere =
    Boolean(activeSession) &&
    activeSession?.workplaceId === workplaceId &&
    (activeSession.status === 'working' || activeSession.status === 'awaiting_claim');
  const isEmbodiedWorkerHere =
    playerJobWorkMode === 'embodied' && playerJobWorkplaceId === workplaceId;

  if (!hasActiveSessionHere && !isEmbodiedWorkerHere) {
    return [];
  }

  const stations = getWorkstationsForWorkplace(workplaceId, locationScope);
  const sensors: InteractionSensor[] = [];
  const isClockedIn = Boolean(activeSession && activeSession.status === 'working');
  const isOnBreak = activeSession?.mode === 'break';
  const isKasirToko =
    workplaceId === 'minimarket' ||
    workplaceId === 'ruko_dangdeur' ||
    workplaceId === 'koridor_braga';
  const isLapakNiaga =
    workplaceId === 'pasar' || workplaceId === 'kios_oleh_oleh_nagreg';
  const isProduksi = isProduksiWorkplace(workplaceId);
  const isGuru = isGuruWorkplace(workplaceId);
  const isRuteArmada = isRuteArmadaWorkplace(workplaceId);
  const isPolisi = isPolisiWorkplace(workplaceId);
  const isProperti = isPropertiWorkplace(workplaceId);

  const mkState = isKasirToko
    ? normalizeMinimarketStationStates(workplace?.stationStates?.[workplaceId])
    : null;
  const lapakState = isLapakNiaga
    ? normalizeLapakStationStates(workplace?.stationStates?.[workplaceId])
    : null;
  const produksiState = isProduksi
    ? normalizeProduksiStationStates(workplace?.stationStates?.[workplaceId], workplaceId)
    : null;
  const guruState = isGuru
    ? normalizeGuruStationStates(
        workplace?.stationStates?.[workplaceId],
        workplaceId,
        workplace?.seed ?? 101,
        rankIndex
      )
    : null;
  const ruteBatch = isRuteArmada
    ? normalizeRuteBatch(activeSession?.state?.ruteBatch)
    : null;
  const polisiState = isPolisi
    ? normalizePolisiStationStates(workplace?.stationStates?.[workplaceId])
    : null;
  const polisiGearEquipped = Boolean(activeSession?.state?.gearEquipped);
  const polisiSpktCase = isPolisi ? normalizePolisiSpktCase(activeSession?.state?.spktCase) : null;
  const polisiTrafficTask = isPolisi
    ? normalizePolisiTrafficTask(activeSession?.state?.trafficTask)
    : null;
  const polisiTkpTask = isPolisi ? normalizePolisiTkpTask(activeSession?.state?.tkpTask) : null;
  const propertiBrief =
    isProperti && workplaceId === 'kantor_agen'
      ? normalizePropertiClientBrief(activeSession?.state?.propertiClientBrief)
      : null;
  const propertiTour =
    isProperti && workplaceId === 'kantor_agen'
      ? normalizePropertiTour(activeSession?.state?.propertiTour)
      : null;
  const gedungSateArchive =
    isProperti && workplaceId === 'gedung_sate'
      ? normalizeGedungSateArchive(activeSession?.state?.gedungSateArchive)
      : null;
  const hasPendingRuteStops = Boolean(
    ruteBatch && ruteBatch.stops.some((s) => s.status === 'pending')
  );
  const needsReturnStop = ruteBatch
    ? ruteBatch.stops.find((s) => s.status === 'needs_return') ?? null
    : null;
  const kasirVariant = isKasirToko ? getKasirTokoVariantConfig(workplaceId) : null;
  const lapakVariant = isLapakNiaga ? getLapakWorkplaceVariant(workplaceId) : null;
  const guruCfg = isGuru ? getGuruConfig() : null;

  for (const st of stations) {
    if (st.role === 'clock_board') {
      const clockLabel = !activeSession
        ? 'Absen Masuk Shift'
        : activeSession.status === 'awaiting_claim'
          ? 'Ambil Slip & Klaim Gaji'
          : 'Absen Pulang (Selesai Shift)';

      const actions: InteractionSensor['actions'] = [
        {
          actionId: `ws_${st.id}_clock`,
          target: {
            type: 'work_station',
            workplaceId,
            stationId: st.id,
            role: st.role,
            actionKind: st.actionKind,
            label: clockLabel,
          },
          label: clockLabel,
          objectName: st.objectName,
          category: 'job_site',
          priorityOffset: 65,
        },
      ];

      if (isClockedIn && activeSession) {
        if (isRuteArmada && (activeSession.codCash || 0) > 0 && !isOnBreak) {
          actions.push({
            actionId: `ws_${st.id}_settle_cod`,
            target: {
              type: 'work_station',
              workplaceId,
              stationId: st.id,
              role: st.role,
              actionKind: 'settle_drawer',
              label: `Setor Tunai COD / Trayek (Rp ${Math.round(activeSession.codCash).toLocaleString('id-ID')})`,
            },
            label: `Setor Tunai COD (Rp ${Math.round(activeSession.codCash).toLocaleString('id-ID')})`,
            objectName: st.objectName,
            category: 'job_site',
            priorityOffset: !hasPendingRuteStops && !needsReturnStop ? 68 : 26,
          });
        }

        actions.push({
          actionId: `ws_${st.id}_break`,
          target: {
            type: 'work_station',
            workplaceId,
            stationId: st.id,
            role: st.role,
            actionKind: 'break_toggle',
            label: isOnBreak ? 'Lanjut Kerja (Selesai Istirahat)' : 'Istirahat Sebentar',
          },
          label: isOnBreak ? 'Lanjut Kerja' : 'Istirahat Sebentar',
          objectName: st.objectName,
          category: 'job_site',
          priorityOffset: 20,
        });

        if (isKasirToko && !isOnBreak && rankIndex >= 2) {
          actions.push({
            actionId: `ws_${st.id}_audit`,
            target: {
              type: 'work_station',
              workplaceId,
              stationId: st.id,
              role: st.role,
              actionKind: 'handle_incident',
              label: 'Audit Brankas Kas (Kepala Toko)',
            },
            label: 'Audit Brankas Kas',
            objectName: st.objectName,
            category: 'job_site',
            priorityOffset: 15,
          });
        }

        if (
          isLapakNiaga &&
          lapakState &&
          !isOnBreak &&
          (lapakState.stalls.lapak_utama < 6 || lapakState.stalls.lapak_grosir < 6)
        ) {
          actions.push({
            actionId: `ws_${st.id}_bandar_stock`,
            target: {
              type: 'work_station',
              workplaceId,
              stationId: st.id,
              role: st.role,
              actionKind: 'handle_incident',
              label:
                workplaceId === 'kios_oleh_oleh_nagreg'
                  ? 'Pesan Stok Darurat Pemasok'
                  : 'Beli Stok Darurat Bandar',
            },
            label:
              workplaceId === 'kios_oleh_oleh_nagreg'
                ? 'Pesan Stok Darurat Pemasok'
                : 'Beli Stok Darurat Bandar',
            objectName: st.objectName,
            category: 'job_site',
            priorityOffset: 22,
          });
        }
      }

      sensors.push({
        id: `workstation:${workplaceId}:${st.id}`,
        ownerId: st.id,
        objectName: st.objectName,
        geometry: {
          kind: 'circle',
          x: st.x,
          y: st.y,
          z: st.z,
          radius: st.radius,
          halfH: 1.25,
        },
        requireFacing: false,
        requireLineOfSight: false,
        actions,
      });
      continue;
    }

    // Stasiun kerja operasional hanya aktif saat sudah absen masuk & tidak sedang istirahat
    let locked = false;
    let lockReason: string | undefined;

    if (!isClockedIn) {
      locked = true;
      lockReason = 'Absen masuk dulu di papan absen.';
    } else if (isOnBreak) {
      locked = true;
      lockReason = 'Sedang istirahat — lanjutkan kerja dulu.';
    } else if (st.actionKind === 'pick_item' && carriedObject) {
      locked = true;
      lockReason = `Tangan penuh (${carriedObject.label}).`;
    } else if (
      st.acceptedCarryKinds &&
      st.acceptedCarryKinds.length > 0 &&
      st.actionKind === 'deliver_item' &&
      !canAcceptCarriedItem(st.acceptedCarryKinds, carriedObject)
    ) {
      locked = true;
      lockReason = isLapakNiaga
        ? 'Angkat peti hasil bumi/oleh-oleh dari tumpukan peti dulu.'
        : 'Ambil barang yang sesuai dari rak terlebih dahulu.';
    } else if (
      isKasirToko &&
      mkState &&
      st.actionKind === 'deliver_item' &&
      (st.id === 'lorong_rak_1' || st.id === 'lorong_rak_2' || st.id === 'rak_pendingin') &&
      mkState.racks[st.id] >= 6
    ) {
      locked = true;
      lockReason = 'Stok rak ini sudah penuh.';
    } else if (
      isLapakNiaga &&
      lapakState &&
      st.actionKind === 'deliver_item' &&
      st.id === 'lapak_grosir' &&
      lapakState.stalls.lapak_grosir >= 6
    ) {
      locked = true;
      lockReason = 'Stok lapak grosir masih penuh.';
    }

    let stationLabel = st.label;
    let stationObjectName = st.objectName;
    let stationPriorityOffset = locked ? -15 : 55;

    if (
      isKasirToko &&
      mkState &&
      (st.id === 'lorong_rak_1' || st.id === 'lorong_rak_2' || st.id === 'rak_pendingin')
    ) {
      const shelfName = kasirVariant?.shelfNames[st.id as MinimarketShelfId] || st.label;
      stationLabel = `Isi Ulang ${shelfName} (${mkState.racks[st.id]}/6)`;
    } else if (isLapakNiaga && lapakState && st.id === 'lapak_grosir') {
      stationLabel = `${st.label} (${lapakState.stalls.lapak_grosir}/6)`;
    }

    // Dinamika stasiun produksi_teknis (Pabrik Tekstil, Gudang Ekspedisi, Bengkel Touring)
    if (isProduksi && produksiState) {
      const isGudang = workplaceId === 'gudang_ekspedisi_rancaekek';
      const isBengkel = workplaceId === 'bengkel_nagreg';

      if (st.id === 'rak_bahan_pabrik' && isGudang) {
        stationObjectName = 'Area Bongkar Peti Kargo';
        stationLabel = 'Angkat Peti Kargo Ekspor';
      } else if (st.id === 'konveyor_qc' && isGudang) {
        stationObjectName = 'Meja Sortir Manifes & Palet Ekspor';
        stationLabel = 'Sortir Manifes & Segel Palet Ekspor';
      }

      if (st.id === 'mesin_press_1' || st.id === 'mesin_press_2' || st.id === 'area_servis') {
        const mState = produksiState.machines[st.id as ProduksiMachineId];
        const numSuffix = st.id === 'mesin_press_2' ? '#2' : '#1';
        if (isGudang) {
          stationObjectName = `Jalur Sortir & Scanner ${numSuffix}`;
        }

        if (st.id === 'mesin_press_2' && rankIndex < 1) {
          locked = true;
          lockReason = isGudang
            ? 'Jalur Sortir #2 terbuka mulai jenjang Staf Sortir Utama (Rank 2).'
            : 'Mesin Tenun #2 terbuka mulai jenjang Operator Mesin (Rank 2).';
          stationPriorityOffset = -20;
        } else if (isClockedIn && !isOnBreak && mState) {
          if (mState.status === 'overheat') {
            locked = false;
            lockReason = undefined;
            stationPriorityOffset = 64;
            stationLabel = isBengkel
              ? 'Dinginkan Radiator & Uap Bay (Overheat!)'
              : `Putar Katup Pendingin Uap ${numSuffix} (Overheat!)`;
          } else if (mState.status === 'jammed') {
            locked = false;
            lockReason = undefined;
            stationPriorityOffset = 64;
            stationLabel = isBengkel
              ? 'Kendurkan Baut Macet Bay Servis'
              : `Urai Sumbatan Mesin / Konveyor ${numSuffix}`;
          } else if (mState.status === 'output_ready') {
            locked = false;
            lockReason = undefined;
            stationPriorityOffset = 48;
            stationLabel = isBengkel
              ? `Pantau Bay Servis (${mState.outputName || 'Siap Uji'})`
              : `Cek Panel Mesin ${numSuffix} (${mState.outputName || 'Siap QC'})`;
          } else {
            // Mesin idle -> wajib bawa bahan/oli dulu
            const hasCarry = canAcceptCarriedItem(st.acceptedCarryKinds, carriedObject);
            if (!hasCarry) {
              locked = true;
              lockReason = isBengkel
                ? 'Ambil oli & kunci dari Rak Perkakas terlebih dahulu.'
                : isGudang
                  ? 'Angkat peti kargo dari Area Bongkar terlebih dahulu.'
                  : 'Ambil gulungan benang/kain dari Tumpukan Bahan terlebih dahulu.';
              stationPriorityOffset = -15;
            } else {
              locked = false;
              lockReason = undefined;
              stationPriorityOffset = 58;
            }
            stationLabel = isBengkel
              ? 'Pasang Oli & Mulai Servis Kendaraan'
              : isGudang
                ? `Muat Peti ke Jalur Sortir ${numSuffix}`
                : `Muat Bahan & Jalankan Mesin ${numSuffix}`;
          }
        }
      } else if (st.actionKind === 'inspect_unit') {
        const readyMachines = Object.values(produksiState.machines).filter((m) => m.status !== 'idle');
        if (isClockedIn && !isOnBreak) {
          if (readyMachines.length === 0) {
            locked = true;
            lockReason = isBengkel
              ? 'Belum ada kendaraan yang selesai diservis di bay.'
              : 'Belum ada hasil mesin/jalur yang siap diperiksa di meja inspeksi.';
            stationPriorityOffset = -16;
          } else {
            locked = false;
            lockReason = undefined;
            stationPriorityOffset = 61;
            const anyWarning = readyMachines.some((m) => m.status === 'overheat' || m.status === 'jammed');
            stationLabel = isBengkel
              ? `Uji Kualitas & Selesaikan Servis (${readyMachines.length})`
              : anyWarning
                ? 'Periksa QC (Ada Mesin Bermasalah!)'
                : isGudang
                  ? `Sortir Manifes & Segel Palet (${readyMachines.length})`
                  : `Inspeksi Kualitas & Kemas Ekspor (${readyMachines.length})`;
          }
        }
      }
    }

    // Dinamika stasiun guru_kelas (SDN Harapan / Balai Kursus Bandung)
    if (isGuru && guruState && guruCfg) {
      if (st.id === 'rak_buku_kelas' && isClockedIn && !isOnBreak) {
        if (guruState.boardWritten) {
          locked = true;
          lockReason = 'Materi sesi ini sudah ditulis di papan. Bimbing murid atau koreksi LKS.';
          stationPriorityOffset = -18;
        }
      } else if (st.id === 'papan_tulis' && isClockedIn && !isOnBreak) {
        if (guruState.boardDirty) {
          locked = true;
          lockReason = 'Papan tulis kotor oleh coretan sesi lalu — bersihkan dulu di bawah.';
          stationPriorityOffset = -18;
        } else if (guruState.chalkEmpty) {
          locked = true;
          lockReason = 'Kapur tulis habis! Isi kapur di Meja Piket Guru terlebih dahulu.';
          stationPriorityOffset = -18;
        } else if (guruState.boardWritten) {
          locked = true;
          lockReason = `Materi "${guruState.subject}" sudah tertulis. Keliling meja murid sekarang.`;
          stationPriorityOffset = -18;
        } else if (!canAcceptCarriedItem(st.acceptedCarryKinds, carriedObject)) {
          locked = true;
          lockReason = 'Ambil buku materi & daftar hadir dari Rak Buku Kelas terlebih dahulu.';
          stationPriorityOffset = -15;
        } else {
          locked = false;
          lockReason = undefined;
          stationPriorityOffset = 61;
          stationLabel = `Tulis Papan: ${guruState.subject}`;
        }
      } else if (st.id === 'meja_guru' && isClockedIn && !isOnBreak) {
        const minDesks = Number(guruCfg.minDesksPerLesson ?? 2);
        if (!guruState.boardWritten) {
          locked = true;
          lockReason = 'Tulis materi di papan tulis terlebih dahulu sebelum mengoreksi LKS.';
          stationPriorityOffset = -18;
        } else if (guruState.desksAssistedInCycle < minDesks) {
          locked = true;
          lockReason = `Bimbing minimal ${minDesks} meja murid di kelas (${guruState.desksAssistedInCycle}/${minDesks}).`;
          stationPriorityOffset = -15;
        } else {
          locked = false;
          lockReason = undefined;
          stationPriorityOffset = 61;
          stationLabel = `Koreksi LKS ${guruState.subject} (${guruState.booksCollectedCount} siap)`;
        }
      } else if (st.id.startsWith('meja_murid_')) {
        const desk = guruState.desks[st.id as GuruDeskId];
        if (desk) {
          stationObjectName = `${desk.studentName} (${st.id.replace('meja_murid_', 'Bangku ')})`;
          if (isClockedIn && !isOnBreak) {
            if (desk.attendance === 'izin') {
              locked = true;
              lockReason = 'Bangku kosong (murid sedang izin tidak masuk).';
              stationPriorityOffset = -22;
            } else if (!guruState.boardWritten) {
              locked = true;
              lockReason = 'Tulis materi di papan tulis terlebih dahulu.';
              stationPriorityOffset = -18;
            } else if (desk.status === 'ready_to_collect') {
              locked = true;
              lockReason = `${desk.studentName} sudah dibimbing & LKS siap dikoreksi.`;
              stationPriorityOffset = -20;
            } else {
              locked = false;
              lockReason = undefined;
              if (desk.status === 'raising_hand') {
                stationLabel = `Jawab ${desk.studentName} (Angkat Tangan!)`;
                stationPriorityOffset = 63;
              } else if (desk.status === 'sleepy') {
                stationLabel = `Bangunkan ${desk.studentName} (Mengantuk)`;
                stationPriorityOffset = 62;
              } else if (desk.status === 'chatting') {
                stationLabel = `Tegur ${desk.studentName} (Mengobrol)`;
                stationPriorityOffset = 64;
              } else {
                stationLabel = `Bimbing Latihan ${desk.studentName}`;
                stationPriorityOffset = 57;
              }
            }
          }
        }
      }
    }

    // Dinamika stasiun rute_armada di 4 pangkalan eksterior
    let effectiveActionKind = st.actionKind;
    if (isRuteArmada && st.id === 'loading_bay' && isClockedIn && !isOnBreak) {
      if (needsReturnStop) {
        locked = false;
        lockReason = undefined;
        effectiveActionKind = 'deliver_item';
        stationPriorityOffset = 67;
        stationLabel = `Catat Paket Retur (${needsReturnStop.resiCode})`;
      } else if (hasPendingRuteStops) {
        locked = true;
        lockReason = 'Selesaikan titik rute pada batch aktif sebelum mengambil batch baru.';
        stationPriorityOffset = -15;
      } else {
        locked = false;
        lockReason = undefined;
        stationPriorityOffset = 62;
      }
    }

    // Dinamika stasiun polisi_patroli (Polsek)
    if (isPolisi && isClockedIn && !isOnBreak) {
      if (st.id === 'lemari_berkas') {
        if (polisiGearEquipped) {
          locked = true;
          lockReason = 'Perlengkapan patroli, HT & radar sudah dibawa.';
          stationPriorityOffset = -18;
        } else {
          locked = false;
          lockReason = undefined;
          stationPriorityOffset = 64;
          stationLabel = 'Ambil Radar, HT & Tas Pemeriksaan';
        }
      } else if (st.id === 'meja_penyidik') {
        if (!polisiGearEquipped) {
          locked = true;
          lockReason = 'Ambil Radar & Tas Pemeriksaan di Lemari Perlengkapan dulu.';
          stationPriorityOffset = -15;
        } else {
          locked = false;
          lockReason = undefined;
          stationPriorityOffset = 59;
          stationLabel = polisiSpktCase?.docCode
            ? `Layani SPKT (${polisiSpktCase.docCode})`
            : 'Proses Laporan SPKT Polsek';
        }
      } else if (st.id === 'sel_tahanan') {
        if (!polisiState?.cellInspectionNeeded) {
          locked = true;
          lockReason = 'Situasi ruang sel tahanan aman terkendali.';
          stationPriorityOffset = -18;
        } else {
          locked = false;
          lockReason = undefined;
          stationPriorityOffset = 66;
          stationLabel = 'Periksa Gaduh Sel Tahanan!';
        }
      }
    }

    // Dinamika stasiun administrasi_properti (Kantor Agen Properti & Gedung Sate)
    if (isProperti && isClockedIn && !isOnBreak) {
      if (workplaceId === 'kantor_agen') {
        if (st.id === 'rak_arsip_1') {
          if (propertiTour) {
            locked = true;
            lockReason = 'Selesaikan survei fisik & closing unit aktif terlebih dahulu.';
            stationPriorityOffset = -16;
          } else {
            locked = false;
            lockReason = undefined;
            stationPriorityOffset = 63;
            stationLabel = propertiBrief
              ? `Ambil Map Unit (${propertiBrief.clientName})`
              : 'Ambil Map Berkas Properti';
          }
        } else if (st.id === 'meja_konsultasi') {
          if (!propertiTour) {
            locked = true;
            lockReason = 'Ambil map unit sesuai kebutuhan klien di Rak Arsip dulu.';
            stationPriorityOffset = -15;
          } else if (!propertiTour.readyToClose) {
            locked = true;
            lockReason = `Dampingi klien survei fisik ke ${propertiTour.propertyName} dulu.`;
            stationPriorityOffset = -15;
          } else {
            locked = false;
            lockReason = undefined;
            stationPriorityOffset = 64;
            stationLabel = `Ajukan Taksiran & Closing AJB (${propertiTour.propertyName})`;
          }
        }
      } else if (workplaceId === 'gedung_sate') {
        if (st.id === 'rak_arsip_1') {
          if (gedungSateArchive?.pickedFromRack) {
            locked = true;
            lockReason = `Berkas ${gedungSateArchive.dossierCode} sudah diambil — verifikasi di Meja Konsultasi.`;
            stationPriorityOffset = -16;
          } else {
            locked = false;
            lockReason = undefined;
            stationPriorityOffset = 63;
            stationLabel = gedungSateArchive
              ? `Ambil Berkas Dinas (${gedungSateArchive.dossierCode})`
              : 'Ambil Berkas Administrasi';
          }
        } else if (st.id === 'meja_konsultasi') {
          if (!gedungSateArchive?.pickedFromRack) {
            locked = true;
            lockReason = 'Ambil berkas permohonan warga di Rak Arsip terlebih dahulu.';
            stationPriorityOffset = -15;
          } else {
            locked = false;
            lockReason = undefined;
            stationPriorityOffset = 64;
            stationLabel = `Verifikasi & Sahkan Berkas (${gedungSateArchive.dossierCode})`;
          }
        }
      }
    }

    const actions: InteractionSensor['actions'] = [
      {
        actionId: `ws_${st.id}`,
        target: {
          type: 'work_station',
          workplaceId,
          stationId: st.id,
          role: st.role,
          actionKind: effectiveActionKind,
          label: stationLabel,
        },
        label: stationLabel,
        objectName: stationObjectName,
        category: 'job_site',
        priorityOffset: stationPriorityOffset,
        locked,
        lockReason,
      },
    ];

    if (isKasirToko && st.id === 'pos_kasir') {
      actions.push({
        actionId: 'ws_pos_kasir_settle',
        target: {
          type: 'work_station',
          workplaceId,
          stationId: st.id,
          role: st.role,
          actionKind: 'settle_drawer',
          label: 'Setor / Cek Laci Kas',
        },
        label: 'Setor / Cek Laci Kas',
        objectName: st.objectName,
        category: 'job_site',
        priorityOffset: isClockedIn && !isOnBreak ? 28 : -18,
        locked: !isClockedIn || isOnBreak,
        lockReason: !isClockedIn
          ? 'Absen masuk dulu di papan absen.'
          : isOnBreak
            ? 'Sedang istirahat — lanjutkan kerja dulu.'
            : undefined,
      });
    }

    if (
      isKasirToko &&
      st.id === 'rak_stok' &&
      mkState &&
      mkState.returnBasketCount > 0 &&
      isClockedIn &&
      !isOnBreak
    ) {
      actions.push({
        actionId: 'ws_rak_stok_retur',
        target: {
          type: 'work_station',
          workplaceId,
          stationId: st.id,
          role: st.role,
          actionKind: 'handle_incident',
          label: `Buang Barang Retur (${mkState.returnBasketCount})`,
        },
        label: `Buang Barang Retur (${mkState.returnBasketCount})`,
        objectName: 'Tempat Sampah Gudang Toko',
        category: 'job_site',
        priorityOffset: 58,
      });
    }

    // Lapak Timbangan: selain melayani pembeli, juga menerima peti segar untuk restock lapak_utama
    if (
      isLapakNiaga &&
      lapakState &&
      st.id === 'timbangan_lapak' &&
      isClockedIn &&
      !isOnBreak &&
      lapakState.stalls.lapak_utama < 6 &&
      canAcceptCarriedItem(['produce_crate'], carriedObject)
    ) {
      actions.push({
        actionId: 'ws_timbangan_lapak_restock',
        target: {
          type: 'work_station',
          workplaceId,
          stationId: st.id,
          role: 'shelf',
          actionKind: 'deliver_item',
          label: `Isi Ulang Lapak Utama (${lapakState.stalls.lapak_utama}/6)`,
        },
        label: `Isi Ulang Lapak Utama (${lapakState.stalls.lapak_utama}/6)`,
        objectName: st.objectName,
        category: 'job_site',
        priorityOffset: 60,
      });
    }

    if (
      isLapakNiaga &&
      lapakState &&
      st.id === 'gudang_peti' &&
      lapakState.wasteBasketCount > 0 &&
      isClockedIn &&
      !isOnBreak
    ) {
      actions.push({
        actionId: 'ws_gudang_peti_limbah',
        target: {
          type: 'work_station',
          workplaceId,
          stationId: st.id,
          role: st.role,
          actionKind: 'handle_incident',
          label: `Buang Limbah Sortir (${lapakState.wasteBasketCount})`,
        },
        label: `Buang Limbah Sortir (${lapakState.wasteBasketCount})`,
        objectName: 'Bak Limbah Sortir Lapak',
        category: 'job_site',
        priorityOffset: 59,
      });
    }

    // Aksi insiden & tugas khusus produksi_teknis
    if (
      isProduksi &&
      produksiState &&
      isClockedIn &&
      !isOnBreak &&
      (st.id === 'rak_bahan_pabrik' || st.id === 'rak_perkakas') &&
      produksiState.rawMaterialMoldyActive
    ) {
      const moldLabel =
        workplaceId === 'bengkel_nagreg'
          ? 'Singkirkan Botol Oli Kotor/Rusak'
          : 'Sortir & Buang Bahan Lembap';
      actions.push({
        actionId: `ws_${st.id}_discard_moldy`,
        target: {
          type: 'work_station',
          workplaceId,
          stationId: st.id,
          role: st.role,
          actionKind: 'handle_incident',
          label: moldLabel,
        },
        label: moldLabel,
        objectName: stationObjectName,
        category: 'job_site',
        priorityOffset: 65,
      });
    }

    if (
      isProduksi &&
      produksiState &&
      isClockedIn &&
      !isOnBreak &&
      (st.id === 'konveyor_qc' || st.id === 'meja_montir') &&
      rankIndex >= 2 &&
      !produksiState.conveyorCalibrated
    ) {
      const calLabel =
        workplaceId === 'bengkel_nagreg'
          ? 'Kalibrasi Alat Uji Rem (+Mutu)'
          : 'Kalibrasi Sensor Konveyor (+Mutu Mandor)';
      actions.push({
        actionId: `ws_${st.id}_calibrate`,
        target: {
          type: 'work_station',
          workplaceId,
          stationId: st.id,
          role: st.role,
          actionKind: 'handle_incident',
          label: calLabel,
        },
        label: calLabel,
        objectName: stationObjectName,
        category: 'job_site',
        priorityOffset: 30,
      });
    }

    // Aksi insiden & tugas khusus guru_kelas
    if (isGuru && guruState && isClockedIn && !isOnBreak) {
      if (st.id === 'papan_tulis' && guruState.boardDirty) {
        actions.push({
          actionId: 'ws_papan_tulis_clean',
          target: {
            type: 'work_station',
            workplaceId,
            stationId: st.id,
            role: st.role,
            actionKind: 'handle_incident',
            label: 'Bersihkan Papan Tulis (Kotor)',
          },
          label: 'Bersihkan Papan Tulis (Kotor)',
          objectName: st.objectName,
          category: 'job_site',
          priorityOffset: 65,
        });
      }
      if (st.id === 'meja_guru' && guruState.chalkEmpty) {
        actions.push({
          actionId: 'ws_meja_guru_chalk',
          target: {
            type: 'work_station',
            workplaceId,
            stationId: st.id,
            role: st.role,
            actionKind: 'handle_incident',
            label: 'Isi Ulang Kapur Tulis',
          },
          label: 'Isi Ulang Kapur Tulis',
          objectName: 'Kotak Kapur Meja Guru',
          category: 'job_site',
          priorityOffset: 65,
        });
      }
      if (st.id === 'meja_guru' && guruState.principalInspectionActive) {
        actions.push({
          actionId: 'ws_meja_guru_principal',
          target: {
            type: 'work_station',
            workplaceId,
            stationId: st.id,
            role: st.role,
            actionKind: 'handle_incident',
            label: 'Laporan Tinjauan Kepala Sekolah',
          },
          label: 'Laporan Tinjauan Kepala Sekolah',
          objectName: 'Ibu Kepala Sekolah',
          category: 'job_site',
          priorityOffset: 62,
        });
      }
    }

    sensors.push({
      id: `workstation:${workplaceId}:${st.id}`,
      ownerId: st.id,
      objectName: stationObjectName,
      geometry: {
        kind: 'circle',
        x: st.x,
        y: st.y,
        z: st.z,
        radius: st.radius,
        halfH: 1.25,
      },
      requireFacing: false,
      requireLineOfSight: false,
      actions,
    });
  }

  // Insiden botol/minuman tumpah untuk seluruh pekerjaan keluarga kasir_toko
  if (isKasirToko && mkState?.spillIncident.active && isClockedIn && !isOnBreak) {
    const spillPos =
      workplaceId === 'koridor_braga' ? { x: 0.4, z: -1.3 } : { x: 2.1, z: 0.55 };
    sensors.push({
      id: `workstation:${workplaceId}:insiden_tumpahan`,
      ownerId: 'insiden_tumpahan',
      objectName:
        workplaceId === 'koridor_braga'
          ? 'Tumpahan Kopi Area Bar'
          : 'Tumpahan Minuman Lorong 2',
      geometry: {
        kind: 'circle',
        x: spillPos.x,
        y: 0.4,
        z: spillPos.z,
        radius: 1.85,
        halfH: 1.1,
      },
      requireFacing: false,
      requireLineOfSight: false,
      actions: [
        {
          actionId: 'ws_insiden_tumpahan',
          target: {
            type: 'work_station',
            workplaceId,
            stationId: 'insiden_tumpahan',
            role: 'shelf',
            actionKind: 'handle_incident',
            label:
              workplaceId === 'koridor_braga'
                ? 'Pel Tumpahan Espresso'
                : 'Bersihkan Botol Tumpah',
          },
          label:
            workplaceId === 'koridor_braga'
              ? 'Pel Tumpahan Espresso'
              : 'Bersihkan Botol Tumpah',
          objectName:
            workplaceId === 'koridor_braga'
              ? 'Tumpahan Kopi Area Bar'
              : 'Tumpahan Minuman Lorong 2',
          category: 'job_site',
          priorityOffset: 62,
        },
      ],
    });
  }

  // Insiden penyesuaian papan kapur harga & limbah busuk untuk keluarga lapak_niaga
  if (isLapakNiaga && lapakState && lapakVariant && isClockedIn && !isOnBreak) {
    if (lapakState.priceSurgeActive && lapakVariant.stations.papan_harga_cabai) {
      const pPos = lapakVariant.stations.papan_harga_cabai;
      sensors.push({
        id: `workstation:${workplaceId}:papan_harga_cabai`,
        ownerId: 'papan_harga_cabai',
        objectName:
          workplaceId === 'kios_oleh_oleh_nagreg'
            ? 'Papan Harga Etalase Kios'
            : 'Papan Kapur Harga Pasar',
        geometry: {
          kind: 'circle',
          x: pPos.x,
          y: 0.8,
          z: pPos.z,
          radius: 1.75,
          halfH: 1.1,
        },
        requireFacing: false,
        requireLineOfSight: false,
        actions: [
          {
            actionId: 'ws_papan_harga_cabai',
            target: {
              type: 'work_station',
              workplaceId,
              stationId: 'papan_harga_cabai',
              role: 'clock_board',
              actionKind: 'handle_incident',
              label:
                workplaceId === 'kios_oleh_oleh_nagreg'
                  ? 'Perbarui Papan Promo Wisata'
                  : 'Sesuaikan Harga Cabai Naik',
            },
            label:
              workplaceId === 'kios_oleh_oleh_nagreg'
                ? 'Perbarui Papan Promo Wisata'
                : 'Sesuaikan Harga Cabai Naik',
            objectName:
              workplaceId === 'kios_oleh_oleh_nagreg'
                ? 'Papan Harga Etalase Kios'
                : 'Papan Kapur Harga Pasar',
            category: 'job_site',
            priorityOffset: 62,
          },
        ],
      });
    }
  }

  // Sensor titik pengiriman / halte dinamis saat pekerja rute_armada berjalan kaki mendekat
  if (
    isRuteArmada &&
    locationScope === 'exterior' &&
    isClockedIn &&
    !isOnBreak &&
    ruteBatch
  ) {
    const visibleStops: RuteBatchStop[] = ruteBatch.sequential
      ? (() => {
          const nextStop = getNextActionableStop(ruteBatch);
          return nextStop && nextStop.status === 'pending' ? [nextStop] : [];
        })()
      : ruteBatch.stops.filter((s) => s.status === 'pending');

    for (const stop of visibleStops) {
      sensors.push({
        id: `workstation:${workplaceId}:stop_${stop.stopId}`,
        ownerId: stop.stopId,
        objectName: `${stop.label} (${stop.actorName})`,
        geometry: {
          kind: 'circle',
          x: stop.x,
          y: 1.0,
          z: stop.z,
          radius: 4.5,
          halfH: 1.6,
        },
        requireFacing: false,
        requireLineOfSight: false,
        actions: [
          {
            actionId: `ws_stop_${stop.stopId}`,
            target: {
              type: 'work_station',
              workplaceId,
              stationId: stop.stopId,
              role: 'counter_pos',
              actionKind: 'serve_unit',
              label:
                stop.kind === 'parcel'
                  ? `Serah Terima Paket (${stop.actorName})`
                  : stop.kind === 'ojek_pickup'
                    ? `Jemput Penumpang (${stop.actorName})`
                    : stop.kind === 'ojek_dropoff'
                      ? `Turunkan Penumpang (${stop.actorName})`
                      : stop.kind === 'angkot_halte'
                        ? `Tarik Ongkos Halte (${stop.label})`
                        : `Bongkar Kargo (${stop.label})`,
            },
            label:
              stop.kind === 'parcel'
                ? `Serah Terima Paket (${stop.actorName})`
                : stop.kind === 'ojek_pickup'
                  ? `Jemput Penumpang (${stop.actorName})`
                  : stop.kind === 'ojek_dropoff'
                    ? `Turunkan Penumpang (${stop.actorName})`
                    : stop.kind === 'angkot_halte'
                      ? `Tarik Ongkos Halte`
                      : `Bongkar Kargo (${stop.manifestCode})`,
            objectName: stop.label,
            category: 'job_site',
            priorityOffset: 68,
          },
        ],
      });
    }
  }

  // Sensor titik patroli lalu lintas & TKP dinamis untuk Polisi Patroli saat bertugas di luar Polsek
  if (
    isPolisi &&
    locationScope === 'exterior' &&
    isClockedIn &&
    !isOnBreak &&
    polisiGearEquipped
  ) {
    if (polisiTrafficTask && polisiTrafficTask.status === 'pending') {
      sensors.push({
        id: `workstation:polsek:patrol_spot_${polisiTrafficTask.spotId}`,
        ownerId: polisiTrafficTask.spotId,
        objectName: polisiTrafficTask.spotLabel,
        geometry: {
          kind: 'circle',
          x: polisiTrafficTask.x,
          y: 1.0,
          z: polisiTrafficTask.z,
          radius: 6.5,
          halfH: 1.8,
        },
        requireFacing: false,
        requireLineOfSight: false,
        actions: [
          {
            actionId: `ws_patrol_${polisiTrafficTask.spotId}`,
            target: {
              type: 'work_station',
              workplaceId: 'polsek',
              stationId: `patrol_spot_${polisiTrafficTask.spotId}`,
              role: 'patrol_post',
              actionKind: 'serve_unit',
              label: `Razia Radar (${polisiTrafficTask.spotLabel})`,
            },
            label: `Razia Radar (${polisiTrafficTask.spotLabel})`,
            objectName: polisiTrafficTask.spotLabel,
            category: 'job_site',
            priorityOffset: 66,
          },
        ],
      });
    }
    if (polisiTkpTask && polisiTkpTask.status === 'pending') {
      sensors.push({
        id: `workstation:polsek:tkp_${polisiTkpTask.tkpId}`,
        ownerId: polisiTkpTask.tkpId,
        objectName: polisiTkpTask.title,
        geometry: {
          kind: 'circle',
          x: polisiTkpTask.x,
          y: 1.0,
          z: polisiTkpTask.z,
          radius: 6.5,
          halfH: 1.8,
        },
        requireFacing: false,
        requireLineOfSight: false,
        actions: [
          {
            actionId: `ws_tkp_${polisiTkpTask.tkpId}`,
            target: {
              type: 'work_station',
              workplaceId: 'polsek',
              stationId: `tkp_${polisiTkpTask.tkpId}`,
              role: 'patrol_post',
              actionKind: 'operate_tool',
              label: `Tangani TKP (${polisiTkpTask.title})`,
            },
            label: `Tangani TKP (${polisiTkpTask.title})`,
            objectName: polisiTkpTask.title,
            category: 'job_site',
            priorityOffset: 67,
          },
        ],
      });
    }
  }

  // Sensor titik survei properti dinamis untuk Agen Properti saat mendampingi klien di Cicalengka
  if (
    workplaceId === 'kantor_agen' &&
    locationScope === 'exterior' &&
    isClockedIn &&
    !isOnBreak &&
    propertiTour &&
    !propertiTour.readyToClose
  ) {
    sensors.push({
      id: `workstation:kantor_agen:tour_${propertiTour.pickedPropertyId}`,
      ownerId: propertiTour.pickedPropertyId,
      objectName: propertiTour.propertyName,
      geometry: {
        kind: 'circle',
        x: propertiTour.doorX,
        y: 1.0,
        z: propertiTour.doorZ,
        radius: 6.5,
        halfH: 1.8,
      },
      requireFacing: false,
      requireLineOfSight: false,
      actions: [
        {
          actionId: `ws_tour_${propertiTour.pickedPropertyId}`,
          target: {
            type: 'work_station',
            workplaceId: 'kantor_agen',
            stationId: `tour_${propertiTour.pickedPropertyId}`,
            role: 'client_desk',
            actionKind: 'inspect_unit',
            label: `Survei Fisik: ${propertiTour.propertyName}`,
          },
          label: `Survei Fisik: ${propertiTour.propertyName}`,
          objectName: propertiTour.propertyName,
          category: 'job_site',
          priorityOffset: 67,
        },
      ],
    });
  }

  return sensors;
}
