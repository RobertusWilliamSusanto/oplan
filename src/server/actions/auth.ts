'use server';

import { login, logout, logAuthFailure } from '@/server/auth';
import { loginSchema } from '@/validations/auth';
import { redirect } from 'next/navigation';

export interface LoginActionResult {
  success: boolean;
  error?: string;
}

/**
 * Server action untuk proses login pemilik.
 * Menegakkan penundaan waktu minimum >= 600 ms untuk semua jalur gagal guna mitigasi serangan timing.
 * Mengembalikan pesan kesalahan seragam "Password salah" untuk seluruh jenis kegagalan.
 */
export async function loginAction(
  _prevState: LoginActionResult | null,
  formData: FormData
): Promise<LoginActionResult> {
  const startTime = Date.now();
  const rawPassword = formData.get('password');

  const ensureMinDelay = async () => {
    const elapsed = Date.now() - startTime;
    if (elapsed < 600) {
      await new Promise((resolve) => setTimeout(resolve, 600 - elapsed));
    }
  };

  try {
    const parseResult = loginSchema.safeParse({ password: rawPassword });
    if (!parseResult.success) {
      logAuthFailure('bad_input');
      await ensureMinDelay();
      return { success: false, error: 'Password salah' };
    }

    const res = await login(parseResult.data.password);
    if (!res.success) {
      await ensureMinDelay();
      return { success: false, error: 'Password salah' };
    }
  } catch {
    logAuthFailure('unexpected');
    await ensureMinDelay();
    return { success: false, error: 'Password salah' };
  }

  // Berhasil: arahkan ke halaman utama "/"
  redirect('/');
}

/**
 * Server action untuk proses logout pemilik.
 */
export async function logoutAction(): Promise<void> {
  await logout();
  redirect('/');
}
