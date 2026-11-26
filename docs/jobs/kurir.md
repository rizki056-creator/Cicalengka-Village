# Desain Pekerjaan Nyata 3D: `kurir` (dan Fondasi Pekerjaan Rute Armada)

## 1. Identitas & Konfigurasi (`jobs.json` & `interiors.json`)
- **Job ID**: `kurir`
- **Pemberi Kerja / Pos**: `Kilat Priangan Ekspres` — `pos_kurir` (`exteriorOnlyObjects`, koordinat `(0, -30)` zona `cicalengka`) + seluruh ruas jalan & bangunan tujuan di kota.
- **Syarat Masuk**: `fisik >= 6` (berjalan kaki diperbolehkan; pakai motor pribadi +15%, pakai `motor_ojek` / aksesori `box_kurir` +30%).
- **Tarif Dasar Config**: `basePay: 30000`, `energyCost: 26`, `hygieneCost: 15`, `skillGain: { fisik: 3, komunikasi: 1 }`
- **Jam Kerja & Istirahat**: Shift Pagi (`08:00–13:00`), Shift Sore (`13:00–18:00`), Shift Malam (`18:00–22:00`). Istirahat singkat diperbolehkan saat kembali di Pos Kurir sebelum mengambil kloter baru.
- **Keterkaitan Armada Lain**: Pola *ambil muatan fisik -> taruh di kendaraan -> antar ke NPC/toko tujuan* juga menjadi fondasi peningkatan nyata bagi `ojek_online`, `sopir_angkot`, dan `sopir_logistik`.

---

## 2. Stasiun Kerja, Prop 3D, & Sensor Multi-Aksi (`pos_kurir` & Titik Antar)
Karena `pos_kurir` berupa bangunan eksterior (`exteriorOnlyObjects`), ditambahkan prop sortir luar ruangan menempel di kanopi Pos Kurir:

| Stasiun / Prop | Lokasi | Visual 3D | Aksi Kontekstual |
|---|---|---|---|
| **Meja Absen & Manifest Pos Kurir** | Depan pintu `pos_kurir` `(0, -28.5)` | Papan klip manifest & terminal barcode kurir | `Absen Masuk Kurir`, `Cek Rute Kloter`, `Absen Pulang & Setor COD` |
| **Rak Sortir Paket (3 Zona)** | Samping kanan kanopi `pos_kurir` | Tumpukan kardus kecil, sedang, dan paket *fragile* bertanda kode zona (`Alun-Alun`, `Pasar`, `Stasiun`, `Permukiman`) | `Ambil Paket dari Rak` *(karakter mengangkat kardus fisik)*, `Pindai Resi Muat` |
| **Bagasi / Box Motor Kurir** | Menempel pada kendaraan pemain yang diparkir dekat pos | Box kargo belakang motor / keranjang depan terbuka saat dimuati | `Muat Paket ke Bagasi Motor` *(maks. 3–5 paket tergantung motor/box)*, `Ambil Paket dari Bagasi` |
| **Titik Antar (Rumah/Toko Tujuan)** | Koordinat asli di peta (`interactionLocations.json` & `KURIR_TARGETS`) | NPC penerima berdiri menunggu di teras/pintu tujuan + beacon lembut non-menghalangi | `Serahkan Paket ke Penerima`, `Foto/Verifikasi Kode Resi & Terima COD` |

---

## 3. Alur Kerja Nyata di Dunia 3D (Core Loop)
1. **Absen & Sortir Muatan di Pos Kurir**:
   - Pemain menuju `pos_kurir`, menekan `Absen Masuk Kurir`.
   - 1 kloter terdiri dari **3–5 paket nyata** di rak sortir. Pemain memilih paket yang rutenya searah, mengangkatnya secara fisik (animasi membawa kardus di tangan), dan berjalan 2–3 meter untuk memuatkannya ke bagasi motor (atau langsung membawa 1 paket di tangan jika berjalan kaki).
2. **Perjalanan Nyata di Jalan 3D**:
   - Pemain mengendarai motor/berjalan menyusuri jalan Cicalengka yang sesungguhnya (mematuhi lampu lalu lintas / batas kecepatan — aman dari tabrakan agar paket tidak rusak).
3. **Serah Terima di Alamat Tujuan (Bukan Popup Pilihan Ganda)**:
   - Setibanya di lokasi tujuan, pemain turun dari motor, membuka bagasi (`Ambil Paket dari Bagasi`), berjalan membawa kardus ke **NPC penerima nyata** di depan bangunan tujuan, lalu menekan `Serahkan Paket`.
   - Penerima mengucap dialog singkat (*"Ini pesanan atas nama Ibu Rina ya?"*). Pemain mencocokkan **nama/resi di paket dengan penerima**; jika paket bertipe **COD (Bayar di Tempat)**, pemain menerima uang tunai ke **dompet kas COD sesi** (harus disetor kembali ke Pos Kurir!).
   - Jika rumah kosong (kejadian tak terduga), pemain menaruh paket di kotak aman teras atau menitipkannya ke tetangga sesuai instruksi resi.
4. **Kembali ke Pos & Setor COD / Pulang**:
   - Setelah kloter selesai, pemain kembali ke `pos_kurir` untuk mengambil kloter berikutnya atau melakukan `Setor COD & Absen Pulang`.

---

## 4. NPC Terkait & Antrean Bersama Multipemain
- **Atasan / Rekan**: **Kang Dedi (Koordinator Pos Kurir)** berjaga di meja manifest `pos_kurir`.
- **Mesin Status NPC Penerima**: `WAITING_AT_PORCH` -> `CHECKING_PARCEL` -> `PAYING_COD` (jika COD) -> `RETURNING_INSIDE`.
- **Berbagi Kloter Antarpemain**:
  - Pool paket harian pos dibentuk deterministik dari `seed = hash("pos_kurir:" + gameDate + ":" + timeSlot)`.
  - Saat Pemain A memindai dan memuat Paket `#04, #07, #09` ke motornya, `workplaces/pos_kurir` menandai paket-paket tersebut sebagai `claimed`, sehingga Pemain B yang sama-sama absen di pos melihat dan mengambil paket lain yang masih tersisa di rak (`#05, #08, #10`).

---

## 5. Progresi Jenjang
| Rank | Judul | Syarat | Tugas & Otoritas Baru |
|---|---|---|---|
| 0 | **Kurir Baru** (`1.0x`) | 0 dtk | Maks. bawa **2–3 paket reguler** per kloter di area inti Cicalengka. |
| 1 | **Kurir Kilat** (`1.25x`) | 300 dtk | Terbuka paket **Express (batas waktu kirim bonus)**, paket **COD (kelola uang tagihan)**, dan **Paket Fragile** (rusak jika menabrak objek/berkendara ugal-ugalan). |
| 2 | **Koordinator Rute** (`1.5x`) | 900 dtk | Terbuka pengiriman **lintas zona / kargo berat** (hingga 5 paket jika pakai `box_kurir` / pickup) serta klaim kloter prioritas bernilai tinggi. |

---

## 6. Kejadian Tak Terduga & Kegagalan Wajar
- **Kejadian Tak Terduga**:
  1. *Alamat Rumah Kosong*: Pemilik sedang ke pasar; instruksi tertulis meminta titip di pos satpam / warung sebelah dalam radius 12m.
  2. *Hujan / Jalan Padat*: Risiko paket basah jika dibawa jalan kaki terbuka (motor ber-`box_kurir` melindungi paket 100%).
  3. *Paket Salah Label / Penerima Pindah*: Harus dibawa kembali sebagai `Retur Pos` saat pulang ke Pos Kurir (tetap dibayar biaya retur, bukan gagal total).
- **Kegagalan Wajar**:
  - Menyerahkan paket yang salah ke penerima -> penerima menolak dengan dialog koreksi, pemain mengambil paket yang benar dari bagasi.
  - Menabrak keras saat membawa paket `Fragile` -> integritas paket turun (-20% kualitas paket itu, bukan langsung gagal shift).
  - Menggelapkan uang COD (tidak setor saat pulang) -> dipotong otomatis dari gaji + penalti reputasi & status hukum bila berulang.

---

## 7. Event Server, Anti-Cheat/AFK, & Formula Upah
- **Batch Event**: `pickup_parcel_batch` (daftar ID paket yang dimuat), `deliver_parcel` (`{ parcelId, targetId, parcelIntegrity, codCollected, onTime, coords }`), `return_parcel`, `settle_cod_and_clockout`.
- **Validasi Server**:
  - Cek koordinat serah-terima di server berjarak `<= serverDistanceToleranceMeters + 2m` dari koordinat penerima paket.
  - Cek waktu tempuh realistis antar titik berdasarkan jarak tempuh maksimum kecepatan kendaraan/berjalan (anti-teleport).
  - Cek setoran COD harus sama dengan akumulasi `codCollected`.
- **Formula Upah Config**:
  - `activeMinutePay`: **Rp 1.800 / menit aktif**
  - `unitPay.deliverParcel`: **Rp 5.500 / paket terkirim** (Express +Rp 2.000, jarak jauh +Rp 1.500)
  - `unitPay.returnParcel`: **Rp 2.500 / paket retur sah**
  - `vehicleBonus`: **+15% motor** / **+30% Motor Ojol atau Box Kurir**
  - `errorPenalty`: **-Rp 1.500 / paket rusak parah atau telat berat**
  - Estimasi rata-rata 1 kloter (4–5 paket, ~3 menit): ~Rp 27.000 – Rp 34.000 (sejajar `basePay: 30.000`).

---

## 8. Kenyamanan Mobile
- Tombol cepat `Ambil / Serahkan Paket` otomatis muncul saat mendekati rak pos, bagasi motor, atau NPC penerima.
- Penunjuk arah ringan (garis penuntun / pin kompas 3D non-blocking) membantu navigasi rute di layar HP tanpa menutupi pandangan jalan.
