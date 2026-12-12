import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const LIMIT_BYTES = 250 * 1024;
const DICE_LIMIT_BYTES = 160 * 1024;
const DICE_CHUNK = /^createThreeDie-.+\.js$/;
// Three.js registers itself under this name; it is in the dice chunk and in no other.
const THREE_MARKER = '__THREE__';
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

/** The lazy chunk with the 3D die (Three.js), or null when the build has none or has several. */
export function measureDiceChunk(distDir) {
  const assets = path.join(distDir, 'assets');
  if (!existsSync(assets)) return null;
  const names = readdirSync(assets).filter((name) => DICE_CHUNK.test(name));
  if (names.length !== 1) return null;
  const content = readFileSync(path.join(assets, names[0]));
  return { name: `assets/${names[0]}`, gzipBytes: gzipSync(content).length };
}

/** The chunks other than the dice one that carry Three.js: they would weigh on every page. */
export function findThreeLeaks(distDir) {
  const assets = path.join(distDir, 'assets');
  if (!existsSync(assets)) return [];
  return readdirSync(assets)
    .filter((name) => name.endsWith('.js') && !DICE_CHUNK.test(name))
    .filter((name) => readFileSync(path.join(assets, name), 'utf-8').includes(THREE_MARKER))
    .map((name) => `assets/${name}`);
}

export function main(distDir, limitBytes = LIMIT_BYTES, diceLimitBytes = DICE_LIMIT_BYTES) {
  const files = measureInitialScripts(distDir, BASE);
  if (files.length === 0) {
    console.error('No initial JS found in index.html: refusing to report a 0 KB bundle');
    return { result: { ok: false, totalBytes: 0 }, exitCode: 1 };
  }
  const result = checkBundleSize(files, limitBytes);
  const kb = (result.totalBytes / 1024).toFixed(1);
  console.log(`Initial JS: ${kb} KB gzip (limit ${limitBytes / 1024} KB)`);
  const dice = measureDiceChunk(distDir);
  if (!dice) {
    console.error('No dice chunk found in assets: refusing to skip the lazy 3D budget');
    return { result, dice: null, exitCode: 1 };
  }
  const leaks = findThreeLeaks(distDir);
  if (leaks.length > 0) {
    console.error(`Three.js leaked outside the dice chunk: ${leaks.join(', ')}`);
    return { result, dice: { ...dice, ok: false }, exitCode: 1 };
  }
  const diceOk = dice.gzipBytes <= diceLimitBytes;
  console.log(
    `Dice chunk: ${(dice.gzipBytes / 1024).toFixed(1)} KB gzip (limit ${diceLimitBytes / 1024} KB)`,
  );
  return { result, dice: { ...dice, ok: diceOk }, exitCode: result.ok && diceOk ? 0 : 1 };
}

/* v8 ignore start */
// Stryker disable all
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const distDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
  process.exit(main(distDir).exitCode);
}
// Stryker restore all
/* v8 ignore stop */
