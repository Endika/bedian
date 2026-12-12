import { describe, expect, test } from 'vitest';
import {
  MAX_SIGN_IDS,
  parseConfirmBody,
  parseSignBody,
  parseUploadBody,
} from '../../../src/server/assets/body';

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
    ['nothing', null],
    ['a list', [good]],
    ['text', 'image'],
    ['a number', 5],
  ])('%s is not a body', (_name, body) => {
    expect(parseUploadBody(body)).toStrictEqual({ ok: false, error: 'invalid_request' });
  });

  test.each([
    ['an unknown kind', { kind: 'video' }],
    ['no kind', { kind: undefined }],
    ['a type that is not text', { type: 5 }],
    ['no type', { type: undefined }],
    ['no bytes', { bytes: undefined }],
    ['zero bytes', { bytes: 0 }],
    ['negative bytes', { bytes: -1 }],
    ['fractional bytes', { bytes: 10.5 }],
    ['bytes as text', { bytes: '1000' }],
    ['infinite bytes', { bytes: Number.POSITIVE_INFINITY }],
    ['no width', { width: undefined }],
    ['zero width', { width: 0 }],
    ['a width over 2560', { width: 2561 }],
    ['a fractional width', { width: 10.5 }],
    ['a width as text', { width: '10' }],
    ['no height', { height: undefined }],
    ['zero height', { height: 0 }],
    ['a height over 2560', { height: 2561 }],
    ['a height as text', { height: '10' }],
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

  test.each(['image/png', 'image/svg+xml', 'image/heic', 'image/gif', 'IMAGE/WEBP', 'webp', ''])(
    'the type %j is not accepted',
    (type) => {
      expect(parseUploadBody({ ...good, type })).toStrictEqual({
        ok: false,
        error: 'unsupported_type',
      });
    },
  );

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

describe('parseConfirmBody', () => {
  test('reads an id, in lowercase', () => {
    expect(parseConfirmBody({ assetId: ID })).toBe(ID);
    expect(parseConfirmBody({ assetId: ID.toUpperCase() })).toBe(ID);
  });

  test.each([
    null,
    [],
    {},
    { assetId: 5 },
    { assetId: 'nope' },
    { assetId: `${ID}x` },
    { assetId: `x${ID}` },
  ])('refuses %j', (body) => {
    expect(parseConfirmBody(body)).toBeNull();
  });
});

describe('parseSignBody', () => {
  const other = 'a0000000-0000-4000-8000-000000000002';

  test('reads the ids once each, in lowercase', () => {
    expect(parseSignBody({ assetIds: [ID, other, ID.toUpperCase()] })).toStrictEqual([ID, other]);
  });

  test('takes between one and fifty ids', () => {
    const ids = (n: number) =>
      Array.from({ length: n }, (_, i) => `a0000000-0000-4000-8000-${String(i).padStart(12, '0')}`);
    expect(MAX_SIGN_IDS).toBe(50);
    expect(parseSignBody({ assetIds: ids(1) })).toHaveLength(1);
    expect(parseSignBody({ assetIds: ids(50) })).toHaveLength(50);
    expect(parseSignBody({ assetIds: ids(51) })).toBeNull();
    expect(parseSignBody({ assetIds: [] })).toBeNull();
  });

  test.each([null, [], {}, { assetIds: ID }, { assetIds: [ID, 'nope'] }, { assetIds: [ID, 5] }])(
    'refuses %j',
    (body) => {
      expect(parseSignBody(body)).toBeNull();
    },
  );
});
