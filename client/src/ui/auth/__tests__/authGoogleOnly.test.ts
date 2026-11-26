import { describe, expect, it, vi } from 'vitest';
import type { Auth, AuthProvider, UserCredential } from 'firebase/auth';
import { LOGIN_CONFIG } from '../../../config/loginConfig';
import { getAuthDictionary, mapAuthError } from '../../../i18n/auth';
import {
  clearPendingConsent,
  loadPendingConsent,
  savePendingConsent,
} from '../consentStorage';
import {
  detectRedirectRequired,
  isInAppWebViewUserAgent,
  isIosSafariOrWebKitUserAgent,
  shouldFallbackToRedirect,
  signInWithGoogleSmart,
} from '../googleAuthHelpers';

describe('Google-only Auth configuration & helpers', () => {
  it('loads login.json config with required consent & auth settings', () => {
    expect(LOGIN_CONFIG.appName).toBe('Cicalengka Life 3D');
    expect(LOGIN_CONFIG.consent.minimumAge).toBeGreaterThanOrEqual(13);
    expect(LOGIN_CONFIG.consent.version.length).toBeGreaterThan(0);
    expect(LOGIN_CONFIG.auth.enableRedirectFallback).toBe(true);
  });

  it('maps technical Firebase Auth codes into friendly localized messages without raw codes', () => {
    const cases = [
      { code: 'auth/popup-closed-by-user' },
      { code: 'auth/popup-blocked' },
      { code: 'auth/network-request-failed' },
      { code: 'auth/user-disabled' },
      { code: 'auth/too-many-requests' },
      { code: 'auth/unauthorized-domain' },
      { code: 'auth/operation-not-allowed' },
    ];

    for (const err of cases) {
      const idMsg = mapAuthError(err, 'id');
      const enMsg = mapAuthError(err, 'en');
      expect(idMsg.length).toBeGreaterThan(15);
      expect(enMsg.length).toBeGreaterThan(15);
      expect(idMsg).not.toContain('auth/');
      expect(enMsg).not.toContain('auth/');
    }
  });

  it('detects in-app WebViews and iOS Safari user agents accurately', () => {
    const igUa =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21E219 Instagram 324.0.0.0';
    const androidWvUa =
      'Mozilla/5.0 (Linux; Android 13; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36';
    const iosSafariUa =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
    const desktopChromeUa =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

    expect(isInAppWebViewUserAgent(igUa)).toBe(true);
    expect(isInAppWebViewUserAgent(androidWvUa)).toBe(true);
    expect(isInAppWebViewUserAgent(desktopChromeUa)).toBe(false);

    expect(isIosSafariOrWebKitUserAgent(iosSafariUa)).toBe(true);
    expect(isIosSafariOrWebKitUserAgent(desktopChromeUa)).toBe(false);

    expect(detectRedirectRequired(igUa, LOGIN_CONFIG.auth)).toBe(true);
    expect(detectRedirectRequired(iosSafariUa, LOGIN_CONFIG.auth)).toBe(true);
    expect(detectRedirectRequired(desktopChromeUa, LOGIN_CONFIG.auth)).toBe(false);
  });

  it('uses signInWithPopup on desktop and falls back to signInWithRedirect on popup-blocked', async () => {
    const fakeAuth = {} as Auth;
    const popupOk = vi.fn(async (_a: Auth, _p: AuthProvider) => ({}) as UserCredential);
    const redirectMock = vi.fn(async () => undefined as never);

    const outcomeOk = await signInWithGoogleSmart(fakeAuth, LOGIN_CONFIG, {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0.0.0 Safari/537.36',
      isStandalonePwa: false,
      signInWithPopupFn: popupOk,
      signInWithRedirectFn: redirectMock,
    });

    expect(outcomeOk).toBe('signed-in');
    expect(popupOk).toHaveBeenCalledTimes(1);
    expect(redirectMock).not.toHaveBeenCalled();

    const popupBlocked = vi.fn(async () => {
      throw Object.assign(new Error('Popup blocked'), { code: 'auth/popup-blocked' });
    });
    expect(shouldFallbackToRedirect({ code: 'auth/popup-blocked' })).toBe(true);

    const outcomeFallback = await signInWithGoogleSmart(fakeAuth, LOGIN_CONFIG, {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0.0.0 Safari/537.36',
      isStandalonePwa: false,
      signInWithPopupFn: popupBlocked,
      signInWithRedirectFn: redirectMock,
    });

    expect(outcomeFallback).toBe('redirected');
    expect(redirectMock).toHaveBeenCalledTimes(1);
  });

  it('prefers direct signInWithRedirect on iOS Safari and in-app browsers', async () => {
    const fakeAuth = {} as Auth;
    const popupMock = vi.fn(async () => ({}) as UserCredential);
    const redirectMock = vi.fn(async () => undefined as never);

    const outcome = await signInWithGoogleSmart(fakeAuth, LOGIN_CONFIG, {
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1',
      isStandalonePwa: false,
      signInWithPopupFn: popupMock,
      signInWithRedirectFn: redirectMock,
    });

    expect(outcome).toBe('redirected');
    expect(popupMock).not.toHaveBeenCalled();
    expect(redirectMock).toHaveBeenCalledTimes(1);
  });

  it('validates bilingual auth dictionary and non-sensitive consent storage lifecycle', () => {
    const idDict = getAuthDictionary('id');
    const enDict = getAuthDictionary('en');
    expect(idDict.googleButtonIdle).toBe('Masuk dengan Google');
    expect(enDict.googleButtonIdle).toBe('Sign in with Google');
    expect(idDict.consentAgeLabel(LOGIN_CONFIG.consent.minimumAge)).toContain(
      String(LOGIN_CONFIG.consent.minimumAge)
    );

    const mockMap = new Map<string, string>();
    Object.defineProperty(globalThis, 'window', {
      value: {
        sessionStorage: {
          setItem: (k: string, v: string) => mockMap.set(k, v),
          getItem: (k: string) => mockMap.get(k) ?? null,
          removeItem: (k: string) => mockMap.delete(k),
        },
      },
      configurable: true,
    });

    savePendingConsent({
      version: LOGIN_CONFIG.consent.version,
      minimumAge: LOGIN_CONFIG.consent.minimumAge,
      acceptedTermsAndPrivacy: true,
      confirmedMinimumAge: true,
      acceptedAtIso: '2026-04-01T00:00:00.000Z',
    });

    const loaded = loadPendingConsent(LOGIN_CONFIG.consent.version);
    expect(loaded?.acceptedTermsAndPrivacy).toBe(true);
    expect(loaded?.confirmedMinimumAge).toBe(true);
    expect(loadPendingConsent('other-version')).toBeNull();

    clearPendingConsent();
    expect(loadPendingConsent(LOGIN_CONFIG.consent.version)).toBeNull();
  });
});
