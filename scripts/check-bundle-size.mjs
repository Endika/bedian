import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const LIMIT_BYTES = 250 * 1024;
const BASE = '/bedian/';

export function checkBundleSize(files, limitBytes) {
  const totalBytes = files.reduce((sum, file) => sum + file.gzipBytes, 0);
  return { ok: totalBytes <= limitBytes, totalBytes };
}

export function findInitialScripts(html) {
  const scripts = [...html.matchAll(/<script\b[^>]*\ssrc="([^"]+)"/g)];
  const preloads = [
    ...html.matchAll(/<link\b(?=[^>]*\srel="modulepreload")[^>]*\shref="([^"]+)"/g),
  ];
  return [...new Set([...scripts, ...preloads].map((match) => match[1]))];
}

function measure(distDir, base, url) {
  const relative = url.startsWith(base) ? url.slice(base.length) : url.replace(/^\//, '');
  const content = readFileSync(path.join(distDir, relative));
  return { name: relative, gzipBytes: gzipSync(content).length };
}

export function measureInitialScripts(distDir, base) {
  const html = readFileSync(path.join(distDir, 'index.html'), 'utf-8');
  return findInitialScripts(html).map((url) => measure(distDir, base, url));
}

export function main(distDir, limitBytes = LIMIT_BYTES) {
  const files = measureInitialScripts(distDir, BASE);
  if (files.length === 0) {
    console.error('No initial JS found in index.html: refusing to report a 0 KB bundle');
    return { result: { ok: false, totalBytes: 0 }, exitCode: 1 };
  }
  const result = checkBundleSize(files, limitBytes);
  const kb = (result.totalBytes / 1024).toFixed(1);
  console.log(`Initial JS: ${kb} KB gzip (limit ${limitBytes / 1024} KB)`);
  return { result, exitCode: result.ok ? 0 : 1 };
}

/* v8 ignore start */
// Stryker disable all
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const distDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
  process.exit(main(distDir).exitCode);
}
// Stryker restore all
/* v8 ignore stop */
