# Desain Pekerjaan Nyata 3D: `buruh_pabrik`

## 1. Identitas & Konfigurasi (`jobs.json` & `interiors.json`)
- **Job ID**: `buruh_pabrik`
- **Pemberi Kerja / Gedung**: `PT Tekstil Rancaekek` — `buildingId: "factory_rancaekek"`, `templateId: "pabrik"` (15m × 11.5m, zona `rancaekek`)
- **Syarat Masuk**: `fisik >= 10`, `teknis >= 5`
- **Tarif Dasar Config**: `basePay: 37500`, `energyCost: 30`, `hygieneCost: 22`, `skillGain: { fisik: 2, teknis: 3 }`
- **Jam Kerja & Istirahat**: Shift Pagi (`07:00–15:00`), Shift Sore (`15:00–23:00`). Jatah istirahat 1× di area dekat pintu masuk.
- **Varian yang Memakai Runtime Sama**:
  - `operator_gudang_rancaekek` (`gudang_ekspedisi_rancaekek`): memindahkan peti dari zona bongkar ke ban berjalan & menyusun palet pengiriman.
  - `mekanik_nagreg` (`bengkel_nagreg`): mengambil oli/kampas rem di `rak_perkakas`, melakukan servis nyata di `area_servis`, lalu uji kualitas di `meja_montir`.

---

## 2. Stasiun Kerja, Prop 3D, & Sensor Multi-Aksi (`pabrik.json`)
Menghilangkan sepenuhnya jarum bergerak 2D (`PabrikInteractiveGame`) dan menggantinya dengan alur lini produksi 3D di lantai pabrik:

| Stasiun / Prop ID | Posisi Template | Visual 3D & Alat Menempel | Aksi Kontekstual |
|---|---|---|---|
| **Meja Mandor (`meja_mandor`)** | `(5.0, -3.2)` | Papan jadwal produksi, kartu absen, helm keselamatan | `Absen Masuk Pabrik`, `Lapor Masalah Mesin`, `Absen Pulang & Slip` |
| **Tumpukan Bahan Baku (`tumpukan_bahan`)** | `(5.5, 2.1)` | Rak gulungan benang/kapas mentah | `Angkat Rol Benang Mentah` *(Carry System — terlihat membawa gulungan benang)* |
| **Mesin Tenun (`mesin_press_1`, `mesin_press_2`)** | `(-4.6, -3.7)` & `(1.2, -3.7)` | Panel indikator suhu uap (hijau/kuning/merah), roda katup samping, hopper bahan baku, indikator macet | `Muat Bahan ke Mesin`, `Putar Katup Pendingin Uap`, `Urai Benang Macet`, `Ambil Kain Jadi` |
| **Ban Berjalan & Meja QC (`ban_berjalan_utama`)** | `(-1.2, -1.0)` | Gulungan kain bergerak di atas konveyor, lampu inspeksi di ujung konveyor, keranjang *Reject* & palet *Lolos QC* | `Periksa Gulungan Kain (Lolos / Tarik Cacat)`, `Taruh di Palet Ekspor` |

---

## 3. Alur Kerja Nyata di Dunia 3D (Core Loop)
1. **Absen & Safety Gear (`clockIn`)**: Pemain berjalan ke `meja_mandor`, melakukan absen masuk, dan otomatis mengenakan helm/rompi kerja pabrik.
2. **Siklus Produksi Tekstil Nyata**:
   - **Langkah 1 — Suplai Bahan**: Berjalan ke `tumpukan_bahan`, menekan `Angkat Rol Benang Mentah`, lalu membawanya ke hopper `mesin_press_1` atau `mesin_press_2` (`Muat Bahan ke Mesin`). Mesin mulai bergetar halus & menyala lampu kerjanya.
   - **Langkah 2 — Pengawasan Operasi**: Selama mesin menganyam (~6–8 detik), pemain bisa langsung menyiapkan bahan untuk mesin kedua atau mengecek pengukur suhu uap di sisi mesin. Jika uap naik ke kuning/merah (ada bunyi desis), pemain mendekat dan menahan/memutar katup (`Putar Katup Pendingin Uap` — tanpa refleks jarum cepat, cukup 1 ketukan per level tekanan).
   - **Langkah 3 — Pengambilan & Konveyor QC**: Saat gulungan kain selesai diproses di mesin, pemain mengambil gulungan kain 3D tersebut dan meletakkannya di ujung `ban_berjalan_utama` atau langsung memeriksanya di lampu inspeksi konveyor (`Periksa Gulungan Kain`): memeriksa secara visual apakah kain mulus (lulus -> masuk `Palet Ekspor`) atau sobek/luntur (tarik -> masuk `Keranjang Reject`).
3. **Selesai & Absen Pulang**: Menyetor laporan produksi di `meja_mandor` dan menerima slip gaji berdasarkan **unit kain lolos QC + perawatan mesin**.

---

## 4. NPC Terkait & Antrean Bersama Multipemain
- **Atasan / Rekan**: **Pak Hendra (Mandor Lantai Produksi)** di `meja_mandor` & **Mas Darto (Operator Mesin)** yang bekerja di salah satu stasiun agar pabrik terasa hidup.
- **Mesin Status Lini Produksi**: Setiap mesin (`mesin_press_1`, `mesin_press_2`) dan slot konveyor punya status nyata: `IDLE` -> `RUNNING` -> `OVERHEAT_WARNING` / `JAMMED` -> `OUTPUT_READY`.
- **Berbagi Lini Produksi Antarpemain**:
  - Kedua pemain di dalam `factory_rancaekek` melihat **status mesin & target batch bersama** yang sinkron di `workplaces/factory_rancaekek` (berdasarkan `seed = hash("factory_rancaekek:" + gameDate + ":" + timeSlot)`).
  - Pemain A dapat mengambil peran menyuplai & menjaga `mesin_press_1`, sementara Pemain B mengoperasikan `mesin_press_2` atau menangani meja QC di ujung konveyor — palet output dihitung per kontribusi event masing-masing pemain.

---

## 5. Progresi Jenjang
| Rank | Judul | Syarat | Tugas & Otoritas Baru |
|---|---|---|---|
| 0 | **Operator Junior** (`1.0x`) | 0 dtk | Mengoperasikan 1 mesin (`mesin_press_1`), muat bahan baku, sortir kain cacat sobek yang jelas. |
| 1 | **Operator Mesin** (`1.25x`) | 360 dtk | Mengoperasikan **2 mesin sekaligus** dengan koordinasi katup uap + menangani perbaikan **benang macet (jammed)** di dalam kotak mesin. |
| 2 | **Mandor Produksi** (`1.5x`) | 1000 dtk | Terbuka **inspeksi mutu tingkat tinggi (kain luntur/noda halus)**, kalibrasi ulang kecepatan konveyor, dan bonus kuota tim +8% ketika lini pabrik mencapai target shift bersama. |

---

## 6. Kejadian Tak Terduga & Kegagalan Wajar
- **Kejadian Tak Terduga**:
  1. *Boiler Overheat*: Tekanan uap mesin naik mendadak; harus segera diputar katupnya sebelum katup pengaman otomatis menghentikan mesin 10 detik.
  2. *Benang Tersangkut (Macet)*: Mesin berhenti dengan lampu oranye; pemain membuka penutup & menekan `Urai Benang Macet`.
  3. *Inspeksi Bahan Baku Rusak*: Salah satu rol di `tumpukan_bahan` lembab/berjamur; harus dibuang, bukan dimasukkan ke mesin.
- **Kegagalan Wajar**:
  - Membiarkan mesin kepanasan terlalu lama -> mesin *auto-cooldown* (buang waktu 8–10 detik dan kurangi skor perawatan mesin, bukan langsung meledak/memecat).
  - Meloloskan kain cacat ke Palet Ekspor -> potongan bonus QC saat laporan akhir mandor.

---

## 7. Event Server, Anti-Cheat/AFK, & Formula Upah
- **Batch Event**: `produce_textile_unit` (`{ machineId, rawMaterialType, cooledOverheat, clearedJam, qcDecision, expectedDefect, unitQuality, durationMs }`), `resolve_factory_incident`.
- **Validasi Server**:
  - Cek posisi pemain di `factory_rancaekek`, durasi siklus bahan -> mesin -> QC realistis (`>= 6000ms` per unit kain).
  - Cek kondisi kerja berat (`heavyWorkMinHealth = 35` dari `balance.json`).
- **Formula Upah Config**:
  - `activeMinutePay`: **Rp 2.600 / menit aktif**
  - `unitPay.textileUnit`: **Rp 6.200 / gulungan kain lolos QC** (target 4–6 unit per shift)
  - `unitPay.maintenanceFix`: **Rp 1.800 / perbaikan macet atau pendinginan tepat waktu**
  - `qualityBonusMax`: **+Rp 4.500** (akurasi QC >= 90%)
  - `errorPenalty`: **-Rp 1.800 / kain cacat lolos ke ekspor**
  - Estimasi rata-rata shift: ~Rp 34.000 – Rp 42.000 (sejajar `basePay: 37.500`, sesuai `energyCost: 30` tertinggi di kelompok manufaktur).

---

## 8. Kenyamanan Mobile
- Tidak ada jarum berosilasi berkecepatan tinggi! Pengawasan mesin memakai zona warna jelas & tombol aksi kontekstual berukuran besar yang muncul tepat ketika pemain menghadap mesin/katup/konveyor.
