import fs from 'fs';
import path from 'path';

const violations = [];
const scanTargets = [
  { dir: path.resolve('src'), pattern: /\.(ts|tsx|js|mjs)$/ },
  { dir: path.resolve('public'), pattern: /\.js$/ },
];

function scan(dir, pattern) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scan(fullPath, pattern);
    } else if (pattern.test(entry.name)) {
      const content = fs.readFileSync(fullPath, 'utf8');
      const relPath = path.relative(process.cwd(), fullPath).replace(/\\/g, '/');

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
    }
  }
}

for (const target of scanTargets) {
  scan(target.dir, target.pattern);
}

if (violations.length > 0) {
  console.error('❌ Isolation check FAILED:');
  violations.forEach((v) => console.error(`  - ${v}`));
  process.exit(1);
}

console.log('✓ Isolation check PASSED: database isolation invariants strictly maintained.');
