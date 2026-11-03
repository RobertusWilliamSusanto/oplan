import {
  loginWithStore,
  logoutWithStore,
  getSessionWithStore,
  validateCredentials,
  logAuthFailure,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  type CookieStoreInterface,
  type SessionPayload,
  type UserSession,
  type AuthFailureReason,
} from './auth-core';

export {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  validateCredentials,
  logAuthFailure,
};
export type { SessionPayload, UserSession, AuthFailureReason };

/**
 * Handler login pemilik untuk rute aplikasi dan Server Actions.
 * Mengonsumsi cookies() dari 'next/headers' secara internal.
 */
export async function login(
  password: string
): Promise<{ success: boolean; reason?: AuthFailureReason; error?: string }> {
  try {
    const { cookies } = await import('next/headers');
    const cookieStore = (await cookies()) as unknown as CookieStoreInterface;
    return await loginWithStore(password, cookieStore);
  } catch {
    logAuthFailure('cookie_error');
    return {
      success: false,
      reason: 'cookie_error',
      error: 'Gagal mengakses konteks penyimpanan sesi cookie',
    };
  }
}

/**
 * Handler logout pemilik untuk rute aplikasi dan Server Actions.
 * Menghapus cookie sesi melalui cookies() dari 'next/headers'.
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
 * Handler pembacaan sesi aktif pemilik untuk Server Components dan Server Actions.
 * Mengembalikan SessionPayload jika terautentikasi, atau null secara fail-closed.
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
