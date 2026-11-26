export interface CallableAuthRequestLike {
  auth?: {
    uid: string;
    token?: {
      email_verified?: boolean;
      firebase?: { sign_in_provider?: string };
    } & Record<string, unknown>;
  } | null;
}

export interface VerifiedCallableAuth {
  uid: string;
  signInProvider: string | null;
  emailVerified: boolean;
}

export class CallableAuthError extends Error {
  readonly code: 'unauthenticated' | 'permission-denied';
  readonly httpErrorCode: { canonicalName: string; status: number };

  constructor(code: 'unauthenticated' | 'permission-denied', message: string) {
    super(message);
    this.name = 'HttpsError';
    this.code = code;
    this.httpErrorCode =
      code === 'unauthenticated'
        ? { canonicalName: 'UNAUTHENTICATED', status: 401 }
        : { canonicalName: 'PERMISSION_DENIED', status: 403 };
  }
}

function createAuthError(
  code: 'unauthenticated' | 'permission-denied',
  message: string
): Error {
  try {
    // Memuat HttpsError asli saat berjalan di runtime Cloud Functions Node.js tanpa memaksa bundler klien mengimpor firebase-functions.
    const nodeRequire = Function('return typeof require === "function" ? require : null')() as
      | ((id: string) => { HttpsError?: new (c: string, m: string) => Error })
      | null;
    if (typeof nodeRequire === 'function') {
      const mod = nodeRequire('firebase-functions/v2/https');
      if (mod?.HttpsError) {
        return new mod.HttpsError(code, message);
      }
    }
  } catch {
    // Fallback bersih untuk environment test/client yang tidak memasang firebase-functions
  }
  return new CallableAuthError(code, message);
}

/**
 * Memastikan pemanggil Cloud Function sensitif memakai token Google Sign-In yang valid.
 * Pada Firebase Emulator lokal (FUNCTIONS_EMULATOR=true), akun uji Emulator tetap diizinkan
 * agar pengujian integrasi lokal tidak terputus.
 */
export function requireGoogleAuth(request: CallableAuthRequestLike): VerifiedCallableAuth {
  if (!request.auth) {
    throw createAuthError('unauthenticated', 'Silakan masuk dengan akun Google terlebih dahulu.');
  }

  const isEmulator =
    process.env.FUNCTIONS_EMULATOR === 'true' ||
    Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST);

  const token = (request.auth.token || {}) as {
    email_verified?: boolean;
    firebase?: { sign_in_provider?: string };
  };
  const signInProvider = token.firebase?.sign_in_provider || null;
  const emailVerified = token.email_verified === true;

  if (!isEmulator) {
    if (signInProvider !== 'google.com') {
      throw createAuthError(
        'permission-denied',
        'Akses fitur ini memerlukan akun Google Sign-In yang sah.'
      );
    }
    if (!emailVerified) {
      throw createAuthError(
        'permission-denied',
        'Email akun Google harus terverifikasi sebelum melanjutkan.'
      );
    }
  }

  return {
    uid: request.auth.uid,
    signInProvider,
    emailVerified,
  };
}
