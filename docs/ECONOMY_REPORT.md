# LAPORAN SIMULASI & AUDIT EKONOMI — CICALENGKA LIFE 3D

Laporan ini dihasilkan otomatis oleh `tools/economy-sim.ts` dengan membaca langsung seluruh file konfigurasi di `functions/src/config/*.json` dan kode server aktual terhadap aturan di `docs/ECONOMY_RULES.md`.

Ringkasan Kepatuhan: **0 ERROR**, **1 WARN** (Total 1 temuan).

---

## 1. Perbandingan Skala Waktu & Biaya Hidup Dasar Harian (BHD)

| Komponen per 1 Hari Game (16j Bangun + 8j Tidur) | Runtime Aktual (`vitals.ts` / jam game) | Basis Nominal per Jam Game (24j game/hari) |
|---|---|---|
| Penurunan Lapar Harian | 90 poin (72 jaga + 18 tidur) | 90 poin (72 jaga + 18 tidur) |
| Penurunan Haus Harian | 128.96 poin (99.2 jaga + 29.76 tidur) | 128.96 poin (99.2 jaga + 29.76 tidur) |
| Penurunan Energi (16j Bangun) | 38.4 poin | 38.4 poin |
| Pemulihan Energi Tidur di Kos Starter | +123 poin | +123 poin |
| **Anggaran Energi Harian (Tidur - Bangun)** | **+84.6** | **+84.6** |
| Biaya Makan Minimum ($C_{\text{makan}}$) | Rp 19.000 (2x Nasi + Telur (Rp 9.500)) | Rp 19.000 (2x Nasi + Telur (Rp 9.500)) |
| Biaya Minum Minimum ($C_{\text{minum}}$) | Rp 9.000 (3x Air Mineral (Rp 3.000)) | Rp 9.000 (3x Air Mineral (Rp 3.000)) |
| Sewa Kos Murah (`prop_kos_kampung_5`, /7 hari) | Rp 3.571 | Rp 3.571 |
| Utilitas Listrik+Air (`housing.json`, /7 hari) | Rp 3.000 | Rp 3.000 |
| Biaya Kebersihan / MCK Umum | Rp 1.500 | Rp 1.500 |
| **TOTAL BHD / HARI GAME** | **Rp 36.071** | **Rp 36.071** |

---

## 2. Evaluasi Seluruh Profesi Reguler (`jobs.json`)

Rasio Gaji/Energi Tertinggi vs Terendah: **1.46x** (Batas `ECONOMY_RULES.md`: maks **1.6x**).

| Profesi | Gaji Pokok | PPh 3% | Biaya Kendaraan/Shift | Gaji Efektif | Energi | Rp/Energi | Kapasitas Shift/Hari | Pendapatan Harian | Rasio vs BHD Nominal |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Kasir Minimarket (`kasir_minimarket`) | Rp 20.000 | Rp 600 | Rp 0 | Rp 19.400 | 18 | **1.077,78** | 3x | Rp 58.200 | 1.61x |
| Pedagang Pasar (`pedagang_pasar`) | Rp 24.500 | Rp 735 | Rp 0 | Rp 23.765 | 22 | **1.080,23** | 3x | Rp 71.295 | 1.98x |
| Kurir Paket (`kurir`) | Rp 30.000 | Rp 900 | Rp 0 | Rp 29.100 | 26 | **1.119,23** | 3x | Rp 87.300 | 2.42x |
| Pengemudi Ojek Online (`ojek_online`) | Rp 32.500 | Rp 975 | Rp 6.500 | Rp 25.025 | 18 | **1.390,28** | 3x | Rp 75.075 | 2.08x |
| Sopir Angkot Trayek Tetap (`sopir_angkot`) | Rp 35.500 | Rp 1.065 | Rp 6.500 | Rp 27.935 | 18 | **1.551,94** | 3x | Rp 83.805 | 2.32x |
| Sopir Logistik Niaga (`sopir_logistik`) | Rp 42.500 | Rp 1.275 | Rp 6.500 | Rp 34.725 | 22 | **1.578,41** | 3x | Rp 104.175 | 2.89x |
| Buruh Pabrik Tekstil (`buruh_pabrik`) | Rp 37.500 | Rp 1.125 | Rp 0 | Rp 36.375 | 30 | **1.212,5** | 2x | Rp 72.750 | 2.02x |
| Guru Honorer (`guru_honorer`) | Rp 29.000 | Rp 870 | Rp 0 | Rp 28.130 | 20 | **1.406,5** | 3x | Rp 84.390 | 2.34x |
| Polisi Patroli Polsek (`polisi`) | Rp 31.500 | Rp 945 | Rp 0 | Rp 30.555 | 22 | **1.388,86** | 3x | Rp 91.665 | 2.54x |
| Agen Properti Priangan (`agen_properti`) | Rp 22.500 | Rp 675 | Rp 0 | Rp 21.825 | 16 | **1.364,06** | 3x | Rp 65.475 | 1.82x |
| Staf Administrasi Gedung Sate (`staf_gedung_sate`) | Rp 28.000 | Rp 840 | Rp 0 | Rp 27.160 | 18 | **1.508,89** | 3x | Rp 81.480 | 2.26x |
| Barista & Kasir Koridor Braga (`barista_braga`) | Rp 25.000 | Rp 750 | Rp 0 | Rp 24.250 | 16 | **1.515,63** | 3x | Rp 72.750 | 2.02x |
| Operator Gudang Ekspedisi (`operator_gudang_rancaekek`) | Rp 33.000 | Rp 990 | Rp 0 | Rp 32.010 | 25 | **1.280,4** | 3x | Rp 96.030 | 2.66x |
| Kasir Ruko Dangdeur (`kasir_dangdeur`) | Rp 22.500 | Rp 675 | Rp 0 | Rp 21.825 | 16 | **1.364,06** | 3x | Rp 65.475 | 1.82x |
| Mekanik Touring Nagreg (`mekanik_nagreg`) | Rp 34.500 | Rp 1.035 | Rp 0 | Rp 33.465 | 24 | **1.394,38** | 3x | Rp 100.395 | 2.78x |
| Pramuniaga Oleh-Oleh & Wisata Nagreg (`pemandu_wisata_nagreg`) | Rp 24.000 | Rp 720 | Rp 0 | Rp 23.280 | 18 | **1.293,33** | 3x | Rp 69.840 | 1.94x |

### 2B. Kalibrasi Upah Pekerjaan Nyata 3D (`workSystem.json`)

Spread Rp/Energi Embodied: **1.47x** (Batas maks **1.6x**).

| Profesi | Rumpun | Ekspektasi Kotor Shift | Target `basePay` | Deviasi | Net Efektif (-PPh & Kendaraan) | Energi | Embodied Rp/Energi |
|---|---|---:|---:|---:|---:|---:|---:|
| Kasir Minimarket (`kasir_minimarket`) | `kasir_toko` | Rp 19.810 | Rp 20.000 | -0.9% | Rp 19.216 | 18 | **1.067,56** |
| Pedagang Pasar (`pedagang_pasar`) | `lapak_niaga` | Rp 24.680 | Rp 24.500 | +0.7% | Rp 23.940 | 22 | **1.088,18** |
| Kurir Paket (`kurir`) | `rute_armada` | Rp 29.975 | Rp 30.000 | -0.1% | Rp 29.076 | 26 | **1.118,31** |
| Pengemudi Ojek Online (`ojek_online`) | `rute_armada` | Rp 32.500 | Rp 32.500 | 0% | Rp 25.025 | 18 | **1.390,28** |
| Sopir Angkot Trayek Tetap (`sopir_angkot`) | `rute_armada` | Rp 35.460 | Rp 35.500 | -0.1% | Rp 27.896 | 18 | **1.549,78** |
| Sopir Logistik Niaga (`sopir_logistik`) | `rute_armada` | Rp 42.180 | Rp 42.500 | -0.8% | Rp 34.415 | 22 | **1.564,32** |
| Buruh Pabrik Tekstil (`buruh_pabrik`) | `produksi_teknis` | Rp 37.725 | Rp 37.500 | +0.6% | Rp 36.593 | 30 | **1.219,77** |
| Guru Honorer (`guru_honorer`) | `guru_kelas` | Rp 28.820 | Rp 29.000 | -0.6% | Rp 27.955 | 20 | **1.397,75** |
| Polisi Patroli Polsek (`polisi`) | `polisi_patroli` | Rp 30.275 | Rp 31.500 | -3.9% | Rp 29.367 | 22 | **1.334,86** |
| Agen Properti Priangan (`agen_properti`) | `administrasi_properti` | Rp 23.055 | Rp 22.500 | +2.5% | Rp 22.363 | 16 | **1.397,69** |
| Staf Administrasi Gedung Sate (`staf_gedung_sate`) | `administrasi_properti` | Rp 28.050 | Rp 28.000 | +0.2% | Rp 27.208 | 18 | **1.511,56** |
| Barista & Kasir Koridor Braga (`barista_braga`) | `kasir_toko` | Rp 24.920 | Rp 25.000 | -0.3% | Rp 24.172 | 16 | **1.510,75** |
| Operator Gudang Ekspedisi (`operator_gudang_rancaekek`) | `produksi_teknis` | Rp 33.570 | Rp 33.000 | +1.7% | Rp 32.563 | 25 | **1.302,52** |
| Kasir Ruko Dangdeur (`kasir_dangdeur`) | `kasir_toko` | Rp 22.535 | Rp 22.500 | +0.2% | Rp 21.859 | 16 | **1.366,19** |
| Mekanik Touring Nagreg (`mekanik_nagreg`) | `produksi_teknis` | Rp 34.490 | Rp 34.500 | 0% | Rp 33.455 | 24 | **1.393,96** |
| Pramuniaga Oleh-Oleh & Wisata Nagreg (`pemandu_wisata_nagreg`) | `lapak_niaga` | Rp 24.020 | Rp 24.000 | +0.1% | Rp 23.299 | 18 | **1.294,39** |

---

## 3. Hasil Simulasi 14 Hari Game (4 Arketipe Pemain)

| Arketipe | Modal Awal | Saldo Akhir (Hari 14) | Saldo Min | Total Pemasukan | Total Pengeluaran | Shift | Pingsan | Hari Bangkrut | Rata-rata Status Akhir (H/T/E/HP/Hy/M) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| Pekerja Rajin (2 shift/hari, kos starter) | Rp 100.000 | **Rp 210.124** | Rp 100.000 | Rp 581.624 | Rp 471.500 | 28 | 0 | - | 55/68.6/100/100/100/100 |
| Pemain Pemalas (0 shift, penampungan/emperan) | Rp 100.000 | **Rp 0** | Rp 0 | Rp 0 | Rp 100.000 | 0 | 14 | 6 | 13.4/15.3/61.8/43.6/12.3/10 |
| Pemain Baru (modal 100rb, klaim kos hari 1, kerja hari 2) | Rp 100.000 | **Rp 155.779** | Rp 69.500 | Rp 542.279 | Rp 486.500 | 26 | 0 | - | 55/68.6/100/100/72.5/99.4 |
| Farmer / Eksploitasi (spam shift + rest gratis) | Rp 100.000 | **Rp 536.648** | Rp 100.000 | Rp 985.648 | Rp 549.000 | 56 | 3 | - | 55.3/59.3/57.1/44.8/16.1/31.6 |

---

## 4. Estimasi Waktu Balik Modal (*Payback Period*) Saat Ini

- **Sewa Kos Starter (`prop_kos_kampung_5`, Rp 25.000/siklus)**: **2.01 hari game** (Target: 0,5–2 hari).
- **Motor Tua + SIM C (Rp 93.000)**: **7.48 hari game**.
- **Motor Bebek + SIM C (Rp 138.000)**: **11.1 hari game** (Target: 7–10 hari).
- **Usaha Lapak Pasar (izin + modal = Rp 65.000)**: **5.23 hari game**.
- **Usaha Warung di Ruko (izin + modal + sewa = Rp 255.000)**: **20.52 hari game** (Target: 14–28 hari).

---

## 5. Daftar Pelanggaran Aturan (`ECONOMY_RULES.md`)

### [WARN] RULE-08 — Waktu Balik Modal Motor Pemula + SIM C di Luar Target Ideal
- **Terukur:** Motor Bebek + SIM C = 11.1 hari game (Motor Tua + SIM C = 7.48 hari) dengan tabungan Rp 12.429/hari.
- **Target Aturan:** 7–10 hari game kerja rajin.
- **Catatan:** Motor Tua + SIM C berada tepat di rentang target 7–10 hari; Motor Bebek membutuhkan sedikit lembur atau naik pangkat.

