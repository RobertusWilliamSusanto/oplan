import fs from 'fs';
import path from 'path';

const violations = [];
const scanTargets = [
  { dir: path.resolve('src'), pattern: /\.(ts|tsx|js|mjs)$/ },
  { dir: path.resolve('public'), pattern: /\.js$/ },
  { dir: path.resolve('scripts'), pattern: /\.(js|mjs)$/ },
];

function checkFileContent(fullPath, content) {
  const relPath = path.relative(process.cwd(), fullPath).replace(/\\/g, '/');
  if (relPath === 'scripts/check-isolation.mjs') return;

  const isDoc = relPath.endsWith('.md') || relPath.endsWith('.example');

  // L4-d (2): Nama berawalan NEXT_PUBLIC_ yang mengandung PASSWORD, SECRET, SESSION, OWNER, atau HASH dilarang di seluruh repo
  if (/NEXT_PUBLIC_[A-Za-z0-9_]*(?:PASSWORD|SECRET|SESSION|OWNER|HASH)[A-Za-z0-9_]*/i.test(content)) {
    violations.push(`${relPath}: Forbidden NEXT_PUBLIC_ variable matching auth/session/owner/hash pattern`);
  }

  // Prinsip L4b-4: Kemunculan teks OWNER_PASSWORD_HASH dan SESSION_SECRET (bentuk apa pun) hanya di file yang diizinkan
  if (content.includes('OWNER_PASSWORD_HASH')) {
    const isAllowed = relPath.startsWith('src/server/') || relPath.startsWith('scripts/') || isDoc;
    if (!isAllowed) {
      violations.push(`${relPath}: OWNER_PASSWORD_HASH must only appear in src/server/, scripts/, or docs`);
    }
  }

  if (content.includes('SESSION_SECRET')) {
    const isAllowed = relPath.startsWith('src/server/') || relPath === 'src/proxy.ts' || relPath.startsWith('scripts/') || isDoc;
    if (!isAllowed) {
      violations.push(`${relPath}: SESSION_SECRET must only appear in src/server/, src/proxy.ts, scripts/, or docs`);
    }
  }

  // Aturan kode (hanya untuk file kode non-dokumentasi)
  if (!isDoc) {
    // 1. Invarian String Database
    if (relPath !== 'src/lib/repository-factory.ts') {
      if (/['"`]OPlanDatabase['"`]/.test(content)) {
        violations.push(`${relPath}: Forbidden string 'OPlanDatabase'`);
      }
      if (/\bREAL_DATABASE_NAME\b/.test(content)) {
        violations.push(`${relPath}: Forbidden reference to REAL_DATABASE_NAME`);
      }
      if (/(?:new\s+DexieTaskRepository|getDatabase)\s*\(\s*['"`]/.test(content)) {
        violations.push(`${relPath}: Database name literals must only exist in repository-factory.ts`);
      }
    }

    if (relPath !== 'src/lib/db.ts' && /new\s+OPlanDatabase\s*\(/.test(content)) {
      violations.push(`${relPath}: new OPlanDatabase() must only occur in db.ts`);
    }

    if (/(?<!\b(?:const|let|var)\s+)(?<!this\.)\bdbName\b(?:\s*:[^=,){;\n]+)?\s*=(?![=>])/.test(content)) {
      violations.push(`${relPath}: Parameter dbName must not have default value`);
    }

    // Invarian mode 'real':
    // Literal ['"`]real['"`] di src/**/*.{ts,tsx} dilarang selain app-mode.ts, repository-factory.ts, dan src/app/owner/page.tsx
    if (relPath.startsWith('src/') && /\.(ts|tsx)$/.test(relPath)) {
      const isAllowedReal =
        relPath === 'src/lib/app-mode.ts' ||
        relPath === 'src/lib/repository-factory.ts' ||
        relPath === 'src/app/owner/page.tsx';
      if (!isAllowedReal && /['"`]real['"`]/.test(content)) {
        violations.push(`${relPath}: Literal 'real' is only permitted in app-mode.ts, repository-factory.ts, and src/app/owner/page.tsx`);
      }
    }

    // Pemanggilan createTaskRepository('real') dilarang di luar repository-factory.ts
    if (relPath !== 'src/lib/repository-factory.ts') {
      if (/createTaskRepository\s*\(\s*['"`]real['"`]\s*\)/.test(content)) {
        violations.push(`${relPath}: createTaskRepository('real') is forbidden outside repository-factory.ts`);
      }
    }

    // L4c-4 (a.i): Impor dari './auth-core' atau '@/server/auth-core' hanya boleh dari src/server/auth.ts dan scripts/
    if (/import\s+(?:.*from\s+)?['"`](?:\.\.?\/.*auth-core|@\/server\/auth-core)['"`]/.test(content)) {
      if (relPath !== 'src/server/auth.ts' && !relPath.startsWith('scripts/')) {
        violations.push(`${relPath}: Importing auth-core is only permitted in src/server/auth.ts and scripts/`);
      }
    }

    // L4c-4 (a.ii): Identifier handleLogin|handleLogout|handleGetSession|WithStore hanya di auth-core.ts, auth.ts, scripts/
    if (relPath !== 'src/server/auth-core.ts' && relPath !== 'src/server/auth.ts' && !relPath.startsWith('scripts/')) {
      if (/\b(?:handleLogin|handleLogout|handleGetSession|\w*WithStore\w*)\b/.test(content)) {
        violations.push(`${relPath}: Auth store-handling identifiers are only permitted in auth-core.ts, auth.ts, and scripts/`);
      }
    }
  }
}

function scan(dir, pattern) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scan(fullPath, pattern);
    } else if (pattern.test(entry.name)) {
      const content = fs.readFileSync(fullPath, 'utf8');
      checkFileContent(fullPath, content);
    }
  }
}

for (const target of scanTargets) {
  scan(target.dir, target.pattern);
}

// Periksa juga berkas di direktori root repo
for (const entry of fs.readdirSync(process.cwd(), { withFileTypes: true })) {
  if (entry.isFile() && /\.(ts|tsx|js|mjs|json|example|md)$/.test(entry.name)) {
    const fullPath = path.join(process.cwd(), entry.name);
    const content = fs.readFileSync(fullPath, 'utf8');
    checkFileContent(fullPath, content);
  }
}

if (violations.length > 0) {
  console.error('❌ Isolation check FAILED:');
  violations.forEach((v) => console.error(`  - ${v}`));
  process.exit(1);
}

console.log('✓ Isolation check PASSED: database isolation invariants strictly maintained.');
