# Sistem Pekerjaan Nyata 3D & Event Interaktif (Bagian B) — Cicalengka Life 3D

Dokumen ini merangkum arsitektur **server-authoritative** dan mekanik interaktif untuk seluruh **16 pekerjaan resmi + pekerjaan bisnis warga** yang berjalan penuh di dunia 3D (*Embodied Work*), **event harian & pemulihan**, serta **integrasi ekonomi, kebersihan, dan konsekuensi karier** pada game **Cicalengka Life 3D**.

---

## 1. Pola Server-Authoritative Pekerjaan Nyata 3D (`workSystem`)

Seluruh pekerjaan resmi di `functions/src/config/jobs.json` dan karyawan usaha warga (`biz_*`) berjalan dengan mode `workMode: "embodied"` melalui `functions/src/handlers/workSystem.ts` dan `functions/src/helpers/workRuntime.ts`:

1. **Absen Masuk (`clockIn`)**:
   - Pemain menuju bangunan/area kerja di dunia 3D, lalu berinteraksi dengan papan absen atau tombol aksi stasiun untuk memulai sesi (`workSessions/{uid}`).
   - Sesi hari pertama dapat dijalankan sebagai mode latihan (`isTraining: true`) dengan penuntun per langkah, tanpa memotong energi maupun kuota shift dan berupah `Rp 0`.
2. **Aksi Fisik di Stasiun & Benda Bawaan (`submitWorkEvents`)**:
   - Pemain mengambil barang/alat nyata (`workCarrySystem`), membawanya ke stasiun tujuan (`WorkstationSensors3D` & `ActionButton`), lalu memproses layanan melalui alat kerja yang menempel pada objeknya (`client/src/ui/work/*`).
   - Server memverifikasi jarak fisik pemain terhadap stasiun kerja, urutan aksi yang sah, batas anti-bot antar-aksi, dan klaim antrean bersama pada `workplaces/{workplaceId}` agar dua pekerja tidak melayani unit yang sama secara ganda.
3. **Absen Pulang & Klaim Slip Gaji (`clockOut` & `claimWage` → `WorkPayslipModal`)**:
   - Upah dihitung murni dari waktu aktif bekerja + upah satuan hasil + bonus kualitas − penalti kesalahan, dikalikan pengali rank, kendaraan, dan vitals.
   - Pekerja yang diam tanpa menghasilkan satuan selesai (`unitsDone === 0`) memperoleh **Rp 0** (*Anti-AFK*) dan tercatat sebagai kinerja buruk.

---

## 2. Daftar 7 Rumpun Pekerjaan Nyata 3D

| Rumpun (`runtimeFamily`) | Pekerjaan Cakupan | Lokasi / Interior | Mekanik Lapangan & Stasiun Nyata |
|---|---|---|---|
| `kasir_toko` | `kasir_minimarket`, `kasir_dangdeur`, `barista_braga`, & `biz_*` ritel | `minimarket`, `ruko_dangdeur`, `koridor_braga`, interior toko warga | Ambil stok/siapkan racikan di rak atau mesin kafe, bawa barang/pesanan, pindai item layak vs cacat di kasir, dan hitung kembalian akurat. |
| `lapak_niaga` | `pedagang_pasar`, `pemandu_wisata_nagreg`, & `biz_*` jasa/bengkel | `pasar`, `kios_oleh_oleh_nagreg`, interior usaha warga | Ambil peti dari gudang, sortir bahan/produk segar vs busuk, timbang akurat pada timbangan lapak, dan lakukan tawar-menawar harga pembeli. |
| `rute_armada` | `kurir`, `ojek_online`, `sopir_angkot`, `sopir_logistik` | `pos_kurir`, `pangkalan_ojek`, `terminal_angkot`, `pasar_grosir` + Peta Kota | Muat paket/kargo atau jemput penumpang langsung dengan penanda 3D di dunia, verifikasi PIN COD/ongkos/manifest di tiap titik tujuan, dan setor hasil di pangkalan. |
| `produksi_teknis` | `buruh_pabrik`, `operator_gudang_rancaekek`, `mekanik_nagreg` | `factory_rancaekek`, `gudang_ekspedisi_rancaekek`, `bengkel_nagreg` | Ambil bahan/peti/perkakas, muat ke mesin/area servis, pantau kondisi macet/inspeksi QC atau uji rem, lalu serahkan unit jadi ke konveyor/konter akhir. |
| `guru_kelas` | `guru_honorer` | `school_bandung`, `sekolah` | Persiapan materi di meja guru, mengajar materi di papan tulis, membantu meja murid secara fisik di kelas, dan mengoreksi buku tugas sebelum bel selesai. |
| `polisi_patroli` | `polisi` | `polsek` + Ruas Jalan Kota | Ambil perlengkapan piket di lemari berkas, tangani laporan SPKT warga di meja penyidik, patroli kecepatan & STNK kendaraan di jalan, periksa area sel, dan tangani TKP tanpa menerima suap. |
| `administrasi_properti` | `agen_properti`, `staf_gedung_sate` | `kantor_agen`, `gedung_sate` + Lot Properti Kota | Terima brief klien di meja konsultasi, verifikasi arsip dokumen di rak berkas, lakukan tur inspeksi fisik properti di dunia 3D (untuk agen) atau validasi perizinan (untuk Gedung Sate), lalu tutup valuasi/closing. |

---

## 3. Event Harian & Aktivitas Interaktif

- **Klinik & Puskesmas (`ClinicTherapyGame`)**:
  - Pemeriksaan zona keluhan pasien, pemilihan paket penanganan medis, dan kalibrasi langkah perawatan/tetes cairan sebelum klaim pemulihan kesehatan (`visitClinic` → `claimClinic`).
- **Sekolah & Balai Kursus (`CourseDrillGame`)**:
  - 4 latihan praktik sesuai cabang skill (`komunikasi`, `hitung`, `teknis`, `fisik`) sebelum klaim sertifikat (`enrollCourse` → `claimCourse`).
- **MCK Umum, Istirahat & Masjid (`WellnessRecoveryGame`)**:
  - Mini-game ritme aktif dengan umpan balik audio WebAudio (`soundFx.ts`, dilengkapi tombol mute) untuk mandi (`bath`), peregangan (`rest`), dan ibadah tenang (`masjid`).
- **Tidur & Perjalanan Kereta (`SleepOverlayModal`, `HomelessSleepModal`, `TrainModal`)**:
  - Progresi tidur terukur dengan transisi jam lokal `+8 jam` dan gradasi langit malam → subuh → fajar.
  - Jadwal kereta KRD deterministik antar zona (`cicalengka`, `rancaekek`, `bandung`, `nagreg`) beserta overlay perjalanan aktif.

---

## 4. Integrasi Ekonomi, Kebersihan & Konsekuensi Karier

Seluruh parameter keseimbangan disimpan terpusat di `functions/src/config/economy.json`, `functions/src/config/balance.json`, dan `functions/src/config/workSystem.json`:

- **Kebersihan & Kesehatan (`calculateUnifiedVitals`)**:
  - Penurunan kebersihan dasar per jam game dengan pengali tunawisma (`homelessHygieneDecayMultiplier`).
  - Kebersihan kritis memicu penurunan kesehatan (`dirtyHealthDecayPerGameHour`) serta mood, hingga risiko pingsan yang mengirim karakter ke penanganan medis.
- **Kinerja Shift & Pemecatan Otomatis (`clockOut` & `evaluateJobNonVehicleEligibility`)**:
  - Skor tinggi (`>= 85`) memberi bonus poin skill (`+1`) dan reputasi (`+1`).
  - Skor buruk (`< 50`, termasuk shift AFK `0` unit selesai) menurunkan reputasi dan menambah `consecutivePoorShifts`; mencapai **3 shift buruk berturut-turut** otomatis memicu **SP3 (diberhentikan)**.
  - Absen melewati batas `maxMissedShiftsBeforeFiring` (`3` periode `expectedShiftIntervalMs`) juga memicu pemecatan otomatis secara lazy pada transaksi berikutnya.
- **Biaya Armada & Pajak**:
  - Shift rute kendaraan memotong bensin (`vehicleShiftFuelCost`) dan keausan kondisi (`vehicleShiftConditionWear`) pada kendaraan yang digunakan.
  - Pendapatan kerja, PPh 3%, sewa, dan transaksi masuk ke pelaporan ekonomi kota dan kas/pajak (`state/treasury`, `taxConfig`).
