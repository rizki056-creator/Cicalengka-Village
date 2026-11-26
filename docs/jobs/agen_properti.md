# Desain Pekerjaan Nyata 3D: `agen_properti`

## 1. Identitas & Konfigurasi (`jobs.json` & `interiors.json`)
- **Job ID**: `agen_properti`
- **Pemberi Kerja / Kantor**: `Kantor Agen Properti Priangan` — `buildingId: "kantor_agen"`, `templateId: "kantor_pemerintah"` (11m × 9m, zona `cicalengka`) + unit properti nyata pada peta (`initialProperties.json` & `land.json`).
- **Syarat Masuk**: `komunikasi >= 8`, `hitung >= 6`, `minReputation: 50`
- **Tarif Dasar Config**: `basePay: 22500`, `energyCost: 16`, `hygieneCost: 6`, `skillGain: { komunikasi: 3, hitung: 2 }`
- **Jam Kerja & Istirahat**: Jam Kantor (`08:00–17:00 WIB`), survei lapangan tetap bisa dilakukan hingga petang (`19:00`).
- **Varian yang Memakai Runtime Sama**: `staf_gedung_sate` (`gedung_sate` Bandung — menggunakan pola verifikasi arsip + layanan berkas di kantor tanpa perlu mengantar klien ke unit rumah).

---

## 2. Stasiun Kerja, Prop 3D, & Sensor Multi-Aksi (`kantor_pemerintah.json` & Unit Properti Kota)
Mengganti `AgenPropertiInteractiveGame` 2D menjadi survei fisik rumah & pendampingan klien nyata:

| Stasiun / Lokasi | Posisi / Zona | Visual 3D & Alat Menempel | Aksi Kontekstual |
|---|---|---|---|
| **Meja Pelayanan (`meja_pelayanan`)** | `(-2.0, -2.4)` di `kantor_agen` | Papan listing properti Cicalengka, kartu absen, brosur hunian | `Absen Masuk Agen`, `Sambut Klien & Dengar Kriteria`, `Tutup Shift & Slip` |
| **Rak Arsip (`rak_arsip_1`, `rak_arsip_2`)** | `(-4.6, -3.5)` & `(4.6, -3.5)` | Map sertifikat SHM/AJB & kunci unit rumah | `Ambil Berkas Kunci & SHM Unit` *(Carry System — membawa map properti)* |
| **Meja KPR & Notaris (`meja_samsat_kpr`)** | `(3.1, -1.8)` | Mesin hitung KPR & stempel AJB | `Hitung Taksiran & Simulasi KPR`, `Tanda Tangan AJB Closing` |
| **Unit Properti Nyata di Kota** | Mis. `prop_kos_kampung_*`, `prop_kontrakan_*`, `prop_ruko_*` (`initialProperties.json`) | Pintu properti + titik inspeksi fisik nyata di area rumah (dinding/atap, saluran air, panel listrik) | `Ajak Klien Masuk/Cek Titik Kondisi`, `Catat Kerusakan Fisik`, `Tawarkan Harga Wajar` |

---

## 3. Alur Kerja Nyata di Dunia 3D (Core Loop)
1. **Sambut Klien & Ambil Kunci di Kantor (`clockIn`)**:
   - Pemain absen di `meja_pelayanan` pada `kantor_agen`.
   - NPC calon pembeli/penyewa duduk atau menunggu di `bangku_warga`. Pemain menyapanya untuk mengetahui kriteria & anggaran (mis. *"Cari kontrakan dekat stasiun, budget maks. Rp 850rb/bulan, butuh 2 kamar"*).
   - Pemain berjalan ke `rak_arsip_1` mengambil map sertifikat & kunci unit yang paling cocok, lalu kembali ke klien (`Ajak Survei Lokasi`).
2. **Mengantar Klien Survei Fisik ke Lokasi Nyata (Outdoor / Hunian)**:
   - NPC klien berjalan mengikuti pemain (atau muncul menunggu di depan pintu unit target jika pemain berkendara ke lokasi).
   - Di unit properti nyata, pemain berjalan ke **3 titik inspeksi fisik** (atap/dinding, keran air/kamar mandi, meteran listrik): menemukan apakah kondisi prima atau ada cacat nyata (mis. atap bocor atau kran macet).
3. **Taksiran Harga & Negosiasi di Tempat / Kembali ke Kantor**:
   - Pemain mengajukan harga sewa/jual yang telah dikoreksi sesuai kondisi nyata (mengurangi taksiran bila ada kerusakan) lalu meyakinkan klien sesuai kebutuhan utamanya.
4. **Closing di Meja KPR (`meja_samsat_kpr`)**:
   - Jika klien sepakat, kembali ke `kantor_agen`, mengecek validitas berkas SHM di `meja_samsat_kpr` dan menutup transaksi (`Closing AJB/Sewa`) -> komisi & upah unit dicatat server.

---

## 4. NPC Terkait & Antrean Bersama Multipemain
- **Atasan / Rekan**: **Pak Darmawan (Principal Broker)** di `meja_samsat_kpr` memvalidasi AJB dan menyuplai daftar unit properti kosong.
- **Mesin Status NPC Klien**: `WAITING_AT_BENCH` -> `BRIEFING_CRITERIA` -> `FOLLOWING_AGENT_ON_TOUR` -> `INSPECTING_PROPERTY` -> `DECIDING_DEAL` -> `CLOSING_OR_DECLINED`.
- **Koordinasi Antarpemain**:
  - Daftar klien calon penyewa/pembeli harian dibentuk dari `seed = hash("kantor_agen:" + gameDate + ":" + timeSlot)`.
  - `workplaces/kantor_agen` mencatat `claimedClientIds` sehingga dua agen di kantor yang sama tidak berebut melayani klien yang sama; masing-masing mengantar kliennya ke unit berbeda di kota.

---

## 5. Progresi Jenjang
| Rank | Judul | Syarat | Tugas & Otoritas Baru |
|---|---|---|---|
| 0 | **Agen Muda** (`1.0x`) | 0 dtk | Menangani sewa kamar **kos & kontrakan sederhana**, survei 2 titik kondisi, komisi tetap. |
| 1 | **Konsultan Properti** (`1.25x`) | 360 dtk | Terbuka penjualan **rumah tinggal & ruko niaga**, simulasi cicilan KPR untuk klien, dan inspeksi mendalam 3–4 titik. |
| 2 | **Principal Broker** (`1.5x`) | 1000 dtk | Terbuka klien **investor tanah / ruko premium** dengan negosiasi komisi berjenjang (+persentase nilai transaksi wajar sesuai batas `economy.json`) dan audit dokumen sengketa. |

---

## 6. Kejadian Tak Terduga & Kegagalan Wajar
- **Kejadian Tak Terduga**:
  1. *Kerusakan Tersembunyi Saat Survei*: Saat melihat unit langsung, ditemukan pipa bocor yang tak tercatat di brosur -> agen yang jujur melaporkan dan menurunkan taksiran justru mendapat kepercayaan tinggi & deal pasti.
  2. *Kunci Salah Ambil*: Mengambil berkas unit yang berbeda dari lokasi tujuan -> harus balik/cek kode unit sebelum masuk.
  3. *Klien Mendadak Ubah Syarat*: Di tengah tur, klien menanyakan jarak ke pasar/stasiun; agen perlu menyesuaikan rekomendasi.
- **Kegagalan Wajar**:
  - Menyembunyikan kerusakan nyata atau memaksa harga di atas anggaran klien -> klien membatalkan penawaran setelah survei (`dealCancelled`, tidak dapat komisi closing, hanya upah survei kecil).
  - Salah membawa klien ke properti yang sama sekali tidak sesuai kriteria (mis. butuh ruko tapi diajak ke kos) -> penalti kepuasan klien.

---

## 7. Event Server, Anti-Cheat/AFK, & Formula Upah
- **Batch Event**: `brief_client_and_pick_file`, `inspect_property_point` (`{ propertyId, checkpointId, defectFound }`), `propose_valuation_and_close` (`{ clientId, propertyId, listedValue, proposedValue, matchedCriteria, accepted, durationMs }`).
- **Validasi Server**:
  - Cek urutan: ambil berkas di `kantor_agen` -> kunjungan koordinat nyata `propertyId` -> inspeksi titik selesai -> closing.
  - Cek batas rasio penilaian harga wajar (`±15%` dari valuasi server berdasarkan cacat aktual properti) agar tidak bisa memanipulasi komisi.
- **Formula Upah Config**:
  - `activeMinutePay`: **Rp 1.900 / menit aktif**
  - `unitPay.propertyTour`: **Rp 4.500 / survei properti lengkap bersama klien**
  - `unitPay.closingCommission`: **Rp 8.000 / transaksi sewa/beli deal** (target 1–2 closing atau 2–3 tur cepat per shift)
  - `qualityBonusMax`: **+Rp 3.500** (jujur deteksi cacat + 100% sesuai budget klien)
  - `errorPenalty`: **-Rp 1.500 / klien kabur karena salah unit/mark-up berlebihan**
  - Estimasi rata-rata shift (~3 menit): ~Rp 20.500 – Rp 26.500 (sejajar `basePay: 22.500`, seimbang dengan `energyCost: 16` yang paling ringan).

---

## 8. Kenyamanan Mobile
- Saat mengantar klien ke unit di kota, jika pemain naik kendaraan, klien otomatis duduk di kendaraan atau tiba di depan titik unit setelah pemain memarkir kendaraan (bebas kendala pathfinding NPC tertinggal di jalan raya).
- Kartu spesifikasi unit & angka taksiran memakai stepper besar (`-50rb / +50rb` untuk sewa, `-5jt / +5jt` untuk beli).
