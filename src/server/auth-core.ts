import { verifyPassword } from './password';
import {
  createSessionToken,
  verifySessionToken,
  SESSION_TTL_SECONDS,
  type SessionPayload,
} from './session';

export type { SessionPayload };
export type UserSession = SessionPayload;

export const SESSION_COOKIE_NAME = 'oplan_session';
export {
  SESSION_TTL_SECONDS,
  loginWithStore as handleLogin,
  logoutWithStore as handleLogout,
  getSessionWithStore as handleGetSession,
};

export type AuthFailureReason =
  | 'env_missing'
  | 'bad_input'
  | 'bad_password'
  | 'cookie_error'
  | 'unexpected';

export function logAuthFailure(reason: AuthFailureReason): void {
  console.warn(`[auth] login_failed: ${reason}`);
}

export interface CookieStoreInterface {
  get(name: string): { value: string } | undefined;
  set(name: string, value: string, options?: unknown): void;
  delete(name: string): void;
}

/**
 * Memvalidasi kredensial password pemilik terhadap hash di environment variable OWNER_PASSWORD_HASH.
 * Bersifat fail-closed: mengembalikan false jika environment variable tidak disetel atau format salah.
 */
export async function validateCredentials(password: string): Promise<boolean> {
  const storedHash = process.env.OWNER_PASSWORD_HASH;
  if (!storedHash) {
    return false;
  }
  return await verifyPassword(password, storedHash);
}

/**
 * Fungsi inti login yang menerima cookie store secara eksplisit.
 * Murni kriptografi dan manipulasi store tanpa ketergantungan pada runtime Next.js.
 * Bersifat fail-closed jika kredensial atau secret belum dikonfigurasi.
 */
export async function loginWithStore(
  password: string,
  cookieStore: CookieStoreInterface
): Promise<{ success: boolean; reason?: AuthFailureReason; error?: string }> {
  try {
    if (typeof password !== 'string' || password.length === 0 || password.length > 256) {
      logAuthFailure('bad_input');
      return {
        success: false,
        reason: 'bad_input',
        error: 'Kata sandi tidak valid',
      };
    }

    const passwordHash = process.env.OWNER_PASSWORD_HASH;
    const sessionSecret = process.env.SESSION_SECRET;

    if (!passwordHash || !sessionSecret || sessionSecret.length < 32) {
      logAuthFailure('env_missing');
      return {
        success: false,
        reason: 'env_missing',
        error: 'Konfigurasi autentikasi server belum lengkap atau tidak valid',
      };
    }

    const isValid = await verifyPassword(password, passwordHash);
    if (!isValid) {
      logAuthFailure('bad_password');
      return {
        success: false,
        reason: 'bad_password',
        error: 'Kata sandi tidak valid',
      };
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    const payload: SessionPayload = {
      sub: 'owner',
      iat: nowSeconds,
      exp: nowSeconds + SESSION_TTL_SECONDS,
    };

    const token = await createSessionToken(payload, sessionSecret);

    try {
      cookieStore.set(SESSION_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: process.env.NODE_ENV === 'production',
        maxAge: SESSION_TTL_SECONDS,
      });
    } catch {
      logAuthFailure('cookie_error');
      return {
        success: false,
        reason: 'cookie_error',
        error: 'Gagal mengatur cookie sesi',
      };
    }

    return { success: true };
  } catch {
    logAuthFailure('unexpected');
    return {
      success: false,
      reason: 'unexpected',
      error: 'Terjadi kesalahan sistem saat memproses login',
    };
  }
}

/**
 * Fungsi inti logout yang menerima cookie store secara eksplisit.
 */
export async function logoutWithStore(cookieStore: CookieStoreInterface): Promise<void> {
  try {
    cookieStore.delete(SESSION_COOKIE_NAME);
  } catch {
    // Fail-safe
  }
}

/**
 * Fungsi inti verifikasi sesi yang menerima cookie store secara eksplisit.
 */
export async function getSessionWithStore(
  cookieStore: CookieStoreInterface
): Promise<SessionPayload | null> {
  try {
    const sessionSecret = process.env.SESSION_SECRET;
    if (!sessionSecret || sessionSecret.length < 32) {
      return null;
    }

    const cookie = cookieStore.get(SESSION_COOKIE_NAME);
    if (!cookie || !cookie.value) {
      return null;
    }

    return await verifySessionToken(cookie.value, sessionSecret);
  } catch {
    return null;
  }
}
