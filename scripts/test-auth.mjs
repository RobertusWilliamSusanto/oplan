import assert from 'node:assert/strict';
import { register } from 'node:module';

// Registrasi resolver untuk mendukung resolusi berkas TypeScript ekstensionless di lingkungan pengujian
register(new URL('./ts-resolver.mjs', import.meta.url));

const { hashPassword, verifyPassword } = await import('../src/server/password.ts');
const { createSessionToken, verifySessionToken } = await import('../src/server/session.ts');
const { login, logout, getSession, validateCredentials, SESSION_COOKIE_NAME } = await import('../src/server/auth.ts');

const TEST_SECRET = 'this-is-a-very-long-and-secure-test-secret-at-least-32-chars-long';
const ALT_SECRET = 'another-very-long-and-secure-secret-key-for-testing-mismatch-32';
const TEST_PASSWORD = 'super-secret-owner-password-123!';

let passed = 0;
let total = 0;

async function test(name, fn) {
  total++;
  try {
    await fn();
    passed++;
    console.log(`[PASS] ${total}. ${name}`);
  } catch (err) {
    console.error(`[FAIL] ${total}. ${name}:`, err.message);
    process.exitCode = 1;
  }
}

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

console.log('=== PENGUJIAN OTENTIKASI & KEAMANAN (L3) ===\n');

// 1. Uji Modul Password (scrypt)
await test('Hash password menghasilkan format scrypt terstandardisasi', async () => {
  const hash = await hashPassword(TEST_PASSWORD);
  assert.match(hash, /^scrypt\$16384\$8\$1\$[0-9a-fA-F]{32}\$[0-9a-fA-F]{128}$/);
});

await test('Verifikasi password benar berhasil (true)', async () => {
  const hash = await hashPassword(TEST_PASSWORD);
  const isValid = await verifyPassword(TEST_PASSWORD, hash);
  assert.equal(isValid, true);
});

await test('Verifikasi password salah ditolak (false)', async () => {
  const hash = await hashPassword(TEST_PASSWORD);
  const isValid = await verifyPassword('kata-sandi-salah', hash);
  assert.equal(isValid, false);
});

await test('Verifikasi password dengan format hash rusak ditolak fail-closed (false)', async () => {
  const isValid = await verifyPassword(TEST_PASSWORD, 'scrypt$corrupt$hash$data');
  assert.equal(isValid, false);
});

await test('Verifikasi password dengan hash acak non-scrypt ditolak fail-closed', async () => {
  const isValid = await verifyPassword(TEST_PASSWORD, 'plain-text-not-a-hash');
  assert.equal(isValid, false);
});

await test('Verifikasi password kosong atau input invalid gagal fail-closed', async () => {
  assert.equal(await verifyPassword('', 'scrypt$16384$8$1$00$00'), false);
  assert.equal(await verifyPassword(null, 'scrypt$16384$8$1$00$00'), false);
});

// 2. Uji Modul Sesi Web Crypto (HMAC-SHA256)
await test('Pembuatan token sesi dan verifikasi token yang valid', async () => {
  const now = Math.floor(Date.now() / 1000);
  const token = await createSessionToken({ sub: 'owner', iat: now, exp: now + 3600 }, TEST_SECRET);
  assert.ok(token.includes('.'));

  const payload = await verifySessionToken(token, TEST_SECRET);
  assert.ok(payload);
  assert.equal(payload.sub, 'owner');
  assert.equal(payload.iat, now);
  assert.equal(payload.exp, now + 3600);
});

await test('Token sesi yang dipalsukan/dimodifikasi ditolak (signature mismatch)', async () => {
  const now = Math.floor(Date.now() / 1000);
  const token = await createSessionToken({ sub: 'owner', iat: now, exp: now + 3600 }, TEST_SECRET);
  const [b64Payload, b64Sig] = token.split('.');

  // Modifikasi payload: ganti sub 'owner' menjadi 'admin'
  const fakePayloadStr = Buffer.from(b64Payload, 'base64url').toString('utf8').replace('owner', 'admin');
  const fakeB64Payload = Buffer.from(fakePayloadStr, 'utf8').toString('base64url');
  const tamperedToken = `${fakeB64Payload}.${b64Sig}`;

  const payload = await verifySessionToken(tamperedToken, TEST_SECRET);
  assert.equal(payload, null);
});

await test('Token sesi dengan signature rusak ditolak', async () => {
  const now = Math.floor(Date.now() / 1000);
  const token = await createSessionToken({ sub: 'owner', iat: now, exp: now + 3600 }, TEST_SECRET);
  const [b64Payload] = token.split('.');
  const brokenToken = `${b64Payload}.ZmFrZXNpZ25hdHVyZQ`;

  const payload = await verifySessionToken(brokenToken, TEST_SECRET);
  assert.equal(payload, null);
});

await test('Token sesi kedaluwarsa ditolak fail-closed', async () => {
  const past = Math.floor(Date.now() / 1000) - 3600;
  const expiredToken = await createSessionToken({ sub: 'owner', iat: past - 100, exp: past }, TEST_SECRET);

  const payload = await verifySessionToken(expiredToken, TEST_SECRET);
  assert.equal(payload, null);
});

await test('Token sesi diverifikasi dengan secret berbeda ditolak', async () => {
  const now = Math.floor(Date.now() / 1000);
  const token = await createSessionToken({ sub: 'owner', iat: now, exp: now + 3600 }, TEST_SECRET);

  const payload = await verifySessionToken(token, ALT_SECRET);
  assert.equal(payload, null);
});

await test('Secret kurang dari 32 karakter ditolak fail-closed', async () => {
  const now = Math.floor(Date.now() / 1000);
  await assert.rejects(
    async () => await createSessionToken({ sub: 'owner', iat: now, exp: now + 3600 }, 'pendek'),
    /Secret sesi harus berupa teks minimal 32 karakter/
  );
  assert.equal(await verifySessionToken('fake.token', 'pendek'), null);
});

// 3. Uji Lapisan Auth Terintegrasi (login, logout, getSession)
await test('Login dan getSession fail-closed jika environment variable tidak disetel', async () => {
  const originalHash = process.env.OPLAN_OWNER_PASSWORD_HASH;
  const originalSecret = process.env.OPLAN_SESSION_SECRET;
  delete process.env.OPLAN_OWNER_PASSWORD_HASH;
  delete process.env.OPLAN_SESSION_SECRET;

  const mockStore = new MockCookieStore();
  const loginRes = await login(TEST_PASSWORD, mockStore);
  assert.equal(loginRes.success, false);
  assert.ok(loginRes.error);

  const session = await getSession(mockStore);
  assert.equal(session, null);

  const validCred = await validateCredentials(TEST_PASSWORD);
  assert.equal(validCred, false);

  process.env.OPLAN_OWNER_PASSWORD_HASH = originalHash;
  process.env.OPLAN_SESSION_SECRET = originalSecret;
});

await test('Alur penuh: login dengan kredensial sah, baca session, lalu logout', async () => {
  const generatedHash = await hashPassword(TEST_PASSWORD);
  process.env.OPLAN_OWNER_PASSWORD_HASH = generatedHash;
  process.env.OPLAN_SESSION_SECRET = TEST_SECRET;

  const mockStore = new MockCookieStore();

  // 1. Login berhasil
  const loginRes = await login(TEST_PASSWORD, mockStore);
  assert.equal(loginRes.success, true);
  assert.ok(mockStore.get(SESSION_COOKIE_NAME));

  // 2. Baca sesi aktif
  const session = await getSession(mockStore);
  assert.ok(session);
  assert.equal(session.sub, 'owner');

  // 3. Logout menghapus sesi
  await logout(mockStore);
  assert.equal(mockStore.get(SESSION_COOKIE_NAME), undefined);

  // 4. Sesi setelah logout menjadi null
  const postLogoutSession = await getSession(mockStore);
  assert.equal(postLogoutSession, null);

  delete process.env.OPLAN_OWNER_PASSWORD_HASH;
  delete process.env.OPLAN_SESSION_SECRET;
});

await test('Login dengan kata sandi salah ditolak', async () => {
  const generatedHash = await hashPassword(TEST_PASSWORD);
  process.env.OPLAN_OWNER_PASSWORD_HASH = generatedHash;
  process.env.OPLAN_SESSION_SECRET = TEST_SECRET;

  const mockStore = new MockCookieStore();
  const loginRes = await login('kata-sandi-keliru', mockStore);
  assert.equal(loginRes.success, false);
  assert.equal(loginRes.error, 'Kata sandi tidak valid');
  assert.equal(mockStore.get(SESSION_COOKIE_NAME), undefined);

  delete process.env.OPLAN_OWNER_PASSWORD_HASH;
  delete process.env.OPLAN_SESSION_SECRET;
});

console.log(`\nStatus Evaluasi: ${passed}/${total} pengujian auth lolos.`);
if (passed !== total) {
  process.exit(1);
}
