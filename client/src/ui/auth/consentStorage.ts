export interface AuthConsentRecord {
  version: string;
  minimumAge: number;
  acceptedTermsAndPrivacy: boolean;
  confirmedMinimumAge: boolean;
  acceptedAtIso: string;
}

const CONSENT_SESSION_KEY = 'cicalengka_pending_auth_consent';

/**
 * Menyimpan status persetujuan non-sensitif di sessionStorage sementara
 * agar tetap terbawa saat signInWithRedirect memuat ulang halaman.
 * Tidak menyimpan token atau kredensial apa pun.
 */
export function savePendingConsent(record: AuthConsentRecord): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(CONSENT_SESSION_KEY, JSON.stringify(record));
    }
  } catch {
    // Abaikan jika browser membatasi sessionStorage
  }
}

export function loadPendingConsent(expectedVersion: string): AuthConsentRecord | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(CONSENT_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthConsentRecord>;
    if (
      parsed.version === expectedVersion &&
      parsed.acceptedTermsAndPrivacy === true &&
      parsed.confirmedMinimumAge === true &&
      typeof parsed.acceptedAtIso === 'string'
    ) {
      return {
        version: parsed.version,
        minimumAge: typeof parsed.minimumAge === 'number' ? parsed.minimumAge : 13,
        acceptedTermsAndPrivacy: true,
        confirmedMinimumAge: true,
        acceptedAtIso: parsed.acceptedAtIso,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearPendingConsent(): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(CONSENT_SESSION_KEY);
    }
  } catch {
    // Abaikan error sessionStorage
  }
}
