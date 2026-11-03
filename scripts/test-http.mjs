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
const { SESSION_COOKIE_NAME, loginWithStore, logoutWithStore } = await import('../src/server/auth-core.ts');
const { UI_STRINGS } = await import('../src/lib/ui-strings.ts');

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
    const envClean = { ...process.env };
    delete envClean.OWNER_PASSWORD_HASH;
    delete envClean.SESSION_SECRET;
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

  it('8. Uji fail-closed: server tanpa env autentikasi tetap melayani / sebagai Mode Demo dan menolak login', async () => {
    const res = await fetch(`http://127.0.0.1:${portServerB}/`, { redirect: 'manual' });
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes('Mode Demo'), 'Tanpa env harus tetap melayani Mode Demo');

    // Akses /owner tetap 307 ke /login
    const resOwner = await fetch(`http://127.0.0.1:${portServerB}/owner`, { redirect: 'manual' });
    assert.equal(resOwner.status, 307);

    // Upaya login pada lingkungan tanpa env harus ditolak secara fail-closed
    const mockStore = {
      cookies: new Map(),
      set(name, value, options) {
        this.cookies.set(name, { value, options });
      },
      get(name) {
        const item = this.cookies.get(name);
        return item ? { name, value: item.value } : undefined;
      },
      delete(name) {
        this.cookies.delete(name);
      },
    };

    const origHash = process.env.OWNER_PASSWORD_HASH;
    const origSecret = process.env.SESSION_SECRET;
    try {
      delete process.env.OWNER_PASSWORD_HASH;
      delete process.env.SESSION_SECRET;

      const loginResult = await loginWithStore(TEST_PASSWORD, mockStore);
      assert.equal(loginResult.success, false);
      assert.equal(mockStore.cookies.size, 0);
    } finally {
      if (origHash !== undefined) process.env.OWNER_PASSWORD_HASH = origHash;
      if (origSecret !== undefined) process.env.SESSION_SECRET = origSecret;
    }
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

  it('10. Server action login & cookie handling: login sah menghasilkan Set-Cookie lengkap (HttpOnly, SameSite, Max-Age), password salah ditolak dengan delay >= 600ms', async () => {
    const mockStore = {
      cookies: new Map(),
      set(name, value, options) {
        this.cookies.set(name, { value, options });
      },
      get(name) {
        const item = this.cookies.get(name);
        return item ? { name, value: item.value } : undefined;
      },
      delete(name) {
        this.cookies.delete(name);
      },
    };

    const origHash = process.env.OWNER_PASSWORD_HASH;
    const origSecret = process.env.SESSION_SECRET;
    const origNodeEnv = process.env.NODE_ENV;
    try {
      process.env.OWNER_PASSWORD_HASH = TEST_HASH;
      process.env.SESSION_SECRET = TEST_SECRET;
      process.env.NODE_ENV = 'production';

      // Uji login berhasil dengan atribut cookie lengkap di mode production
      const successRes = await loginWithStore(TEST_PASSWORD, mockStore);
      assert.equal(successRes.success, true);
      const sessionCookie = mockStore.cookies.get(SESSION_COOKIE_NAME);
      assert.ok(sessionCookie, 'Cookie sesi harus diatur');
      assert.equal(sessionCookie.options.httpOnly, true);
      assert.equal(sessionCookie.options.sameSite, 'lax');
      assert.equal(sessionCookie.options.path, '/');
      assert.equal(sessionCookie.options.secure, true, 'Atribut Secure harus aktif pada mode production');
      assert.equal(sessionCookie.options.maxAge, 1209600);

      // Uji logout lewat server action core
      await logoutWithStore(mockStore);
      assert.equal(mockStore.cookies.has(SESSION_COOKIE_NAME), false, 'Cookie sesi harus dihapus setelah logout');

      // Verifikasi GET / sesudahnya tanpa cookie tetap melayani Mode Demo
      const resAfterLogout = await fetch(`http://127.0.0.1:${portServerA}/`, { redirect: 'manual' });
      assert.equal(resAfterLogout.status, 200);
      const htmlAfterLogout = await resAfterLogout.text();
      assert.ok(htmlAfterLogout.includes('Mode Demo'), 'GET / sesudah logout harus menyajikan Mode Demo');
      assert.ok(!htmlAfterLogout.includes('Mode Pribadi'), 'GET / sesudah logout dilarang menyajikan Mode Pribadi');

      // Uji login salah dengan timing delay >= 600 ms di loginAction
      const { loginAction } = await import('../src/server/actions/auth.ts');
      const startFail = Date.now();
      const failFormData = new FormData();
      failFormData.append('password', 'wrong-password-1234');
      const failRes = await loginAction(null, failFormData);
      const elapsedFail = Date.now() - startFail;
      assert.equal(failRes.success, false);
      assert.equal(failRes.error, 'Password salah');
      assert.ok(elapsedFail >= 590, `Waktu kegagalan login (${elapsedFail}ms) harus >= 600ms`);

      // Verifikasi validasi Zod skema password
      const { loginSchema } = await import('../src/validations/auth.ts');
      assert.equal(loginSchema.safeParse({ password: '' }).success, false);
      assert.equal(loginSchema.safeParse({ password: 'a'.repeat(257) }).success, false);
      assert.equal(loginSchema.safeParse({ password: TEST_PASSWORD }).success, true);
    } finally {
      process.env.NODE_ENV = origNodeEnv;
      if (origHash !== undefined) process.env.OWNER_PASSWORD_HASH = origHash;
      else delete process.env.OWNER_PASSWORD_HASH;
      if (origSecret !== undefined) process.env.SESSION_SECRET = origSecret;
      else delete process.env.SESSION_SECRET;
    }
  });
});
