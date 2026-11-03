import { scrypt, randomBytes, timingSafeEqual } from 'node:crypto';

const SCRYPT_CONFIG = {
  N: 16384,
  r: 8,
  p: 1,
  keylen: 64,
  maxmem: 64 * 1024 * 1024,
} as const;

function scryptDerive(
  password: string,
  salt: string,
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
 * Menghasilkan format terstandardisasi: scrypt$<N>$<r>$<p>$<salt_hex>$<derived_key_hex>
 */
export async function hashPassword(password: string): Promise<string> {
  if (typeof password !== 'string' || password.length === 0) {
    throw new Error('Kata sandi tidak boleh kosong');
  }

  const salt = randomBytes(16).toString('hex');
  const derivedKey = await scryptDerive(password, salt, SCRYPT_CONFIG.keylen, {
    N: SCRYPT_CONFIG.N,
    r: SCRYPT_CONFIG.r,
    p: SCRYPT_CONFIG.p,
    maxmem: SCRYPT_CONFIG.maxmem,
  });

  return `scrypt$${SCRYPT_CONFIG.N}$${SCRYPT_CONFIG.r}$${SCRYPT_CONFIG.p}$${salt}$${derivedKey.toString('hex')}`;
}

/**
 * Verifikasi kecocokan password dengan scrypt hash yang tersimpan.
 * Menggunakan timingSafeEqual untuk mencegah serangan side-channel timing.
 * Mengembalikan false secara fail-closed jika terjadi anomali atau kesalahan format.
 */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  try {
    if (typeof password !== 'string' || typeof storedHash !== 'string') {
      return false;
    }

    if (password.length === 0 || storedHash.length === 0) {
      return false;
    }

    // Format yang diharapkan: scrypt$<N>$<r>$<p>$<salt_hex>$<hash_hex>
    const match = storedHash.match(/^scrypt\$(\d+)\$(\d+)\$(\d+)\$([0-9a-fA-F]{32})\$([0-9a-fA-F]{128})$/);
    if (!match) {
      return false;
    }

    const [, nStr, rStr, pStr, saltHex, expectedDerivedHex] = match;
    const N = parseInt(nStr, 10);
    const r = parseInt(rStr, 10);
    const p = parseInt(pStr, 10);

    // Batasi parameter agar tidak terjadi serangan DoS alokasi memori
    if (N < 1024 || N > 65536 || r < 1 || r > 32 || p < 1 || p > 16) {
      return false;
    }

    const expectedBuffer = Buffer.from(expectedDerivedHex, 'hex');
    const derivedBuffer = await scryptDerive(password, saltHex, expectedBuffer.length, {
      N,
      r,
      p,
      maxmem: SCRYPT_CONFIG.maxmem,
    });

    if (derivedBuffer.length !== expectedBuffer.length) {
      return false;
    }

    return timingSafeEqual(derivedBuffer, expectedBuffer);
  } catch {
    return false;
  }
}
