import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

function measureHtml(htmlPath, staticDir) {
  if (!fs.existsSync(htmlPath)) {
    return null;
  }

  const html = fs.readFileSync(htmlPath, 'utf8');
  const scriptRegex = /<script[^>]+src=["']([^"']+)["'][^>]*>/g;
  const scriptSources = [];
  let match;
  while ((match = scriptRegex.exec(html)) !== null) {
    scriptSources.push(match[1]);
  }

  let firstLoadRaw = 0;
  let firstLoadGzip = 0;
  const firstLoadFiles = [];

  for (const src of scriptSources) {
    const rel = src.replace(/^\/_next\/static\//, '');
    const fullPath = path.join(staticDir, rel);
    if (fs.existsSync(fullPath)) {
      const content = fs.readFileSync(fullPath);
      const rawSize = content.length;
      const gzipSize = zlib.gzipSync(content).length;
      firstLoadRaw += rawSize;
      firstLoadGzip += gzipSize;
      firstLoadFiles.push({
        src,
        rawKB: (rawSize / 1024).toFixed(2),
        gzipKB: (gzipSize / 1024).toFixed(2),
      });
    }
  }

  return {
    scriptCount: scriptSources.length,
    rawBytes: firstLoadRaw,
    rawKB: (firstLoadRaw / 1024).toFixed(2),
    gzipBytes: firstLoadGzip,
    gzipKB: (firstLoadGzip / 1024).toFixed(2),
    files: firstLoadFiles,
  };
}

function measureDir(rootDir = process.cwd()) {
  const htmlPath = path.join(rootDir, '.next', 'server', 'app', 'index.html');
  const loginHtmlPath = path.join(rootDir, '.next', 'server', 'app', 'login.html');
  const staticDir = path.join(rootDir, '.next', 'static');
  const chunksDir = path.join(staticDir, 'chunks');

  if (!fs.existsSync(htmlPath)) {
    throw new Error(`index.html not found at ${htmlPath}. Run build first.`);
  }

  const firstLoadJS = measureHtml(htmlPath, staticDir);
  const loginFirstLoadJS = measureHtml(loginHtmlPath, staticDir);

  // (B) All chunks in .next/static/chunks
  function getAllFiles(dir) {
    let results = [];
    if (!fs.existsSync(dir)) return results;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        results = results.concat(getAllFiles(p));
      } else if (/\.js$/.test(entry.name)) {
        results.push(p);
      }
    }
    return results;
  }

  const chunkFiles = getAllFiles(chunksDir);
  let totalChunksRaw = 0;
  let totalChunksGzip = 0;
  const chunkDetails = [];

  for (const file of chunkFiles) {
    const content = fs.readFileSync(file);
    const raw = content.length;
    const gzipped = zlib.gzipSync(content).length;
    totalChunksRaw += raw;
    totalChunksGzip += gzipped;
    chunkDetails.push({
      file: path.relative(rootDir, file).replace(/\\/g, '/'),
      raw,
      rawKB: (raw / 1024).toFixed(2),
      gzipKB: (gzipped / 1024).toFixed(2),
      gzipped,
    });
  }

  // Sort descending by raw size to get top 5
  chunkDetails.sort((a, b) => b.raw - a.raw);
  const top5Chunks = chunkDetails.slice(0, 5);

  return {
    rootDir,
    firstLoadJS,
    loginFirstLoadJS,
    totalChunks: {
      count: chunkFiles.length,
      rawBytes: totalChunksRaw,
      rawKB: (totalChunksRaw / 1024).toFixed(2),
      gzipBytes: totalChunksGzip,
      gzipKB: (totalChunksGzip / 1024).toFixed(2),
    },
    top5Chunks,
  };
}

const targetDir = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();
const report = measureDir(targetDir);
console.log(JSON.stringify(report, null, 2));
