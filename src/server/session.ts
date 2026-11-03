export interface SessionPayload {
  sub: 'owner';
  exp: number; // Timestamp kedaluwarsa dalam detik (bilangan bulat)
  iat: number; // Timestamp pembuatan dalam detik (bilangan bulat)
}

export const SESSION_TTL_SECONDS = 14 * 24 * 60 * 60; // 14 hari
export const MAX_TOKEN_LENGTH = 512;
const MINIMUM_SECRET_LENGTH = 32;

/**
 * Import HMAC-SHA256 key via Web Crypto API (crypto.subtle)
 */
async function importHmacKey(secret: string, usages: KeyUsage[]): Promise<CryptoKey> {
  const secretBytes = new TextEncoder().encode(secret);
  return await crypto.subtle.importKey(
    'raw',
    secretBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    usages
  );
}

/**
 * Menghasilkan token sesi tertandatangani HMAC-SHA256 (Web Crypto).
 * Format: <payload_base64url>.<signature_base64url>
 */
export async function createSessionToken(
  payload: SessionPayload,
  secret: string
): Promise<string> {
  if (typeof secret !== 'string' || secret.length < MINIMUM_SECRET_LENGTH) {
    throw new Error(`Secret sesi harus berupa teks minimal ${MINIMUM_SECRET_LENGTH} karakter`);
  }

  const payloadString = JSON.stringify(payload);
  const payloadB64Url = Buffer.from(payloadString, 'utf8').toString('base64url');

  const key = await importHmacKey(secret, ['sign']);
  const dataToSign = new TextEncoder().encode(payloadB64Url);
  const signatureBuffer = await crypto.subtle.sign('HMAC', key, dataToSign);
  const signatureB64Url = Buffer.from(signatureBuffer).toString('base64url');

  const token = `${payloadB64Url}.${signatureB64Url}`;
  if (token.length > MAX_TOKEN_LENGTH) {
    throw new Error(`Ukuran token sesi melebihi batas maksimum ${MAX_TOKEN_LENGTH} karakter`);
  }

  return token;
}

/**
 * Memverifikasi integritas dan masa berlaku token sesi via Web Crypto API.
 * Batas panjang token (<= 512) diperiksa SEBELUM pemrosesan kriptografi apa pun.
 * Tanda tangan diverifikasi atas payload mentah SEBELUM proses JSON.parse.
 * Verifikasi menggunakan crypto.subtle.verify (konstan-waktu).
 * Validasi payload ketat: sub === 'owner', iat/exp bilangan bulat, exp > iat,
 * exp - iat <= SESSION_TTL_SECONDS, toleransi iat <= 60 detik di masa depan.
 * Mengembalikan SessionPayload jika sah, atau null secara fail-closed jika tidak sah.
 */
export async function verifySessionToken(
  token: string,
  secret: string
): Promise<SessionPayload | null> {
  try {
    if (typeof token !== 'string' || typeof secret !== 'string') {
      return null;
    }

    // Pemeriksaan batas panjang sebelum kerja apa pun
    if (token.length === 0 || token.length > MAX_TOKEN_LENGTH) {
      return null;
    }

    if (secret.length < MINIMUM_SECRET_LENGTH) {
      return null;
    }

    const dotIndex = token.indexOf('.');
    if (dotIndex === -1 || dotIndex !== token.lastIndexOf('.')) {
      // Token harus memiliki tepat dua bagian terpisah oleh satu titik
      return null;
    }

    const payloadB64Url = token.slice(0, dotIndex);
    const signatureB64Url = token.slice(dotIndex + 1);

    if (!payloadB64Url || !signatureB64Url) {
      return null;
    }

    // Validasi karakter base64url tanpa padding '='
    if (!/^[A-Za-z0-9_-]+$/.test(payloadB64Url) || !/^[A-Za-z0-9_-]+$/.test(signatureB64Url)) {
      return null;
    }

    // Penegakan representasi kanonikal: decode dan encode ulang harus identik
    // Mencegah mutasi 2 bit sisa pada karakter ke-43 base64url (HMAC-SHA256 256 bit = 42*6 + 4 bit data + 2 bit padding; 4 karakter alfabet berbagi byte yang sama)
    const signatureBuffer = Buffer.from(signatureB64Url, 'base64url');
    if (signatureBuffer.toString('base64url') !== signatureB64Url) {
      return null;
    }

    const payloadBuffer = Buffer.from(payloadB64Url, 'base64url');
    if (payloadBuffer.toString('base64url') !== payloadB64Url) {
      return null;
    }

    const key = await importHmacKey(secret, ['verify']);
    const dataToVerify = new TextEncoder().encode(payloadB64Url);

    // Verifikasi tanda tangan konstan-waktu atas string payload mentah SEBELUM JSON.parse
    const isSignatureValid = await crypto.subtle.verify(
      'HMAC',
      key,
      signatureBuffer,
      dataToVerify
    );

    if (!isSignatureValid) {
      return null;
    }

    // JSON.parse hanya dijalankan setelah tanda tangan kriptografis terbukti otentik
    const payloadString = payloadBuffer.toString('utf8');
    const payload = JSON.parse(payloadString) as SessionPayload;

    if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
      return null;
    }

    if (payload.sub !== 'owner') {
      return null;
    }

    if (!Number.isInteger(payload.iat) || !Number.isInteger(payload.exp)) {
      return null;
    }

    if (payload.exp <= payload.iat) {
      return null;
    }

    if (payload.exp - payload.iat > SESSION_TTL_SECONDS) {
      return null;
    }

    const nowSeconds = Math.floor(Date.now() / 1000);

    if (payload.exp <= nowSeconds) {
      return null;
    }

    // Toleransi clock-skew maksimal 60 detik untuk token masa depan
    if (payload.iat > nowSeconds + 60) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}
