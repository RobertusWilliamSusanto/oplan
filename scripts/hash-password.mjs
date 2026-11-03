import readline from 'node:readline';
import { randomBytes } from 'node:crypto';
import { register } from 'node:module';
import { createKeyHandlerState, applyKeyChunk } from './key-handler.mjs';

register(new URL('./ts-resolver.mjs', import.meta.url));

const { hashPassword } = await import('../src/server/password.ts');

function readPasswordTTY(prompt) {
  return new Promise((resolve) => {
    process.stdout.write(prompt);
    let state = createKeyHandlerState();

    const cleanup = () => {
      try {
        if (process.stdin.isTTY && process.stdin.setRawMode) {
          process.stdin.setRawMode(false);
        }
        process.stdin.pause();
        process.stdin.removeListener('data', onData);
      } catch {
        // Abaikan error pada penutupan stream
      }
    };

    const onExitSignal = () => {
      cleanup();
      process.stdout.write('\n');
      process.exit(130);
    };

    process.once('SIGINT', onExitSignal);

    const onData = (chunk) => {
      const res = applyKeyChunk(state, chunk);
      state = res.state;

      if (res.aborted) {
        cleanup();
        process.removeListener('SIGINT', onExitSignal);
        process.stdout.write('\n');
        process.exit(130);
      } else if (res.done) {
        cleanup();
        process.removeListener('SIGINT', onExitSignal);
        process.stdout.write('\n');
        resolve(res.value);
      }
    };

    try {
      process.stdin.setRawMode(true);
      process.stdin.resume();
      process.stdin.setEncoding('utf8');
      process.stdin.on('data', onData);
    } catch {
      cleanup();
      resolve('');
    }
  });
}

async function readTwoLinesNonTTY() {
  const rl = readline.createInterface({
    input: process.stdin,
    terminal: false,
  });
  const lines = [];
  for await (const line of rl) {
    lines.push(line.replace(/\r$/, ''));
    if (lines.length === 2) break;
  }
  return lines;
}

let pwd1 = '';
let pwd2 = '';

if (process.stdin.isTTY) {
  pwd1 = await readPasswordTTY('Masukkan kata sandi pemilik: ');
  pwd2 = await readPasswordTTY('Konfirmasi kata sandi pemilik: ');
} else {
  const lines = await readTwoLinesNonTTY();
  pwd1 = lines[0] ?? '';
  pwd2 = lines[1] ?? '';
}

if (!pwd1 || pwd1 !== pwd2) {
  console.error('Error: Kata sandi tidak cocok atau kosong.');
  process.exit(1);
}

if (pwd1.length < 12) {
  console.error('Error: Kata sandi terlalu pendek (minimal 12 karakter).');
  process.exit(1);
}

if (pwd1.length > 256) {
  console.error('Error: Kata sandi melebihi batas maksimum 256 karakter.');
  process.exit(1);
}

if (pwd1.length < 16) {
  console.warn('Peringatan: Panjang kata sandi di bawah 16 karakter. Disarankan minimal 16 karakter.');
}

const passwordHash = await hashPassword(pwd1);
const sessionSecret = randomBytes(32).toString('base64url');

console.log('# PENTING: Simpan nilai ini di file .env.local atau environment variable server.');
console.log('# Dilarang meng-commit file .env atau menempelkan secret ke repositori/chat publik.');
console.log(`OWNER_PASSWORD_HASH=${passwordHash}`);
console.log(`SESSION_SECRET=${sessionSecret}`);
