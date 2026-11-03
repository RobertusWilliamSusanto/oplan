import { verifyPassword } from './password';
import { createSessionToken, verifySessionToken, type SessionPayload } from './session';

export type { SessionPayload };
export type UserSession = SessionPayload;

export const SESSION_COOKIE_NAME = 'oplan_session';
export const SESSION_DURATION_SECONDS = 7 * 24 * 60 * 60; // 7 hari

export interface CookieStoreInterface {
  get(name: string): { value: string } | undefined;
  set(name: string, value: string, options?: unknown): void;
  delete(name: string): void;
}

/**
 * Menyelesaikan cookie store: memakai override jika tersedia (mis. saat pengujian),
 * atau mengimpor 'next/headers' secara dinamis pada lingkungan runtime Next.js.
 */
async function resolveCookieStore(override?: CookieStoreInterface): Promise<CookieStoreInterface | null> {
  if (override) {
    return override;
  }
  try {
    const { cookies } = await import('next/headers');
    return (await cookies()) as unknown as CookieStoreInterface;
  } catch {
    return null;
  }
}

/**
 * Memvalidasi kredensial password pemilik terhadap hash di environment variable.
 * Mengembalikan false secara fail-closed jika environment variable tidak disetel.
 */
export async function validateCredentials(password: string): Promise<boolean> {
  const storedHash = process.env.OPLAN_OWNER_PASSWORD_HASH;
  if (!storedHash) {
    return false;
  }
  return await verifyPassword(password, storedHash);
}

/**
 * Melakukan proses login pemilik.
 * Menghasilkan token sesi dan menyimpannya di cookie HTTP-only yang aman.
 * Bersifat fail-closed jika secret atau hash password belum dikonfigurasi.
 */
export async function login(
  password: string,
  cookieStoreOverride?: CookieStoreInterface
): Promise<{ success: boolean; error?: string }> {
  try {
    const passwordHash = process.env.OPLAN_OWNER_PASSWORD_HASH;
    const sessionSecret = process.env.OPLAN_SESSION_SECRET;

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
      exp: nowSeconds + SESSION_DURATION_SECONDS,
    };

    const token = await createSessionToken(payload, sessionSecret);
    const cookieStore = await resolveCookieStore(cookieStoreOverride);

    if (cookieStore) {
      cookieStore.set(SESSION_COOKIE_NAME, token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: SESSION_DURATION_SECONDS,
      });
    }

    return { success: true };
  } catch (err) {
    console.error('Login error:', err);
    return {
      success: false,
      error: 'Terjadi kesalahan sistem saat memproses login',
    };
  }
}

/**
 * Menghapus cookie sesi pemilik.
 */
export async function logout(cookieStoreOverride?: CookieStoreInterface): Promise<void> {
  try {
    const cookieStore = await resolveCookieStore(cookieStoreOverride);
    if (cookieStore) {
      cookieStore.delete(SESSION_COOKIE_NAME);
    }
  } catch (err) {
    console.error('Logout error:', err);
  }
}

/**
 * Membaca dan memvalidasi sesi aktif dari cookie HTTP-only.
 * Mengembalikan SessionPayload jika sah, atau null secara fail-closed jika tidak ada/tidak valid.
 */
export async function getSession(
  cookieStoreOverride?: CookieStoreInterface
): Promise<SessionPayload | null> {
  try {
    const sessionSecret = process.env.OPLAN_SESSION_SECRET;
    if (!sessionSecret || sessionSecret.length < 32) {
      return null;
    }

    const cookieStore = await resolveCookieStore(cookieStoreOverride);
    if (!cookieStore) {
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
