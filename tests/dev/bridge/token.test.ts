import { chmodSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { createToken, writeTokenFile } from '../../../src/dev/bridge/token';

describe('the token', () => {
  test('is 32 random bytes in base64url', () => {
    const asked: number[] = [];
    const token = createToken((size) => {
      asked.push(size);
      return Uint8Array.from({ length: size }, (_, index) => 251 - index);
    });
    expect(asked).toStrictEqual([32]);
    expect(token).toBe(
      Buffer.from(Uint8Array.from({ length: 32 }, (_, index) => 251 - index)).toString('base64url'),
    );
    expect(token).toMatch(/^[\w-]{43}$/);
    expect(token).toContain('-');
  });

  test('is different every time with the real source', () => {
    const real = (size: number) => crypto.getRandomValues(new Uint8Array(size));
    expect(createToken(real)).not.toBe(createToken(real));
  });
});

describe('the token file', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'token-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  test('holds the token and only its owner can read it', () => {
    const file = path.join(dir, 'token');
    writeTokenFile(file, 'abc');
    expect(readFileSync(file, 'utf-8')).toBe('abc');
    expect(statSync(file).mode & 0o777).toBe(0o600);
  });

  test('is made private also when it was there already, and its old content is gone', () => {
    const file = path.join(dir, 'token');
    writeFileSync(file, 'old token that is longer');
    chmodSync(file, 0o644);
    writeTokenFile(file, 'new');
    expect(readFileSync(file, 'utf-8')).toBe('new');
    expect(statSync(file).mode & 0o777).toBe(0o600);
  });
});
