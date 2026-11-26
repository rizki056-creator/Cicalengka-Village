import type { ZoneId } from '../../types/game';

export type DestinationZoneId = Exclude<ZoneId, 'cicalengka'>;

export type DestinationInfillKind =
  | 'gedung'
  | 'ruko'
  | 'warung'
  | 'rumah_modern'
  | 'rumah_kampung'
  | 'kontrakan'
  | 'kos'
  | 'pabrik';

export interface DestinationInfillBuilding {
  id: string;
  zone: DestinationZoneId;
  kind: DestinationInfillKind;
  title: string;
  subtitle?: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  rotDeg: 0 | 90 | 180 | 270;
  floors?: 2 | 3 | 4 | 5;
  style?: 'office' | 'mall' | 'apartment' | 'campus';
  wallColor?: string;
  awningToken?: 'tarp_blue' | 'tarp_red' | 'tarp_yellow' | 'trim_clinic_green';
}

export interface DestinationPropPoint {
  x: number;
  z: number;
  scale?: number;
  rotDeg?: number;
}

const RANCAEKEK_INFILL: DestinationInfillBuilding[] = [
  // Utara rel: baris lapis kedua (z = -92) & pengisi celah (z = -74)
  { id: 'rck_in_n2_1', zone: 'rancaekek', kind: 'pabrik', title: 'DEPO TEKSTIL BARAT', subtitle: 'KAWASAN INDUSTRI', x: -94, z: -92, width: 10, depth: 7, rotDeg: 0 },
  { id: 'rck_in_n2_2', zone: 'rancaekek', kind: 'gedung', title: 'RUSUN PEKERJA 1', subtitle: 'BLOK UTARA', x: -74, z: -92, width: 10, depth: 7, rotDeg: 0, floors: 3, style: 'apartment' },
  { id: 'rck_in_n2_3', zone: 'rancaekek', kind: 'kos', title: 'KOS KARYAWAN UTARA A', x: -54, z: -92, width: 6, depth: 6, rotDeg: 0, wallColor: '#7ECBA1' },
  { id: 'rck_in_n2_4', zone: 'rancaekek', kind: 'kontrakan', title: 'KONTRAKAN STASIUN UTARA', x: -34, z: -92, width: 6, depth: 6, rotDeg: 0, wallColor: '#F2CB6E' },
  { id: 'rck_in_n2_5', zone: 'rancaekek', kind: 'gedung', title: 'GRAHA KOPERASI RANCAEKEK', subtitle: 'SENTRA USAHA', x: -14, z: -92, width: 10, depth: 7, rotDeg: 0, floors: 3, style: 'office' },
  { id: 'rck_in_n2_6', zone: 'rancaekek', kind: 'ruko', title: 'RUKO LOGISTIK UTARA', subtitle: 'SUPLAI INDUSTRI', x: 14, z: -92, width: 7, depth: 7, rotDeg: 0, awningToken: 'tarp_blue' },
  { id: 'rck_in_n2_7', zone: 'rancaekek', kind: 'gedung', title: 'RUSUN PEKERJA 2', subtitle: 'BLOK TIMUR', x: 34, z: -92, width: 10, depth: 7, rotDeg: 0, floors: 4, style: 'apartment' },
  { id: 'rck_in_n2_8', zone: 'rancaekek', kind: 'warung', title: 'KANTIN PABRIK UTARA', subtitle: 'MAKAN SIANG', x: 54, z: -92, width: 6, depth: 5, rotDeg: 0 },
  { id: 'rck_in_n2_9', zone: 'rancaekek', kind: 'gedung', title: 'PUSAT GUDANG TIMUR', subtitle: 'EKSPOR RANCAEKEK', x: 74, z: -92, width: 10, depth: 7, rotDeg: 0, floors: 3, style: 'office' },
  { id: 'rck_in_n2_10', zone: 'rancaekek', kind: 'pabrik', title: 'UNIT KEMAS TIMUR', subtitle: 'LOGISTIK', x: 94, z: -92, width: 10, depth: 7, rotDeg: 0 },
  { id: 'rck_in_n1_1', zone: 'rancaekek', kind: 'ruko', title: 'RUKO REL BARAT', subtitle: 'PERNIAGAAN', x: -94, z: -74, width: 7, depth: 7, rotDeg: 0, awningToken: 'tarp_yellow' },
  { id: 'rck_in_n1_2', zone: 'rancaekek', kind: 'warung', title: 'WARUNG KOPRAL REL', subtitle: 'KOPI & MIE', x: -45, z: -74, width: 6, depth: 5, rotDeg: 0 },
  { id: 'rck_in_n1_3', zone: 'rancaekek', kind: 'gedung', title: 'KANTOR STASIUN CARGO', subtitle: 'ANGKUTAN BARANG', x: 0, z: -74, width: 10, depth: 7, rotDeg: 0, floors: 2, style: 'office' },
  { id: 'rck_in_n1_4', zone: 'rancaekek', kind: 'kos', title: 'KOS TIMUR REL', x: 45, z: -74, width: 6, depth: 6, rotDeg: 0, wallColor: '#F0958D' },
  { id: 'rck_in_n1_5', zone: 'rancaekek', kind: 'ruko', title: 'RUKO REL TIMUR', subtitle: 'TOKO BESI', x: 94, z: -74, width: 7, depth: 7, rotDeg: 0, awningToken: 'tarp_red' },

  // Strip luar barat & timur (x = ±105)
  { id: 'rck_in_wl_1', zone: 'rancaekek', kind: 'warung', title: 'WARUNG STASIUN KULON', subtitle: 'SARAPAN PAGI', x: -105, z: -42, width: 6, depth: 5, rotDeg: 90 },
  { id: 'rck_in_wl_2', zone: 'rancaekek', kind: 'kontrakan', title: 'KONTRAKAN DANGDEUR A', x: -105, z: 19, width: 6, depth: 6, rotDeg: 90, wallColor: '#7ECBA1' },
  { id: 'rck_in_wl_3', zone: 'rancaekek', kind: 'rumah_kampung', title: 'RUMAH WARGA KULON', x: -105, z: 41, width: 7, depth: 6, rotDeg: 90 },
  { id: 'rck_in_wl_4', zone: 'rancaekek', kind: 'kos', title: 'KOS BURUH BARAT', x: -105, z: 62, width: 5, depth: 5, rotDeg: 90, wallColor: '#F2CB6E' },
  { id: 'rck_in_wl_5', zone: 'rancaekek', kind: 'rumah_modern', title: 'RUMAH KENCANA BARAT', x: -105, z: 83, width: 7, depth: 7, rotDeg: 90, wallColor: '#E2F3E8' },
  { id: 'rck_in_el_1', zone: 'rancaekek', kind: 'pabrik', title: 'GUDANG ARSIP TIMUR', subtitle: 'PENYIMPANAN', x: 105, z: -42, width: 9, depth: 6, rotDeg: 270 },
  { id: 'rck_in_el_2', zone: 'rancaekek', kind: 'ruko', title: 'RUKO TIMUR RAYA', subtitle: 'FOTOKOPI & ATK', x: 105, z: -12, width: 7, depth: 7, rotDeg: 270, awningToken: 'tarp_blue' },
  { id: 'rck_in_el_3', zone: 'rancaekek', kind: 'warung', title: 'WARUNG NASI TIMUR', subtitle: 'MASAKAN SUNDA', x: 105, z: -2, width: 6, depth: 5, rotDeg: 270 },
  { id: 'rck_in_el_4', zone: 'rancaekek', kind: 'kos', title: 'KOS KENCANA TIMUR', x: 105, z: 19, width: 5, depth: 5, rotDeg: 270, wallColor: '#F0958D' },
  { id: 'rck_in_el_5', zone: 'rancaekek', kind: 'kontrakan', title: 'KONTRAKAN TIMUR JAYA', x: 105, z: 41, width: 6, depth: 6, rotDeg: 270, wallColor: '#7ECBA1' },
  { id: 'rck_in_el_6', zone: 'rancaekek', kind: 'rumah_kampung', title: 'RUMAH PINGGIR SAWAH', x: 105, z: 62, width: 7, depth: 6, rotDeg: 270 },
  { id: 'rck_in_el_7', zone: 'rancaekek', kind: 'rumah_modern', title: 'RUMAH ASRI TIMUR', x: 105, z: 83, width: 7, depth: 7, rotDeg: 270, wallColor: '#FDE8D7' },

  // Pengisi kantong blok dalam
  { id: 'rck_in_b1_1', zone: 'rancaekek', kind: 'warung', title: 'WARUNG SIMPANG MART', subtitle: 'KOPI HANGAT', x: -55, z: -1, width: 6, depth: 5, rotDeg: 0 },
  { id: 'rck_in_b1_2', zone: 'rancaekek', kind: 'ruko', title: 'RUKO EKSPEDISI TIMUR', subtitle: 'KARGO CEPAT', x: 54, z: 1, width: 7, depth: 6, rotDeg: 0, awningToken: 'trim_clinic_green' },
  { id: 'rck_in_b1_3', zone: 'rancaekek', kind: 'kos', title: 'KOS PEKERJA TIMUR', x: 79, z: 1, width: 5, depth: 5, rotDeg: 0, wallColor: '#F2CB6E' },
  { id: 'rck_in_b2_1', zone: 'rancaekek', kind: 'ruko', title: 'RUKO ALUN BARAT', subtitle: 'PERTOKOAN', x: -55, z: 25, width: 6, depth: 6, rotDeg: 90, awningToken: 'tarp_yellow' },
  { id: 'rck_in_b2_2', zone: 'rancaekek', kind: 'rumah_modern', title: 'KLINIK GIGI KENCANA', x: 36, z: 26, width: 7, depth: 7, rotDeg: 180, wallColor: '#E3ECF8' },
  { id: 'rck_in_b2_3', zone: 'rancaekek', kind: 'warung', title: 'WARUNG MASJID KENCANA', subtitle: 'SOTO & ES TEH', x: 55, z: 40, width: 6, depth: 5, rotDeg: 0 },
  { id: 'rck_in_b3_1', zone: 'rancaekek', kind: 'kontrakan', title: 'KONTRAKAN KENCANA A', x: -55, z: 62, width: 6, depth: 6, rotDeg: 180, wallColor: '#7ECBA1' },
  { id: 'rck_in_b3_2', zone: 'rancaekek', kind: 'rumah_kampung', title: 'RUMAH PAK RT KENCANA', x: -55, z: 79, width: 7, depth: 6, rotDeg: 270 },
  { id: 'rck_in_b3_3', zone: 'rancaekek', kind: 'ruko', title: 'RUKO BENGKEL SELATAN', subtitle: 'SUKU CADANG', x: 55, z: 62, width: 6, depth: 6, rotDeg: 180, awningToken: 'tarp_red' },
  { id: 'rck_in_b3_4', zone: 'rancaekek', kind: 'warung', title: 'WARUNG BENGKEL JAYA', subtitle: 'KOPI & SNACK', x: 55, z: 79, width: 6, depth: 5, rotDeg: 0 },

  // Sisi arena selatan (z = 105)
  { id: 'rck_in_s_1', zone: 'rancaekek', kind: 'warung', title: 'WARUNG GOR KENCANA', subtitle: 'MINUMAN SEGAR', x: -75, z: 105, width: 5, depth: 5, rotDeg: 180 },
  { id: 'rck_in_s_2', zone: 'rancaekek', kind: 'kos', title: 'KOS ARENA BARAT', x: -54, z: 105, width: 5, depth: 5, rotDeg: 180, wallColor: '#F0958D' },
  { id: 'rck_in_s_3', zone: 'rancaekek', kind: 'warung', title: 'KIOS SIRKUIT BARAT', subtitle: 'HELM & KOPI', x: -15, z: 105, width: 5, depth: 5, rotDeg: 180 },
  { id: 'rck_in_s_4', zone: 'rancaekek', kind: 'warung', title: 'KIOS SIRKUIT TIMUR', subtitle: 'MINUMAN DINGIN', x: 15, z: 105, width: 5, depth: 5, rotDeg: 180 },
  { id: 'rck_in_s_5', zone: 'rancaekek', kind: 'kos', title: 'KOS FUTSAL TIMUR', x: 54, z: 105, width: 5, depth: 5, rotDeg: 180, wallColor: '#7ECBA1' },
  { id: 'rck_in_s_6', zone: 'rancaekek', kind: 'kontrakan', title: 'KONTRAKAN SELATAN', x: 76, z: 105, width: 5, depth: 5, rotDeg: 180, wallColor: '#F2CB6E' },
];

const BANDUNG_INFILL: DestinationInfillBuilding[] = [
  // Skyline lapis kedua utara rel (z = -92) & celah (z = -74)
  { id: 'bdg_in_n2_1', zone: 'bandung', kind: 'gedung', title: 'MENARA SUKAJADI', subtitle: 'PERKANTORAN', x: -94, z: -92, width: 10, depth: 7, rotDeg: 0, floors: 4, style: 'office' },
  { id: 'bdg_in_n2_2', zone: 'bandung', kind: 'gedung', title: 'HOTEL CIPAGANTI', subtitle: 'PENGINAPAN HERITAGE', x: -74, z: -92, width: 10, depth: 7, rotDeg: 0, floors: 4, style: 'apartment' },
  { id: 'bdg_in_n2_3', zone: 'bandung', kind: 'gedung', title: 'PUSAT KREATIF DAGO', subtitle: 'DESAIN & STUDIO', x: -54, z: -92, width: 10, depth: 7, rotDeg: 0, floors: 3, style: 'campus' },
  { id: 'bdg_in_n2_4', zone: 'bandung', kind: 'gedung', title: 'APARTEMEN TAMANSARI', subtitle: 'HUNIAN MODERN', x: -34, z: -92, width: 10, depth: 7, rotDeg: 0, floors: 5, style: 'apartment' },
  { id: 'bdg_in_n2_5', zone: 'bandung', kind: 'gedung', title: 'PLAZA MERDEKA UTARA', subtitle: 'PUSAT BISNIS', x: -14, z: -92, width: 10, depth: 7, rotDeg: 0, floors: 4, style: 'mall' },
  { id: 'bdg_in_n2_6', zone: 'bandung', kind: 'gedung', title: 'GRAHA SILIWANGI', subtitle: 'KANTOR PUSAT', x: 14, z: -92, width: 10, depth: 7, rotDeg: 0, floors: 4, style: 'office' },
  { id: 'bdg_in_n2_7', zone: 'bandung', kind: 'gedung', title: 'RESIDENSI CIHAMPELAS', subtitle: 'APARTEMEN KOTA', x: 34, z: -92, width: 10, depth: 7, rotDeg: 0, floors: 5, style: 'apartment' },
  { id: 'bdg_in_n2_8', zone: 'bandung', kind: 'gedung', title: 'MAL BANDUNG INDAH', subtitle: 'RETAIL & KULINER', x: 54, z: -92, width: 10, depth: 7, rotDeg: 0, floors: 3, style: 'mall' },
  { id: 'bdg_in_n2_9', zone: 'bandung', kind: 'gedung', title: 'TOWER DIPONEGORO', subtitle: 'MENARA KANTOR', x: 74, z: -92, width: 10, depth: 7, rotDeg: 0, floors: 4, style: 'office' },
  { id: 'bdg_in_n2_10', zone: 'bandung', kind: 'gedung', title: 'KAMPUS SENI TIMUR', subtitle: 'FAKULTAS KREATIF', x: 94, z: -92, width: 10, depth: 7, rotDeg: 0, floors: 3, style: 'campus' },
  { id: 'bdg_in_n1_1', zone: 'bandung', kind: 'ruko', title: 'RUKO PASTEUR BARAT', subtitle: 'SHOWROOM & KAFE', x: -96, z: -74, width: 7, depth: 7, rotDeg: 0, awningToken: 'tarp_blue' },
  { id: 'bdg_in_n1_2', zone: 'bandung', kind: 'gedung', title: 'GRAHA KERETA BARAT', subtitle: 'PERKANTORAN STASIUN', x: 0, z: -74, width: 10, depth: 7, rotDeg: 0, floors: 3, style: 'office' },
  { id: 'bdg_in_n1_3', zone: 'bandung', kind: 'ruko', title: 'RUKO ANTAPANI UTARA', subtitle: 'KULINER & BUKU', x: 96, z: -74, width: 7, depth: 7, rotDeg: 0, awningToken: 'tarp_yellow' },

  // Strip luar barat & timur (x = ±105)
  { id: 'bdg_in_wl_1', zone: 'bandung', kind: 'ruko', title: 'RUKO STASIUN BARAT', subtitle: 'OLEH-OLEH BANDUNG', x: -105, z: -42, width: 7, depth: 7, rotDeg: 90, awningToken: 'tarp_red' },
  { id: 'bdg_in_wl_2', zone: 'bandung', kind: 'gedung', title: 'APARTEMEN PASTEUR', subtitle: 'HUNIAN EKSEKUTIF', x: -105, z: -12, width: 9, depth: 7, rotDeg: 90, floors: 4, style: 'apartment' },
  { id: 'bdg_in_wl_3', zone: 'bandung', kind: 'warung', title: 'KAFE PASTEUR', subtitle: 'KOPI & BAKERY', x: -105, z: -4, width: 5, depth: 5, rotDeg: 90 },
  { id: 'bdg_in_wl_4', zone: 'bandung', kind: 'ruko', title: 'RUKO KOSAMBI BARAT', subtitle: 'DISTRO BANDUNG', x: -105, z: 17, width: 7, depth: 7, rotDeg: 90, awningToken: 'tarp_blue' },
  { id: 'bdg_in_wl_5', zone: 'bandung', kind: 'rumah_modern', title: 'RUMAH HERITAGE BARAT', x: -105, z: 39, width: 7, depth: 7, rotDeg: 90, wallColor: '#F5EBD8' },
  { id: 'bdg_in_wl_6', zone: 'bandung', kind: 'kontrakan', title: 'KONTRAKAN BUAH BATU', x: -105, z: 61, width: 6, depth: 6, rotDeg: 90, wallColor: '#93C5FD' },
  { id: 'bdg_in_wl_7', zone: 'bandung', kind: 'rumah_modern', title: 'VILLA LINGKAR BARAT', x: -105, z: 83, width: 7, depth: 7, rotDeg: 90, wallColor: '#E2F3E8' },
  { id: 'bdg_in_el_1', zone: 'bandung', kind: 'gedung', title: 'HOTEL CIBIRU TIMUR', subtitle: 'RESIDENSI TAMU', x: 105, z: -42, width: 9, depth: 7, rotDeg: 270, floors: 3, style: 'apartment' },
  { id: 'bdg_in_el_2', zone: 'bandung', kind: 'ruko', title: 'DISTRO TIMUR RAYA', subtitle: 'FASHION KOTA', x: 105, z: -12, width: 7, depth: 7, rotDeg: 270, awningToken: 'trim_clinic_green' },
  { id: 'bdg_in_el_3', zone: 'bandung', kind: 'warung', title: 'KEDAI BATAGOR TIMUR', subtitle: 'JAJANAN BANDUNG', x: 105, z: -4, width: 5, depth: 5, rotDeg: 270 },
  { id: 'bdg_in_el_4', zone: 'bandung', kind: 'ruko', title: 'RUKO ANTAPANI TIMUR', subtitle: 'KOPI & KONVEKSI', x: 105, z: 17, width: 7, depth: 7, rotDeg: 270, awningToken: 'tarp_yellow' },
  { id: 'bdg_in_el_5', zone: 'bandung', kind: 'rumah_modern', title: 'RUMAH ANTAPANI ASRI', x: 105, z: 39, width: 7, depth: 7, rotDeg: 270, wallColor: '#FDE8D7' },
  { id: 'bdg_in_el_6', zone: 'bandung', kind: 'kos', title: 'KOS CIBIRU SELATAN', x: 105, z: 61, width: 5, depth: 5, rotDeg: 270, wallColor: '#7ECBA1' },
  { id: 'bdg_in_el_7', zone: 'bandung', kind: 'rumah_modern', title: 'RUMAH SELATAN BANDUNG', x: 105, z: 83, width: 7, depth: 7, rotDeg: 270, wallColor: '#F5EBD8' },

  // Blok dalam Bandung
  { id: 'bdg_in_b1_1', zone: 'bandung', kind: 'ruko', title: 'RUKO PASTEUR SQUARE', subtitle: 'BISNIS & KULINER', x: -80, z: 0, width: 7, depth: 6, rotDeg: 0, awningToken: 'tarp_blue' },
  { id: 'bdg_in_b1_2', zone: 'bandung', kind: 'warung', title: 'KAFE BRAGA BARAT', subtitle: 'KOPI NUSANTARA', x: -54, z: 0, width: 6, depth: 5, rotDeg: 0 },
  { id: 'bdg_in_b1_3', zone: 'bandung', kind: 'ruko', title: 'GALERI ASIA AFRIKA', subtitle: 'SENI & HERITAGE', x: -35, z: 0, width: 7, depth: 6, rotDeg: 0, awningToken: 'tarp_red' },
  { id: 'bdg_in_b1_4', zone: 'bandung', kind: 'warung', title: 'WARUNG BRAGA TENGAH', subtitle: 'SURABI & KOPI', x: -11, z: -1, width: 6, depth: 5, rotDeg: 0 },
  { id: 'bdg_in_b1_5', zone: 'bandung', kind: 'ruko', title: 'RUKO GASIBU BARAT', subtitle: 'KOPERASI & TOKO', x: 12, z: 1, width: 7, depth: 6, rotDeg: 0, awningToken: 'tarp_yellow' },
  { id: 'bdg_in_b1_6', zone: 'bandung', kind: 'warung', title: 'WARUNG PVJ SELATAN', subtitle: 'MIE KOCOK', x: 54, z: 0, width: 6, depth: 5, rotDeg: 0 },
  { id: 'bdg_in_b1_7', zone: 'bandung', kind: 'ruko', title: 'ANTAPANI BOUTIQUE', subtitle: 'BUTIK & KAFE', x: 79, z: 0, width: 7, depth: 6, rotDeg: 0, awningToken: 'tarp_blue' },
  { id: 'bdg_in_b2_1', zone: 'bandung', kind: 'ruko', title: 'KOSAMBI SQUARE', subtitle: 'PASAR KREATIF', x: -55, z: 41, width: 6, depth: 6, rotDeg: 0, awningToken: 'tarp_red' },
  { id: 'bdg_in_b2_2', zone: 'bandung', kind: 'warung', title: 'KAFE TAMAN GASIBU', subtitle: 'KOPI & TEH', x: 55, z: 40, width: 6, depth: 5, rotDeg: 0 },
  { id: 'bdg_in_b3_1', zone: 'bandung', kind: 'gedung', title: 'GRAHA KEUANGAN UTARA', subtitle: 'PERKANTORAN', x: -60, z: -74, width: 7, depth: 7, rotDeg: 0, floors: 3, style: 'office' },
  { id: 'bdg_in_b3_2', zone: 'bandung', kind: 'rumah_modern', title: 'RUMAH KOSAMBI SELATAN', x: -79, z: 78, width: 7, depth: 7, rotDeg: 0, wallColor: '#E3ECF8' },
  { id: 'bdg_in_b3_3', zone: 'bandung', kind: 'ruko', title: 'RUKO BUAH BATU RAYA', subtitle: 'NIAGA SELATAN', x: -55, z: 78, width: 6, depth: 6, rotDeg: 0, awningToken: 'tarp_yellow' },
  { id: 'bdg_in_b3_4', zone: 'bandung', kind: 'gedung', title: 'APARTEMEN DAGO UTARA', subtitle: 'HUNIAN MODERN', x: -32, z: -74, width: 7, depth: 7, rotDeg: 0, floors: 4, style: 'apartment' },
  { id: 'bdg_in_b3_5', zone: 'bandung', kind: 'ruko', title: 'RUKO GASIBU UTARA', subtitle: 'APOTEK & OPTIK', x: 32, z: -74, width: 7, depth: 6, rotDeg: 0, awningToken: 'trim_clinic_green' },
  { id: 'bdg_in_b3_6', zone: 'bandung', kind: 'rumah_modern', title: 'RUMAH ASIA AFRIKA', x: 79, z: 78, width: 7, depth: 7, rotDeg: 0, wallColor: '#FDE8D7' },

  // Sisi arena selatan (z = 104)
  { id: 'bdg_in_s_1', zone: 'bandung', kind: 'ruko', title: 'RUKO GOR BARAT', subtitle: 'PERALATAN OLAHRAGA', x: -78, z: 104, width: 6, depth: 6, rotDeg: 180, awningToken: 'tarp_blue' },
  { id: 'bdg_in_s_2', zone: 'bandung', kind: 'warung', title: 'KAFE FUTSAL BANDUNG', subtitle: 'MINUMAN & SNACK', x: -56, z: 104, width: 6, depth: 5, rotDeg: 180 },
  { id: 'bdg_in_s_3', zone: 'bandung', kind: 'warung', title: 'KIOS SIRKUIT KOTA W', subtitle: 'KOPI & JAJANAN', x: -15, z: 105, width: 5, depth: 5, rotDeg: 180 },
  { id: 'bdg_in_s_4', zone: 'bandung', kind: 'warung', title: 'KIOS SIRKUIT KOTA E', subtitle: 'AIR MINERAL & TEH', x: 15, z: 105, width: 5, depth: 5, rotDeg: 180 },
  { id: 'bdg_in_s_5', zone: 'bandung', kind: 'warung', title: 'KAFE SAPARUA TIMUR', subtitle: 'ISOTONIK & KOPI', x: 56, z: 104, width: 6, depth: 5, rotDeg: 180 },
  { id: 'bdg_in_s_6', zone: 'bandung', kind: 'ruko', title: 'RUKO SAPARUA SELATAN', subtitle: 'JERSEY & SEPATU', x: 78, z: 104, width: 6, depth: 6, rotDeg: 180, awningToken: 'tarp_red' },
];

const NAGREG_INFILL: DestinationInfillBuilding[] = [
  // 1. Punggung bukit paling utara (z = -106)
  { id: 'ngr_in_n3_1', zone: 'nagreg', kind: 'rumah_modern', title: 'VILLA LERENG PUNCAK', x: -102, z: -106, width: 7, depth: 7, rotDeg: 0, wallColor: '#F5EBD8' },
  { id: 'ngr_in_n3_2', zone: 'nagreg', kind: 'rumah_kampung', title: 'PONDOK KABUT UTARA', x: -88, z: -106, width: 7, depth: 6, rotDeg: 0 },
  { id: 'ngr_in_n3_3', zone: 'nagreg', kind: 'kos', title: 'HOMESTAY BUKIT 1', x: -74, z: -106, width: 6, depth: 6, rotDeg: 0, wallColor: '#7ECBA1' },
  { id: 'ngr_in_n3_4', zone: 'nagreg', kind: 'gedung', title: 'RESORT CIKALEDONG', subtitle: 'VILLA & RESTO', x: -60, z: -106, width: 9, depth: 7, rotDeg: 0, floors: 3, style: 'apartment' },
  { id: 'ngr_in_n3_5', zone: 'nagreg', kind: 'warung', title: 'KEDAI KOPI LERENG', subtitle: 'KOPI & BANDREK', x: -46, z: -106, width: 6, depth: 5, rotDeg: 0 },
  { id: 'ngr_in_n3_6', zone: 'nagreg', kind: 'rumah_modern', title: 'VILLA CEMARA BARAT', x: -32, z: -106, width: 7, depth: 7, rotDeg: 0, wallColor: '#E2F3E8' },
  { id: 'ngr_in_n3_7', zone: 'nagreg', kind: 'kontrakan', title: 'PONDOK PINUS NAGREG', x: -18, z: -106, width: 6, depth: 6, rotDeg: 0, wallColor: '#F2CB6E' },
  { id: 'ngr_in_n3_8', zone: 'nagreg', kind: 'gedung', title: 'HOTEL GRAND NAGREG', subtitle: 'PANORAMA PEGUNUNGAN', x: 0, z: -106, width: 10, depth: 7, rotDeg: 0, floors: 4, style: 'apartment' },
  { id: 'ngr_in_n3_9', zone: 'nagreg', kind: 'rumah_kampung', title: 'RUMAH BAMBU UTARA', x: 18, z: -106, width: 7, depth: 6, rotDeg: 0 },
  { id: 'ngr_in_n3_10', zone: 'nagreg', kind: 'ruko', title: 'GALERI TEH PRIANGAN', subtitle: 'OLEH-OLEH PUNCAK', x: 32, z: -106, width: 7, depth: 6, rotDeg: 0, awningToken: 'trim_clinic_green' },
  { id: 'ngr_in_n3_11', zone: 'nagreg', kind: 'kos', title: 'HOMESTAY LERENG TIMUR', x: 46, z: -106, width: 6, depth: 6, rotDeg: 0, wallColor: '#F0958D' },
  { id: 'ngr_in_n3_12', zone: 'nagreg', kind: 'gedung', title: 'WISMA BUKIT TIMUR', subtitle: 'PENGINAPAN KELUARGA', x: 60, z: -106, width: 9, depth: 7, rotDeg: 0, floors: 3, style: 'apartment' },
  { id: 'ngr_in_n3_13', zone: 'nagreg', kind: 'warung', title: 'WARUNG JAGUNG BAKAR', subtitle: 'PEMANDANGAN MALAM', x: 74, z: -106, width: 6, depth: 5, rotDeg: 0 },
  { id: 'ngr_in_n3_14', zone: 'nagreg', kind: 'rumah_modern', title: 'VILLA CEMARA TIMUR', x: 88, z: -106, width: 7, depth: 7, rotDeg: 0, wallColor: '#FDE8D7' },
  { id: 'ngr_in_n3_15', zone: 'nagreg', kind: 'rumah_kampung', title: 'PONDOK ASRI TIMUR', x: 102, z: -106, width: 7, depth: 6, rotDeg: 0 },

  // 2. Deretan villa & penginapan pegunungan utara rel (z = -92) rapat penuh
  { id: 'ngr_in_n2_0', zone: 'nagreg', kind: 'warung', title: 'WARUNG LERENG KULON', subtitle: 'TEH HANGAT', x: -106, z: -92, width: 6, depth: 5, rotDeg: 0 },
  { id: 'ngr_in_n2_1', zone: 'nagreg', kind: 'rumah_kampung', title: 'VILLA LERENG BARAT', x: -94, z: -92, width: 7, depth: 7, rotDeg: 0 },
  { id: 'ngr_in_n2_1b', zone: 'nagreg', kind: 'ruko', title: 'KIOS MADU & KOPI', subtitle: 'HASIL PEGUNUNGAN', x: -84, z: -92, width: 7, depth: 6, rotDeg: 0, awningToken: 'tarp_yellow' },
  { id: 'ngr_in_n2_2', zone: 'nagreg', kind: 'rumah_modern', title: 'VILLA CIKALEDONG 1', x: -74, z: -92, width: 7, depth: 7, rotDeg: 0, wallColor: '#F5EBD8' },
  { id: 'ngr_in_n2_2b', zone: 'nagreg', kind: 'rumah_kampung', title: 'RUMAH KAYU KABUT', x: -64, z: -92, width: 7, depth: 6, rotDeg: 0 },
  { id: 'ngr_in_n2_3', zone: 'nagreg', kind: 'kos', title: 'HOMESTAY KABUT BARAT', x: -54, z: -92, width: 6, depth: 6, rotDeg: 0, wallColor: '#7ECBA1' },
  { id: 'ngr_in_n2_3b', zone: 'nagreg', kind: 'kontrakan', title: 'KONTRAKAN PINUS BARAT', x: -44, z: -92, width: 6, depth: 6, rotDeg: 0, wallColor: '#F2CB6E' },
  { id: 'ngr_in_n2_4', zone: 'nagreg', kind: 'rumah_modern', title: 'VILLA PINUS UTARA', x: -34, z: -92, width: 7, depth: 7, rotDeg: 0, wallColor: '#E2F3E8' },
  { id: 'ngr_in_n2_4b', zone: 'nagreg', kind: 'warung', title: 'KEDAI SURABI HANGAT', subtitle: 'KHAS NAGREG', x: -24, z: -92, width: 5, depth: 5, rotDeg: 0 },
  { id: 'ngr_in_n2_5', zone: 'nagreg', kind: 'gedung', title: 'HOTEL PUNCAK NAGREG', subtitle: 'RESORT PEGUNUNGAN', x: -14, z: -92, width: 10, depth: 7, rotDeg: 0, floors: 3, style: 'apartment' },
  { id: 'ngr_in_n2_5b', zone: 'nagreg', kind: 'gedung', title: 'BALAI BUKIT NAGREG', subtitle: 'PUSAT KULINER & SENI', x: 0, z: -92, width: 10, depth: 7, rotDeg: 0, floors: 2, style: 'campus' },
  { id: 'ngr_in_n2_6', zone: 'nagreg', kind: 'warung', title: 'KEDAI TEH LERENG', subtitle: 'BANDREK & BAJIGUR', x: 14, z: -92, width: 6, depth: 5, rotDeg: 0 },
  { id: 'ngr_in_n2_6b', zone: 'nagreg', kind: 'kos', title: 'HOMESTAY CIKALEDONG N', x: 23, z: -92, width: 6, depth: 6, rotDeg: 0, wallColor: '#F0958D' },
  { id: 'ngr_in_n2_7', zone: 'nagreg', kind: 'gedung', title: 'WISMA ALAM NAGREG', subtitle: 'PENGINAPAN KELUARGA', x: 34, z: -92, width: 10, depth: 7, rotDeg: 0, floors: 3, style: 'apartment' },
  { id: 'ngr_in_n2_7b', zone: 'nagreg', kind: 'ruko', title: 'KIOS BUAH PEGUNUNGAN', subtitle: 'STROBERI & UBI', x: 45, z: -92, width: 6, depth: 6, rotDeg: 0, awningToken: 'tarp_red' },
  { id: 'ngr_in_n2_8', zone: 'nagreg', kind: 'kontrakan', title: 'VILLA KAYU TIMUR', x: 54, z: -92, width: 6, depth: 6, rotDeg: 0, wallColor: '#F2CB6E' },
  { id: 'ngr_in_n2_8b', zone: 'nagreg', kind: 'rumah_kampung', title: 'RUMAH BAMBU TIMUR', x: 64, z: -92, width: 7, depth: 6, rotDeg: 0 },
  { id: 'ngr_in_n2_9', zone: 'nagreg', kind: 'rumah_modern', title: 'VILLA CIKALEDONG 2', x: 74, z: -92, width: 7, depth: 7, rotDeg: 0, wallColor: '#FDE8D7' },
  { id: 'ngr_in_n2_9b', zone: 'nagreg', kind: 'warung', title: 'WARUNG TIMUR BUKIT', subtitle: 'MIE REBUS PANAS', x: 84, z: -92, width: 6, depth: 5, rotDeg: 0 },
  { id: 'ngr_in_n2_10', zone: 'nagreg', kind: 'rumah_kampung', title: 'PONDOK PEGUNUNGAN', x: 94, z: -92, width: 7, depth: 7, rotDeg: 0 },
  { id: 'ngr_in_n2_11', zone: 'nagreg', kind: 'kos', title: 'HOMESTAY TIMUR JAUH', x: 106, z: -92, width: 6, depth: 6, rotDeg: 0, wallColor: '#7ECBA1' },

  // 3. Barisan depan jalur rel utara (z = -74) tanpa celah kosong
  { id: 'ngr_in_n1_0', zone: 'nagreg', kind: 'rumah_kampung', title: 'RUMAH BUKIT BARAT', x: -106, z: -74, width: 6, depth: 6, rotDeg: 0 },
  { id: 'ngr_in_n1_1', zone: 'nagreg', kind: 'warung', title: 'WARUNG STASIUN UTARA', subtitle: 'JAGUNG BAKAR', x: -94, z: -74, width: 6, depth: 5, rotDeg: 0 },
  { id: 'ngr_in_n1_1b', zone: 'nagreg', kind: 'ruko', title: 'KIOS KOPI UTARA REL', subtitle: 'KOPI BUBUK GARUT', x: -80, z: -74, width: 7, depth: 6, rotDeg: 0, awningToken: 'tarp_blue' },
  { id: 'ngr_in_n1_1c', zone: 'nagreg', kind: 'kos', title: 'PONDOK REL BARAT', x: -56, z: -74, width: 5, depth: 5, rotDeg: 0, wallColor: '#7ECBA1' },
  { id: 'ngr_in_n1_2', zone: 'nagreg', kind: 'ruko', title: 'GALERI KERAJINAN', subtitle: 'BAMBU & KAYU', x: -45, z: -74, width: 7, depth: 6, rotDeg: 0, awningToken: 'tarp_yellow' },
  { id: 'ngr_in_n1_2b', zone: 'nagreg', kind: 'warung', title: 'WARUNG MIE LERENG', subtitle: 'BAJIGUR & BAKSO', x: -35, z: -74, width: 5, depth: 5, rotDeg: 0 },
  { id: 'ngr_in_n1_2c', zone: 'nagreg', kind: 'kontrakan', title: 'KONTRAKAN REL TENGAH', x: -12, z: -74, width: 6, depth: 6, rotDeg: 0, wallColor: '#F2CB6E' },
  { id: 'ngr_in_n1_3', zone: 'nagreg', kind: 'gedung', title: 'BALAI WISATA NAGREG', subtitle: 'INFORMASI & PENGINAPAN', x: 0, z: -74, width: 10, depth: 7, rotDeg: 0, floors: 2, style: 'campus' },
  { id: 'ngr_in_n1_3b', zone: 'nagreg', kind: 'warung', title: 'KEDAI TEH STASIUN', subtitle: 'SARAPAN & SNACK', x: 12, z: -74, width: 6, depth: 5, rotDeg: 0 },
  { id: 'ngr_in_n1_3c', zone: 'nagreg', kind: 'rumah_modern', title: 'VILLA LERENG TENGAH', x: 35, z: -74, width: 6, depth: 6, rotDeg: 0, wallColor: '#E2F3E8' },
  { id: 'ngr_in_n1_4', zone: 'nagreg', kind: 'kos', title: 'PONDOK SINGGAH', x: 45, z: -74, width: 6, depth: 6, rotDeg: 0, wallColor: '#F0958D' },
  { id: 'ngr_in_n1_4b', zone: 'nagreg', kind: 'ruko', title: 'RUKO REL TIMUR', subtitle: 'JAJANAN & OBAT', x: 56, z: -74, width: 6, depth: 6, rotDeg: 0, awningToken: 'trim_clinic_green' },
  { id: 'ngr_in_n1_4c', zone: 'nagreg', kind: 'kontrakan', title: 'KONTRAKAN REL TIMUR', x: 80, z: -74, width: 6, depth: 6, rotDeg: 0, wallColor: '#F5EBD8' },
  { id: 'ngr_in_n1_5', zone: 'nagreg', kind: 'rumah_kampung', title: 'RUMAH BUKIT TIMUR', x: 94, z: -74, width: 7, depth: 6, rotDeg: 0 },
  { id: 'ngr_in_n1_6', zone: 'nagreg', kind: 'warung', title: 'WARUNG REL UJUNG', subtitle: 'KOPI & GORENGAN', x: 106, z: -74, width: 6, depth: 5, rotDeg: 0 },

  // 4. Teras pinggir utara rel (z = -65.5, di utara batas rel z = -62)
  { id: 'ngr_in_nr_1', zone: 'nagreg', kind: 'warung', title: 'SAUNG KERETA BARAT', subtitle: 'KOPI & PISANG BAKAR', x: -104, z: -65.5, width: 6, depth: 5, rotDeg: 0 },
  { id: 'ngr_in_nr_2', zone: 'nagreg', kind: 'kos', title: 'KOS PINGGIR REL 1', x: -90, z: -65.5, width: 5, depth: 5, rotDeg: 0, wallColor: '#7ECBA1' },
  { id: 'ngr_in_nr_3', zone: 'nagreg', kind: 'kontrakan', title: 'KONTRAKAN TEBING REL', x: -76, z: -65.5, width: 6, depth: 5, rotDeg: 0, wallColor: '#F2CB6E' },
  { id: 'ngr_in_nr_4', zone: 'nagreg', kind: 'warung', title: 'KIOS SINYAL BARAT', subtitle: 'TEH MANIS & ROTI', x: -52, z: -65.5, width: 6, depth: 5, rotDeg: 0 },
  { id: 'ngr_in_nr_5', zone: 'nagreg', kind: 'ruko', title: 'RUKO PANDANG REL W', subtitle: 'KAFE KERETA', x: -38, z: -65.5, width: 6, depth: 5, rotDeg: 0, awningToken: 'tarp_red' },
  { id: 'ngr_in_nr_6', zone: 'nagreg', kind: 'rumah_kampung', title: 'RUMAH SINYAL NAGREG', x: -14, z: -65.5, width: 6, depth: 5, rotDeg: 0 },
  { id: 'ngr_in_nr_7', zone: 'nagreg', kind: 'ruko', title: 'GALERI KERETA PRIANGAN', subtitle: 'SOUVENIR STASIUN', x: 0, z: -65.5, width: 7, depth: 5, rotDeg: 0, awningToken: 'tarp_blue' },
  { id: 'ngr_in_nr_8', zone: 'nagreg', kind: 'warung', title: 'WARUNG JEMBATAN REL', subtitle: 'SOTO AYAM PANAS', x: 14, z: -65.5, width: 6, depth: 5, rotDeg: 0 },
  { id: 'ngr_in_nr_9', zone: 'nagreg', kind: 'kontrakan', title: 'PONDOK REL TENGAH E', x: 38, z: -65.5, width: 6, depth: 5, rotDeg: 0, wallColor: '#F0958D' },
  { id: 'ngr_in_nr_10', zone: 'nagreg', kind: 'kos', title: 'KOS PINGGIR REL 2', x: 52, z: -65.5, width: 5, depth: 5, rotDeg: 0, wallColor: '#7ECBA1' },
  { id: 'ngr_in_nr_11', zone: 'nagreg', kind: 'warung', title: 'SAUNG KERETA TIMUR', subtitle: 'KACANG REBUS & KOPI', x: 76, z: -65.5, width: 6, depth: 5, rotDeg: 0 },
  { id: 'ngr_in_nr_12', zone: 'nagreg', kind: 'rumah_modern', title: 'VILLA REL TIMUR', x: 90, z: -65.5, width: 6, depth: 5, rotDeg: 0, wallColor: '#E2F3E8' },
  { id: 'ngr_in_nr_13', zone: 'nagreg', kind: 'kos', title: 'HOMESTAY REL TIMUR', x: 104, z: -65.5, width: 5, depth: 5, rotDeg: 0, wallColor: '#F2CB6E' },

  // 5. Deretan Kios & Homestay Depan Jalan Stasiun Nagreg (z = -45.4, bersih dari persimpangan ±88 dan ±46)
  { id: 'ngr_in_st_w1', zone: 'nagreg', kind: 'warung', title: 'KIOS STASIUN KULON', subtitle: 'KOPI & MIE', x: -96.5, z: -45.4, width: 6, depth: 4.8, rotDeg: 0 },
  { id: 'ngr_in_st_w2', zone: 'nagreg', kind: 'ruko', title: 'TOKO BEKAL TANJAKAN', subtitle: 'AIR & SNACK', x: -80, z: -45.4, width: 6, depth: 4.8, rotDeg: 0, awningToken: 'tarp_yellow' },
  { id: 'ngr_in_st_w3', zone: 'nagreg', kind: 'kos', title: 'HOMESTAY REL SELATAN', x: -71, z: -45.4, width: 5, depth: 4.8, rotDeg: 0, wallColor: '#7ECBA1' },
  { id: 'ngr_in_st_w4', zone: 'nagreg', kind: 'warung', title: 'WARUNG UBI NAGREG', subtitle: 'UBI CILEMBU & BANDREK', x: -62, z: -45.4, width: 6, depth: 4.8, rotDeg: 0 },
  { id: 'ngr_in_st_w5', zone: 'nagreg', kind: 'kontrakan', title: 'PONDOK STASIUN BARAT', x: -54, z: -45.4, width: 5, depth: 4.8, rotDeg: 0, wallColor: '#F2CB6E' },
  { id: 'ngr_in_st_w6', zone: 'nagreg', kind: 'ruko', title: 'APOTEK STASIUN NAGREG', subtitle: 'OBAT & MINYAK ANGIN', x: -38, z: -45.4, width: 6, depth: 4.8, rotDeg: 0, awningToken: 'trim_clinic_green' },
  { id: 'ngr_in_st_w7', zone: 'nagreg', kind: 'warung', title: 'KEDAI BUBUR STASIUN', subtitle: 'SARAPAN PAGI', x: -29, z: -45.4, width: 6, depth: 4.8, rotDeg: 0 },
  { id: 'ngr_in_st_e1', zone: 'nagreg', kind: 'kos', title: 'LOSMEN STASIUN TIMUR', x: 29, z: -45.4, width: 6, depth: 4.8, rotDeg: 0, wallColor: '#FDE8D7' },
  { id: 'ngr_in_st_e2', zone: 'nagreg', kind: 'warung', title: 'WARUNG SEGO JAMBLANG', subtitle: 'NASI HANGAT', x: 38, z: -45.4, width: 6, depth: 4.8, rotDeg: 0 },
  { id: 'ngr_in_st_e3', zone: 'nagreg', kind: 'ruko', title: 'KIOS OLEH STASIUN', subtitle: 'DODOL & KERIPIK', x: 54, z: -45.4, width: 5, depth: 4.8, rotDeg: 0, awningToken: 'tarp_red' },
  { id: 'ngr_in_st_e4', zone: 'nagreg', kind: 'kontrakan', title: 'PONDOK STASIUN TIMUR', x: 62, z: -45.4, width: 6, depth: 4.8, rotDeg: 0, wallColor: '#7ECBA1' },
  { id: 'ngr_in_st_e5', zone: 'nagreg', kind: 'warung', title: 'KEDAI TEH POCI', subtitle: 'HANGAT SEGAR', x: 71, z: -45.4, width: 5, depth: 4.8, rotDeg: 0 },
  { id: 'ngr_in_st_e6', zone: 'nagreg', kind: 'ruko', title: 'MINIMARKET STASIUN E', subtitle: 'KEBUTUHAN WISATA', x: 80, z: -45.4, width: 6, depth: 4.8, rotDeg: 0, awningToken: 'tarp_blue' },
  { id: 'ngr_in_st_e7', zone: 'nagreg', kind: 'warung', title: 'WARUNG LINGKAR STASIUN', subtitle: 'BAKSO & ES JERUK', x: 96.5, z: -45.4, width: 6, depth: 4.8, rotDeg: 0 },

  // 6. Strip luar barat & timur (x = ±105)
  { id: 'ngr_in_wl_1', zone: 'nagreg', kind: 'warung', title: 'WARUNG LERENG BARAT', subtitle: 'KOPI TUBRUK', x: -105, z: -42, width: 6, depth: 5, rotDeg: 90 },
  { id: 'ngr_in_wl_2', zone: 'nagreg', kind: 'ruko', title: 'KIOS BUAH TANJAKAN', subtitle: 'ALPUKAT & UBI CILEMBU', x: -105, z: -12, width: 7, depth: 6, rotDeg: 90, awningToken: 'trim_clinic_green' },
  { id: 'ngr_in_wl_3', zone: 'nagreg', kind: 'kos', title: 'HOMESTAY LEMBAH BARAT', x: -105, z: 0, width: 5, depth: 5, rotDeg: 90, wallColor: '#7ECBA1' },
  { id: 'ngr_in_wl_4', zone: 'nagreg', kind: 'rumah_kampung', title: 'RUMAH KEBUN BARAT', x: -105, z: 25, width: 7, depth: 6, rotDeg: 90 },
  { id: 'ngr_in_wl_4b', zone: 'nagreg', kind: 'warung', title: 'WARUNG KEBUN KULON', subtitle: 'KOPI & GORENGAN', x: -105, z: 45.5, width: 5, depth: 5, rotDeg: 90 },
  { id: 'ngr_in_wl_5', zone: 'nagreg', kind: 'rumah_modern', title: 'VILLA BUKIT SELATAN W', x: -105, z: 53, width: 7, depth: 7, rotDeg: 90, wallColor: '#F5EBD8' },
  { id: 'ngr_in_wl_5b', zone: 'nagreg', kind: 'kos', title: 'PONDOK LERENG KULON', x: -105, z: 61, width: 5, depth: 5, rotDeg: 90, wallColor: '#7ECBA1' },
  { id: 'ngr_in_wl_5c', zone: 'nagreg', kind: 'warung', title: 'SAUNG PADI BARAT', subtitle: 'ES KELAPA MUDA', x: -105, z: 75, width: 5, depth: 5, rotDeg: 90 },
  { id: 'ngr_in_wl_6', zone: 'nagreg', kind: 'kontrakan', title: 'PONDOK SAWAH BARAT', x: -105, z: 82, width: 6, depth: 6, rotDeg: 90, wallColor: '#F2CB6E' },
  { id: 'ngr_in_wl_7', zone: 'nagreg', kind: 'rumah_modern', title: 'VILLA POJOK SELATAN W', x: -104, z: 107, width: 7, depth: 6, rotDeg: 90, wallColor: '#E2F3E8' },

  { id: 'ngr_in_el_1', zone: 'nagreg', kind: 'rumah_modern', title: 'VILLA LERENG TIMUR', x: 105, z: -42, width: 7, depth: 7, rotDeg: 270, wallColor: '#E2F3E8' },
  { id: 'ngr_in_el_1b', zone: 'nagreg', kind: 'warung', title: 'WARUNG TANJAKAN TIMUR', subtitle: 'KOPI & SARAPAN', x: 105, z: -19, width: 5, depth: 5, rotDeg: 270 },
  { id: 'ngr_in_el_2', zone: 'nagreg', kind: 'ruko', title: 'OLEH-OLEH GARUT', subtitle: 'DODOL & KERUPUK', x: 105, z: -12, width: 7, depth: 6, rotDeg: 270, awningToken: 'tarp_red' },
  { id: 'ngr_in_el_3', zone: 'nagreg', kind: 'warung', title: 'WARUNG LINGKAR TIMUR', subtitle: 'BAKSO PANAS', x: 105, z: 0, width: 6, depth: 5, rotDeg: 270 },
  { id: 'ngr_in_el_4', zone: 'nagreg', kind: 'rumah_kampung', title: 'RUMAH LADANG TIMUR', x: 105, z: 25, width: 7, depth: 6, rotDeg: 270 },
  { id: 'ngr_in_el_4b', zone: 'nagreg', kind: 'warung', title: 'WARUNG KEBUN TIMUR', subtitle: 'LIWET & LALAPAN', x: 105, z: 45.5, width: 5, depth: 5, rotDeg: 270 },
  { id: 'ngr_in_el_5', zone: 'nagreg', kind: 'kos', title: 'HOMESTAY PUNCAK TIMUR', x: 105, z: 53, width: 5, depth: 5, rotDeg: 270, wallColor: '#F0958D' },
  { id: 'ngr_in_el_5b', zone: 'nagreg', kind: 'kontrakan', title: 'PONDOK LERENG TIMUR', x: 105, z: 61, width: 5, depth: 5, rotDeg: 270, wallColor: '#F2CB6E' },
  { id: 'ngr_in_el_5c', zone: 'nagreg', kind: 'warung', title: 'SAUNG PADI TIMUR', subtitle: 'TEH TAWAR & KOPI', x: 105, z: 75, width: 5, depth: 5, rotDeg: 270 },
  { id: 'ngr_in_el_6', zone: 'nagreg', kind: 'rumah_modern', title: 'VILLA SAWAH TIMUR', x: 105, z: 82, width: 7, depth: 7, rotDeg: 270, wallColor: '#FDE8D7' },
  { id: 'ngr_in_el_7', zone: 'nagreg', kind: 'rumah_kampung', title: 'VILLA POJOK SELATAN E', x: 104, z: 107, width: 7, depth: 6, rotDeg: 270 },

  // 7. Blok dalam Nagreg Utara & Tengah
  { id: 'ngr_in_b1_1', zone: 'nagreg', kind: 'ruko', title: 'RUKO LINGKAR BARAT', subtitle: 'KOPI & BAN', x: -80, z: -14, width: 6, depth: 6, rotDeg: 180, awningToken: 'tarp_blue' },
  { id: 'ngr_in_b1_1b', zone: 'nagreg', kind: 'warung', title: 'WARUNG SPBU NAGREG', subtitle: 'MINUMAN DINGIN', x: -53.5, z: -13.5, width: 5, depth: 5, rotDeg: 180 },
  { id: 'ngr_in_b1_2', zone: 'nagreg', kind: 'warung', title: 'WARUNG KOPI MART', subtitle: 'TEH HANGAT', x: -80, z: 0, width: 6, depth: 5, rotDeg: 0 },
  { id: 'ngr_in_b1_3', zone: 'nagreg', kind: 'kos', title: 'PONDOK MASJID NAGREG', x: -54, z: 0, width: 5, depth: 5, rotDeg: 0, wallColor: '#7ECBA1' },
  { id: 'ngr_in_b1_3b', zone: 'nagreg', kind: 'ruko', title: 'TOKO BUKU & ATK MASJID', subtitle: 'FOTOKOPI', x: -38, z: -13, width: 6, depth: 6, rotDeg: 180, awningToken: 'tarp_yellow' },
  { id: 'ngr_in_b1_3c', zone: 'nagreg', kind: 'rumah_modern', title: 'RUMAH TAKMIR NAGREG', x: -17, z: -14, width: 7, depth: 6, rotDeg: 180, wallColor: '#F5EBD8' },
  { id: 'ngr_in_b1_4', zone: 'nagreg', kind: 'warung', title: 'WARUNG GAZEBO BARAT', subtitle: 'UBI CILEMBU', x: -37, z: 1, width: 6, depth: 5, rotDeg: 0 },
  { id: 'ngr_in_b1_4b', zone: 'nagreg', kind: 'warung', title: 'KEDAI SERABI MASJID', subtitle: 'JAJANAN SORE', x: -27, z: 2, width: 6, depth: 5, rotDeg: 0 },
  { id: 'ngr_in_b1_5', zone: 'nagreg', kind: 'warung', title: 'KEDAI SATE TIMUR', subtitle: 'KHAS PRIANGAN', x: 17, z: 1, width: 6, depth: 5, rotDeg: 0 },
  { id: 'ngr_in_b1_5b', zone: 'nagreg', kind: 'ruko', title: 'TOKO KOPI GAZEBO', subtitle: 'KOPI ARABIKA', x: 16, z: -14, width: 7, depth: 6, rotDeg: 180, awningToken: 'trim_clinic_green' },
  { id: 'ngr_in_b1_5c', zone: 'nagreg', kind: 'kos', title: 'PONDOK PASAR NAGREG', x: 39, z: -14, width: 6, depth: 5, rotDeg: 180, wallColor: '#F2CB6E' },
  { id: 'ngr_in_b1_5d', zone: 'nagreg', kind: 'warung', title: 'WARUNG PASAR DEPAN', subtitle: 'SOTO & NASI TIMBEL', x: 28, z: 2, width: 7, depth: 5, rotDeg: 0 },
  { id: 'ngr_in_b1_6', zone: 'nagreg', kind: 'kos', title: 'HOMESTAY CIKALEDONG E', x: 54, z: 1, width: 5, depth: 5, rotDeg: 0, wallColor: '#F2CB6E' },
  { id: 'ngr_in_b1_6b', zone: 'nagreg', kind: 'kontrakan', title: 'KONTRAKAN SATE TIMUR', x: 55, z: -14, width: 6, depth: 6, rotDeg: 180, wallColor: '#7ECBA1' },
  { id: 'ngr_in_b1_6c', zone: 'nagreg', kind: 'rumah_kampung', title: 'RUMAH RAYA TIMUR', x: 78, z: -14, width: 6, depth: 6, rotDeg: 180 },
  { id: 'ngr_in_b1_7', zone: 'nagreg', kind: 'ruko', title: 'KIOS MADU HUTAN', subtitle: 'HASIL ALAM NAGREG', x: 79, z: 1, width: 6, depth: 6, rotDeg: 0, awningToken: 'tarp_yellow' },

  { id: 'ngr_in_b2_1', zone: 'nagreg', kind: 'warung', title: 'WARUNG REST AREA 2', subtitle: 'MIE REBUS PANAS', x: -37, z: 41, width: 6, depth: 5, rotDeg: 0 },
  { id: 'ngr_in_b2_2', zone: 'nagreg', kind: 'rumah_kampung', title: 'RUMAH SINGGAH LEMBAH', x: -24, z: 41, width: 7, depth: 6, rotDeg: 0 },
  { id: 'ngr_in_b2_3', zone: 'nagreg', kind: 'kos', title: 'PONDOK LEMBAH BARAT', x: -11, z: 41, width: 5, depth: 5, rotDeg: 0, wallColor: '#F0958D' },
  { id: 'ngr_in_b2_4', zone: 'nagreg', kind: 'kontrakan', title: 'VILLA KAYU TENGAH', x: 11, z: 41, width: 6, depth: 6, rotDeg: 0, wallColor: '#7ECBA1' },
  { id: 'ngr_in_b2_5', zone: 'nagreg', kind: 'ruko', title: 'GALERI FOTO NAGREG', subtitle: 'OLEH-OLEH WISATA', x: 24, z: 41, width: 7, depth: 6, rotDeg: 0, awningToken: 'tarp_blue' },
  { id: 'ngr_in_b2_6', zone: 'nagreg', kind: 'warung', title: 'KEDAI SUSU MURNI', subtitle: 'HANGAT & SEGAR', x: 37, z: 41, width: 6, depth: 5, rotDeg: 0 },
  { id: 'ngr_in_b2_7', zone: 'nagreg', kind: 'kos', title: 'HOMESTAY BENGKEL', x: 55, z: 41, width: 5, depth: 5, rotDeg: 0, wallColor: '#F2CB6E' },

  // 8. Kampung Sawah Barat (mengelilingi sawah terasering (-67, 71))
  { id: 'ngr_in_sw_1', zone: 'nagreg', kind: 'rumah_kampung', title: 'RUMAH KAMPUNG KULON', x: -79, z: 61, width: 6, depth: 5, rotDeg: 180 },
  { id: 'ngr_in_sw_2', zone: 'nagreg', kind: 'warung', title: 'WARUNG PADI BARAT', subtitle: 'NASI LIWET SAWAH', x: -67, z: 61, width: 7, depth: 5, rotDeg: 180 },
  { id: 'ngr_in_sw_3', zone: 'nagreg', kind: 'kos', title: 'PONDOK SAWAH BARAT 2', x: -55, z: 61, width: 5, depth: 5, rotDeg: 180, wallColor: '#7ECBA1' },
  { id: 'ngr_in_sw_4', zone: 'nagreg', kind: 'kontrakan', title: 'KONTRAKAN PADI BARAT', x: -80, z: 71, width: 6, depth: 5, rotDeg: 90, wallColor: '#F2CB6E' },
  { id: 'ngr_in_sw_5', zone: 'nagreg', kind: 'rumah_modern', title: 'VILLA SAWAH BARAT', x: -54, z: 71, width: 6, depth: 5, rotDeg: 270, wallColor: '#F5EBD8' },
  { id: 'ngr_in_sw_6', zone: 'nagreg', kind: 'rumah_modern', title: 'RUMAH SELATAN KULON', x: -79, z: 81, width: 6, depth: 5, rotDeg: 0, wallColor: '#E2F3E8' },
  { id: 'ngr_in_sw_7', zone: 'nagreg', kind: 'ruko', title: 'KIOS BERAS ORGANIK', subtitle: 'HASIL PANEN NAGREG', x: -67, z: 81, width: 7, depth: 5, rotDeg: 0, awningToken: 'trim_clinic_green' },
  { id: 'ngr_in_sw_8', zone: 'nagreg', kind: 'warung', title: 'KEDAI TEH SAWAH W', subtitle: 'BAJIGUR HANGAT', x: -55, z: 81, width: 5, depth: 5, rotDeg: 0 },

  // 9. Blok Selatan Tengah
  { id: 'ngr_in_b3_1', zone: 'nagreg', kind: 'rumah_kampung', title: 'RUMAH PETANI BARAT', x: -37, z: 63, width: 7, depth: 6, rotDeg: 180 },
  { id: 'ngr_in_b3_1b', zone: 'nagreg', kind: 'rumah_modern', title: 'VILLA LEMBAH SELATAN', x: -24, z: 60.5, width: 7, depth: 5, rotDeg: 180, wallColor: '#FDE8D7' },
  { id: 'ngr_in_b3_2', zone: 'nagreg', kind: 'warung', title: 'WARUNG SAWAH SELATAN', subtitle: 'LIWET SUNDA', x: -37, z: 79, width: 6, depth: 5, rotDeg: 0 },
  { id: 'ngr_in_b3_2b', zone: 'nagreg', kind: 'kontrakan', title: 'KONTRAKAN BUKIT BARAT', x: -24, z: 80, width: 7, depth: 5, rotDeg: 0, wallColor: '#7ECBA1' },
  { id: 'ngr_in_b3_3', zone: 'nagreg', kind: 'ruko', title: 'KIOS KOPI NAGREG', subtitle: 'ARABIKA PRIANGAN', x: 37, z: 63, width: 6, depth: 6, rotDeg: 180, awningToken: 'trim_clinic_green' },
  { id: 'ngr_in_b3_3b', zone: 'nagreg', kind: 'ruko', title: 'RUKO PRIANGAN SELATAN', subtitle: 'APOTEK & BANK', x: 24, z: 60.5, width: 7, depth: 5, rotDeg: 180, awningToken: 'tarp_blue' },
  { id: 'ngr_in_b3_3c', zone: 'nagreg', kind: 'warung', title: 'WARUNG BANK PRIANGAN', subtitle: 'KOPI & MIE KOCOK', x: 24, z: 80, width: 7, depth: 5, rotDeg: 0 },

  // 10. Kampung Sawah Timur (mengelilingi sawah terasering (67, 71))
  { id: 'ngr_in_se_1', zone: 'nagreg', kind: 'kos', title: 'PONDOK SAWAH TIMUR 2', x: 55, z: 61, width: 5, depth: 5, rotDeg: 180, wallColor: '#F0958D' },
  { id: 'ngr_in_se_2', zone: 'nagreg', kind: 'rumah_kampung', title: 'RUMAH PETANI TIMUR', x: 67, z: 61, width: 7, depth: 5, rotDeg: 180 },
  { id: 'ngr_in_se_3', zone: 'nagreg', kind: 'warung', title: 'WARUNG PADI TIMUR', subtitle: 'SATE & SOTO AYAM', x: 79, z: 61, width: 6, depth: 5, rotDeg: 180 },
  { id: 'ngr_in_se_4', zone: 'nagreg', kind: 'rumah_kampung', title: 'RUMAH BAMBU SAWAH', x: 54, z: 71, width: 6, depth: 5, rotDeg: 90 },
  { id: 'ngr_in_se_5', zone: 'nagreg', kind: 'kontrakan', title: 'KONTRAKAN PADI TIMUR', x: 80, z: 71, width: 6, depth: 5, rotDeg: 270, wallColor: '#F2CB6E' },
  { id: 'ngr_in_se_6', zone: 'nagreg', kind: 'warung', title: 'KEDAI TEH SAWAH E', subtitle: 'BANDREK SUSU', x: 55, z: 81, width: 5, depth: 5, rotDeg: 0 },
  { id: 'ngr_in_se_7', zone: 'nagreg', kind: 'ruko', title: 'GALERI BAMBU TIMUR', subtitle: 'KERAJINAN DESA', x: 67, z: 81, width: 7, depth: 5, rotDeg: 0, awningToken: 'tarp_yellow' },
  { id: 'ngr_in_se_8', zone: 'nagreg', kind: 'rumah_modern', title: 'VILLA SELATAN TIMUR 2', x: 79, z: 81, width: 6, depth: 5, rotDeg: 0, wallColor: '#F5EBD8' },

  // 11. Sisi arena selatan & koridor Jalan Wisata Puncak (z = 97, 104, 111.5)
  { id: 'ngr_in_sb_1', zone: 'nagreg', kind: 'warung', title: 'KIOS BUKIT KULON', subtitle: 'KOPI PANAS', x: -77, z: 97, width: 5, depth: 4.5, rotDeg: 180 },
  { id: 'ngr_in_sb_3', zone: 'nagreg', kind: 'warung', title: 'WARUNG FUTSAL DEPAN', subtitle: 'MINUMAN SEGAR', x: -55, z: 97, width: 5, depth: 4.5, rotDeg: 180 },
  { id: 'ngr_in_sb_4', zone: 'nagreg', kind: 'warung', title: 'WARUNG BASKET DEPAN', subtitle: 'ISOTONIK & TEH', x: 55, z: 97, width: 5, depth: 4.5, rotDeg: 180 },
  { id: 'ngr_in_sb_5', zone: 'nagreg', kind: 'ruko', title: 'KIOS BUKIT TIMUR', subtitle: 'JERSEY & KOPI', x: 77, z: 97, width: 5, depth: 4.5, rotDeg: 180, awningToken: 'tarp_blue' },
  { id: 'ngr_in_sb_6', zone: 'nagreg', kind: 'warung', title: 'SAUNG BUKIT SELATAN', subtitle: 'UBI CILEMBU', x: 95.5, z: 97, width: 5, depth: 4.5, rotDeg: 180 },

  { id: 'ngr_in_s_1', zone: 'nagreg', kind: 'warung', title: 'WARUNG FUTSAL NAGREG', subtitle: 'TEH PANAS & SNACK', x: -77, z: 104, width: 5, depth: 5, rotDeg: 180 },
  { id: 'ngr_in_s_2', zone: 'nagreg', kind: 'kos', title: 'PONDOK BUKIT SELATAN', x: -54, z: 104, width: 5, depth: 5, rotDeg: 180, wallColor: '#7ECBA1' },
  { id: 'ngr_in_s_3', zone: 'nagreg', kind: 'warung', title: 'KIOS SIRKUIT NAGREG W', subtitle: 'BAN & KOPI', x: -15, z: 105, width: 5, depth: 5, rotDeg: 180 },
  { id: 'ngr_in_s_4', zone: 'nagreg', kind: 'warung', title: 'KIOS SIRKUIT NAGREG E', subtitle: 'AIR & CAMILAN', x: 15, z: 105, width: 5, depth: 5, rotDeg: 180 },
  { id: 'ngr_in_s_5', zone: 'nagreg', kind: 'kos', title: 'HOMESTAY BASKET', x: 54, z: 104, width: 5, depth: 5, rotDeg: 180, wallColor: '#F2CB6E' },
  { id: 'ngr_in_s_6', zone: 'nagreg', kind: 'rumah_kampung', title: 'VILLA SELATAN TIMUR', x: 77, z: 104, width: 6, depth: 6, rotDeg: 180 },
  { id: 'ngr_in_s_7', zone: 'nagreg', kind: 'warung', title: 'WARUNG LERENG SELATAN', subtitle: 'BANDREK HANGAT', x: 89, z: 104, width: 5, depth: 5, rotDeg: 180 },

  { id: 'ngr_in_ss_1', zone: 'nagreg', kind: 'rumah_kampung', title: 'PONDOK BUKIT UJUNG W', x: -77, z: 111.5, width: 6, depth: 4.5, rotDeg: 0 },
  { id: 'ngr_in_ss_2', zone: 'nagreg', kind: 'kontrakan', title: 'KONTRAKAN SELATAN W', x: -64, z: 111.5, width: 6, depth: 4.5, rotDeg: 0, wallColor: '#F2CB6E' },
  { id: 'ngr_in_ss_3', zone: 'nagreg', kind: 'warung', title: 'KIOS PADDOCK BARAT', subtitle: 'MIE & ES KOPI', x: -15, z: 111.5, width: 5, depth: 4.5, rotDeg: 0 },
  { id: 'ngr_in_ss_4', zone: 'nagreg', kind: 'ruko', title: 'GARASI SIRKUIT SELATAN', subtitle: 'BENGKEL BALAP', x: 0, z: 111.5, width: 7, depth: 4.5, rotDeg: 0, awningToken: 'tarp_red' },
  { id: 'ngr_in_ss_5', zone: 'nagreg', kind: 'warung', title: 'KIOS PADDOCK TIMUR', subtitle: 'TEH & CAMILAN', x: 15, z: 111.5, width: 5, depth: 4.5, rotDeg: 0 },
  { id: 'ngr_in_ss_6', zone: 'nagreg', kind: 'rumah_modern', title: 'VILLA PUNCAK SELATAN E', x: 77, z: 111.5, width: 6, depth: 4.5, rotDeg: 0, wallColor: '#F5EBD8' },
  { id: 'ngr_in_ss_7', zone: 'nagreg', kind: 'kos', title: 'PONDOK BUKIT UJUNG E', x: 89, z: 111.5, width: 5, depth: 4.5, rotDeg: 0, wallColor: '#7ECBA1' },
];

export const DESTINATION_INFILL_BUILDINGS: Record<DestinationZoneId, DestinationInfillBuilding[]> = {
  rancaekek: RANCAEKEK_INFILL,
  bandung: BANDUNG_INFILL,
  nagreg: NAGREG_INFILL,
};

function generatePeripheralTrees(
  extra: Array<{ x: number; z: number; scale?: number }>,
  step = 11
): DestinationPropPoint[] {
  const pts: DestinationPropPoint[] = [...extra];
  for (let x = -124; x <= 124; x += step) {
    if (Math.abs(x) > 15) {
      pts.push({ x, z: -112, scale: 1.0 + ((Math.abs(x) % 20) / 50) });
      pts.push({ x: x + 3, z: 118, scale: 1.0 + ((Math.abs(x + 4) % 20) / 50) });
    }
  }
  for (let z = -102; z <= 106; z += step) {
    if (Math.abs(z + 28) > 8 && Math.abs(z + 53) > 8) {
      pts.push({ x: -120, z, scale: 1.0 + ((Math.abs(z) % 20) / 50) });
      pts.push({ x: 120, z: z + 3, scale: 1.0 + ((Math.abs(z + 5) % 20) / 50) });
    }
  }
  return pts;
}

export const DESTINATION_TREES: Record<DestinationZoneId, DestinationPropPoint[]> = {
  rancaekek: generatePeripheralTrees([
    { x: -80, z: -14 }, { x: 80, z: -14 },
    { x: -104, z: -19 }, { x: 104, z: -19 },
    { x: -40, z: 24 }, { x: -40, z: 40 },
    { x: -6, z: 24 }, { x: -6, z: 40 },
    { x: -104, z: 113 }, { x: 104, z: 113 },
    { x: -64, z: -83 }, { x: 0, z: -83 }, { x: 64, z: -83 },
    { x: -64, z: -64 }, { x: -24, z: -64 }, { x: 24, z: -64 }, { x: 64, z: -64 },
  ]),
  bandung: generatePeripheralTrees([
    { x: -96, z: -14 }, { x: 80, z: -14 },
    { x: -104, z: -19 }, { x: 104, z: -19 },
    { x: -34, z: 24 }, { x: -34, z: 40 },
    { x: -12, z: 24 }, { x: -12, z: 40 },
    { x: 12, z: 24 }, { x: 12, z: 40 },
    { x: 34, z: 24 }, { x: 34, z: 40 },
    { x: -64, z: -83 }, { x: 0, z: -83 }, { x: 64, z: -83 },
    { x: -64, z: -64 }, { x: -24, z: -64 }, { x: 24, z: -64 }, { x: 64, z: -64 },
  ]),
  nagreg: generatePeripheralTrees([
    { x: -95, z: -14 }, { x: -95, z: 0 }, { x: -95, z: 25 }, { x: -95, z: 75 },
    { x: 95, z: 0 }, { x: 95, z: 25 }, { x: 95, z: 75 },
    { x: -104, z: -19 },
    // Teras pinus pegunungan di antara baris -106 dan -92 (z = -99)
    { x: -96, z: -99, scale: 1.15 }, { x: -81, z: -99, scale: 1.2 }, { x: -67, z: -99, scale: 1.1 },
    { x: -53, z: -99, scale: 1.25 }, { x: -39, z: -99, scale: 1.15 }, { x: -25, z: -99, scale: 1.2 },
    { x: -11, z: -99, scale: 1.1 }, { x: 11, z: -99, scale: 1.2 }, { x: 25, z: -99, scale: 1.15 },
    { x: 39, z: -99, scale: 1.25 }, { x: 53, z: -99, scale: 1.1 }, { x: 67, z: -99, scale: 1.2 },
    { x: 81, z: -99, scale: 1.15 }, { x: 96, z: -99, scale: 1.2 },
    // Kantong pinus di tepi jalan setapak utara rel & celah z = -65.5
    { x: -64, z: -65.5, scale: 1.1 }, { x: -26, z: -65.5, scale: 1.15 },
    { x: 26, z: -65.5, scale: 1.15 }, { x: 64, z: -65.5, scale: 1.1 },
    { x: -97, z: -60, scale: 1.05 }, { x: -64, z: -60, scale: 1.1 }, { x: -26, z: -60, scale: 1.1 },
    { x: 26, z: -60, scale: 1.1 }, { x: 64, z: -60, scale: 1.1 }, { x: 97, z: -60, scale: 1.05 },
    // Lereng hutan pinus lingkar luar 113m
    { x: -114, z: -98, scale: 1.3 }, { x: -114, z: -80, scale: 1.25 }, { x: -114, z: -66, scale: 1.2 },
    { x: 114, z: -98, scale: 1.3 }, { x: 114, z: -80, scale: 1.25 }, { x: 114, z: -66, scale: 1.2 },
    { x: -114, z: 18, scale: 1.2 }, { x: -114, z: 66, scale: 1.25 },
    { x: 114, z: 18, scale: 1.2 }, { x: 114, z: 66, scale: 1.25 },
  ], 9),
};

export const DESTINATION_PALMS: Record<DestinationZoneId, DestinationPropPoint[]> = {
  rancaekek: [
    { x: -35, z: 22 }, { x: -11, z: 22 }, { x: -35, z: 42 }, { x: -11, z: 42 },
    { x: -40, z: 59 }, { x: -6, z: 59 }, { x: 6, z: 59 }, { x: 40, z: 59 },
  ],
  bandung: [
    { x: -35, z: 21 }, { x: -11, z: 21 }, { x: -35, z: 43 }, { x: -11, z: 43 },
    { x: 11, z: 21 }, { x: 35, z: 21 }, { x: 11, z: 43 }, { x: 35, z: 43 },
    { x: -16, z: -43 }, { x: 16, z: -43 },
  ],
  nagreg: [
    { x: -10, z: -19 }, { x: 10, z: -19 }, { x: -10, z: -1 }, { x: 10, z: -1 },
    { x: -24, z: -43 }, { x: 24, z: -43 },
  ],
};

export const DESTINATION_LAMPS: DestinationPropPoint[] = [
  { x: -80, z: -21.5 }, { x: -56, z: -21.5 }, { x: -32, z: -21.5 }, { x: -8, z: -21.5 },
  { x: 8, z: -21.5 }, { x: 32, z: -21.5 }, { x: 56, z: -21.5 }, { x: 80, z: -21.5 },
  { x: -66, z: -34.5 }, { x: -24, z: -34.5 }, { x: 24, z: -34.5 }, { x: 66, z: -34.5 },
  { x: -94, z: 12 }, { x: -36, z: 6.5 }, { x: 36, z: 6.5 }, { x: 94, z: 12 },
  { x: -94, z: 52 }, { x: -36, z: 47 }, { x: 36, z: 47 }, { x: 94, z: 52 },
  { x: -58, z: 94.5 }, { x: -22, z: 94.5 }, { x: 22, z: 94.5 }, { x: 58, z: 94.5 },
];

export const DESTINATION_BENCHES: Record<DestinationZoneId, DestinationPropPoint[]> = {
  rancaekek: [
    { x: -28, z: 26, rotDeg: 0 }, { x: -18, z: 26, rotDeg: 0 },
    { x: -28, z: 38, rotDeg: 180 }, { x: -18, z: 38, rotDeg: 180 },
    { x: -5, z: -43, rotDeg: 0 }, { x: 5, z: -43, rotDeg: 0 },
  ],
  bandung: [
    { x: -29, z: 25, rotDeg: 0 }, { x: -17, z: 25, rotDeg: 0 },
    { x: -29, z: 39, rotDeg: 180 }, { x: -17, z: 39, rotDeg: 180 },
    { x: 17, z: 25, rotDeg: 0 }, { x: 29, z: 25, rotDeg: 0 },
    { x: 17, z: 39, rotDeg: 180 }, { x: 29, z: 39, rotDeg: 180 },
    { x: -5, z: -43, rotDeg: 0 }, { x: 5, z: -43, rotDeg: 0 },
  ],
  nagreg: [
    { x: -6, z: -15, rotDeg: 0 }, { x: 6, z: -15, rotDeg: 0 },
    { x: -6, z: -5, rotDeg: 180 }, { x: 6, z: -5, rotDeg: 180 },
    { x: -5, z: -43, rotDeg: 0 }, { x: 5, z: -43, rotDeg: 0 },
  ],
};
