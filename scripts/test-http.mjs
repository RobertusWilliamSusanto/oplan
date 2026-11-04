import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { register } from 'node:module';

if (!fs.existsSync(path.resolve('.next'))) {
  console.error('\n❌ Direktori .next belum dibangun. Jalankan "npm run build" terlebih dahulu sebelum menjalankan test:http.\n');
  process.exit(1);
}

register(new URL('./ts-resolver.mjs', import.meta.url));

const { hashPassword } = await import('../src/server/password.ts');
const { createSessionToken, SESSION_TTL_SECONDS } = await import('../src/server/session.ts');
const { SESSION_COOKIE_NAME } = await import('../src/server/auth-core.ts');
const { UI_STRINGS } = await import('../src/lib/ui-strings.ts');

function extractFormFields(html) {
  const hiddenInputs = [];
  const inputRegex = /<input\s+([^>]*type=["']hidden["'][^>]*)>/gi;
  let match;
  while ((match = inputRegex.exec(html)) !== null) {
    const tag = match[1];
    const nameMatch = tag.match(/name=["']([^"']+)["']/i);
    const valMatch = tag.match(/value=["']([^"']*)["']/i);
    if (nameMatch) {
      const name = nameMatch[1];
      const val = valMatch ? valMatch[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>') : '';
      hiddenInputs.push({ name, value: val });
    }
  }
  return hiddenInputs;
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

function startNextServer(env, port) {
  const nextBin = path.resolve('node_modules/next/dist/bin/next');
  const proc = spawn(process.execPath, [nextBin, 'start', '-p', String(port)], {
    env: { ...process.env, ...env, PORT: String(port) },
    stdio: 'pipe',
  });

  return proc;
}

function killProcess(proc) {
  if (!proc || proc.killed) return;
  try {
    proc.kill('SIGTERM');
  } catch {}
  if (process.platform === 'win32' && proc.pid) {
    try {
      spawn('taskkill', ['/pid', String(proc.pid), '/f', '/t'], { stdio: 'ignore' });
    } catch {}
  }
}

async function waitForServerReady(port, timeoutMs = 15000) {
  const startTime = Date.now();
  while (Date.now() - startTime < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/`, { redirect: 'manual' });
      if (res.status === 200 || res.status === 307) {
        return;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Server pada port ${port} tidak siap dalam ${timeoutMs}ms`);
}

describe('Pengujian HTTP End-to-End & Invarian Proxy OPlan (L4-e)', async () => {
  const TEST_PASSWORD = 'super-secret-http-password-test-123!';
  const TEST_SECRET = 'random-ephemeral-session-secret-for-http-tests-32';
  let TEST_HASH = '';
  let validToken = '';
  let expiredToken = '';
  let tamperedToken = '';

  let portServerA = 0;
  let procServerA = null;

  let portServerB = 0;
  let procServerB = null;

  before(async () => {
    // 1. Buat hash cepat untuk pengujian (N=16384, r=8, p=1)
    TEST_HASH = await hashPassword(TEST_PASSWORD, { N: 16384, r: 8, p: 1 });

    // 2. Buat token valid (TTL 14 hari)
    const now = Math.floor(Date.now() / 1000);
    const validPayload = {
      sub: 'owner',
      iat: now,
      exp: now + SESSION_TTL_SECONDS,
    };
    validToken = await createSessionToken(validPayload, TEST_SECRET);

    // 3. Buat token kedaluwarsa (iat & exp di masa lampau)
    const pastTime = Math.floor(Date.now() / 1000) - 10000;
    const expiredPayload = { sub: 'owner', iat: pastTime - 3600, exp: pastTime };
    const expiredPayloadB64 = Buffer.from(JSON.stringify(expiredPayload)).toString('base64url');
    const expiredSig = crypto.createHmac('sha256', TEST_SECRET).update(expiredPayloadB64).digest('base64url');
    expiredToken = `${expiredPayloadB64}.${expiredSig}`;

    // 4. Buat token yang di-tamper 1 karakter pada signature
    const parts = validToken.split('.');
    const lastChar = parts[1].slice(-1);
    const replacementChar = lastChar === 'a' ? 'b' : 'a';
    tamperedToken = `${parts[0]}.${parts[1].slice(0, -1)}${replacementChar}`;

    // 5. Jalankan Server A (dengan env autentikasi lengkap)
    portServerA = await getFreePort();
    procServerA = startNextServer(
      {
        OWNER_PASSWORD_HASH: TEST_HASH,
        SESSION_SECRET: TEST_SECRET,
      },
      portServerA
    );
    await waitForServerReady(portServerA);

    // 6. Jalankan Server B (tanpa env autentikasi: fail-closed)
    portServerB = await getFreePort();
    procServerB = startNextServer(
      {
        OWNER_PASSWORD_HASH: '',
        SESSION_SECRET: '',
      },
      portServerB
    );
    await waitForServerReady(portServerB);
  });

  after(() => {
    killProcess(procServerA);
    killProcess(procServerB);
  });

  it('1. GET / tanpa cookie mengembalikan status 200 dan teks penanda Mode Demo', async () => {
    const res = await fetch(`http://127.0.0.1:${portServerA}/`, { redirect: 'manual' });
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes('Mode Demo'), 'Harus memuat teks Mode Demo');
    assert.ok(!html.includes('Mode Pribadi'), 'Tidak boleh memuat Mode Pribadi');
    assert.ok(!html.includes('href="/login"'), 'Rute "/" tanpa cookie dilarang memuat tautan ke /login');
  });

  it('2. GET /owner tanpa cookie mengembalikan status 307 temporary redirect ke /login', async () => {
    const res = await fetch(`http://127.0.0.1:${portServerA}/owner`, { redirect: 'manual' });
    assert.equal(res.status, 307);
    const location = res.headers.get('location') || '';
    assert.ok(location.endsWith('/login'), `Header Location (${location}) harus mengarah ke /login`);
  });

  it('3. GET / dengan cookie sesi valid mengembalikan status 200, rewrite internal ke /owner (memuat Mode Pribadi), dan URL klien tetap /', async () => {
    const res = await fetch(`http://127.0.0.1:${portServerA}/`, {
      headers: { Cookie: `${SESSION_COOKIE_NAME}=${validToken}` },
      redirect: 'manual',
    });
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes('Mode Pribadi'), 'Harus memuat teks Mode Pribadi dari /owner');
    assert.ok(!html.includes('Mode Demo'), 'Tidak boleh memuat teks Mode Demo');
  });

  it('4. GET / dengan cookie sesi di-tamper 1 karakter mengembalikan status 200 dan konten Mode Demo', async () => {
    const res = await fetch(`http://127.0.0.1:${portServerA}/`, {
      headers: { Cookie: `${SESSION_COOKIE_NAME}=${tamperedToken}` },
      redirect: 'manual',
    });
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes('Mode Demo'), 'Cookie tampered harus fail-closed ke Mode Demo');
    assert.ok(!html.includes('Mode Pribadi'), 'Tidak boleh memuat Mode Pribadi');
  });

  it('5. GET / dengan cookie sesi kedaluwarsa mengembalikan status 200 dan konten Mode Demo', async () => {
    const res = await fetch(`http://127.0.0.1:${portServerA}/`, {
      headers: { Cookie: `${SESSION_COOKIE_NAME}=${expiredToken}` },
      redirect: 'manual',
    });
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes('Mode Demo'), 'Cookie expired harus fail-closed ke Mode Demo');
    assert.ok(!html.includes('Mode Pribadi'), 'Tidak boleh memuat Mode Pribadi');
  });

  it('6. Header Cache-Control pada respons rewrite /owner memuat private, no-cache, no-store, max-age=0, must-revalidate', async () => {
    const res = await fetch(`http://127.0.0.1:${portServerA}/`, {
      headers: { Cookie: `${SESSION_COOKIE_NAME}=${validToken}` },
      redirect: 'manual',
    });
    const cc = res.headers.get('cache-control') || '';
    assert.ok(cc.includes('no-store'), 'Harus menyertakan no-store');
    assert.ok(cc.includes('no-cache'), 'Harus menyertakan no-cache');
    assert.ok(cc.includes('private'), 'Harus menyertakan private');
    assert.ok(cc.includes('must-revalidate'), 'Harus menyertakan must-revalidate');
    assert.ok(cc.includes('max-age=0'), 'Harus menyertakan max-age=0');
  });

  it('7. Security headers ada di semua respons (next, rewrite, redirect)', async () => {
    const endpoints = [
      { url: `http://127.0.0.1:${portServerA}/`, cookie: '', expectNoRobots: true },
      { url: `http://127.0.0.1:${portServerA}/owner`, cookie: '', expectNoRobots: false },
      { url: `http://127.0.0.1:${portServerA}/login`, cookie: '', expectNoRobots: false },
      { url: `http://127.0.0.1:${portServerA}/`, cookie: `${SESSION_COOKIE_NAME}=${validToken}`, expectNoRobots: false },
    ];

    for (const ep of endpoints) {
      const headers = ep.cookie ? { Cookie: ep.cookie } : {};
      const res = await fetch(ep.url, { headers, redirect: 'manual' });

      assert.equal(res.headers.get('x-frame-options'), 'DENY');
      assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
      assert.equal(
        res.headers.get('permissions-policy'),
        'geolocation=(), microphone=(), camera=()'
      );

      if (ep.url.includes('/login') || ep.url.includes('/owner')) {
        assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow');
      } else if (ep.expectNoRobots) {
        assert.equal(res.headers.get('x-robots-tag'), null, 'Rute "/" publik tanpa cookie dilarang memuat X-Robots-Tag');
      }
    }
  });

  it('7b. Akses /login dengan sesi valid me-redirect ke /', async () => {
    const res = await fetch(`http://127.0.0.1:${portServerA}/login`, {
      headers: { Cookie: `${SESSION_COOKIE_NAME}=${validToken}` },
      redirect: 'manual',
    });
    assert.equal(res.status, 307);
    const loc = res.headers.get('location') || '';
    assert.ok(loc.endsWith('/'), `Harus diarahkan ke root: ${loc}`);
  });

  it('8. Uji fail-closed: server tanpa env autentikasi tetap melayani / sebagai Mode Demo dan menolak login HTTP', async () => {
    const res = await fetch(`http://127.0.0.1:${portServerB}/`, { redirect: 'manual' });
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes('Mode Demo'), 'Tanpa env harus tetap melayani Mode Demo');

    // Akses /owner tetap 307 ke /login
    const resOwner = await fetch(`http://127.0.0.1:${portServerB}/owner`, { redirect: 'manual' });
    assert.equal(resOwner.status, 307);

    // Upaya login via HTTP POST pada server B tanpa env harus ditolak secara fail-closed
    const getLoginRes = await fetch(`http://127.0.0.1:${portServerB}/login`);
    assert.equal(getLoginRes.status, 200);
    const getLoginHtml = await getLoginRes.text();
    const hiddenInputs = extractFormFields(getLoginHtml);

    const fd = new FormData();
    for (const h of hiddenInputs) {
      fd.append(h.name, h.value);
    }
    fd.append('password', TEST_PASSWORD);

    const postRes = await fetch(`http://127.0.0.1:${portServerB}/login`, {
      method: 'POST',
      body: fd,
      redirect: 'manual',
    });

    assert.equal(postRes.status, 200);
    const postHtml = await postRes.text();
    assert.ok(postHtml.includes('Password salah'), 'Harus menampilkan pesan kegagalan');
    const setCookie = postRes.headers.get('set-cookie') || '';
    assert.ok(!setCookie.includes('oplan_session='), 'Dilarang mengatur cookie sesi pada server tanpa env');
  });

  it('9. Buktikan hidrasi bersih: SSR HTML /owner memuat string loading dan TIDAK memuat string state kosong', async () => {
    // Ambil SSR HTML dari /owner dengan cookie sesi valid
    const res = await fetch(`http://127.0.0.1:${portServerA}/owner`, {
      headers: { Cookie: `${SESSION_COOKIE_NAME}=${validToken}` },
      redirect: 'manual',
    });
    assert.equal(res.status, 200);
    const html = await res.text();

    assert.ok(html.includes(UI_STRINGS.LOADING_REAL), `SSR HTML harus memuat teks loading "${UI_STRINGS.LOADING_REAL}"`);
    assert.ok(!html.includes(UI_STRINGS.EMPTY_TODAY), `SSR HTML dilarang memuat state kosong "${UI_STRINGS.EMPTY_TODAY}"`);
    assert.ok(!html.includes(UI_STRINGS.EMPTY_FILTER_RANGE), `SSR HTML dilarang memuat state kosong "${UI_STRINGS.EMPTY_FILTER_RANGE}"`);
  });

  it('10. Server action login & logout HTTP sungguhan: alur lengkap via POST multipart/form-data', async () => {
    // 10a. Login dengan password salah via HTTP POST
    const getLoginRes = await fetch(`http://127.0.0.1:${portServerA}/login`);
    assert.equal(getLoginRes.status, 200);
    const getLoginHtml = await getLoginRes.text();
    const loginHiddenInputs = extractFormFields(getLoginHtml);

    const fdWrong = new FormData();
    for (const h of loginHiddenInputs) {
      fdWrong.append(h.name, h.value);
    }
    fdWrong.append('password', 'wrong-password-1234');

    const startWrong = Date.now();
    const postWrongRes = await fetch(`http://127.0.0.1:${portServerA}/login`, {
      method: 'POST',
      body: fdWrong,
      redirect: 'manual',
    });
    const elapsedWrong = Date.now() - startWrong;

    assert.equal(postWrongRes.status, 200);
    assert.ok(elapsedWrong >= 590, `Waktu respons password salah (${elapsedWrong}ms) harus >= 600ms`);
    const postWrongHtml = await postWrongRes.text();
    assert.ok(postWrongHtml.includes('Password salah'), 'Respons harus memuat pesan "Password salah"');
    const wrongSetCookie = postWrongRes.headers.get('set-cookie') || '';
    assert.ok(!wrongSetCookie.includes('oplan_session='), 'Password salah dilarang menghasilkan cookie oplan_session');

    // 10b. Login dengan password benar via HTTP POST
    const fdCorrect = new FormData();
    for (const h of loginHiddenInputs) {
      fdCorrect.append(h.name, h.value);
    }
    fdCorrect.append('password', TEST_PASSWORD);

    const postCorrectRes = await fetch(`http://127.0.0.1:${portServerA}/login`, {
      method: 'POST',
      body: fdCorrect,
      redirect: 'manual',
    });

    // Server action redirect mengembalikan HTTP 303 ke "/"
    assert.equal(postCorrectRes.status, 303);
    const location = postCorrectRes.headers.get('location') || '';
    assert.ok(location.endsWith('/'), `Header Location (${location}) harus mengarah ke "/"`);

    const setCookies = postCorrectRes.headers.getSetCookie
      ? postCorrectRes.headers.getSetCookie()
      : [postCorrectRes.headers.get('set-cookie') || ''];
    const sessionCookieStr = setCookies.find((c) => c.startsWith('oplan_session=')) || '';
    assert.ok(sessionCookieStr.length > 0, 'Set-Cookie harus memuat oplan_session');

    // Verifikasi atribut cookie lengkap
    assert.ok(/;\s*HttpOnly/i.test(sessionCookieStr), 'Cookie harus memiliki atribut HttpOnly');
    assert.ok(/;\s*SameSite=Lax/i.test(sessionCookieStr), 'Cookie harus memiliki atribut SameSite=Lax');
    assert.ok(/;\s*Path=\//i.test(sessionCookieStr), 'Cookie harus memiliki atribut Path=/');
    assert.ok(/;\s*Secure/i.test(sessionCookieStr), 'Cookie harus memiliki atribut Secure pada mode production');
    assert.ok(/;\s*Max-Age=1209600/i.test(sessionCookieStr), 'Cookie harus memiliki atribut Max-Age=1209600');

    // 10c. Akses GET / menggunakan cookie sesi yang baru didapat (L5-3 c)
    const sessionCookieValue = sessionCookieStr.split(';')[0];
    const rootAuthedRes = await fetch(`http://127.0.0.1:${portServerA}/`, {
      headers: { Cookie: sessionCookieValue },
      redirect: 'manual',
    });
    assert.equal(rootAuthedRes.status, 200);
    const rootAuthedHtml = await rootAuthedRes.text();
    assert.ok(rootAuthedHtml.includes('Mode Pribadi'), 'GET / dengan cookie sah harus menyajikan Mode Pribadi');

    // Verifikasi HTML / memuat <form method="post" action="/api/logout"> tanpa field $ACTION_*
    const formRegex = /<form[^>]*action=["']\/api\/logout["'][^>]*method=["']post["'][^>]*>|<form[^>]*method=["']post["'][^>]*action=["']\/api\/logout["'][^>]*>/i;
    assert.ok(formRegex.test(rootAuthedHtml), 'HTML harus memuat <form method="post" action="/api/logout">');
    assert.ok(!rootAuthedHtml.includes('$ACTION_'), 'HTML "/" dilarang memuat hidden field $ACTION_*');

    // 10d. Logout normal lewat Route Handler POST /api/logout (L5-3 a, c, g)
    const postLogoutRes = await fetch(`http://127.0.0.1:${portServerA}/api/logout`, {
      method: 'POST',
      headers: {
        Cookie: sessionCookieValue,
        Origin: `http://127.0.0.1:${portServerA}`,
        Host: `127.0.0.1:${portServerA}`,
      },
      redirect: 'manual',
    });

    assert.equal(postLogoutRes.status, 303);
    const logoutLocation = postLogoutRes.headers.get('location') || '';
    assert.ok(logoutLocation === '/' || logoutLocation.endsWith('/'), `Header Location (${logoutLocation}) harus mengarah ke "/"`);
    assert.equal(postLogoutRes.headers.get('cache-control'), 'no-store', 'Cache-Control harus no-store');

    // Header keamanan global pada /api/logout (L5-3 g)
    assert.equal(postLogoutRes.headers.get('x-frame-options'), 'DENY');
    assert.equal(postLogoutRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(postLogoutRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.equal(postLogoutRes.headers.get('permissions-policy'), 'geolocation=(), microphone=(), camera=()');

    // Verifikasi Set-Cookie penghapus oplan_session (L5-3 a)
    const logoutSetCookies = postLogoutRes.headers.getSetCookie
      ? postLogoutRes.headers.getSetCookie()
      : [postLogoutRes.headers.get('set-cookie') || ''];
    const logoutCookieStr = logoutSetCookies.find((c) => c.startsWith('oplan_session=' || c.startsWith('oplan_session;'))) || logoutSetCookies[0] || '';
    assert.ok(logoutCookieStr.includes('oplan_session='), 'Set-Cookie harus menyebut oplan_session');
    assert.ok(/;\s*Path=\//i.test(logoutCookieStr), 'Cookie harus dihapus dengan Path=/');
    assert.ok(
      logoutCookieStr.includes('Max-Age=0') || /Expires=Thu,\s*01\s*Jan\s*1970/i.test(logoutCookieStr) || logoutCookieStr.startsWith('oplan_session=;'),
      'Logout harus menyetel Set-Cookie penghapusan sesi (Max-Age=0 atau expired epoch date)'
    );

    // Verifikasi GET / sesudahnya tanpa cookie kembali ke Mode Demo
    const rootAfterLogoutRes = await fetch(`http://127.0.0.1:${portServerA}/`, { redirect: 'manual' });
    assert.equal(rootAfterLogoutRes.status, 200);
    const rootAfterLogoutHtml = await rootAfterLogoutRes.text();
    assert.ok(rootAfterLogoutHtml.includes('Mode Demo'), 'GET / pasca logout harus menyajikan Mode Demo');
    assert.ok(!rootAfterLogoutHtml.includes('Mode Pribadi'), 'GET / pasca logout dilarang menyajikan Mode Pribadi');

    // 10e. Skenario dua tab: logout berturut-turut tanpa cookie (L5-3 b)
    const resTab1 = await fetch(`http://127.0.0.1:${portServerA}/api/logout`, {
      method: 'POST',
      headers: {
        Origin: `http://127.0.0.1:${portServerA}`,
        Host: `127.0.0.1:${portServerA}`,
      },
      redirect: 'manual',
    });
    assert.equal(resTab1.status, 303, 'Tab 1 logout tanpa cookie harus tetap 303 idempoten');
    const bodyTab1 = await resTab1.text();
    assert.notEqual(bodyTab1, 'Server Action unavailable.');

    const resTab2 = await fetch(`http://127.0.0.1:${portServerA}/api/logout`, {
      method: 'POST',
      headers: {
        Origin: `http://127.0.0.1:${portServerA}`,
        Host: `127.0.0.1:${portServerA}`,
      },
      redirect: 'manual',
    });
    assert.equal(resTab2.status, 303, 'Tab 2 logout tanpa cookie harus tetap 303 idempoten');
    const bodyTab2 = await resTab2.text();
    assert.notEqual(bodyTab2, 'Server Action unavailable.');

    // 10f. Perlindungan CSRF: Origin asing, Origin null, Sec-Fetch-Site cross-site, non-browser (L5-3 d)
    // Origin asing -> 403 dan cookie TIDAK dihapus
    const resForeignOrigin = await fetch(`http://127.0.0.1:${portServerA}/api/logout`, {
      method: 'POST',
      headers: {
        Origin: 'http://malicious-attacker.com',
        Host: `127.0.0.1:${portServerA}`,
        Cookie: sessionCookieValue,
      },
      redirect: 'manual',
    });
    assert.equal(resForeignOrigin.status, 403, 'Origin asing harus ditolak dengan 403');
    const foreignSetCookies = resForeignOrigin.headers.getSetCookie
      ? resForeignOrigin.headers.getSetCookie()
      : [resForeignOrigin.headers.get('set-cookie') || ''];
    assert.ok(!foreignSetCookies.some((c) => c.includes('oplan_session=')), 'Origin asing dilarang menghasilkan Set-Cookie penghapus');

    // Origin "null" -> 403
    const resNullOrigin = await fetch(`http://127.0.0.1:${portServerA}/api/logout`, {
      method: 'POST',
      headers: {
        Origin: 'null',
        Host: `127.0.0.1:${portServerA}`,
        Cookie: sessionCookieValue,
      },
      redirect: 'manual',
    });
    assert.equal(resNullOrigin.status, 403, 'Origin "null" harus ditolak dengan 403');

    // Sec-Fetch-Site cross-site -> 403
    const resCrossSite = await fetch(`http://127.0.0.1:${portServerA}/api/logout`, {
      method: 'POST',
      headers: {
        Origin: `http://127.0.0.1:${portServerA}`,
        Host: `127.0.0.1:${portServerA}`,
        'Sec-Fetch-Site': 'cross-site',
        Cookie: sessionCookieValue,
      },
      redirect: 'manual',
    });
    assert.equal(resCrossSite.status, 403, 'Sec-Fetch-Site cross-site harus ditolak dengan 403');

    // Tanpa Origin dan tanpa Sec-Fetch-Site -> 303 (klien non-browser)
    const resNonBrowser = await fetch(`http://127.0.0.1:${portServerA}/api/logout`, {
      method: 'POST',
      headers: {
        Cookie: sessionCookieValue,
      },
      redirect: 'manual',
    });
    assert.equal(resNonBrowser.status, 303, 'Klien non-browser tanpa Origin/Sec-Fetch-Site harus diterima');

    // 10g. GET /api/logout -> 405 Method Not Allowed (L5-3 e)
    const resGetLogout = await fetch(`http://127.0.0.1:${portServerA}/api/logout`, {
      method: 'GET',
      redirect: 'manual',
    });
    assert.equal(resGetLogout.status, 405, 'GET /api/logout harus menghasilkan 405 Method Not Allowed');
    const getLogoutSetCookies = resGetLogout.headers.getSetCookie
      ? resGetLogout.headers.getSetCookie()
      : [resGetLogout.headers.get('set-cookie') || ''];
    assert.ok(!getLogoutSetCookies.some((c) => c.includes('oplan_session=')), 'GET /api/logout dilarang menghasilkan Set-Cookie');

    // 10h. HTML / tanpa cookie bebas href="/login" dan bebas "/api/logout" (L5-3 f)
    const publicRootRes = await fetch(`http://127.0.0.1:${portServerA}/`, { redirect: 'manual' });
    const publicRootHtml = await publicRootRes.text();
    assert.ok(!publicRootHtml.includes('href="/login"'), 'HTML "/" publik dilarang memuat tautan login');
    assert.ok(!publicRootHtml.includes('/api/logout'), 'HTML "/" publik dilarang memuat rute logout');

    // 10i. Verifikasi validasi Zod skema password (in-process unit assertion)
    const { loginSchema } = await import('../src/validations/auth.ts');
    assert.equal(loginSchema.safeParse({ password: '' }).success, false);
    assert.equal(loginSchema.safeParse({ password: 'a'.repeat(257) }).success, false);
    assert.equal(loginSchema.safeParse({ password: TEST_PASSWORD }).success, true);
  });
});
