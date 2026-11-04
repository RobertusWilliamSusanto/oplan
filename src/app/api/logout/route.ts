import type { NextRequest } from 'next/server';
import { logout } from '@/server/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest): Promise<Response> {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  const secFetchSite = request.headers.get('sec-fetch-site');

  // Validasi Origin jika ada
  if (origin !== null) {
    if (origin === 'null') {
      return new Response('Forbidden', { status: 403 });
    }
    let originHost: string;
    try {
      const parsedUrl = new URL(origin);
      originHost = parsedUrl.host;
    } catch {
      return new Response('Forbidden', { status: 403 });
    }

    if (!host || originHost.toLowerCase() !== host.toLowerCase()) {
      return new Response('Forbidden', { status: 403 });
    }
  }

  // Validasi Sec-Fetch-Site jika ada
  if (secFetchSite !== null) {
    if (secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
      return new Response('Forbidden', { status: 403 });
    }
  }

  // Panggil logout dari server/auth
  await logout();

  const headers = new Headers();
  headers.set('Location', '/');
  headers.set('Cache-Control', 'no-store');

  return new Response(null, {
    status: 303,
    headers,
  });
}
