import { describe, expect, test } from 'vitest';
import { parseUploadBody } from '../../../src/server/assets/body';

const ID = 'a0000000-0000-4000-8000-000000000001';
const good = { kind: 'image', type: 'image/webp', bytes: 1000, width: 100, height: 50 };

describe('parseUploadBody', () => {
  test('reads the five fields and nothing else', () => {
    expect(
      parseUploadBody({ ...good, key: 'u/x/y.webp', owner_id: 'x', status: 'ready', id: ID }),
    ).toStrictEqual({ ok: true, request: good });
    expect(parseUploadBody({ ...good, kind: 'portrait', type: 'image/jpeg' })).toStrictEqual({
      ok: true,
      request: { ...good, kind: 'portrait', type: 'image/jpeg' },
    });
  });

  test.each([
    ['an unknown kind', { kind: 'video' }],
    ['a type that is not text', { type: 5 }],
    ['zero height', { height: 0 }],
    ['a height over 2560', { height: 2561 }],
  ])('%s is an invalid request', (_name, change) => {
    expect(parseUploadBody({ ...good, ...change })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
  });

  test('sides of 1 and 2560 are fine', () => {
    expect(parseUploadBody({ ...good, width: 1, height: 2560 }).ok).toBe(true);
    expect(parseUploadBody({ ...good, width: 2560, height: 1 }).ok).toBe(true);
  });

  test('the limit of bytes depends on the kind and is inclusive', () => {
    expect(parseUploadBody({ ...good, bytes: 600_000 }).ok).toBe(true);
    expect(parseUploadBody({ ...good, bytes: 600_001 })).toStrictEqual({
      ok: false,
      error: 'too_large',
    });
    expect(parseUploadBody({ ...good, kind: 'portrait', bytes: 60_000 }).ok).toBe(true);
    expect(parseUploadBody({ ...good, kind: 'portrait', bytes: 60_001 })).toStrictEqual({
      ok: false,
      error: 'too_large',
    });
  });

  test('a body that is malformed is refused before its type or size are judged', () => {
    expect(parseUploadBody({ ...good, type: 'image/png', bytes: 0 })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(parseUploadBody({ ...good, type: 'image/png', bytes: 9_999_999 })).toStrictEqual({
      ok: false,
      error: 'unsupported_type',
    });
  });
});
