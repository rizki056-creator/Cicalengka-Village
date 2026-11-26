# Panduan Konfigurasi Autentikasi Google — Cicalengka Life 3D

Dokumen ini menjelaskan langkah konfigurasi **Google Sign-In Only** untuk proyek Firebase Cicalengka Life 3D (`gen-lang-client-0045242614`).

---

## 1. Arsitektur Autentikasi
- **Metode Login Tunggal**: Hanya **Google Sign-In** (`GoogleAuthProvider`). Form Email/Kata Sandi dan alur pendaftaran terpisah telah dihapus.
- **Pembuatan Akun Otomatis**: Pemain baru langsung mendapatkan dokumen `users/{uid}` saat login Google pertama kali, lalu diarahkan ke alur intro & pembuatan karakter.
- **Popup + Redirect Fallback Otomatis**:
  - Jalur utama: `signInWithPopup(auth, provider)`.
  - Jalur cadangan (`signInWithRedirect`): Dipicu otomatis ketika popup diblokir (`auth/popup-blocked`), lingkungan tidak mendukung popup, atau saat pemain membuka game di **iOS Safari / PWA standalone / in-app browser** (Instagram, TikTok, Facebook, WhatsApp, LINE, Android WebView).
  - Saat halaman dimuat ulang dari redirect Google, `App.tsx` menjalankan `getRedirectResult(auth)` terlebih dahulu sebelum menampilkan layar login agar tidak terjadi kedipan layar login.
- **Konfigurasi Tersentral**: Seluruh parameter (usia minimum, versi persetujuan, teks, dan perilaku redirect fallback) diatur di `functions/src/config/login.json`.

---

## 2. Mengaktifkan Provider Google & Menonaktifkan Email/Password
1. Buka **Firebase Console** → pilih proyek **`gen-lang-client-0045242614`**.
2. Masuk ke **Authentication → Sign-in method**.
3. Pastikan provider **Google** berstatus **Enabled**:
   - Atur **Public-facing name for project**: `Cicalengka Life 3D`.
   - Pilih **Support email** resmi tim pengembang.
   - Simpan OAuth Web Client ID & pastikan selaras dengan `oAuthClientId` di `firebase-applet-config.json`.
4. **Email/Password**:
   - Jika game **belum rilis ke pemain publik** (hanya akun uji dev), nonaktifkan provider **Email/Password** dan bersihkan akun uji di tab **Users**.
   - Jika terdapat akun produksi lama yang masih memakai `password`, selesaikan audit/penautan akun terlebih dahulu sesuai rencana migrasi di Output 3 sebelum menonaktifkan **Email/Password**.

> **Catatan CLI Deployment (`.firebaserc`)**:  
> File `.firebaserc` saat ini masih menunjuk ke `gen-lang-client-0662024836`, sedangkan `firebase-applet-config.json` menunjuk ke `gen-lang-client-0045242614`. Pastikan saat menjalankan `firebase deploy` Anda memilih target aktif `firebase use gen-lang-client-0045242614` (atau menyinkronkan `.firebaserc`).

---

## 3. OAuth Consent Screen (Google Cloud Console)
1. Buka **Google Cloud Console → APIs & Services → OAuth consent screen** pada proyek `gen-lang-client-0045242614`.
2. Atur konfigurasi berikut:
   - **App name**: `Cicalengka Life 3D`
   - **User support email**: Email dukungan resmi pengembang
   - **App logo**: Unggah ikon persegi resmi Cicalengka Life 3D
   - **Application home page**: URL produksi game
   - **Application privacy policy link**: Tautan halaman Kebijakan Privasi game
   - **Application terms of service link**: Tautan halaman Ketentuan Layanan game
   - **Authorized domains**: Hanya cantumkan domain produksi game, `firebaseapp.com`, dan domain preview/hosting resmi.
3. Scopes yang diminta klien hanya `openid`, `email`, dan `profile` (tidak meminta izin sensitif/tambahan).
4. Setelah siap rilis publik, ubah **Publishing status** dari *Testing* ke **In production** agar seluruh akun Google pemain dapat masuk.

---

## 4. Authorized Domains & Handler `signInWithRedirect`
1. Buka **Firebase Console → Authentication → Settings → Authorized domains**.
2. Hanya izinkan domain yang diperlukan:
   - `localhost` (pengembangan lokal)
   - `127.0.0.1` (emulator lokal)
   - `gen-lang-client-0045242614.firebaseapp.com`
   - Domain Cloud Run / preview aktif (`ais-dev-*.asia-east1.run.app`, `ais-pre-*.asia-east1.run.app`, `ais-dev-*.asia-southeast1.run.app`, `ais-pre-*.asia-southeast1.run.app`)
   - Domain produksi resmi game
3. Pastikan URL handler redirect OAuth berikut terdaftar di **Authorized redirect URIs** pada OAuth 2.0 Web Client di Google Cloud Console:
   - `https://gen-lang-client-0045242614.firebaseapp.com/__/auth/handler`
   - (Jika memakai custom `authDomain`, gunakan `https://<custom-auth-domain>/__/auth/handler` dan ikuti panduan [Firebase Redirect Best Practices](https://firebase.google.com/docs/auth/web/redirect-best-practices)).

---

## 5. Pengaturan SHA-1 & SHA-256 (Jika Rilis Android / TWA / PWA)
Jika game dibungkus sebagai aplikasi Android (Trusted Web Activity / Capacitor / native wrapper):
1. Buka **Firebase Console → Project settings → Your apps → Android app**.
2. Tambahkan sidik jari **SHA-1** dan **SHA-256** untuk kunci *debug* maupun kunci *Play App Signing* (*release*).
3. Untuk menghasilkan sertifikat lokal:
   ```bash
   keytool -list -v -alias androiddebugkey -keystore ~/.android/debug.keystore
   ```
4. Unduh ulang `google-services.json` atau periksa ulang daftar authorized clients di Google Cloud Console.

---

## 6. Firebase App Check
Klien menginisialisasi Firebase App Check di `client/src/firebase/config.ts`:
- **Produksi**: Setel variabel lingkungan `VITE_RECAPTCHA_SITE_KEY` atau kolom `recaptchaSiteKey` pada `firebase-applet-config.json` dengan Site Key reCAPTCHA v3 dari Firebase Console → **App Check**.
- **Pengembangan & Emulator**: Saat `import.meta.env.DEV` atau `VITE_USE_EMULATOR="true"`, `FIREBASE_APPCHECK_DEBUG_TOKEN = true` diaktifkan otomatis. Daftarkan debug token yang tercetak di console browser ke Firebase Console → App Check → Manage debug tokens apabila menguji terhadap proyek cloud.
- **Jangan pernah** menonaktifkan enforcement App Check di produksi atau menyimpan API key/secret privat di kode klien.

---

## 7. Pengujian dengan Firebase Auth Emulator
Auth Emulator mendukung alur login Google palsu tanpa menyentuh akun produksi:
1. Jalankan Firebase Emulator Suite:
   ```bash
   firebase emulators:start
   ```
2. Pastikan `.env` lokal menggunakan:
   ```env
   VITE_USE_EMULATOR="true"
   ```
3. Jalankan aplikasi (`npm run dev`), centang persetujuan Ketentuan/Privasi & konfirmasi usia minimal, lalu klik **Masuk dengan Google**.
4. Pada popup Auth Emulator, klik **Add new account** atau pilih akun simulasi Google yang tersedia (`providerId: "google.com"`).
5. Verifikasi di Emulator UI (`http://127.0.0.1:4000`) bahwa profil `users/{uid}` terbuat dengan `provider: "google.com"`.

---

## 8. Audit Akun Lama, Backfill Intro & Verifikasi Rules
1. **Audit Akun Lama (Dry-Run)** — memeriksa jumlah akun `provider: 'password'` beserta kandidat penautan email terverifikasi dan jumlah karakter lama yang belum memiliki `users/{uid}.intro.seen`:
   ```bash
   npx tsx functions/src/scripts/migrateLegacyAccounts.ts
   ```
2. **Terapkan Backfill `intro.seen` untuk Pemain Lama**:
   ```bash
   npx tsx functions/src/scripts/migrateLegacyAccounts.ts --apply
   ```
   *(Pemain lama yang sudah memiliki karakter tidak akan dipaksa menonton cutscene pembuka kecuali memilih "Tonton Intro" di Pengaturan.)*
3. **Audit ESLint Firestore Security Rules & Simulasi Emulator Rules**:
   ```bash
   npx eslint firestore.rules
   firebase emulators:exec --only firestore,database "npx tsx firestore.rules.test.ts"
   ```

