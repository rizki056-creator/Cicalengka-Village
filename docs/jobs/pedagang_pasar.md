# Desain Pekerjaan Nyata 3D: `pedagang_pasar`

## 1. Identitas & Konfigurasi (`jobs.json` & `interiors.json`)
- **Job ID**: `pedagang_pasar`
- **Pemberi Kerja / Gedung**: `Pasar Sehat Cicalengka` — `buildingId: "pasar"`, `templateId: "pasar_lorong"` (14m × 10.5m, zona `cicalengka`)
- **Syarat Masuk**: `komunikasi >= 4`, `hitung >= 4`
- **Tarif Dasar Config**: `basePay: 24500`, `energyCost: 22`, `hygieneCost: 12`, `skillGain: { komunikasi: 2, hitung: 2 }`
- **Jam Kerja & Istirahat**: Paling ramai pada **Subuh–Pagi (`04:30–11:00 WIB`)** dengan bonus trafik pagi; tetap buka hingga sore (`17:00 WIB`). Jatah istirahat 1× di bangku/lapak.
- **Varian yang Memakai Runtime Sama**: `pemandu_wisata_nagreg` (`kios_oleh_oleh_nagreg` — menjual paket kopi & oleh-oleh Sunda dengan timbang kemasan + penjelasan harga wisata).

---

## 2. Stasiun Kerja, Prop 3D, & Sensor Multi-Aksi (`pasar_lorong.json`)
| Stasiun / Prop ID | Posisi Template | Visual 3D & Alat Menempel | Aksi Kontekstual |
|---|---|---|---|
| **Papan Absen Lapak & Retribusi** | `(-5.8, z: -3.2)` | Papan kapur daftar harga pasar & kartu lapak | `Buka Lapak & Absen Masuk`, `Istirahat`, `Tutup Lapak & Slip` |
| **Lapak Sayur / Sembako (`lapak_sayur` / `lapak_sembako`)** | `(-3.8, -1.8)` & `(3.8, -1.8)` | Timbangan dacin/kodok kuningan di atas meja, keranjang sayur segar vs keranjang sortir busuk di bawah meja | `Sortir Bahan Segar/Busuk`, `Timbang Pesanan`, `Layani Tawar-Menawar Pembeli` |
| **Tumpukan Peti Grosir (`tumpukan_peti_1`, `tumpukan_peti_2`)** | `(-5.6, 2.2)` & `(5.6, 2.2)` | Karung beras, keranjang tomat/cabai/ikan segar | `Angkat Keranjang Stok Segar` *(Carry System)*, `Buang Sayur Busuk` |
| **Meja Pusat Pasar (`meja_pusat_pasar`)** | `(0, -3.4)` | Meja kas & buku catatan grosir | `Beli Tambahan Stok Darurat dari Bandar` *(jika lapak kehabisan komoditas)* |

---

## 3. Alur Kerja Nyata di Dunia 3D (Core Loop)
1. **Buka Lapak (`clockIn`)**: Pemain masuk ke `pasar`, berjalan ke lapaknya (`lapak_sayur` atau `lapak_sembako` tergantung slot yang diklaim), absen buka lapak.
2. **Persiapan & Sortir Awal**: Mengangkat 1 keranjang stok dari `tumpukan_peti_1` ke meja lapak, membuang bahan yang layu/busuk ke keranjang limbah sebelum pembeli memilih-milih.
3. **Alur Layani Pembeli (Loop Utama)**:
   - NPC ibu-ibu/pedagang warung datang ke depan `lapak_sayur`, menyebutkan permintaan (mis. *"Beli cabai merah 500 gram + telur 1 kg"*).
   - **Langkah Sortir & Timbang (Menempel di Objek Lapak)**:
     - Pemain mengambil bahan segar (melewati yang busuk) dan menaruhnya ke piringan timbangan 3D hingga jarum/keseimbangan timbangan berada dalam toleransi target gram (mis. `500g ± 35g`) tanpa klik cepat berulang (cukup tap `+1 ikat / +1 genggam / kurangi`).
   - **Langkah Tawar-Menawar Nyata**:
     - Pembeli melihat kesabaran (indikator bar kecil di atas kepala NPC) dan mengajukan penawaran (mis. minta turun Rp 2.000).
     - Pemain memilih tawaran balik wajar (`Terima Harga`, `Tawar Tengah`, `Pertahankan Harga + Tambah Bonus Ikat Seledri`) memakai dialog skrip berdasarkan kesegaran barang & skill `komunikasi`.
   - Deal terjadi -> pembeli membayar tunai -> pindah ke pelanggan berikutnya.
4. **Restok Lapak**: Ketika stok salah satu komoditas habis, pemain berjalan ke `tumpukan_peti_*` membawa keranjang baru ke lapak.

---

## 4. NPC Terkait & Antrean Bersama Multipemain
- **Atasan / Rekan**: **Mang Oding (Bandar Grosir Pasar)** di `meja_pusat_pasar`; memperbarui daftar harga komoditas harian dan membeli kembali sisa stok bagus di akhir shift.
- **Mesin Status NPC Pembeli**: `APPROACHING_MARKET` -> `INSPECTING_STALL` -> `BARGAINING` -> `WAITING_WEIGHING` -> `LEAVING_HAPPY` atau `WALKING_AWAY_UPSET`.
- **Antrean Bersama**: `pasar_lorong` punya 2 lapak utama (`lapak_sayur` dan `lapak_sembako`). Pemain ke-1 dan ke-2 bisa memegang lapak berbeda atau membagi antrean pelanggan dari `seed = hash("pasar:" + gameDate + ":" + timeSlot)` lewat pointer di `workplaces/pasar`.

---

## 5. Progresi Jenjang
| Rank | Judul | Syarat | Tugas & Otoritas Baru |
|---|---|---|---|
| 0 | **Pedagang Pemula** (`1.0x`) | 0 dtk | Jual 2 jenis sayuran segar, timbang 1 item per pembeli, negosiasi sederhana. |
| 1 | **Juragan Kios** (`1.25x`) | 360 dtk | Pesanan **multi-komoditas (2–3 barang sekaligus)**, akses stok sembako/minyak goreng margin lebih tinggi, serta opsi bonus *ikat gratis* saat negosiasi alot. |
| 2 | **Bandar Pasar** (`1.5x`) | 1000 dtk | Terbuka pesanan **borongan pemilik warung (partai besar 5–10 kg)** dengan margin tinggi dan hak menentukan diskon borongan untuk mempertahankan langganan tetap. |

---

## 6. Kejadian Tak Terduga & Kegagalan Wajar
- **Kejadian Tak Terduga**:
  1. *Kiriman Peti Agak Rusak*: 40% isi keranjang baru memar/busuk — butuh sortir ekstra sebelum ditaruh di etalase depan.
  2. *Pembeli Cerewet / Minta Tambah Timbangan*: Menuntut timbangan pas + tambahan kecil; menaikkan kepuasan jika dipenuhi.
  3. *Harga Cabai Naik Mendadak*: Papan kapur pasar berubah di tengah shift -> pemain harus menyesuaikan harga jual agar tidak rugi.
- **Kegagalan Wajar**:
  - Menjual sayur busuk ke pembeli: pembeli langsung komplain dan batal beli (penalti reputasi lapak, bukan langsung dipecat).
  - Menawar terlalu mahal melewati batas kesabaran pembeli: pembeli pergi ke lapak sebelah tanpa transaksi (`walkAway`).
  - Timbangan jauh di bawah target (`< -15%`): dianggap curang, penalti kualitas.

---

## 7. Event Server, Anti-Cheat/AFK, & Formula Upah
- **Batch Event**: `restock_stall`, `serve_buyer` (`{ buyerSeq, itemsWeighed, rottenRemoved, targetGrams, actualGrams, listPrice, agreedPrice, satisfaction, durationMs }`), `resolve_incident`.
- **Validasi Server**: Cek lokasi dekat lapak (`pasar`), toleransi berat, batas margin tawar-menawar sesuai config `products.json`, durasi wajar per pembeli (`>= 4500ms`), anti-duplikat `buyerSeq`.
- **Formula Upah Config**:
  - `activeMinutePay`: **Rp 2.400 / menit aktif**
  - `unitPay.serveBuyer`: **Rp 3.400 / pembeli deal** (termasuk margin dagang wajar)
  - `unitPay.restockStall`: **Rp 1.500 / keranjang disortir & ditata**
  - `qualityBonusMax`: **+Rp 4.000** (timbangan presisi + 0 barang busuk lolos)
  - `errorPenalty`: **-Rp 1.500 / pembeli kabur karena harga/busuk**
  - Target rata-rata shift: ~Rp 22.000 – Rp 28.000 (sejajar `basePay: 24.500`).

---

## 8. Kenyamanan Mobile
- Kontrol timbangan memakai tombol takaran (`+50g`, `+250g`, `-50g`) — bukan *tap spam* atau tahan jarum cepat.
- Dialog tawar-menawar maksimal 3 tombol pilihan jelas + indikator mood pembeli.
