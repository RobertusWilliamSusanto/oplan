import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { verifySessionToken } from './server/session';

/**
 * Satu helper untuk menyematkan header keamanan ke seluruh jenis respons (next, rewrite, redirect).
 */
function applySecurityHeaders(response: NextResponse, pathname: string): NextResponse {
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');

  if (pathname.startsWith('/login') || pathname.startsWith('/owner')) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }

  return response;
}

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const cookie = request.cookies.get('oplan_session')?.value;
  const secret = process.env.SESSION_SECRET;

  // Jalur tanpa cookie tidak boleh melakukan kerja kripto
  let isOwner = false;
  if (cookie && secret && secret.length >= 32) {
    const payload = await verifySessionToken(cookie, secret);
    isOwner = payload !== null && payload.sub === 'owner';
  }

  // Aturan 1: Akses ke /owner tanpa sesi pemilik sah -> 307 redirect ke /login
  if (pathname.startsWith('/owner')) {
    if (!isOwner) {
      const loginUrl = new URL('/login', request.url);
      const res = NextResponse.redirect(loginUrl, 307);
      return applySecurityHeaders(res, pathname);
    }
    const res = NextResponse.next();
    res.headers.set('Cache-Control', 'private, no-cache, no-store, max-age=0, must-revalidate');
    return applySecurityHeaders(res, pathname);
  }

  // Aturan 2: Akses ke /login dengan sesi pemilik sah -> redirect ke /
  if (pathname.startsWith('/login')) {
    if (isOwner) {
      const rootUrl = new URL('/', request.url);
      const res = NextResponse.redirect(rootUrl);
      return applySecurityHeaders(res, pathname);
    }
    const res = NextResponse.next();
    return applySecurityHeaders(res, pathname);
  }

  // Aturan 3: Akses ke root "/" dengan sesi pemilik sah -> rewrite internal ke /owner
  if (pathname === '/') {
    if (isOwner) {
      const ownerUrl = new URL('/owner', request.url);
      const res = NextResponse.rewrite(ownerUrl);
      res.headers.set('Cache-Control', 'private, no-cache, no-store, max-age=0, must-revalidate');
      return applySecurityHeaders(res, pathname);
    }
    const res = NextResponse.next();
    return applySecurityHeaders(res, pathname);
  }

  const res = NextResponse.next();
  return applySecurityHeaders(res, pathname);
}

export const config = {
  matcher: [
    {
      source: '/',
      has: [{ type: 'cookie', key: 'oplan_session' }],
    },
    '/login',
    '/owner',
    '/owner/:path*',
  ],
};
