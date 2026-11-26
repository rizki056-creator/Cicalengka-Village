import type { AuthConsentRecord } from '../ui/auth/consentStorage';

export interface UserConsentFirestoreDoc {
  accepted: true;
  version: string;
  minimumAgeConfirmed: number;
  acceptedAt: unknown;
}

export interface UserIntroFirestoreDoc {
  seen: boolean;
  version: string;
  skipped: boolean;
  seenAtMs: number;
  updatedAt: unknown;
}

export interface UserAccountFlags {
  provider: string;
  consentAccepted: boolean;
  consentVersion: string | null;
  introSeen: boolean;
  introVersion: string | null;
  introSkipped: boolean;
}

export function buildConsentWritePayload(
  consent: AuthConsentRecord,
  serverTimeSentinel: unknown
): UserConsentFirestoreDoc {
  const cleanVersion = consent.version.trim().slice(0, 32) || '2026-04-v1';
  const clampedAge = Math.max(13, Math.min(120, Math.floor(consent.minimumAge || 13)));
  return {
    accepted: true,
    version: cleanVersion,
    minimumAgeConfirmed: clampedAge,
    acceptedAt: serverTimeSentinel,
  };
}

export function buildIntroWritePayload(
  opts: { seen: boolean; skipped: boolean; version: string; nowMs?: number },
  serverTimeSentinel: unknown
): UserIntroFirestoreDoc {
  const cleanVersion = opts.version.trim().slice(0, 32) || '2026-04-v1';
  const nowMs = typeof opts.nowMs === 'number' && opts.nowMs >= 0 ? Math.floor(opts.nowMs) : Date.now();
  return {
    seen: Boolean(opts.seen),
    version: cleanVersion,
    skipped: Boolean(opts.skipped),
    seenAtMs: nowMs,
    updatedAt: serverTimeSentinel,
  };
}

export function buildUserSyncPayload(opts: {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  pendingConsent?: AuthConsentRecord | null;
  exists: boolean;
  serverTimeSentinel: unknown;
}): Record<string, unknown> {
  const cleanEmail = opts.email?.trim().slice(0, 254);
  const cleanDisplayName = opts.displayName?.trim().slice(0, 64);
  const consentDoc =
    opts.pendingConsent &&
    opts.pendingConsent.acceptedTermsAndPrivacy &&
    opts.pendingConsent.confirmedMinimumAge
      ? buildConsentWritePayload(opts.pendingConsent, opts.serverTimeSentinel)
      : null;

  if (!opts.exists) {
    return {
      uid: opts.uid,
      ...(cleanEmail ? { email: cleanEmail } : {}),
      ...(cleanDisplayName ? { displayName: cleanDisplayName } : {}),
      provider: 'google.com',
      ...(consentDoc ? { consent: consentDoc } : {}),
      createdAt: opts.serverTimeSentinel,
      lastLoginAt: opts.serverTimeSentinel,
    };
  }

  return {
    ...(cleanEmail ? { email: cleanEmail } : {}),
    ...(cleanDisplayName ? { displayName: cleanDisplayName } : {}),
    provider: 'google.com',
    ...(consentDoc ? { consent: consentDoc } : {}),
    lastLoginAt: opts.serverTimeSentinel,
  };
}

export function parseUserAccountFlags(
  data: Record<string, unknown> | undefined | null
): UserAccountFlags {
  const safe = data || {};
  const consentObj =
    safe.consent && typeof safe.consent === 'object'
      ? (safe.consent as Record<string, unknown>)
      : null;
  const introObj =
    safe.intro && typeof safe.intro === 'object'
      ? (safe.intro as Record<string, unknown>)
      : null;

  return {
    provider: typeof safe.provider === 'string' ? safe.provider : 'google.com',
    consentAccepted: consentObj?.accepted === true,
    consentVersion: typeof consentObj?.version === 'string' ? consentObj.version : null,
    introSeen: introObj?.seen === true,
    introVersion: typeof introObj?.version === 'string' ? introObj.version : null,
    introSkipped: introObj?.skipped === true,
  };
}
