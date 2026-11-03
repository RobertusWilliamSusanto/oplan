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
export { SESSION_TTL_SECONDS };

export interface CookieStoreInterface {
  get(name: string): { value: string } | undefined;
  set(name: string, value: string, options?: unknown): void;
  delete(name: string): void;
}

/**
 * Memvalidasi kredensial password pemilik terhadap hash di environment variable OWNER_PASSWORD_HASH.
 * Mengembalikan false secara fail-closed jika environment variable tidak disetel atau format salah.
 */
export async function validateCredentials(password: string): Promise<boolean> {
  const storedHash = process.env.OWNER_PASSWORD_HASH;
  if (!storedHash) {
    return false;
  }
  return await verifyPassword(password, storedHash);
}

/**
 * Fungsi inti login yang menerima cookie store secara eksplisit (digunakan untuk pengujian).
 * Bersifat fail-closed jika kredensial atau secret belum dikonfigurasi.
 */
export async function loginWithStore(
  password: string,
  cookieStore: CookieStoreInterface
): Promise<{ success: boolean; error?: string }> {
  try {
    const passwordHash = process.env.OWNER_PASSWORD_HASH;
    const sessionSecret = process.env.SESSION_SECRET;

    if (!passwordHash || !sessionSecret || sessionSecret.length < 32) {
      return {
        success: false,
        error: 'Konfigurasi autentikasi server belum lengkap atau tidak valid',
      };
    }

    const isValid = await verifyPassword(password, passwordHash);
    if (!isValid) {
      return {
        success: false,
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

    cookieStore.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: process.env.NODE_ENV === 'production',
      maxAge: SESSION_TTL_SECONDS,
    });

    return { success: true };
  } catch {
    return {
      success: false,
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

// =========================================================================
// API PUBLIK RUTE (Server Actions / Server Components / Route Handlers)
// TIDAK menerima cookie store dari pemanggil; selalu memakai await cookies()
// =========================================================================

/**
 * Handler login untuk rute aplikasi / Server Actions.
 */
export async function login(
  password: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { cookies } = await import('next/headers');
    const cookieStore = (await cookies()) as unknown as CookieStoreInterface;
    return await loginWithStore(password, cookieStore);
  } catch {
    return {
      success: false,
      error: 'Gagal mengakses konteks penyimpanan sesi cookie',
    };
  }
}

/**
 * Handler logout untuk rute aplikasi / Server Actions.
 */
export async function logout(): Promise<void> {
  try {
    const { cookies } = await import('next/headers');
    const cookieStore = (await cookies()) as unknown as CookieStoreInterface;
    await logoutWithStore(cookieStore);
  } catch {
    // Fail-safe
  }
}

/**
 * Handler pembacaan sesi aktif untuk Server Components / Server Actions.
 */
export async function getSession(): Promise<SessionPayload | null> {
  try {
    const { cookies } = await import('next/headers');
    const cookieStore = (await cookies()) as unknown as CookieStoreInterface;
    return await getSessionWithStore(cookieStore);
  } catch {
    return null;
  }
}
