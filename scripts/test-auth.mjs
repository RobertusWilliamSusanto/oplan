import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { register } from 'node:module';

// Registrasi resolver untuk mendukung resolusi berkas TypeScript ekstensionless di lingkungan pengujian
register(new URL('./ts-resolver.mjs', import.meta.url));

const { hashPassword, verifyPassword } = await import('../src/server/password.ts');
const { createSessionToken, verifySessionToken, SESSION_TTL_SECONDS, MAX_TOKEN_LENGTH } = await import(
  '../src/server/session.ts'
);
const {
  loginWithStore,
  logoutWithStore,
  getSessionWithStore,
  validateCredentials,
  SESSION_COOKIE_NAME,
} = await import('../src/server/auth-core.ts');

const require = createRequire(import.meta.url);
const { loadEnvConfig } = require('@next/env');

const TEST_SECRET = 'this-is-a-very-long-and-secure-test-secret-at-least-32-chars-long';
const ALT_SECRET = 'another-very-long-and-secure-secret-key-for-testing-mismatch-32';
const TEST_PASSWORD = 'super-secret-owner-password-123!';

class MockCookieStore {
  constructor() {
    this.store = new Map();
  }
  get(name) {
    const val = this.store.get(name);
    return val ? { value: val.value } : undefined;
  }
  set(name, value, options) {
    this.store.set(name, { value, options });
  }
  delete(name) {
    this.store.delete(name);
  }
}

describe('1. Modul Password (scrypt) & Format Hash', () => {
  it('menghasilkan format scrypt:N:r:p:saltB64url:hashB64url tanpa $, #, spasi, atau kutip', async () => {
    const hash = await hashPassword(TEST_PASSWORD);
    assert.match(hash, /^scrypt:32768:8:1:[A-Za-z0-9_-]{22}:[A-Za-z0-9_-]{43}$/);
    assert.equal(/[$#\s'"]/.test(hash), false);
  });

  it('verifikasi password benar berhasil (roundtrip)', async () => {
    const hash = await hashPassword(TEST_PASSWORD);
    const isValid = await verifyPassword(TEST_PASSWORD, hash);
    assert.equal(isValid, true);
  });

  it('verifikasi password salah ditolak', async () => {
    const hash = await hashPassword(TEST_PASSWORD);
    const isValid = await verifyPassword('kata-sandi-keliru', hash);
    assert.equal(isValid, false);
  });

  it('menolak stored hash kosong, undefined, atau null fail-closed', async () => {
    assert.equal(await verifyPassword(TEST_PASSWORD, ''), false);
    assert.equal(await verifyPassword(TEST_PASSWORD, undefined), false);
    assert.equal(await verifyPassword(TEST_PASSWORD, null), false);
    assert.equal(await verifyPassword(TEST_PASSWORD, 'scrypt:::'), false);
  });

  it('mendukung parameter N dinamis 2^14, 2^15, 2^16, 2^17 (r=8, p=1) dengan maxmem dinamis', async () => {
    const testCases = [
      { name: 'N=2^14 (16384)', N: 16384 },
      { name: 'N=2^15 (32768)', N: 32768 },
      { name: 'N=2^16 (65536)', N: 65536 },
      { name: 'N=2^17 (131072)', N: 131072 },
    ];

    for (const tc of testCases) {
      const t0 = performance.now();
      const hash = await hashPassword(TEST_PASSWORD, { N: tc.N, r: 8, p: 1 });
      const tHash = performance.now() - t0;

      const t1 = performance.now();
      const valid = await verifyPassword(TEST_PASSWORD, hash);
      const tVerify = performance.now() - t1;

      assert.equal(valid, true, `Verifikasi gagal untuk ${tc.name}`);
      // Laporan waktu eksekusi kasus uji parameter N
      console.log(`    [Waktu ${tc.name}] hash: ${tHash.toFixed(1)}ms, verify: ${tVerify.toFixed(1)}ms`);
    }
  });

  it('membuktikan penolakan parameter di luar batas TIDAK menjalankan KDF (waktu < 5 ms)', async () => {
    const outOfBoundsHashes = [
      { name: 'N terlalu kecil (< 16384)', hash: 'scrypt:8192:8:1:4E5yeu_LMI76OSG-44uIZQ:QF4uBP2-URVSx5ZhHzLSsv3PMVLvJj7n_6W6U_XtM9Q' },
      { name: 'N terlalu besar (> 131072)', hash: 'scrypt:262144:8:1:4E5yeu_LMI76OSG-44uIZQ:QF4uBP2-URVSx5ZhHzLSsv3PMVLvJj7n_6W6U_XtM9Q' },
      { name: 'r terlalu besar (> 16)', hash: 'scrypt:32768:32:1:4E5yeu_LMI76OSG-44uIZQ:QF4uBP2-URVSx5ZhHzLSsv3PMVLvJj7n_6W6U_XtM9Q' },
      { name: 'p terlalu besar (> 4)', hash: 'scrypt:32768:8:8:4E5yeu_LMI76OSG-44uIZQ:QF4uBP2-URVSx5ZhHzLSsv3PMVLvJj7n_6W6U_XtM9Q' },
    ];

    for (const tc of outOfBoundsHashes) {
      const start = performance.now();
      const result = await verifyPassword(TEST_PASSWORD, tc.hash);
      const duration = performance.now() - start;

      assert.equal(result, false);
      // Eksekusi tanpa KDF harus instan (< 5 ms); KDF scrypt N>=16384 butuh > 50 ms
      assert.ok(
        duration < 5,
        `Penolakan untuk ${tc.name} memakan waktu ${duration.toFixed(2)}ms (seharusnya < 5ms tanpa KDF)`
      );
    }
  });

  it('menguji batas panjang password: 256 karakter diterima, 257 karakter ditolak', async () => {
    const pwd256 = 'A'.repeat(256);
    const pwd257 = 'A'.repeat(257);

    // 256 karakter berhasil di-hash dan diverifikasi
    const hash256 = await hashPassword(pwd256);
    assert.equal(await verifyPassword(pwd256, hash256), true);

    // 257 karakter ditolak oleh hashPassword dan verifyPassword
    await assert.rejects(async () => await hashPassword(pwd257), /Kata sandi harus berupa teks 1-256 karakter/);
    assert.equal(await verifyPassword(pwd257, hash256), false);
  });

  it('mendukung karakter non-ASCII dan emoji secara utuh', async () => {
    const unicodePwd = 'KataSandi-🔐-Indonesia🇮🇩-2026!';
    const hash = await hashPassword(unicodePwd);
    assert.equal(await verifyPassword(unicodePwd, hash), true);
    assert.equal(await verifyPassword('KataSandi-Salah', hash), false);
  });
});

describe('2. Uji Regresi Dotenv (@next/env loadEnvConfig)', () => {
  it('format baru scrypt:... dimuat persis tanpa rusak, format lama scrypt$... dirusak', async () => {
    const newHash = await hashPassword(TEST_PASSWORD);
    const legacyHash = 'scrypt$16384$8$1$salt$hash';

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oplan-dotenv-test-'));
    try {
      const envContent = `OWNER_PASSWORD_HASH=${newHash}\nSESSION_SECRET=${TEST_SECRET}\nLEGACY_HASH=${legacyHash}\n`;
      fs.writeFileSync(path.join(tmpDir, '.env.local'), envContent, 'utf8');

      const loaded = loadEnvConfig(tmpDir);

      // Format baru: tidak ada karakter $ sehingga nilai yang dimuat sama persis
      assert.equal(loaded.combinedEnv.OWNER_PASSWORD_HASH, newHash);
      assert.equal(await verifyPassword(TEST_PASSWORD, loaded.combinedEnv.OWNER_PASSWORD_HASH), true);

      // Kontrol negatif: format lama dengan $ dirusak oleh ekspansi variabel dotenv-expand
      assert.notEqual(loaded.combinedEnv.LEGACY_HASH, legacyHash);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('3. Modul Sesi Web Crypto (HMAC-SHA256)', () => {
  it('panjang token dibatasi (<= 512) sebelum pemrosesan kriptografi apa pun', async () => {
    const oversizedToken = 'a'.repeat(513);
    const result = await verifySessionToken(oversizedToken, TEST_SECRET);
    assert.equal(result, null);
  });

  it('membuat dan memverifikasi token sesi valid dengan TTL 14 hari', async () => {
    const now = Math.floor(Date.now() / 1000);
    const payload = { sub: 'owner', iat: now, exp: now + SESSION_TTL_SECONDS };
    const token = await createSessionToken(payload, TEST_SECRET);

    assert.ok(token.length <= MAX_TOKEN_LENGTH);
    const verified = await verifySessionToken(token, TEST_SECRET);
    assert.ok(verified);
    assert.equal(verified.sub, 'owner');
    assert.equal(verified.iat, now);
    assert.equal(verified.exp, now + SESSION_TTL_SECONDS);
  });

  it('perubahan SATU karakter di segmen payload menolak token', async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = await createSessionToken({ sub: 'owner', iat: now, exp: now + SESSION_TTL_SECONDS }, TEST_SECRET);
    const [payloadB64, sigB64] = token.split('.');

    // Ubah karakter pertama segmen payload
    const alteredChar = payloadB64[0] === 'a' ? 'b' : 'a';
    const tamperedPayload = alteredChar + payloadB64.slice(1);
    const tamperedToken = `${tamperedPayload}.${sigB64}`;

    assert.equal(await verifySessionToken(tamperedToken, TEST_SECRET), null);
  });

  it('perubahan SATU karakter di segmen signature menolak token', async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = await createSessionToken({ sub: 'owner', iat: now, exp: now + SESSION_TTL_SECONDS }, TEST_SECRET);
    const [payloadB64, sigB64] = token.split('.');

    // Ubah karakter pertama segmen signature
    const alteredChar = sigB64[0] === 'a' ? 'b' : 'a';
    const tamperedSig = alteredChar + sigB64.slice(1);
    const tamperedToken = `${payloadB64}.${tamperedSig}`;

    assert.equal(await verifySessionToken(tamperedToken, TEST_SECRET), null);
  });

  it('perubahan karakter TERAKHIR di segmen signature menolak token (base64url kanonis)', async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = await createSessionToken({ sub: 'owner', iat: now, exp: now + SESSION_TTL_SECONDS }, TEST_SECRET);
    const [payloadB64, sigB64] = token.split('.');

    const lastChar = sigB64.slice(-1);
    const alteredLastChar = lastChar === 'a' ? 'b' : 'a';
    const tamperedSig = sigB64.slice(0, -1) + alteredLastChar;
    const tamperedToken = `${payloadB64}.${tamperedSig}`;

    assert.equal(await verifySessionToken(tamperedToken, TEST_SECRET), null);

    // Uji juga mutasi 2 bit sisa pada karakter ke-43 (4 karakter alfabet berbagi byte yang sama)
    const altPadding = lastChar === 'A' ? 'B' : 'A';
    const tamperedTokenPadding = `${payloadB64}.${sigB64.slice(0, -1)}${altPadding}`;
    assert.equal(await verifySessionToken(tamperedTokenPadding, TEST_SECRET), null);
  });

  it('menolak payload bertanda tangan sah tetapi bukan JSON', async () => {
    // Buat tanda tangan sah atas string yang bukan JSON
    const notJsonString = 'bukan-objek-json-sama-sekali';
    const payloadB64 = Buffer.from(notJsonString, 'utf8').toString('base64url');

    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(TEST_SECRET),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
    const sigB64 = Buffer.from(sigBuf).toString('base64url');
    const token = `${payloadB64}.${sigB64}`;

    assert.equal(await verifySessionToken(token, TEST_SECRET), null);
  });

  it('menolak payload dengan sub selain owner', async () => {
    const now = Math.floor(Date.now() / 1000);
    const fakePayload = { sub: 'admin', iat: now, exp: now + SESSION_TTL_SECONDS };
    const payloadB64 = Buffer.from(JSON.stringify(fakePayload), 'utf8').toString('base64url');

    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(TEST_SECRET),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
    const token = `${payloadB64}.${Buffer.from(sigBuf).toString('base64url')}`;

    assert.equal(await verifySessionToken(token, TEST_SECRET), null);
  });

  it('menolak token dengan iat > 60 detik di masa depan', async () => {
    const now = Math.floor(Date.now() / 1000);
    const futurePayload = { sub: 'owner', iat: now + 100, exp: now + SESSION_TTL_SECONDS + 100 };
    const token = await createSessionToken(futurePayload, TEST_SECRET);
    assert.equal(await verifySessionToken(token, TEST_SECRET), null);
  });

  it('menolak token dengan durasi (exp - iat) > SESSION_TTL_SECONDS', async () => {
    const now = Math.floor(Date.now() / 1000);
    const oversizedPayload = { sub: 'owner', iat: now, exp: now + SESSION_TTL_SECONDS + 3600 };
    const token = await createSessionToken(oversizedPayload, TEST_SECRET);
    assert.equal(await verifySessionToken(token, TEST_SECRET), null);
  });

  it('menolak token yang diverifikasi dengan secret berbeda', async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = await createSessionToken({ sub: 'owner', iat: now, exp: now + SESSION_TTL_SECONDS }, TEST_SECRET);
    assert.equal(await verifySessionToken(token, ALT_SECRET), null);
  });
});

describe('4. Integrasi Autentikasi (loginWithStore, logoutWithStore, getSessionWithStore)', () => {
  it('fail-closed jika OWNER_PASSWORD_HASH atau SESSION_SECRET tidak ada', async () => {
    const origHash = process.env.OWNER_PASSWORD_HASH;
    const origSecret = process.env.SESSION_SECRET;
    delete process.env.OWNER_PASSWORD_HASH;
    delete process.env.SESSION_SECRET;

    const mockStore = new MockCookieStore();
    const loginRes = await loginWithStore(TEST_PASSWORD, mockStore);
    assert.equal(loginRes.success, false);
    assert.ok(loginRes.error);

    const session = await getSessionWithStore(mockStore);
    assert.equal(session, null);

    const validCred = await validateCredentials(TEST_PASSWORD);
    assert.equal(validCred, false);

    process.env.OWNER_PASSWORD_HASH = origHash;
    process.env.SESSION_SECRET = origSecret;
  });

  it('fail-closed pada environment variable parsial (hanya hash tanpa secret, dan sebaliknya)', async () => {
    const validHash = await hashPassword(TEST_PASSWORD);
    const mockStore = new MockCookieStore();

    // Kasus 1: OWNER_PASSWORD_HASH ada, SESSION_SECRET tidak ada
    process.env.OWNER_PASSWORD_HASH = validHash;
    delete process.env.SESSION_SECRET;

    assert.equal(await validateCredentials(TEST_PASSWORD), true);
    const res1 = await loginWithStore(TEST_PASSWORD, mockStore);
    assert.equal(res1.success, false);
    assert.equal(await getSessionWithStore(mockStore), null);

    // Kasus 2: SESSION_SECRET ada, OWNER_PASSWORD_HASH tidak ada
    delete process.env.OWNER_PASSWORD_HASH;
    process.env.SESSION_SECRET = TEST_SECRET;

    assert.equal(await validateCredentials(TEST_PASSWORD), false);
    const res2 = await loginWithStore(TEST_PASSWORD, mockStore);
    assert.equal(res2.success, false);
    assert.equal(await getSessionWithStore(mockStore), null);

    delete process.env.SESSION_SECRET;
  });

  it('alur lengkap: login dengan kata sandi sah, baca sesi, opsi cookie terverifikasi, lalu logout', async () => {
    const generatedHash = await hashPassword(TEST_PASSWORD);
    process.env.OWNER_PASSWORD_HASH = generatedHash;
    process.env.SESSION_SECRET = TEST_SECRET;

    const mockStore = new MockCookieStore();

    // 1. Login
    const loginRes = await loginWithStore(TEST_PASSWORD, mockStore);
    assert.equal(loginRes.success, true);

    const cookieEntry = mockStore.store.get(SESSION_COOKIE_NAME);
    assert.ok(cookieEntry);
    assert.equal(cookieEntry.options.httpOnly, true);
    assert.equal(cookieEntry.options.sameSite, 'lax');
    assert.equal(cookieEntry.options.path, '/');
    assert.equal(cookieEntry.options.maxAge, SESSION_TTL_SECONDS);

    // 2. Baca Sesi
    const session = await getSessionWithStore(mockStore);
    assert.ok(session);
    assert.equal(session.sub, 'owner');

    // 3. Logout
    await logoutWithStore(mockStore);
    assert.equal(mockStore.get(SESSION_COOKIE_NAME), undefined);

    // 4. Sesi sesudah logout menjadi null
    assert.equal(await getSessionWithStore(mockStore), null);

    delete process.env.OWNER_PASSWORD_HASH;
    delete process.env.SESSION_SECRET;
  });

  it('login dengan kata sandi salah ditolak', async () => {
    const generatedHash = await hashPassword(TEST_PASSWORD);
    process.env.OWNER_PASSWORD_HASH = generatedHash;
    process.env.SESSION_SECRET = TEST_SECRET;

    const mockStore = new MockCookieStore();
    const loginRes = await loginWithStore('kata-sandi-keliru', mockStore);
    assert.equal(loginRes.success, false);
    assert.equal(loginRes.error, 'Kata sandi tidak valid');
    assert.equal(loginRes.reason, 'bad_password');
    assert.equal(mockStore.get(SESSION_COOKIE_NAME), undefined);

    delete process.env.OWNER_PASSWORD_HASH;
    delete process.env.SESSION_SECRET;
  });

  it('mencatat kode alasan kegagalan autentikasi server-side tanpa membocorkan secret untuk seluruh 5 jalur', async () => {
    const origWarn = console.warn;
    const warnings = [];
    console.warn = (msg) => { warnings.push(String(msg)); };

    const generatedHash = await hashPassword(TEST_PASSWORD);
    const mockStore = new MockCookieStore();

    try {
      // 1. Jalur env_missing
      delete process.env.OWNER_PASSWORD_HASH;
      delete process.env.SESSION_SECRET;
      const resEnv = await loginWithStore(TEST_PASSWORD, mockStore);
      assert.equal(resEnv.success, false);
      assert.equal(resEnv.reason, 'env_missing');
      assert.ok(warnings.some(w => w === '[auth] login_failed: env_missing'));

      // 2. Jalur bad_input
      process.env.OWNER_PASSWORD_HASH = generatedHash;
      process.env.SESSION_SECRET = TEST_SECRET;
      const resInput = await loginWithStore('', mockStore);
      assert.equal(resInput.success, false);
      assert.equal(resInput.reason, 'bad_input');
      assert.ok(warnings.some(w => w === '[auth] login_failed: bad_input'));

      // 3. Jalur bad_password
      const resPass = await loginWithStore('wrong-password-123', mockStore);
      assert.equal(resPass.success, false);
      assert.equal(resPass.reason, 'bad_password');
      assert.ok(warnings.some(w => w === '[auth] login_failed: bad_password'));

      // 4. Jalur cookie_error (store melempar error saat set)
      const faultyStore = {
        get() { return undefined; },
        set() { throw new Error('Cookie quota exceeded'); },
        delete() {},
      };
      const resCookie = await loginWithStore(TEST_PASSWORD, faultyStore);
      assert.equal(resCookie.success, false);
      assert.equal(resCookie.reason, 'cookie_error');
      assert.ok(warnings.some(w => w === '[auth] login_failed: cookie_error'));

      // 5. Jalur unexpected
      const crashStore = {
        get() { return undefined; },
        set() {},
        delete() {},
      };
      const origFloor = Math.floor;
      Math.floor = () => { throw new Error('Unexpected crash'); };
      try {
        const resCrash = await loginWithStore(TEST_PASSWORD, crashStore);
        assert.equal(resCrash.success, false);
        assert.equal(resCrash.reason, 'unexpected');
        assert.ok(warnings.some(w => w === '[auth] login_failed: unexpected'));
      } finally {
        Math.floor = origFloor;
      }
    } finally {
      console.warn = origWarn;
      delete process.env.OWNER_PASSWORD_HASH;
      delete process.env.SESSION_SECRET;
    }
  });

  it('membuktikan TIDAK ADA secret, hash, password, atau token yang bocor ke console/stdout/stderr', async () => {
    const generatedHash = await hashPassword(TEST_PASSWORD);
    process.env.OWNER_PASSWORD_HASH = generatedHash;
    process.env.SESSION_SECRET = TEST_SECRET;

    const loggedTexts = [];
    const origLog = console.log;
    const origInfo = console.info;
    const origWarn = console.warn;
    const origError = console.error;
    const origStdoutWrite = process.stdout.write;
    const origStderrWrite = process.stderr.write;

    const spy = (...args) => {
      loggedTexts.push(args.map(a => String(a)).join(' '));
    };

    console.log = spy;
    console.info = spy;
    console.warn = spy;
    console.error = spy;
    process.stdout.write = (str) => { loggedTexts.push(String(str)); return true; };
    process.stderr.write = (str) => { loggedTexts.push(String(str)); return true; };

    let tokenVal = '';
    try {
      const mockStore = new MockCookieStore();
      await loginWithStore(TEST_PASSWORD, mockStore);
      tokenVal = mockStore.get(SESSION_COOKIE_NAME)?.value || '';
      await getSessionWithStore(mockStore);
      await loginWithStore('wrong-password', mockStore);
      await logoutWithStore(mockStore);
      await validateCredentials(TEST_PASSWORD);
    } finally {
      console.log = origLog;
      console.info = origInfo;
      console.warn = origWarn;
      console.error = origError;
      process.stdout.write = origStdoutWrite;
      process.stderr.write = origStderrWrite;
      delete process.env.OWNER_PASSWORD_HASH;
      delete process.env.SESSION_SECRET;
    }

    const aggregated = loggedTexts.join('\n');
    assert.equal(aggregated.includes(TEST_PASSWORD), false, 'Password uji bocor ke console!');
    assert.equal(aggregated.includes(generatedHash), false, 'Hash password bocor ke console!');
    assert.equal(aggregated.includes(TEST_SECRET), false, 'SESSION_SECRET bocor ke console!');
    if (tokenVal) {
      assert.equal(aggregated.includes(tokenVal), false, 'Token sesi bocor ke console!');
    }
  });
});
