# Desain Pekerjaan Nyata 3D: `kasir_minimarket` (Pilot)

## 1. Identitas & Konfigurasi (`jobs.json` & `interiors.json`)
- **Job ID**: `kasir_minimarket` (Pilot `workMode: "embodied"` pada Langkah 5)
- **Pemberi Kerja / Gedung**: `Cicalengka Mart` — `buildingId: "minimarket"`, `templateId: "minimarket"` (11m × 9m, zona `cicalengka`)
- **Syarat Masuk**: Skill 0 (pekerjaan pemula paling aksesibel)
- **Tarif Dasar Config**: `basePay: 20000`, `energyCost: 18`, `hygieneCost: 8`, `skillGain: { hitung: 2, komunikasi: 1 }`
- **Jam Kerja & Istirahat**:
  - Shift Pagi (`07:00–14:00 WIB`), Shift Siang (`14:00–21:00 WIB`), Shift Malam (`21:00–04:00 WIB` — trafik pelanggan lebih sepi, bonus +10% insentif malam).
  - Boleh masuk fleksibel selama kuota `maxShiftsPerGameDay` (4) masih tersedia, durasi kerja efektif 1 shift penuh target 2–4 menit nyata (bisa `clockOut` lebih cepat setelah minimal 1 pelanggan selesai & durasi minimum `minDurationSec`).
  - Jatah istirahat 1× per shift (maks. 30 detik nyata) di area belakang konter atau kursi luar tanpa memutus sesi kerja.
- **Varian yang Memakai Runtime Sama**: `kasir_dangdeur` (`ruko_dangdeur`), `barista_braga` (`koridor_braga` — ganti rak barang menjadi etalase kopi/mesin espresso), dan karyawan `biz_*` ritel/warung.

---

## 2. Stasiun Kerja, Prop 3D, & Sensor Multi-Aksi (`minimarket.json`)
Seluruh interaksi ditempel pada prop nyata di dalam template `minimarket`:

| Stasiun / Prop ID | Posisi Template | Visual 3D & Alat Menempel | Aksi Kontekstual (Tombol Sensor) |
|---|---|---|---|
| **Papan Absen & Ruang Staf** *(baru, dinding belakang kasir)* | `(-4.8, z: 2.8)` | Panel jam dinding + mesin kartu absen hijau/merah | `Absen Masuk Shift`, `Istirahat Sebentar`, `Absen Pulang & Ambil Slip` |
| **Meja Kasir (`kasir_minimarket`)** | `(-2.6, z: 2.1)` | Scanner barcode laser merah di atas meja, layar monitor POS mini, laci kas yang bisa terbuka, keranjang retur di samping | `Buka Mesin Kasir (Layani Antrean)`, `Setor/Cek Laci Kas`, `Ambil Barang Retur` |
| **Rak Pajang (`lorong_rak_1`, `lorong_rak_2`)** | `(-1.8, -0.6)` & `(2.0, -0.6)` | Slot stok barang warna-warni yang terlihat berkurang saat dibeli NPC | `Isi Ulang Stok Rak` *(saat membawa kardus stok)*, `Rapikan Barang Jatuh` |
| **Kulkas Minuman (`kulkas_barisan_1..3`)** | `(x: -3.3 / 0 / 3.3, z: -3.85)` | Pintu kaca bening, stok botol minuman di dalam | `Isi Ulang Minuman Dingin` *(saat membawa krat minuman)*, `Cek Suhu Kulkas` |
| **Gudang Kardus Stok** *(baru, pojok barat laut)* | `(-4.6, z: -2.0)` | Tumpukan kardus stok bertanda kategori (`Sembako` / `Minuman`) + tempat sampah retur | `Angkat Kardus Stok` *(mengaktifkan Carry System di tangan pemain)*, `Buang Barang Rusak` |

---

## 3. Alur Kerja Nyata di Dunia 3D (Core Loop)
1. **Datang & Absen Masuk**: Pemain berjalan masuk ke interior `minimarket`, menuju panel absen di belakang konter (`Absen Masuk Shift`). Karakter berganti aksesori apron/rompi kasir.
2. **Alur Pelayanan Pelanggan (Loop Utama)**:
   - NPC pelanggan masuk dari pintu (`z: 4.5`), berjalan menyusuri `lorong_rak_1`, `lorong_rak_2`, atau `kulkas_barisan_*` sesuai daftar belanjanya, mengambil barang (mengurangi stok visual rak), lalu membawa keranjang ke antrean depan `kasir_minimarket`.
   - Pemain berdiri di belakang meja kasir (`z ≈ 2.9`) lalu menekan aksi `Buka Mesin Kasir`.
   - Panel POS ringkas muncul **menempel di sisi meja kasir** (dunia 3D & NPC tetap terlihat langsung di depan pemain):
     1. Pelanggan meletakkan 2–5 barang di atas meja kasir.
     2. Pemain memindai satu per satu dengan menekan barang ke sinar scanner (atau tap tombol `Scan`), namun **harus menyingkirkan barang penyok/kedaluwarsa** ke `Keranjang Retur` jika terlihat label cacat/tanggal lewat.
     3. Layar POS menghitung subtotal; jika pelanggan membayar tunai (Rp 10.000 / 20.000 / 50.000 / 100.000), pemain memilih pecahan uang kembalian yang pas dari laci kas atau memverifikasi QRIS (cek nominal di layar HP pelanggan vs tagihan POS).
     4. Setelah selesai, NPC mengucap terima kasih, membawa kantong belanjaan keluar pintu, dan event `serve_customer` dibatch ke server.
3. **Alur Restok & Kerapian Rak (Tugas Tambahan / Saat Antrean Sepi)**:
   - Saat indikator stok rak/kulkas menipis atau ada pelanggan melapor barang habis: pemain berjalan ke **Gudang Kardus Stok**, menekan `Angkat Kardus Stok` (karakter membawa kardus 3D di kedua tangan, kecepatan jalan turun sedikit sesuai beban), berjalan ke rak/kulkas yang kosong, dan menekan `Isi Ulang Stok Rak` / `Isi Ulang Minuman`.
   - Mengosongkan barang rusak dari keranjang retur ke tempat sampah di gudang.
4. **Selesai & Absen Pulang**:
   - Pemain menuju panel absen (`Absen Pulang & Ambil Slip`), mengakhiri sesi, melihat rincian slip gaji (jumlah pelanggan, restok selesai, bonus ketepatan kembalian, komplain, pajak).

---

## 4. NPC Terkait & Antrean Bersama Multipemain
- **Atasan / Rekan**: **Bu Sari (Kepala Toko)** berada di pojok dekat gudang saat pergantian shift; memberi briefing awal dan teguran jika pemain AFK atau salah kembalian >2 kali.
- **Mesin Status NPC Pelanggan**:
  - `ENTERING` -> `BROWSING_RACK` (mengambil 1–4 item; jika rak kosong -> `WAITING_RESTOCK` atau `COMPLAINING`) -> `QUEUEING` (antre rapi di slot antrean depan kasir, maksimal 4 NPC sekaligus) -> `AT_COUNTER` -> `LEAVING`.
- **Sinkronisasi Antarpemain**:
  - Antrean pelanggan dibentuk deterministik dari `seed = hash("minimarket:" + gameDate + ":" + timeSlot)`.
  - Jika ada 2 pemain sama-sama `clockIn` di `minimarket`: `workplaces/minimarket` menyimpan daftar slot `claimedCustomerIds` + `rackStocks`. Saat Pemain A mulai melayani Pelanggan #3, slot #3 terkunci ke Pemain A sehingga Pemain B melayani Pelanggan #4 atau mengurus restok rak. Tidak ada NPC ganda.

---

## 5. Progresi Jenjang (Membuka Tugas Baru, Bukan Sekadar Pengali Gaji)
| Rank | Judul | Syarat (`totalWorkSec`) | Tugas & Otoritas Baru yang Terbuka |
|---|---|---|---|
| 0 | **Kasir Magang** (`1.0x`) | 0 dtk | Scan 2–3 barang tunai, terima retur barang penyok dasar, isi ulang rak lorong. |
| 1 | **Kasir Senior** (`1.2x`) | 300 dtk | Terbuka **pembayaran QRIS & kartu debit** (verifikasi nominal penipuan bukti transfer palsu!), isi ulang kulkas dingin, dan wewenang **pembatalan (void) salah scan** tanpa penalti mandor. |
| 2 | **Kepala Toko** (`1.45x`) | 900 dtk | Terbuka tugas **audit brankas kas & cek stok gudang**, menangani pelanggan komplain harga selisih label rak, serta bonus supervisi +5% jika membantu/bekerja bersama rekan di toko yang sama. |

---

## 6. Kejadian Tak Terduga & Kegagalan Wajar
- **Kejadian Tak Terduga (Deterministik dari Seed)**:
  1. *Stok Rak Kosong*: Pelanggan mencari item yang raknya habis; jika pemain mengambil kardus di gudang dan mengisi rak dalam <25 detik, dapat bonus *Sigap Pelayanan*.
  2. *Bukti QRIS Palsu / Uang Sobek*: Muncul pada pelanggan tertentu; pemain harus menolak dan meminta bayar tunai valid.
  3. *Barang Tumpah di Lorong*: Botol jatuh di dekat `lorong_rak_2`; perlu dibereskan sebelum pelanggan berikutnya terpeleset/komplain kebersihan.
- **Kegagalan Wajar (Bukan Pemecatan Langsung)**:
  - Kembalian kurang/berlebih: selisih kas dipotong kecil dari bonus akurasi + reputasi layanan turun (-1 poin kualitas shift), pelanggan menggerutu lalu pergi.
  - Salah loloskan barang kedaluwarsa atau membiarkan pelanggan antre >40 detik tanpa dilayani: mencatat `complaintCount`, mengurangi skor kualitas shift (baru memicu SP1–SP3 jika skor total shift di bawah ambang buruk berturut-turut).

---

## 7. Event Server, Anti-Cheat/AFK, & Formula Upah
- **Event Dikirim (Batch per 1 Pelanggan / 1 Restok Selesai)**:
  - `serve_customer`: `{ customerSeq, scannedItemIds, rejectedDefectIds, changeGiven, paymentMethod, paymentVerifiedOk, durationMs }`
  - `restock_shelf`: `{ shelfId, stockBatchId, carryDurationMs }`
  - `handle_incident`: `{ incidentId, resolutionType }`
- **Validasi Server (`submitWorkEvents`)**:
  - Verifikasi `workSessions/{uid}.jobId === 'kasir_minimarket'`, mode `'active'`.
  - Cek posisi pemain berada dalam interior `minimarket` (`serverDistanceToleranceMeters`).
  - Cek durasi antar-pelanggan tidak kurang dari batas manusiawi (mis. min `3500ms` per pelanggan, anti-bot) dan `customerSeq` belum pernah diklaim pemain lain di `workplaces/minimarket`.
  - Anti-AFK: jika `now - lastMeaningfulEventAt > idleTimeoutSec (45s)` saat antrean ada, timer *active work* dijeda dan tidak dihitung dalam gaji waktu.
- **Formula Upah Config**:
  - `activeMinutePay`: **Rp 2.200 / menit aktif** (hanya dihitung selama ada event kerja sah, maks. 3 menit efektif)
  - `unitPay.serveCustomer`: **Rp 2.600 / pelanggan** (rata-rata 4–6 pelanggan/shift)
  - `unitPay.restockShelf`: **Rp 1.800 / rak diisi ulang**
  - `qualityBonusMax`: **+Rp 3.500** (akurasi kembalian & 0 komplain)
  - `errorPenalty`: **-Rp 1.200 / kesalahan kembalian atau barang cacat lolos**
  - Estimasi rata-rata shift 2,5–3 menit yang fokus bekerja: ~Rp 18.000 – Rp 24.500 (sejajar `basePay: 20.000` untuk `economy:check`).

---

## 8. Kenyamanan Mobile
- Kontrol sentuh tetap memakai joystick kiri + maksimal 3 tombol aksi kontekstual di kanan (`Scan / Layani`, `Angkat Kardus`, `Isi Rak`).
- Panel POS meja kasir memakai tombol pecahan uang besar (minimal 44×44px) agar mudah diketuk di layar ponsel tanpa menyeret ikon kecil.
