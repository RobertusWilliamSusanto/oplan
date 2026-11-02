import fs from 'fs';
import path from 'path';

const srcDir = path.resolve('src');
const violations = [];

function scanDir(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanDir(fullPath);
    } else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) {
      const content = fs.readFileSync(fullPath, 'utf8');
      const relPath = path.relative(process.cwd(), fullPath).replace(/\\/g, '/');

      if (relPath !== 'src/lib/app-mode.ts') {
        if (/['"`]OPlanDatabase['"`]/.test(content)) {
          violations.push(`${relPath}: Forbidden string 'OPlanDatabase'`);
        }
        if (/\bREAL_DATABASE_NAME\b/.test(content)) {
          violations.push(`${relPath}: Forbidden reference to REAL_DATABASE_NAME`);
        }
        if (/(?:new\s+DexieTaskRepository|getDatabase)\s*\(\s*['"`]/.test(content)) {
          violations.push(`${relPath}: Database name literals must only exist in app-mode.ts`);
        }
      }

      if (relPath !== 'src/lib/db.ts' && /new\s+OPlanDatabase\s*\(/.test(content)) {
        violations.push(`${relPath}: new OPlanDatabase() must only occur in db.ts`);
      }

      if (/\([^)]*\bdbName\b[^=)]*=[^)]*\)/.test(content)) {
        violations.push(`${relPath}: Parameter dbName must not have default value`);
      }
    }
  }
}

scanDir(srcDir);

if (violations.length > 0) {
  console.error('❌ Isolation check FAILED:');
  violations.forEach((v) => console.error(`  - ${v}`));
  process.exit(1);
}

console.log('✓ Isolation check PASSED: database isolation invariants strictly maintained.');
