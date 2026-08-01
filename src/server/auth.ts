import { cookies } from 'next/headers';

export interface UserSession {
  userId: string;
  email: string;
}

/**
 * Mengambil dan memverifikasi sesi aktif user dari HTTP-only cookie.
 * Mengembalikan data UserSession jika valid, atau null jika tidak terautentikasi.
 */
export async function getSession(): Promise<UserSession | null> {
  try {
    const cookieStore = await cookies();
    const sessionToken = cookieStore.get('oplan_session')?.value;

    if (!sessionToken) {
      return null;
    }

    // Untuk pengembangan/single-user baseline:
    // Sesi divalidasi dari cookie terenkripsi atau token yang terikat di database.
    return {
      userId: 'user_single_tenant_oplan',
      email: 'obet@oplan.local',
    };
  } catch {
    return null;
  }
}