import { scrypt, randomBytes, timingSafeEqual } from 'node:crypto';

export const SCRYPT_CONFIG = {
  N: 32768, // 2^15
  r: 8,
  p: 1,
  keylen: 32, // 32 bytes (256-bit derived key)
  saltBytes: 16, // 16 bytes salt
  maxmem: 64 * 1024 * 1024, // 64 MiB (> 32 MiB yang dibutuhkan N=32768, r=8)
} as const;

// Parameter bounds untuk mencegah DoS dan parameter lemah
export const PARAM_BOUNDS = {
  minN: 16384, // 2^14
  maxN: 131072, // 2^17
  minR: 1,
  maxR: 16,
  minP: 1,
  maxP: 4,
  maxmem: 64 * 1024 * 1024,
  maxPasswordLength: 256,
} as const;

function scryptDerive(
  password: string,
  salt: Buffer,
  keylen: number,
  options: { N: number; r: number; p: number; maxmem: number }
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, keylen, options, (err, derivedKey) => {
      if (err) {
        reject(err);
      } else {
        resolve(derivedKey);
      }
    });
  });
}

/**
 * Hash password menggunakan algoritma scrypt via node:crypto.
 * Format standar aman: scrypt:N:r:p:saltB64url:hashB64url
 * Tanpa karakter $, #, spasi, atau kutip untuk kompatibilitas penuh dotenv.
 */
export async function hashPassword(password: string): Promise<string> {
  if (typeof password !== 'string' || password.length === 0 || password.length > PARAM_BOUNDS.maxPasswordLength) {
    throw new Error(`Kata sandi harus berupa teks 1-${PARAM_BOUNDS.maxPasswordLength} karakter`);
  }

  const salt = randomBytes(SCRYPT_CONFIG.saltBytes);
  const derivedKey = await scryptDerive(password, salt, SCRYPT_CONFIG.keylen, {
    N: SCRYPT_CONFIG.N,
    r: SCRYPT_CONFIG.r,
    p: SCRYPT_CONFIG.p,
    maxmem: SCRYPT_CONFIG.maxmem,
  });

  const saltB64url = salt.toString('base64url');
  const hashB64url = derivedKey.toString('base64url');

  return `scrypt:${SCRYPT_CONFIG.N}:${SCRYPT_CONFIG.r}:${SCRYPT_CONFIG.p}:${saltB64url}:${hashB64url}`;
}

/**
 * Verifikasi kecocokan password dengan hash scrypt tersimpan.
 * Memvalidasi format ketat scrypt:N:r:p:saltB64url:hashB64url dan batas parameter aman.
 * Menolak instan (fail-closed) tanpa menjalankan KDF jika parameter di luar batas aman.
 * Menggunakan timingSafeEqual untuk mencegah serangan timing side-channel.
 * Tidak pernah melempar exception (fail-closed).
 */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  try {
    if (typeof password !== 'string' || typeof storedHash !== 'string') {
      return false;
    }

    if (password.length === 0 || password.length > PARAM_BOUNDS.maxPasswordLength) {
      return false;
    }

    // Hash dilarang memuat $, #, spasi, atau kutip
    if (/[$#\s'"]/.test(storedHash)) {
      return false;
    }

    const parts = storedHash.split(':');
    if (parts.length !== 6) {
      return false;
    }

    const [algo, nStr, rStr, pStr, saltB64url, hashB64url] = parts;
    if (algo !== 'scrypt') {
      return false;
    }

    // Pastikan N, r, p berupa bilangan bulat positif murni
    if (!/^\d+$/.test(nStr) || !/^\d+$/.test(rStr) || !/^\d+$/.test(pStr)) {
      return false;
    }

    const N = parseInt(nStr, 10);
    const r = parseInt(rStr, 10);
    const p = parseInt(pStr, 10);

    // Validasi batas parameter: 2^14 <= N <= 2^17, 1 <= r <= 16, 1 <= p <= 4
    // Di luar batas -> tolak TANPA menjalankan KDF
    if (
      N < PARAM_BOUNDS.minN ||
      N > PARAM_BOUNDS.maxN ||
      r < PARAM_BOUNDS.minR ||
      r > PARAM_BOUNDS.maxR ||
      p < PARAM_BOUNDS.minP ||
      p > PARAM_BOUNDS.maxP
    ) {
      return false;
    }

    // Validasi karakter base64url pada salt dan hash
    if (!/^[A-Za-z0-9_-]+$/.test(saltB64url) || !/^[A-Za-z0-9_-]+$/.test(hashB64url)) {
      return false;
    }

    const salt = Buffer.from(saltB64url, 'base64url');
    const expectedDerivedKey = Buffer.from(hashB64url, 'base64url');

    // Salt harus tepat 16 byte, hash harus tepat 32 byte
    if (salt.length !== 16 || expectedDerivedKey.length !== 32) {
      return false;
    }

    const derivedKey = await scryptDerive(password, salt, expectedDerivedKey.length, {
      N,
      r,
      p,
      maxmem: PARAM_BOUNDS.maxmem,
    });

    if (derivedKey.length !== expectedDerivedKey.length) {
      return false;
    }

    return timingSafeEqual(derivedKey, expectedDerivedKey);
  } catch {
    return false;
  }
}
