import { afterEach, describe, expect, it } from 'vitest';
import {
  buildConsentWritePayload,
  buildIntroWritePayload,
  buildUserSyncPayload,
  parseUserAccountFlags,
} from '../userProfileHelpers';
import { requireGoogleAuth } from '../../../../functions/src/helpers/authGuard';

const MOCK_SENTINEL = { __type: 'serverTimestamp' };

describe('userProfileHelpers (Google-Only users/{uid} & intro/consent persistence)', () => {
  it('builds valid consent payload with clamped minimum age and serverTimestamp sentinel', () => {
    const payload = buildConsentWritePayload(
      {
        version: '2026-04-v1',
        minimumAge: 17,
        acceptedTermsAndPrivacy: true,
        confirmedMinimumAge: true,
        acceptedAtIso: '2026-11-23T00:00:00.000Z',
      },
      MOCK_SENTINEL
    );

    expect(payload).toEqual({
      accepted: true,
      version: '2026-04-v1',
      minimumAgeConfirmed: 17,
      acceptedAt: MOCK_SENTINEL,
    });

    const clampedLow = buildConsentWritePayload(
      {
        version: '2026-04-v1',
        minimumAge: 5,
        acceptedTermsAndPrivacy: true,
        confirmedMinimumAge: true,
        acceptedAtIso: '2026-11-23T00:00:00.000Z',
      },
      MOCK_SENTINEL
    );
    expect(clampedLow.minimumAgeConfirmed).toBe(13);
  });

  it('builds create & update syncUserProfile payloads enforcing provider google.com', () => {
    const createPayload = buildUserSyncPayload({
      uid: 'uid_google_1',
      email: 'warga@cicalengka.id',
      displayName: 'Kang Ujang',
      pendingConsent: {
        version: '2026-04-v1',
        minimumAge: 13,
        acceptedTermsAndPrivacy: true,
        confirmedMinimumAge: true,
        acceptedAtIso: '2026-11-23T00:00:00.000Z',
      },
      exists: false,
      serverTimeSentinel: MOCK_SENTINEL,
    });

    expect(createPayload.provider).toBe('google.com');
    expect(createPayload.createdAt).toBe(MOCK_SENTINEL);
    expect(createPayload.lastLoginAt).toBe(MOCK_SENTINEL);
    expect(createPayload.consent).toEqual({
      accepted: true,
      version: '2026-04-v1',
      minimumAgeConfirmed: 13,
      acceptedAt: MOCK_SENTINEL,
    });

    const updatePayload = buildUserSyncPayload({
      uid: 'uid_google_1',
      email: '   ',
      displayName: 'Kang Ujang',
      pendingConsent: null,
      exists: true,
      serverTimeSentinel: MOCK_SENTINEL,
    });

    expect(updatePayload.provider).toBe('google.com');
    expect(updatePayload).not.toHaveProperty('email');
    expect(updatePayload).not.toHaveProperty('createdAt');
    expect(updatePayload).not.toHaveProperty('consent');
    expect(updatePayload.lastLoginAt).toBe(MOCK_SENTINEL);
  });

  it('builds valid intro state payload and parses account flags safely', () => {
    const intro = buildIntroWritePayload(
      { seen: true, skipped: false, version: '2026-04-v1', nowMs: 1795315000000 },
      MOCK_SENTINEL
    );
    expect(intro).toEqual({
      seen: true,
      skipped: false,
      version: '2026-04-v1',
      seenAtMs: 1795315000000,
      updatedAt: MOCK_SENTINEL,
    });

    expect(parseUserAccountFlags(null)).toEqual({
      provider: 'google.com',
      consentAccepted: false,
      consentVersion: null,
      introSeen: false,
      introVersion: null,
      introSkipped: false,
    });

    expect(
      parseUserAccountFlags({
        provider: 'google.com',
        consent: { accepted: true, version: '2026-04-v1' },
        intro: { seen: true, version: '2026-04-v1', skipped: true },
      })
    ).toEqual({
      provider: 'google.com',
      consentAccepted: true,
      consentVersion: '2026-04-v1',
      introSeen: true,
      introVersion: '2026-04-v1',
      introSkipped: true,
    });
  });
});

describe('functions authGuard requireGoogleAuth', () => {
  const prevEmu = process.env.FUNCTIONS_EMULATOR;
  const prevAuthEmu = process.env.FIREBASE_AUTH_EMULATOR_HOST;

  afterEach(() => {
    if (prevEmu === undefined) delete process.env.FUNCTIONS_EMULATOR;
    else process.env.FUNCTIONS_EMULATOR = prevEmu;
    if (prevAuthEmu === undefined) delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
    else process.env.FIREBASE_AUTH_EMULATOR_HOST = prevAuthEmu;
  });

  it('allows verified Google Sign-In tokens in production and rejects password/unverified tokens', () => {
    delete process.env.FUNCTIONS_EMULATOR;
    delete process.env.FIREBASE_AUTH_EMULATOR_HOST;

    const ok = requireGoogleAuth({
      auth: {
        uid: 'u_google',
        token: {
          email_verified: true,
          firebase: { sign_in_provider: 'google.com' },
        },
      },
    } as never);
    expect(ok).toEqual({
      uid: 'u_google',
      signInProvider: 'google.com',
      emailVerified: true,
    });

    expect(() =>
      requireGoogleAuth({
        auth: {
          uid: 'u_pw',
          token: {
            email_verified: true,
            firebase: { sign_in_provider: 'password' },
          },
        },
      } as never)
    ).toThrowError(/Google Sign-In/);

    expect(() =>
      requireGoogleAuth({
        auth: {
          uid: 'u_unverified',
          token: {
            email_verified: false,
            firebase: { sign_in_provider: 'google.com' },
          },
        },
      } as never)
    ).toThrowError(/terverifikasi/);

    expect(() => requireGoogleAuth({} as never)).toThrowError(/masuk/);
  });

  it('keeps local Firebase Emulator accounts working when emulator env flags are active', () => {
    process.env.FUNCTIONS_EMULATOR = 'true';
    const res = requireGoogleAuth({
      auth: {
        uid: 'emu_tester',
        token: {
          firebase: { sign_in_provider: 'custom' },
        },
      },
    } as never);

    expect(res.uid).toBe('emu_tester');
  });
});
