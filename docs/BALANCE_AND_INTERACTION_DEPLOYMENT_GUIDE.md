# Panduan Emulator, Deployment & Checklist Akhir (Keseimbangan Ekonomi & Sensor Interaksi) — Cicalengka Life 3D

Dokumen ini adalah panduan operasional akhir (**Langkah 10**) untuk menjalankan **Firebase Emulator Suite**, menyinkronkan konfigurasi/migrasi aman, men-deploy ke proyek Firebase produksi, serta memverifikasi seluruh checklist sebelum rilis untuk pembaruan:
1. **Konstitusi Ekonomi & Kebijakan Status Vital Terpusat** (`functions/src/config/balance.json`, `functions/src/helpers/vitals.ts`, `docs/ECONOMY_RULES.md`, `tools/economy-sim.ts`)
2. **Sistem Sensor Interaksi Sentuhan, Multi-Tombol & Mode Debug** (`client/src/world3d/interactions/*`, `client/src/ui/ActionButton.tsx`, `client/src/ui/InteractionDebugOverlay.tsx`, `docs/INTERACTION_QA_CHECKLIST.md`)

---

## 1. Proyek Target & Konfigurasi Aktif

Mengacu pada `firebase-applet-config.json` dan `functions/src/`:
- **Firebase Project ID**: `esoteric-pad-471522-i5`
- **Firestore Database ID**: `ai-studio-remixremixremixr-7ec9117e-3b3b-4f3e-a590-0176ec6f60cc`
- **Region Cloud Functions**: `asia-southeast1`
- **Port Firebase Emulator Suite (`firebase.json`)**:
  - Auth: `9099`
  - Functions: `5001`
  - Firestore: `8080`
  - Realtime Database: `9000`
  - Hosting: `5000`
  - Emulator UI: `4000`

---

## 2. Pengujian Lokal di Firebase Emulator Suite

### A. Prasyarat & Instalasi Dependensi
- Pastikan **Node.js 20+** dan **Java 21+** (diperlukan oleh Firestore/RTDB Emulator) sudah terpasang.
- Install dependensi root dan Cloud Functions:
  ```bash
  npm install
  npm --prefix functions ci
  ```

### B. Build Cloud Functions & Menjalankan Emulator
1. Kompilasi TypeScript Cloud Functions:
   ```bash
   npm --prefix functions run lint
   npm --prefix functions run build
   ```
2. Jalankan emulator Auth, Firestore, Realtime Database, dan Functions:
   ```bash
   firebase emulators:start --only auth,firestore,database,functions
   ```
3. Untuk mengarahkan aplikasi klien (`vite`) ke emulator lokal, aktifkan variabel lingkungan di `.env`:
   ```env
   VITE_USE_EMULATOR="true"
   VITE_FIREBASE_PROJECT_ID="esoteric-pad-471522-i5"
   VITE_FIREBASE_DATABASE_URL="http://127.0.0.1:9000/?ns=esoteric-pad-471522-i5"
   ```
4. Pada terminal terpisah, jalankan skrip seeding non-destruktif terhadap emulator Firestore:
   ```bash
   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npx tsx functions/src/scripts/seedInteriorsAndIntegration.ts
   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npx tsx functions/src/scripts/seedVehicles.ts
   ```
   > **Sinkronisasi Otomatis `config/balance` & `policyVersion`**:
   > Ketika Cloud Functions pertama kali berjalan (via `ensurePhase2Configs()` di `functions/src/helpers/phase2.ts`), dokumen `config/game`, `config/balance`, `config/economy`, `config/housing`, `config/jobs`, dan `config/clinic` otomatis disinkronkan menggunakan `{ merge: true }` setiap kali `policyVersion` di database masih di bawah `EFFECTIVE_POLICY_VERSION`.
   > Untuk pemain lama, aturan `migration` di `balance.json` (`clampOfflineElapsedMaxRealHours = 24`, `applyNewRatesFromLastCalculatedAt = true`, `protectLegacyPlayersFromRetroactiveFaint = true`) memastikan pemain tidak langsung pingsan surut akibat perubahan laju penurunan status.
5. Jalankan aplikasi klien (tambahkan `?debug=interaction` bila ingin memeriksa sensor sentuhan 3D):
   ```bash
   npm run dev
   ```
   Buka `http://localhost:3000/?debug=interaction`.

### C. Pengujian Security Rules di Emulator
```bash
npm i -D @firebase/rules-unit-testing
firebase emulators:exec --only firestore,database "npx tsx firestore.rules.test.ts"
```

---

## 3. Verifikasi Otomatis Wajib Sebelum Deploy

Jalankan seluruh perintah berikut dari root repositori sebelum melakukan deploy:

```bash
# 1. Audit & simulasi keseimbangan ekonomi (wajib 0 ERROR)
npm run economy:check

# 2. Lint TypeScript & Security Rules
npm run lint
npm --prefix functions run lint
npx eslint firestore.rules

# 3. Validasi & audit tata letak 3D + konektivitas A*
npm run layout:validate
npm run layout:audit

# 4. Seluruh unit & integrasi test (ekonomi, vitals, sensor interaksi, tombol aksi, interior, kendaraan)
npm test

# 5. Build produksi klien & Cloud Functions
npm run build
npm --prefix functions run build
```

---

## 4. Langkah Deployment ke Firebase Produksi

1. **Verifikasi proyek Firebase CLI aktif**:
   ```bash
   firebase use esoteric-pad-471522-i5
   ```
2. **Deploy Rules & Indexes terlebih dahulu**:
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes,database
   ```
   > *Catatan AI Studio Build*: Jika deploy rules dilakukan melalui RPC AI Studio (`DeployRules`), harap tetap tinjau ulang `firestore.rules` dan `database.rules.json` sebelum membuka akses publik luas.
3. **Deploy Cloud Functions**:
   ```bash
   firebase deploy --only functions
   ```
4. **Sinkronisasi Config & Migrasi Idempoten**:
   ```bash
   npx tsx functions/src/scripts/seedInteriorsAndIntegration.ts
   npx tsx functions/src/scripts/seedVehicles.ts
   ```
   Dan lakukan satu kali aksi/login pada akun uji agar `ensurePhase2Configs()` memastikan `config/balance` dan `policyVersion` terbaru aktif di Firestore target.
5. **Deploy Hosting (jika hosting Firebase digunakan)**:
   ```bash
   npm run build
   firebase deploy --only hosting
   ```

---

## 5. Checklist Akhir Rilis (Sign-Off)

### A. Ekonomi & Status Vital
- [ ] `npm run economy:check` menghasilkan **0 ERROR** (seluruh 8 hukum di `docs/ECONOMY_RULES.md` terpenuhi, laporan tersimpan di `docs/ECONOMY_REPORT.md`).
- [ ] Semua angka penyetelan berada di `functions/src/config/balance.json` (bukan hardcode di komponen/handler).
- [ ] Pekerja jujur (2–3 shift/hari game) memiliki margin tabungan positif setelah BHD, sedangkan pemalas bangkrut secara bertahap tanpa kematian permanen.
- [ ] Rasio gaji/energi antar 10 pekerjaan reguler berada di `<= 1.6x` (terukur `1.46x`).
- [ ] Peringatan status vital bertahap (Kuning → Oranye → Merah) dan penalti gerak/gaji berjalan konsisten di client (`vitalsUiHelpers.ts`) dan server (`vitals.ts`).
- [ ] Anti-farming aktif: batas shift harian + *diminishing returns* lembur, cooldown shift 45 detik, batas rest gratis & mandi umum harian, serta batas harian mood & quest.

### B. Sensor Interaksi, Tombol Multi & Mobile UX
- [ ] Semua tes sensor (`sensorEngine.test.ts`), tombol (`actionButton.test.ts`), gerbang lokasi (`interactionGate.test.ts`), dan sinkronisasi lokasi server (`serverLocationSync.test.ts`) lulus 100%.
- [ ] Berada di ruang kosong menghasilkan **0 tombol** (tidak ada jangkauan semu berbasis radius pusat bangunan).
- [ ] Menyentuh beberapa objek sekaligus (mis. pintu Warung + NPC, atau Minimarket 3 aksi) menampilkan hingga **3 tombol langsung (`[E]`, `[F]`, `[R]`) + menu `Lainnya`**, lengkap dengan sublabel nama objek dan alasan kunci bila terkunci.
- [ ] Dinding eksterior & sekat interior memblokir interaksi via *Line-of-Sight* (LOS), serta beda ketinggian/lantai (`Y`) ditolak.
- [ ] Seluruh 6 titik uji di `docs/INTERACTION_QA_CHECKLIST.md` terverifikasi via `?debug=interaction` di desktop dan layar HP (portrait & landscape).
- [ ] Mode produksi tanpa `?debug=interaction` berjalan tanpa render mesh debug, tanpa snapshot per frame, dan tanpa alokasi array sensor per frame.

### C. Keamanan, Tata Letak & Build
- [ ] `npm run lint`, `npm --prefix functions run lint`, `npx eslint firestore.rules` lulus dengan 0 error.
- [ ] `npm run layout:validate` & `npm run layout:audit` lulus (0 error, 100% rute A* terjangkau).
- [ ] `npm run build` dan `npm --prefix functions run build` berhasil tanpa error.
- [ ] `npm test` seluruh suite lulus (21 file tes, 126 tes).
