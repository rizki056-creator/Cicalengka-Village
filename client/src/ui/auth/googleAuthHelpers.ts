import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  type Auth,
  type AuthProvider,
  type UserCredential,
} from 'firebase/auth';
import type { LoginConfig } from '../../config/loginConfig';

export interface AuthRuntimeDeps {
  signInWithPopupFn?: (auth: Auth, provider: AuthProvider) => Promise<UserCredential>;
  signInWithRedirectFn?: (auth: Auth, provider: AuthProvider) => Promise<never>;
  userAgent?: string;
  isStandalonePwa?: boolean;
}

export type GoogleSignInOutcome = 'signed-in' | 'redirected';

export function isInAppWebViewUserAgent(ua: string): boolean {
  if (!ua) return false;
  return (
    /FBAN|FBAV|Instagram|Line\/|TikTok|BytedanceWebview|Musical_ly|MicroMessenger|Snapchat|KAKAOTALK|WhatsApp/i.test(
      ua
    ) ||
    /; wv\)/i.test(ua)
  );
}

export function isIosSafariOrWebKitUserAgent(ua: string): boolean {
  if (!ua) return false;
  const isIosDevice = /iPad|iPhone|iPod/i.test(ua);
  if (!isIosDevice) return false;
  const isThirdPartyIosBrowser = /CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  return !isThirdPartyIosBrowser;
}

export function detectRedirectRequired(
  userAgent: string,
  authCfg: LoginConfig['auth'],
  isStandalonePwa = false
): boolean {
  if (!authCfg.enableRedirectFallback) return false;
  if (authCfg.preferRedirectOnInAppWebView && isInAppWebViewUserAgent(userAgent)) {
    return true;
  }
  if (authCfg.preferRedirectOnIosSafari && (isIosSafariOrWebKitUserAgent(userAgent) || isStandalonePwa)) {
    return true;
  }
  return false;
}

export function shouldFallbackToRedirect(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = String((err as { code?: unknown }).code || '').toLowerCase();
  return (
    code.includes('popup-blocked') ||
    code.includes('operation-not-supported-in-this-environment')
  );
}

export function createGoogleAuthProvider(promptSelectAccount = true): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.addScope('profile');
  provider.addScope('email');
  if (promptSelectAccount) {
    provider.setCustomParameters({ prompt: 'select_account' });
  }
  return provider;
}

export async function signInWithGoogleSmart(
  authInstance: Auth,
  config: LoginConfig,
  deps: AuthRuntimeDeps = {}
): Promise<GoogleSignInOutcome> {
  const ua =
    deps.userAgent ??
    (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const standalone =
    deps.isStandalonePwa ??
    (typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches);

  const popupFn = deps.signInWithPopupFn ?? signInWithPopup;
  const redirectFn = deps.signInWithRedirectFn ?? signInWithRedirect;
  const provider = createGoogleAuthProvider(config.auth.promptSelectAccount);

  if (detectRedirectRequired(ua, config.auth, standalone)) {
    await redirectFn(authInstance, provider);
    return 'redirected';
  }

  try {
    await popupFn(authInstance, provider);
    return 'signed-in';
  } catch (err) {
    if (config.auth.enableRedirectFallback && shouldFallbackToRedirect(err)) {
      await redirectFn(authInstance, provider);
      return 'redirected';
    }
    throw err;
  }
}
