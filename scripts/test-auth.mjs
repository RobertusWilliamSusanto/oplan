import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { register } from 'node:module';

// Registrasi resolver untuk mendukung resolusi berkas TypeScript ekstensionless di lingkungan pengujian
register(new URL('./ts-resolver.mjs', import.meta.url));

const { hashPassword, verifyPassword, SCRYPT_CONFIG } = await import('../src/server/password.ts');
const { createSessionToken, verifySessionToken, SESSION_TTL_SECONDS, MAX_TOKEN_LENGTH } = await import(
  '../src/server/session.ts'
);
const {
  loginWithStore,
  logoutWithStore,
  getSessionWithStore,
  validateCredentials,
  SESSION_COOKIE_NAME,
} = await import('../src/server/auth.ts');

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

  it('menolak parameter N, r, p di luar batas aman TANPA melempar error', async () => {
    const validHash = await hashPassword(TEST_PASSWORD);
    const parts = validHash.split(':');

    // N terlalu kecil (< 16384)
    assert.equal(await verifyPassword(TEST_PASSWORD, `scrypt:8192:${parts[2]}:${parts[3]}:${parts[4]}:${parts[5]}`), false);
    // N terlalu besar (> 131072)
    assert.equal(await verifyPassword(TEST_PASSWORD, `scrypt:262144:${parts[2]}:${parts[3]}:${parts[4]}:${parts[5]}`), false);
    // r terlalu besar (> 16)
    assert.equal(await verifyPassword(TEST_PASSWORD, `scrypt:${parts[1]}:32:${parts[3]}:${parts[4]}:${parts[5]}`), false);
    // p terlalu besar (> 4)
    assert.equal(await verifyPassword(TEST_PASSWORD, `scrypt:${parts[1]}:${parts[2]}:8:${parts[4]}:${parts[5]}`), false);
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
    assert.equal(mockStore.get(SESSION_COOKIE_NAME), undefined);

    delete process.env.OWNER_PASSWORD_HASH;
    delete process.env.SESSION_SECRET;
  });
});
