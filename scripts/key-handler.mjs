/**
 * Fungsi murni pemrosesan chunk input keyboard raw-mode.
 * Mengabaikan seluruh urutan escape ANSI (CSI, SS3, ESC tunggal) termasuk yang terpotong di batas chunk.
 * Menangani Backspace per Unicode code point (aman untuk emoji/astral characters).
 * Menangani Enter (\r, \n), Ctrl+D (EOF), Ctrl+C (abort), dan paste multi-karakter.
 */

export function createKeyHandlerState() {
  return {
    value: '',
    escBuffer: '',
  };
}

export function applyKeyChunk(state, chunk) {
  let value = state.value;
  let escBuffer = state.escBuffer || '';
  let done = false;
  let aborted = false;

  const inputStr = typeof chunk === 'string' ? chunk : chunk.toString('utf8');

  for (const char of inputStr) {
    if (aborted) break;

    if (escBuffer.length > 0) {
      escBuffer += char;
      if (escBuffer === '\x1b[') {
        continue;
      }
      if (escBuffer === '\x1bO') {
        continue;
      }
      if (escBuffer.startsWith('\x1b[')) {
        // CSI sequence: \x1b[ diikuti parameter/intermediate bytes (0x20-0x3F), diakhiri final byte (0x40-0x7E)
        const code = char.charCodeAt(0);
        if (code >= 0x40 && code <= 0x7e) {
          escBuffer = '';
        }
        continue;
      }
      if (escBuffer.startsWith('\x1bO')) {
        // SS3 sequence: \x1bO diikuti final byte (0x40-0x7E)
        const code = char.charCodeAt(0);
        if (code >= 0x40 && code <= 0x7e) {
          escBuffer = '';
        }
        continue;
      }
      // Urutan escape umum lainnya: ESC diikuti 1 karakter
      escBuffer = '';
      continue;
    }

    if (char === '\x1b') {
      escBuffer = '\x1b';
      continue;
    }

    if (char === '\u0003') { // Ctrl+C
      aborted = true;
      break;
    }

    if (char === '\r' || char === '\n' || char === '\u0004') { // Enter atau Ctrl+D
      done = true;
      break;
    }

    if (char === '\b' || char === '\x7f') { // Backspace
      if (value.length > 0) {
        const codePoints = Array.from(value);
        codePoints.pop();
        value = codePoints.join('');
      }
      continue;
    }

    const codePoint = char.codePointAt(0);
    // Karakter cetak (ASCII >= 32 atau Unicode code point >= 32)
    if (codePoint !== undefined && codePoint >= 32) {
      value += char;
    }
  }

  return {
    state: { value, escBuffer },
    value,
    done,
    aborted,
  };
}
