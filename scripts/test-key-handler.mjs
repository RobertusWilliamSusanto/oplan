import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createKeyHandlerState, applyKeyChunk } from './key-handler.mjs';

function processChunks(chunks) {
  let state = createKeyHandlerState();
  let lastRes = null;
  for (const chunk of chunks) {
    lastRes = applyKeyChunk(state, chunk);
    state = lastRes.state;
    if (lastRes.aborted || lastRes.done) break;
  }
  return { ...lastRes, finalState: state };
}

describe('Pengujian Penanganan Input Raw Mode & Escape Sequence (L4c-3)', () => {
  it('1. Ketik biasa karakter per karakter menghasilkan nilai utuh', () => {
    const res = processChunks(['p', 'a', 's', 's', 'w', 'o', 'r', 'd', '\n']);
    assert.equal(res.value, 'password');
    assert.equal(res.done, true);
    assert.equal(res.aborted, false);
  });

  it('2. Backspace menghapus karakter sebelumnya', () => {
    const res = processChunks(['a', 'b', 'c', '\b', 'd', '\x7f', 'e', '\r']);
    // 'abc' -> pop 'c' -> 'ab' -> add 'd' -> 'abd' -> pop 'd' -> 'ab' -> add 'e' -> 'abe'
    assert.equal(res.value, 'abe');
    assert.equal(res.done, true);
  });

  it('3. Tombol panah (kiri/kanan/atas/bawah), Home, End, Delete di tengah ketikan diabaikan sepenuhnya', () => {
    const chunks = [
      'pass',
      '\x1b[D', // Panah kiri (CSI)
      '\x1b[C', // Panah kanan (CSI)
      '\x1b[A', // Panah atas (CSI)
      '\x1b[B', // Panah bawah (CSI)
      '\x1b[H', // Home (CSI)
      '\x1b[F', // End (CSI)
      '\x1b[3~', // Delete (CSI)
      '\x1bOA', // Panah atas (SS3)
      '\x1bOD', // Panah kiri (SS3)
      'word',
      '\n',
    ];
    const res = processChunks(chunks);
    assert.equal(res.value, 'password', 'Karakter escape sequence dilarang masuk ke nilai password');
    assert.equal(res.done, true);
  });

  it('4. Emoji + Backspace menghapus seluruh code point, bukan separuh unit UTF-16', () => {
    // 🔑 adalah surrogate pair 2 UTF-16 code units (\uD83D\uDD11)
    const res = processChunks(['a', '🔑', '\b', 'b', '\n']);
    assert.equal(res.value, 'ab', 'Backspace pada emoji harus menghapus seluruh emoji tanpa menyisakan lone surrogate');
  });

  it('5. Paste multi-karakter diterima sekaligus secara utuh', () => {
    const pasted = 'SuperSecureP@ssword123!withSpecialChars$#';
    const res = processChunks([pasted, '\r']);
    assert.equal(res.value, pasted);
    assert.equal(res.done, true);
  });

  it('6. Sinyal interupsi Ctrl+C menghasilkan status aborted', () => {
    const res = processChunks(['p', 'a', '\u0003', 's', 's']);
    assert.equal(res.aborted, true);
    assert.equal(res.done, false);
  });

  it('7. Urutan escape terpotong di batas chunk ditangani dengan benar tanpa bocor ke password', () => {
    // Chunk 1 memuat awal urutan escape, Chunk 2 memuat sisa urutan escape
    const chunks = [
      'my',
      '\x1b',   // ESC di batas chunk 1
      '[',      // [ di batas chunk 2
      '3',      // 3 di batas chunk 3
      '~',      // ~ di batas chunk 4 (menyelesaikan delete)
      'secret',
      '\x1b[',  // ESC [ di batas chunk 5
      'D',      // D di batas chunk 6 (menyelesaikan panah kiri)
      '123',
      '\n',
    ];
    const res = processChunks(chunks);
    assert.equal(res.value, 'mysecret123', 'Urutan escape yang terpecah antarchunk harus tetap terabaikan');
    assert.equal(res.done, true);
  });
});
