export interface UserSession {
  userId: string;
  email: string;
}

/**
 * Mengambil dan memverifikasi sesi aktif user dari HTTP-only cookie.
 * Mengembalikan null secara fail-closed selama rute auth belum diimplementasikan.
 */
export async function getSession(): Promise<UserSession | null> {
  return null;
}
