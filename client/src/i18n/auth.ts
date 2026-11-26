import type { SupportedLocale } from '../config/loginConfig';

const LANG_PREF_KEY = 'cicalengka_ui_locale';

export function loadSavedLocale(): SupportedLocale {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'id';
    const raw = window.localStorage.getItem(LANG_PREF_KEY);
    return raw === 'en' ? 'en' : 'id';
  } catch {
    return 'id';
  }
}

export function saveLocale(locale: SupportedLocale): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LANG_PREF_KEY, locale);
    }
  } catch {
    // Abaikan jika penyimpanan browser dinonaktifkan
  }
}

export type AuthModalTopic = 'privacy' | 'terms' | 'help' | 'credits';

export interface AuthDictionary {
  googleButtonIdle: string;
  googleButtonConnecting: string;
  googleButtonRedirecting: string;
  googleButtonAria: string;
  autoAccountHint: string;
  consentSectionTitle: string;
  consentTermsAndPrivacyPrefix: string;
  consentTermsLink: string;
  consentAndWord: string;
  consentPrivacyLink: string;
  consentTermsAndPrivacySuffix: string;
  consentAgeLabel: (minAge: number) => string;
  consentMissingError: (minAge: number) => string;
  retryButton: string;
  verifyingSessionLabel: string;
  welcomeBackTitle: (name: string) => string;
  welcomeBackSubtitle: string;
  emulatorNotice: string;
  powerSaveLabel: string;
  mode3dLabel: string;
  powerSaveTooltip: string;
  audioOnLabel: string;
  audioMutedLabel: string;
  audioAriaToggle: string;
  announcementsLabel: string;
  announcementsTitle: string;
  tipsPrefix: string;
  townClockPrefix: string;
  trainArrivingIn: (sec: number) => string;
  trainAtStation: string;
  autoDowngradeNotice: string;
  footerPrivacy: string;
  footerTerms: string;
  footerHelp: string;
  footerCredits: string;
  closeModal: string;
  legalTopics: Record<
    AuthModalTopic,
    {
      title: string;
      paragraphs: string[];
    }
  >;
}

const ID_DICT: AuthDictionary = {
  googleButtonIdle: 'Masuk dengan Google',
  googleButtonConnecting: 'Menghubungkan ke Google...',
  googleButtonRedirecting: 'Mengalihkan ke Google...',
  googleButtonAria: 'Masuk dengan akun Google Anda',
  autoAccountHint:
    'Akun warga Cicalengka dibuat otomatis saat pertama kali Anda masuk dengan Google.',
  consentSectionTitle: 'Persetujuan & Konfirmasi Usia',
  consentTermsAndPrivacyPrefix: 'Saya menyetujui ',
  consentTermsLink: 'Ketentuan Layanan',
  consentAndWord: ' dan ',
  consentPrivacyLink: 'Kebijakan Privasi',
  consentTermsAndPrivacySuffix: ' Cicalengka Life 3D.',
  consentAgeLabel: (minAge: number) =>
    `Saya berusia minimal ${minAge} tahun (atau memiliki pendampingan orang tua/wali yang sah).`,
  consentMissingError: (minAge: number) =>
    `Harap setujui Ketentuan Layanan & Kebijakan Privasi serta konfirmasi usia minimal ${minAge} tahun terlebih dahulu.`,
  retryButton: 'Coba Lagi',
  verifyingSessionLabel: 'Memverifikasi sesi Google...',
  welcomeBackTitle: (name: string) => `Wilujeng Sumping, ${name}`,
  welcomeBackSubtitle: 'Menyiapkan kota Cicalengka untuk Anda...',
  emulatorNotice:
    'Mode Emulator Lokal aktif: Anda dapat menggunakan login Google simulasi di Auth Emulator.',
  powerSaveLabel: 'Hemat Daya',
  mode3dLabel: 'Diorama 3D',
  powerSaveTooltip: 'Beralih antara diorama 3D langsung dan latar hemat baterai',
  audioOnLabel: 'Musik Aktif',
  audioMutedLabel: 'Suara Bisu',
  audioAriaToggle: 'Aktifkan atau bisukan musik latar layar masuk',
  announcementsLabel: 'Info',
  announcementsTitle: 'Catatan Pembaruan Kota',
  tipsPrefix: 'Tips Warga',
  townClockPrefix: 'Cicalengka',
  trainArrivingIn: (sec: number) => `KRD tiba ${sec} dtk`,
  trainAtStation: 'KRD di Peron',
  autoDowngradeNotice: 'Mode Hemat Daya diaktifkan otomatis demi kelancaran perangkat.',
  footerPrivacy: 'Privasi',
  footerTerms: 'Ketentuan',
  footerHelp: 'Bantuan',
  footerCredits: 'Kredit',
  closeModal: 'Tutup',
  legalTopics: {
    privacy: {
      title: 'Kebijakan Privasi',
      paragraphs: [
        'Cicalengka Life 3D hanya membaca informasi dasar akun Google Anda (UID, nama tampilan, alamat email, dan foto profil untuk ditampilkan di sesi aktif) guna menyimpan progres karakter, aset, serta riwayat permainan Anda secara aman.',
        'Persetujuan Ketentuan Layanan, versi kebijakan, dan waktu persetujuan dicatat untuk kepatuhan keamanan akun. Kami tidak menyimpan kata sandi atau token sensitif Anda di penyimpanan lokal browser.',
        'Data permainan diamankan dengan aturan akses Firebase Firestore dan perlindungan Firebase App Check.',
      ],
    },
    terms: {
      title: 'Ketentuan Layanan',
      paragraphs: [
        'Dengan masuk ke Cicalengka Life 3D, Anda sepakat menjaga interaksi antarwarga tetap sopan, tidak menyalahgunakan celah sistem, dan tidak menjalankan otomatisasi atau skrip curang.',
        'Setiap akun Google terhubung ke satu profil karakter warga Cicalengka. Pelanggaran terhadap aturan komunitas dapat mengakibatkan pembatasan fitur sosial atau penonaktifan akses.',
      ],
    },
    help: {
      title: 'Bantuan Masuk Google',
      paragraphs: [
        'Jika jendela popup Google terblokir oleh browser atau Anda membuka game dari aplikasi media sosial (Instagram, TikTok, WhatsApp), sistem akan otomatis beralih ke metode pengalihan halaman penuh.',
        'Pastikan koneksi internet stabil, cookie pihak pertama/sesi browser tidak diblokir sepenuhnya, lalu tekan tombol Coba Lagi apabila login terhenti.',
      ],
    },
    credits: {
      title: 'Kredit Dunia Cicalengka',
      paragraphs: [
        'Cicalengka Life 3D adalah simulasi kota low-poly tropis yang terinspirasi oleh suasana Stasiun Cicalengka, Alun-Alun, pasar warga, dan lanskap perbukitan Bandung Timur.',
        'Seluruh elemen bangunan, jadwal kereta lokal, lalu lintas, serta ekonomi warga dirancang untuk menghadirkan pengalaman hidup di Jawa Barat secara hangat dan interaktif.',
      ],
    },
  },
};

const EN_DICT: AuthDictionary = {
  googleButtonIdle: 'Sign in with Google',
  googleButtonConnecting: 'Connecting to Google...',
  googleButtonRedirecting: 'Redirecting to Google...',
  googleButtonAria: 'Sign in with your Google account',
  autoAccountHint:
    'Your Cicalengka citizen account is created automatically on your first Google sign-in.',
  consentSectionTitle: 'Consent & Minimum Age',
  consentTermsAndPrivacyPrefix: 'I agree to the ',
  consentTermsLink: 'Terms of Service',
  consentAndWord: ' and ',
  consentPrivacyLink: 'Privacy Policy',
  consentTermsAndPrivacySuffix: ' of Cicalengka Life 3D.',
  consentAgeLabel: (minAge: number) =>
    `I confirm I am at least ${minAge} years old (or have valid parent/guardian consent).`,
  consentMissingError: (minAge: number) =>
    `Please accept the Terms of Service & Privacy Policy and confirm the minimum age of ${minAge} before signing in.`,
  retryButton: 'Try Again',
  verifyingSessionLabel: 'Verifying Google session...',
  welcomeBackTitle: (name: string) => `Welcome back, ${name}`,
  welcomeBackSubtitle: 'Preparing Cicalengka town for you...',
  emulatorNotice:
    'Local Emulator mode active: you can use the simulated Google account flow in Auth Emulator.',
  powerSaveLabel: 'Power Save',
  mode3dLabel: '3D Diorama',
  powerSaveTooltip: 'Switch between live 3D diorama and battery-friendly backdrop',
  audioOnLabel: 'Audio On',
  audioMutedLabel: 'Muted',
  audioAriaToggle: 'Toggle login background music',
  announcementsLabel: 'Updates',
  announcementsTitle: 'Town Release Notes',
  tipsPrefix: 'Citizen Tip',
  townClockPrefix: 'Cicalengka',
  trainArrivingIn: (sec: number) => `Train in ${sec}s`,
  trainAtStation: 'Train at Platform',
  autoDowngradeNotice: 'Power Save enabled automatically for smoother frame rates.',
  footerPrivacy: 'Privacy',
  footerTerms: 'Terms',
  footerHelp: 'Help',
  footerCredits: 'Credits',
  closeModal: 'Close',
  legalTopics: {
    privacy: {
      title: 'Privacy Policy',
      paragraphs: [
        'Cicalengka Life 3D only accesses basic Google profile fields (UID, display name, email address, and profile photo for your active session) to persist your character, properties, and game progress.',
        'Your policy consent timestamp and version are recorded for account compliance. No passwords or raw OAuth tokens are stored in custom browser storage.',
        'Gameplay data is protected by Firebase Firestore security rules and Firebase App Check.',
      ],
    },
    terms: {
      title: 'Terms of Service',
      paragraphs: [
        'By entering Cicalengka Life 3D, you agree to keep community interactions respectful and refrain from exploiting game mechanics or running unauthorized automation.',
        'Each Google account links to one citizen character profile. Severe violations may result in social restrictions or account suspension.',
      ],
    },
    help: {
      title: 'Google Sign-In Help',
      paragraphs: [
        'If your browser blocks popups or you opened the game inside an in-app browser (Instagram, TikTok, WhatsApp), sign-in will automatically switch to full-page redirect mode.',
        'Ensure your internet connection is active and browser storage is enabled, then press Try Again if sign-in was interrupted.',
      ],
    },
    credits: {
      title: 'World Credits',
      paragraphs: [
        'Cicalengka Life 3D is a low-poly tropical town life simulation inspired by Cicalengka Station, Alun-Alun, the neighborhood market, and East Bandung hills.',
      ],
    },
  },
};

export function getAuthDictionary(locale: SupportedLocale): AuthDictionary {
  return locale === 'en' ? EN_DICT : ID_DICT;
}

function extractAuthErrorCode(err: unknown): string {
  if (!err || typeof err !== 'object') return '';
  const maybeCode = (err as { code?: unknown }).code;
  if (typeof maybeCode === 'string') return maybeCode.toLowerCase();
  const maybeMsg = (err as { message?: unknown }).message;
  if (typeof maybeMsg === 'string') {
    const match = maybeMsg.match(/auth\/[a-z0-9-]+/i);
    if (match) return match[0].toLowerCase();
  }
  return '';
}

export function mapAuthError(err: unknown, locale: SupportedLocale = 'id'): string {
  const code = extractAuthErrorCode(err);
  const msg =
    err && typeof err === 'object' && typeof (err as { message?: unknown }).message === 'string'
      ? (err as { message: string }).message.toLowerCase()
      : '';

  if (code.includes('popup-closed-by-user') || code.includes('cancelled-popup-request')) {
    return locale === 'en'
      ? 'Google sign-in was closed before completion. Please press the button to try again.'
      : 'Jendela masuk Google ditutup sebelum selesai. Silakan tekan tombol masuk untuk mencoba lagi.';
  }

  if (code.includes('popup-blocked')) {
    return locale === 'en'
      ? 'Your browser blocked the Google sign-in popup. Please allow popups or try again using redirect.'
      : 'Browser memblokir jendela popup Google. Izinkan popup atau tekan Coba Lagi untuk pengalihan otomatis.';
  }

  if (
    code.includes('network-request-failed') ||
    code.includes('timeout') ||
    msg.includes('network error') ||
    msg.includes('failed to fetch')
  ) {
    return locale === 'en'
      ? 'Network connection failed while contacting Google. Please check your internet connection and try again.'
      : 'Koneksi jaringan terputus saat menghubungi Google. Periksa internet Anda lalu tekan Coba Lagi.';
  }

  if (code.includes('user-disabled')) {
    return locale === 'en'
      ? 'This Google account has been disabled for this game. Please contact support or use another Google account.'
      : 'Akun Google ini sedang dinonaktifkan di permainan. Hubungi pengelola atau gunakan akun Google lain.';
  }

  if (code.includes('too-many-requests')) {
    return locale === 'en'
      ? 'Too many sign-in attempts in a short time. Please wait a moment and try again.'
      : 'Terlalu banyak percobaan masuk dalam waktu singkat. Tunggu beberapa saat lalu coba lagi.';
  }

  if (code.includes('unauthorized-domain')) {
    return locale === 'en'
      ? 'This app domain is not yet authorized for Google Sign-In. Please check Firebase Auth authorized domains.'
      : 'Domain aplikasi ini belum terdaftar di daftar domain terotorisasi Firebase Auth.';
  }

  if (code.includes('operation-not-allowed')) {
    return locale === 'en'
      ? 'Google Sign-In is not enabled in the Firebase Console for this project yet.'
      : 'Login Google belum diaktifkan di Firebase Console untuk proyek ini.';
  }

  if (code.includes('account-exists-with-different-credential')) {
    return locale === 'en'
      ? 'An account with this email already exists with a different sign-in method. Please contact support for account linking.'
      : 'Email ini sudah terdaftar dengan metode masuk berbeda. Silakan ikuti panduan penautan akun atau hubungi pengelola.';
  }

  if (code.includes('web-storage-unsupported') || msg.includes('third-party cookie')) {
    return locale === 'en'
      ? 'Your browser blocked session storage needed for Google Sign-In. Please enable cookies/storage or open in Chrome/Safari.'
      : 'Browser membatasi penyimpanan sesi untuk login Google. Aktifkan cookie/penyimpanan atau buka di Chrome/Safari.';
  }

  return locale === 'en'
    ? 'Unable to complete Google sign-in right now. Please try again.'
    : 'Gagal menyelesaikan proses masuk dengan Google saat ini. Silakan coba lagi.';
}
