# Checklist Uji Manual & Performa Sistem Sensor Interaksi (`?debug=interaction`)

Dokumen ini memandu verifikasi langsung di browser (desktop & HP) setelah perubahan sistem sensor sentuhan, tombol aksi multi, dan mode debug.

---

## 1. Cara Mengaktifkan Mode Debug Sensor

1. Jalankan aplikasi di browser lalu tambahkan query URL `?debug=interaction` (contoh: `http://localhost:3000/?debug=interaction`).
2. Di dunia 3D, periksa visualisasi volume sensor:
   - **Hijau (`#22c55e`)**: volume sensor bebas (kapsul pemain belum bersentuhan).
   - **Kuning (`#facc15`)**: volume sensor sedang bersentuhan & aktif.
   - **Biru cyan (`#38bdf8` wireframe)**: kotak penghalang dinding/properti untuk uji *Line-of-Sight* (LOS).
3. Di sudut kiri atas HUD, panel **Debug Sensor** menampilkan:
   - Jumlah sensor aktif / total sensor pada scene (`Eksterior`, `Interior Rumah`, `Interior Bisnis`, atau nama interior publik).
   - Koordinat pemain `(x, y, z)` dan waktu evaluasi sensor dalam `ms`.
   - Daftar seluruh aksi aktif beserta prioritas (`P:...`), jarak (`m`), slot tombol (`#1 [E]`, `#2 [F]`, `#3 [R]`, atau `#4+ [Lainnya]`), serta alasan kunci bila terkunci.
   - Daftar sensor sekitar yang ditolak (`Beda Lantai / Tinggi`, `Di Luar Margin Sentuh`, `Salah Arah Hadap`, atau `Terhalang Dinding (LOS)`).

---

## 2. Daftar Uji Manual di 6 Titik Kunci

| No | Lokasi / Skenario | Langkah Uji | Hasil yang Diharapkan |
|----|--------------------|-------------|-----------------------|
| 1 | **Tepi Pasar Besar** | Berdiri 1–2 meter di luar volume hijau tepi lapak/pasar, lalu berjalan mendekat hingga kapsul pemain menyentuh volume sensor hingga berubah kuning. | Saat masih di luar batas sentuh (di atas radius kapsul + `sensorMarginMeters`), tampil **0 tombol aksi**. Begitu menyentuh sensor kuning, tombol pasar muncul tanpa kedip (*flicker*). |
| 2 | **Pintu Stasiun** | Berjalan ke depan pintu Stasiun Cicalengka hingga menyentuh sensor pintu, lalu uji mundur pelan di batas tepi dan juga berdiri di sisi belakang tembok stasiun. | Saat menyentuh pintu depan: muncul aksi **Masuk Stasiun** (`[E]`) dan **Beli Tiket & Naik Kereta** (`[F]`). Saat mundur menjauh: bertahan singkat selama `exitHysteresisSec` lalu hilang mulus. Di balik tembok: ditolak (`Terhalang Dinding (LOS)`), **0 tombol**. |
| 3 | **ATM di Dekat Bank / Stasiun** | Dekati ATM (`atm_stasiun` / `atm_alun` / `atm_pasar`) dengan karakter yang belum punya rekening dan yang sudah punya rekening; uji juga posisi di dekat pintu bank. | Belum punya rekening: tombol ATM tetap tampil dengan label **Terkunci** + alasan jelas, mengetuknya memunculkan panduan/toast. Sudah punya rekening: tombol **ATM** & aksi pintu berdekatan tampil bersamaan sesuai prioritas. |
| 4 | **Warung Dekat NPC** | Posisikan pemain di pintu Warung ketika NPC pedagang/warga berdiri di depan warung sehingga dua sensor kuning aktif bersamaan. | Tombol **Masuk Warung**, **Beli Makanan & Minuman**, serta aksi **Bicara / Opsi NPC** tampil serentak (maksimal 3 tombol langsung + tombol `Lainnya` bila >3). Mengetuk sela antar-tombol tetap bisa memutar kamera sentuh di HP. |
| 5 | **Minimarket (Belanja + Info Kerja)** | Sentuh sensor pintu Minimarket (uji sebelum melamar dan sesudah diterima sebagai Kasir Minimarket). | Sebelum melamar: muncul **Masuk Minimarket**, **Info Kerja Kasir**, dan **Belanja Kebutuhan (Warung)** sekaligus. Sesudah diterima kerja: tombol shift **Mulai Shift Kasir** tampil bersama status cooldown/batas harian bila terkunci. |
| 6 | **Loket Bank** | Masuk ke interior Bank atau dekati pintu/loket Bank di Alun-Alun. | Di pintu/loket Bank tampil aksi utama **Masuk Bank / Layanan Teller Bank** dan **Ajukan KPR & Pinjaman** secara serempak dengan sublabel nama objek (`Bank`) yang jelas. |

---

## 3. Checklist Performa & Tata Letak Layar HP

- [ ] **Mode normal tanpa `?debug=interaction`**: `captureDebugSnapshot` bernilai `false`, tidak ada mesh wireframe debug yang dirender di 3D, dan tidak ada alokasi array `rejectedNear` maupun snapshot tiap frame.
- [ ] **Evaluasi tanpa alokasi per frame**: Di `LocalPlayer`, array sensor gabungan di-cache berdasar referensi dan posisi memakai objek scratch tunggal (`playerPosScratchRef`); React hanya memperbarui state `nearbyActions` ketika tanda tangan (`buildActionsSignature`) berubah.
- [ ] **Frame rate target HP**: Pastikan `Eval` pada overlay debug di bawah `1.0 ms` per frame dan animasi berjalan mulus minimal **30+ FPS** di perangkat seluler (atau dev emulation throttle CPU 4x).
- [ ] **Tata letak HP Portrait & Landscape**:
  - Joystick kiri tidak tertindih oleh tumpukan tombol aksi kanan bawah (`max-w` terkendali).
  - Minimap tidak bertabrakan dengan daftar tombol aksi maupun `InteractionDebugOverlay`.
  - Tombol aksi menghilang otomatis saat modal terbuka, mengemudi/menumpang, tidur, naik kereta, mode drone, mode dekorasi, atau shift non-rute.
