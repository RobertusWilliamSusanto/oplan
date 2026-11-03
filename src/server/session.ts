export interface SessionPayload {
  sub: 'owner';
  exp: number; // Timestamp kedaluwarsa dalam detik
  iat: number; // Timestamp pembuatan dalam detik
}

const MINIMUM_SECRET_LENGTH = 32;

/**
 * Import HMAC key via Web Crypto API (crypto.subtle)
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
 * Menghasilkan token sesi terenkripsi/tertandatangani HMAC-SHA256 (Web Crypto).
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

  return `${payloadB64Url}.${signatureB64Url}`;
}

/**
 * Memverifikasi integritas dan masa berlaku token sesi via Web Crypto API.
 * Mengembalikan SessionPayload jika valid, atau null secara fail-closed jika tidak valid.
 */
export async function verifySessionToken(
  token: string,
  secret: string
): Promise<SessionPayload | null> {
  try {
    if (typeof token !== 'string' || typeof secret !== 'string') {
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

    const key = await importHmacKey(secret, ['verify']);
    const signatureBuffer = Buffer.from(signatureB64Url, 'base64url');
    const dataToVerify = new TextEncoder().encode(payloadB64Url);

    const isSignatureValid = await crypto.subtle.verify(
      'HMAC',
      key,
      signatureBuffer,
      dataToVerify
    );

    if (!isSignatureValid) {
      return null;
    }

    const payloadString = Buffer.from(payloadB64Url, 'base64url').toString('utf8');
    const payload = JSON.parse(payloadString) as SessionPayload;

    if (typeof payload !== 'object' || payload === null) {
      return null;
    }

    if (payload.sub !== 'owner') {
      return null;
    }

    const nowSeconds = Math.floor(Date.now() / 1000);

    if (typeof payload.exp !== 'number' || payload.exp <= nowSeconds) {
      return null;
    }

    // Toleransi clock-skew maksimal 60 detik untuk token masa depan
    if (typeof payload.iat !== 'number' || payload.iat > nowSeconds + 60) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}
