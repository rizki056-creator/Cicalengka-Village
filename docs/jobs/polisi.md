# Desain Pekerjaan Nyata 3D: `polisi`

## 1. Identitas & Konfigurasi (`jobs.json` & `interiors.json`)
- **Job ID**: `polisi`
- **Pemberi Kerja / Markas**: `Polsek Cicalengka` — `buildingId: "polsek"`, `templateId: "kantor_polisi_dengan_sel"` (12m × 9.5m) + area patroli jalan kota Cicalengka.
- **Syarat Masuk**: `komunikasi >= 8`, `fisik >= 10`, `requiresCleanRecord: true`, `minReputation: 55`
- **Tarif Dasar Config**: `basePay: 31500`, `energyCost: 22`, `hygieneCost: 10`, `skillGain: { fisik: 2, komunikasi: 2, teknis: 1 }`
- **Jam Kerja & Istirahat**: Shift Pagi (`06:30–14:00`), Shift Siang (`14:00–21:00`), Shift Malam (`21:00–04:00` — patroli keamanan malam). Istirahat di ruang piket Polsek.

---

## 2. Stasiun Kerja, Prop 3D, & Sensor Multi-Aksi (`kantor_polisi_dengan_sel.json` & Kota)
Mengubah `PolisiInteractiveGame` 2D menjadi tugas nyata campuran **dalam Polsek** dan **patroli di jalan kota 3D**:

| Stasiun / Lokasi | Posisi / Zona | Visual 3D & Alat Menempel | Aksi Kontekstual |
|---|---|---|---|
| **Meja Piket (`meja_piket`)** | `(-2.4, -2.3)` di `polsek` | Buku piket, radio HT, perangkat cetak SKCK & tilang | `Absen Masuk Piket`, `Terima Pengaduan Warga`, `Cetak Laporan Shift & Pulang` |
| **Meja Penyidik (`meja_penyidik`) & Lemari Berkas** | `(-3.2, 0.6)` & `(-5.1, -3.7)` | Berkas perkara & arsip warga | `Ambil Berkas Kasus / Peralatan Patroli (Radar & HT)` *(Carry/Equip Tool)* |
| **Sel Tahanan (`cellZone`)** | `(3.8, -2.6)` | Jeruji besi & bangku sel | `Periksa Kondisi Tahanan`, `Masukkan Berkas Pelanggar Berat` |
| **Pos Patroli & Ruas Jalan Kota** | Sekitar Alun-Alun, Stasiun, Pasar, Jalan Raya (`cicalengka`) | Alat **Radar Kecepatan Genggam** di tangan + ikon kasus radio HT + kendaraan NPC melintas | `Tembak Radar Kecepatan`, `Hentikan & Cek STNK/SIM`, `Amankan TKP Keributan/Parkir Liar` |

---

## 3. Alur Kerja Nyata di Dunia 3D (Core Loop)
1. **Apel & Ambil Perlengkapan di Polsek (`clockIn`)**:
   - Pemain masuk `polsek`, absen masuk di `meja_piket`, lalu mengambil peralatan tugas (HT + Radar Kecepatan + Buku Tilang) di `meja_penyidik`.
2. **Dua Jenis Penugasan Nyata (Bisa Dikerjakan Berurutan)**:
   - **A. Tugas Dalam Polsek (Piket Layanan & Berkas)**:
     - Warga NPC masuk ke `polsek` membawa laporan (kehilangan barang, urus SKCK, atau lapor pencurian).
     - Pemain menemui pelapor di `meja_piket` -> berjalan ke `lemari_berkas` mengambil map catatan -> memeriksa kelengkapan syarat di `meja_penyidik` -> menyerahkan surat laporan / memproses ke pelapor.
   - **B. Tugas Patroli Kota 3D (Outdoor — Paling Utama)**:
     - Pemain keluar ke jalan Cicalengka (jalan kaki atau memakai kendaraan dinas/pribadi).
     - **Razia & Radar Kecepatan**: Berdiri di pinggir jalan zona titik patroli, mengarahkan alat radar genggam ke kendaraan NPC yang melintas. Jika kecepatan kendaraan melewati batas ruas jalan tersebut (terlihat jelas di indikator radar) atau pelat mati/parkir liar: pemain menghentikan kendaraan, berjalan ke sisi pengemudi, memeriksa keabsahan STNK/SIM, lalu mengeluarkan **Tilang Resmi** atau **Teguran Simpatik** sesuai aturan.
     - **Penanganan TKP Radio HT**: Muncul panggilan TKP nyata di satu lokasi peta (mis. kemacetan pasar, perselisihan lapak, motor parkir menghalangi pintu stasiun). Pemain datang langsung ke lokasi TKP, berdialog dengan NPC yang terlibat untuk melerai/menertibkan, lalu melaporkan penyelesaian lewat radio di lokasi.
3. **Kembali ke Polsek & Laporan Akhir**: Menyerahkan buku tilang & laporan kasus di `meja_piket` lalu absen pulang.

---

## 4. NPC Terkait & Antrean Bersama Multipemain
- **Atasan / Rekan**: **Aiptu Bambang (Kanit Piket Polsek)** di `meja_piket` memberikan pengarahan & daftar prioritas patroli harian.
- **Mesin Status NPC**:
  - Warga Pelapor di Polsek: `ENTERING_POLSEK` -> `WAITING_PIKET` -> `GIVING_REPORT` -> `RECEIVING_DOC` -> `LEAVING`.
  - Pelanggar / Pihak TKP di Kota: `PATROL_TARGET_ACTIVE` -> `PULLED_OVER / MEDIATING` -> `RESOLVED`.
- **Koordinasi Antarpemain**:
  - Daftar laporan warga & titik TKP harian di-generate dari `seed = hash("polsek:" + gameDate + ":" + timeSlot)`.
  - `workplaces/polsek` menyimpan klaim kasus/TKP aktif (`claimedIncidentIds`) agar dua polisi tidak menangani TKP yang persis sama secara bersamaan, atau justru berpasangan (satu di piket Polsek, satu patroli jalan).

---

## 5. Progresi Jenjang
| Rank | Judul | Syarat | Tugas & Otoritas Baru |
|---|---|---|---|
| 0 | **Bripda Patroli** (`1.0x`) | 0 dtk | Layanan laporan warga ringan di Polsek, penertiban parkir liar, dan teguran lalu lintas. |
| 1 | **Bripka Reskrim** (`1.25x`) | 360 dtk | Terbuka **Operasi Radar Kecepatan & Cek STNK/Samsat** penuh + penanganan kasus TKP keributan/sengketa di Pasar & Stasiun. |
| 2 | **Kanit Polsek** (`1.5x`) | 1000 dtk | Terbuka kasus **penangkapan pelanggar berat/pencurian** (mengawal tersangka ke `polsek` / sel tahanan), audit kasus harian, dan otoritas memberi kompensasi mediasi damai. |

---

## 6. Kejadian Tak Terduga & Kegagalan Wajar
- **Kejadian Tak Terduga**:
  1. *Pengendara Mencoba Kabur / Menyuap*: Menolak suap dan menindak sesuai pasal memberi bonus integritas + reputasi tinggi; menerima suap melanggar aturan hukum (`law.json`) dan memicu risiko pemecatan.
  2. *Sinyal Darurat TKP Ganda*: Dua insiden muncul berdekatan waktunya -> harus memprioritaskan kasus yang membahayakan warga lebih dulu.
  3. *Tahanan Rewel di Sel*: Harus mengecek sel dan memastikan ketertiban saat berada di dalam Polsek.
- **Kegagalan Wajar**:
  - Salah menilang pengendara yang taat aturan (kecepatan di bawah batas & STNK hidup) -> penalti integritas/kualitas shift & komplain warga.
  - Terlambat tiba di TKP melewati batas waktu -> insiden selesai sendiri dengan penurunan ketertiban lingkungan, mengurangi bonus ketepatan.

---

## 7. Event Server, Anti-Cheat/AFK, & Formula Upah
- **Batch Event**: `process_polsek_service` (layanan berkas di Polsek), `resolve_traffic_stop` (`{ vehicleTargetId, measuredSpeed, speedLimit, stnkValid, decision, coords }`), `resolve_field_incident` (`{ incidentId, resolutionChoice, coords, durationMs }`).
- **Validasi Server**:
  - Cek syarat catatan bersih & reputasi masih terpenuhi.
  - Cek koordinat TKP/penertiban di server cocok dengan lokasi kasus dari seed.
  - Cek durasi antar penindakan agar tidak mungkin menilang 10 kendaraan dalam 3 detik.
- **Formula Upah Config**:
  - `activeMinutePay`: **Rp 2.300 / menit aktif**
  - `unitPay.polsekService`: **Rp 3.500 / warga terlayani di meja piket**
  - `unitPay.trafficStop`: **Rp 4.200 / penertiban akurat**
  - `unitPay.fieldIncident`: **Rp 6.500 / TKP diselesaikan**
  - `qualityBonusMax`: **+Rp 4.500** (0 salah tilang + integritas penuh)
  - `errorPenalty`: **-Rp 2.000 / salah tilang atau keluhan prosedur**
  - Estimasi rata-rata shift: ~Rp 29.000 – Rp 36.000 (sejajar `basePay: 31.500`).

---

## 8. Kenyamanan Mobile
- Alat radar genggam mengunci kendaraan terdekat di depan arah pandang avatar secara otomatis (tidak perlu *manual pixel aiming*), cukup tekan tombol `Ukur Radar` lalu `Hentikan / Cek`.
- Penunjuk arah kasus TKP tampil ringkas sebagai penanda jalan 3D + jarak meter.
