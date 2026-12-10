import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { copy404 } from '../../scripts/copy-404.mjs';

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'copy404-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

test('deep link fallback exists: 404.html is identical to index.html', () => {
  const html = '<!doctype html><title>Bedian</title>\n';
  writeFileSync(path.join(dir, 'index.html'), html);
  copy404(dir);
  expect(readFileSync(path.join(dir, '404.html'), 'utf-8')).toBe(html);
  expect(readFileSync(path.join(dir, 'index.html'), 'utf-8')).toBe(html);
});

test('overwrites a stale 404.html', () => {
  writeFileSync(path.join(dir, 'index.html'), 'new');
  writeFileSync(path.join(dir, '404.html'), 'old');
  copy404(dir);
  expect(readFileSync(path.join(dir, '404.html'), 'utf-8')).toBe('new');
});

test('throws a clear error when index.html is missing', () => {
  expect(() => copy404(dir)).toThrow(
    `Cannot create 404.html: ${path.join(dir, 'index.html')} does not exist`,
  );
});
