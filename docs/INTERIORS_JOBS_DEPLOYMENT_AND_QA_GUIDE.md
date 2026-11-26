# Panduan Integrasi, Emulator, Deployment & QA (Interior + Pekerjaan Interaktif)

Dokumen ini merupakan panduan operasional akhir (**Langkah 12**) untuk **Cicalengka Life 3D** mencakup sistem **Interior Bangunan Tertutup (Bagian A)**, **Gerbang Lokasi & Navigasi A\***, dan **Pekerjaan & Event Interaktif (Bagian B)**.

---

## 1. Ringkasan Arsitektur Terintegrasi

1. **Bagian A — Interior Bangunan Tertutup & Instancing**:
   - Semua bangunan publik dan hunian terdaftar di `functions/src/config/interiors.json` dan `client/src/world3d/interiors/registry.ts` (34 bangunan + 18 template JSON data-driven).
   - Saat memasuki bangunan (`enterBuilding`), scene dunia luar di-unmount sepenuhnya di `GameCanvas.tsx`; kamera dibatasi oleh `interiorBounds`, jendela memakai `FakeWindowBackdrop`, dan posisi real-time ditulis ke RTDB terpisah `/interiors/{roomId}/players/{uid}` dengan kapasitas otomatis (`__i2`, `__i3`, dst.).
   - Detail teknis & alasan daftar objek luar saja (`pos_kurir`, `atm_*`, `pangkalan_ojek`, `terminal_angkot`, `emperan_*`, `spbu_cicalengka`) tercatat di `docs/INTERIORS_ARCHITECTURE.md`.
2. **Gerbang Lokasi & Navigasi A\* Kota**:
   - Menu HUD golongan lokasi melewati `useLocationGate` (`client/src/world3d/interactions/registry.ts`): jika pemain belum berada dalam radius target, HUD menawarkan panduan arah 3D (`DestinationGuide3D`), kartu panduan (`DestinationGuideCard`), minimap rute (`NavigationMinimap`), dan opsi jalan otomatis A\* (`pathfinder.ts`), lalu otomatis membuka modal saat tiba.
   - Selama berada di dalam interior bangunan, `App.tsx` menjaga `effectiveWorldPos` tetap di koordinat pintu luar bangunan agar modal layanan dalam gedung tetap valid terhadap pengecekan lokasi server.
3. **Bagian B — Pekerjaan Nyata 3D & Event Interaktif**:
   - Seluruh **16 pekerjaan resmi** + pekerjaan bisnis warga berjalan penuh dengan mode `workMode: "embodied"` lewat `clockIn → submitWorkEvents → clockOut → claimWage`, berbagi antrean melalui `workplaces/{workplaceId}` dan sesi privat di `workSessions/{uid}`, serta event pemulihan/kursus pada `clinic_visits` dan `course_enrollments`. Detail lengkap ada di `docs/INTERACTIVE_JOBS_AND_EVENTS.md` dan `docs/jobs/README.md`.

---

## 2. Pengujian Lokal di Firebase Emulator Suite

### A. Prasyarat
- **Node.js 20+** dan **Java 21+** (wajib untuk menjalankan Firestore & Realtime Database Emulator Firebase secara lokal).
- Install dependensi root dan Cloud Functions:
  ```bash
  npm install
  npm --prefix functions install
  ```

### B. Menjalankan Emulator & Seeding
1. Kompilasi Cloud Functions:
   ```bash
   npm --prefix functions run build
   ```
2. Jalankan emulator Auth, Firestore, Realtime Database, dan Functions:
   ```bash
   firebase emulators:start --only auth,firestore,database,functions
   ```
3. Pada terminal terpisah, jalankan skrip seed & migrasi idempoten ke emulator Firestore:
   ```bash
   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npx tsx functions/src/scripts/seedInteriorsAndIntegration.ts
   ```
4. Jalankan suite uji Security Rules (Firestore & RTDB) pada emulator:
   ```bash
   npm i -D @firebase/rules-unit-testing
   firebase emulators:exec --only firestore,database "npx tsx firestore.rules.test.ts"
   ```

---

## 3. Verifikasi & Deployment ke Firebase Produksi

Target proyek terprovisi (`firebase-applet-config.json`):
- **Project ID**: `esoteric-pad-471522-i5`
- **Firestore Database ID**: `ai-studio-remixremixremixr-009c937b-96df-4999-9752-35641a85d322`
- **Region Cloud Functions**: `asia-southeast1`

### Langkah Verifikasi & Deploy
1. **Audit Kode, Tata Letak, Ekonomi & Pengujian Otomatis**:
   ```bash
   npm run lint
   npm run build
   npm --prefix functions run lint
   npm --prefix functions run build
   npm run layout:validate
   npm run layout:audit
   npm run economy:check
   npm run dialogue:validate
   npx vitest run
   npx eslint firestore.rules
   ```
2. **Deploy Security Rules & Composite Indexes**:
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes,database
   ```
   *(Di AI Studio Build, `firestore.rules` dideploy langsung ke database target melalui RPC `DeployRules`; harap tinjau ulang `firestore.rules` dan `database.rules.json` sebelum rilis publik luas.)*
3. **Deploy Cloud Functions**:
   ```bash
   firebase deploy --only functions
   ```
4. **Jalankan Seed & Migrasi Non-Destruktif Produksi (Idempoten)**:
   ```bash
   npx tsx functions/src/scripts/seedInteriorsAndIntegration.ts
   ```
   Skrip ini aman dijalankan berulang (`{ merge: true }`): menyinkronkan `config/interiors`, `config/economy`, `config/jobs`, `config/housing`, `config/clinic`, `config/courses`, `config/trainSchedule`, `config/business`, `config/law`, `config/npcs`, `config/balance`, dan `config/workSystem`, serta melengkapi `currentInteriorId`, `activeWorkSession`, `completedJobTutorials`, dan `currentJob.consecutivePoorShifts` pada karakter lama tanpa menghapus progres.

---

## 4. Checklist QA End-to-End

### Bagian A — Interior Bangunan & Isolasi Dunia Luar
- [ ] Masuk ke seluruh bangunan publik utama (`stasiun`, `loket_tiket`, `puskesmas`, `klinik_swasta`, `bank`, `kantor_desa`, `kantor_agen`, `polsek`, `sekolah`, `penampungan`, `bath_mck`, `warung`, `toko_mebel`, `minimarket`, `pasar`, `pasar_grosir`, `balai_lelang`, `dealer/showroom/bengkel`, `masjid`, `pabrik`, `gudang_ekspedisi_rancaekek`, `bengkel_nagreg`, `kios_oleh_oleh_nagreg`, `gedung_sate`, `koridor_braga`, `ruko_dangdeur`) serta properti hunian (`kos`, `kontrakan_1..5`, `rumah`).
- [ ] Putar kamera 360°, zoom maksimal/minimal, dan mendongak ke atas/bawah di dalam setiap interior: pastikan **0 piksel** dunia luar (awan, pohon luar, jalan, kendaraan, label pemain luar) pernah terlihat.
- [ ] Verifikasi pintu keluar mengembalikan karakter ke titik depan pintu luar dengan orientasi hadap yang benar, dan jika pemain disconnect/reload saat di dalam gedung, karakter kembali dengan aman.
- [ ] Verifikasi Penampungan Sosial menolak akses di luar `19:00–07:00`, dan tahanan di `polsek` terkunci di area sel sampai hukuman selesai/jaminan dibayar.
- [ ] Verifikasi sinkronisasi pemain sesama ruangan di `/interiors/{roomId}/players/{uid}` dan instancing kapasitas ruangan (`> 16` pemain).

### Gerbang Lokasi & Navigasi Kota
- [ ] Klik menu HUD lokasi (`Bank`, `Klinik`, `Kerja`, `Kursus`, `Kereta`, `Lelang`, `Polsek`, `Agen`) saat berada jauh dari lokasi: pastikan kartu panduan, panah 3D, minimap, dan tombol **Jalan ke Sana (A\*)** menuntun ke pintu depan lalu membuka modal otomatis saat tiba.
- [ ] Buka modal layanan (`BankModal`, `JobsModal`, `ClinicModal`, `LawJusticeModal`, `VehicleDealerModal`, dll.) saat sudah berada **di dalam interior** bangunan terkait: pastikan server menerima aksi tanpa error jarak palsu.

### Bagian B — Pekerjaan Nyata 3D, Event Interaktif & Ekonomi
- [ ] Uji mode latihan hari pertama (`isTraining: true`): verifikasi panduan langkah tampil, energi & kuota tidak terpotong, dan upah Rp 0.
- [ ] Uji seluruh **7 rumpun pekerjaan nyata 3D** (`kasir_toko`, `lapak_niaga`, `rute_armada`, `produksi_teknis`, `guru_kelas`, `polisi_patroli`, `administrasi_properti`) dari `clockIn → submitWorkEvents → clockOut → claimWage` (`WorkPayslipModal`), pastikan skor `0` unit/AFK membayar **Rp 0** dan 3× skor buruk berturut-turut memicu SP3.
- [ ] Uji 2 pemain bekerja bersamaan di 1 tempat kerja (`minimarket` / `factory_rancaekek`): pastikan antrean unit bersama mencegah klaim ganda.
- [ ] Uji event **Klinik** (`ClinicTherapyGame`), **Kursus** (`CourseDrillGame` untuk keempat skill), **MCK / Istirahat / Masjid** (`WellnessRecoveryGame` + toggle mute audio), **Tidur** (`SleepOverlayModal`), dan **Perjalanan Kereta** (`TrainModal`).
- [ ] Uji pengaturan aksesibilitas di HP (`workHintsEnabled`, `textSizeMode`, `highContrastMode`, `largeTouchControls`) pada kontrol sentuh, `ActionButton`, dan `WorkShiftHUD`.
