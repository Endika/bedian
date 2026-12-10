import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
  checkBundleSize,
  findInitialScripts,
  main,
  measureInitialScripts,
} from '../../scripts/check-bundle-size.mjs';

const LIMIT = 250 * 1024;

test('fails when initial JS exceeds the limit', () => {
  const files = [
    { name: 'a.js', gzipBytes: 200000 },
    { name: 'b.js', gzipBytes: 60000 },
  ];
  expect(checkBundleSize(files, LIMIT)).toEqual({ ok: false, totalBytes: 260000 });
});

test('passes when initial JS is within the limit', () => {
  expect(checkBundleSize([{ name: 'a.js', gzipBytes: 100000 }], LIMIT)).toEqual({
    ok: true,
    totalBytes: 100000,
  });
});

test('passes when the total equals the limit exactly', () => {
  expect(checkBundleSize([{ name: 'a.js', gzipBytes: LIMIT }], LIMIT).ok).toBe(true);
});

test('finds scripts and modulepreloads in the built html', () => {
  const html = `<head>
    <script type="module" crossorigin src="/bedian/assets/index-1.js"></script>
    <link rel="modulepreload" crossorigin href="/bedian/assets/vendor-2.js">
    <link rel="stylesheet" href="/bedian/assets/index-3.css">
  </head>`;
  expect(findInitialScripts(html)).toEqual([
    '/bedian/assets/index-1.js',
    '/bedian/assets/vendor-2.js',
  ]);
});

test('ignores <scripts> tags and data-src attributes', () => {
  const html = '<scripts src="/x.js"></scripts><script data-src="/y.js"></script>';
  expect(findInitialScripts(html)).toEqual([]);
});

test('matches a modulepreload link with rel before href or after crossorigin', () => {
  const html = '<link crossorigin rel="modulepreload" href="/bedian/a.js">';
  expect(findInitialScripts(html)).toEqual(['/bedian/a.js']);
});

test('ignores links that are not modulepreload', () => {
  expect(findInitialScripts('<link rel="preload" href="/bedian/a.js">')).toEqual([]);
});

test('returns a url once when it is both script and preload', () => {
  const html =
    '<script type="module" src="/bedian/a.js"></script><link rel="modulepreload" href="/bedian/a.js">';
  expect(findInitialScripts(html)).toEqual(['/bedian/a.js']);
});

test('returns nothing for html without scripts', () => {
  expect(findInitialScripts('<html></html>')).toEqual([]);
});

let dist: string;

function writeDist(html: string, assets: Record<string, string>) {
  writeFileSync(path.join(dist, 'index.html'), html);
  mkdirSync(path.join(dist, 'assets'));
  for (const [name, content] of Object.entries(assets)) {
    writeFileSync(path.join(dist, 'assets', name), content);
  }
}

function noise(bytes: number) {
  let state = 1;
  let out = '';
  for (let i = 0; i < bytes; i++) {
    state = (state * 1103515245 + 12345) % 2147483648;
    out += String.fromCharCode(33 + (state % 90));
  }
  return out;
}

beforeEach(() => {
  dist = mkdtempSync(path.join(tmpdir(), 'bedian-dist-'));
});

afterEach(() => {
  rmSync(dist, { recursive: true, force: true });
  vi.restoreAllMocks();
});

test('resolves urls with and without the base and gzips each file', () => {
  const body = 'console.log(1);'.repeat(50);
  writeDist(
    '<script type="module" src="/bedian/assets/a.js"></script><script src="/assets/b.js"></script>',
    { 'a.js': body, 'b.js': body },
  );
  const gz = gzipSync(body).length;
  expect(measureInitialScripts(dist, '/bedian/')).toEqual([
    { name: 'assets/a.js', gzipBytes: gz },
    { name: 'assets/b.js', gzipBytes: gz },
  ]);
});

test('main exits 1 and reports the measured size when over the limit', () => {
  const body = noise(5000);
  writeDist('<script type="module" src="/bedian/assets/a.js"></script>', { 'a.js': body });
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  const gz = gzipSync(body).length;
  const out = main(dist, 1024);
  expect(out).toEqual({ result: { ok: false, totalBytes: gz }, exitCode: 1 });
  expect(log).toHaveBeenCalledWith(`Initial JS: ${(gz / 1024).toFixed(1)} KB gzip (limit 1 KB)`);
});

test('main exits 0 when under the limit', () => {
  writeDist('<script type="module" src="/bedian/assets/a.js"></script>', { 'a.js': 'x' });
  vi.spyOn(console, 'log').mockImplementation(() => {});
  const out = main(dist);
  expect(out.exitCode).toBe(0);
  expect(out.result.ok).toBe(true);
});

test('main exits 1 when no initial script is found', () => {
  writeFileSync(path.join(dist, 'index.html'), '<html></html>');
  const err = vi.spyOn(console, 'error').mockImplementation(() => {});
  const out = main(dist);
  expect(out.exitCode).toBe(1);
  expect(out.result).toEqual({ ok: false, totalBytes: 0 });
  expect(err).toHaveBeenCalledWith(
    'No initial JS found in index.html: refusing to report a 0 KB bundle',
  );
});

test('strips only the leading slash from urls outside the base', () => {
  mkdirSync(path.join(dist, 'other', 'assets'), { recursive: true });
  writeFileSync(path.join(dist, 'other', 'assets', 'a.js'), 'x');
  writeFileSync(path.join(dist, 'index.html'), '<script src="/other/assets/a.js"></script>');
  expect(measureInitialScripts(dist, '/bedian/').map((file) => file.name)).toEqual([
    'other/assets/a.js',
  ]);
});

test('keeps relative urls outside the base untouched', () => {
  mkdirSync(path.join(dist, 'assets', 'nested'), { recursive: true });
  writeFileSync(path.join(dist, 'assets', 'nested', 'b.js'), 'x');
  writeFileSync(path.join(dist, 'index.html'), '<script src="assets/nested/b.js"></script>');
  expect(measureInitialScripts(dist, '/bedian/').map((file) => file.name)).toEqual([
    'assets/nested/b.js',
  ]);
});
