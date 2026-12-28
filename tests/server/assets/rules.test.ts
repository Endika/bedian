import { expect, test } from 'vitest';
import { MAX_FILES, MAX_TOTAL_BYTES } from '../../../src/domain/assets/quota';
import {
  CACHE_CONTROL,
  keyFor,
  keyPrefix,
  MAX_BYTES,
  MAX_SIDE,
  PENDING_TTL_MS,
  SNIFF_BYTES,
  STORED_TYPES,
  typeOfKey,
  UNUSED_GRACE_MS,
  UPLOAD_TTL_SECONDS,
} from '../../../src/server/assets/rules';

test('the limits are the ones of the plan', () => {
  expect(MAX_BYTES).toStrictEqual({ image: 600_000, portrait: 60_000 });
  expect([MAX_SIDE, MAX_FILES, MAX_TOTAL_BYTES]).toStrictEqual([2560, 300, 100_000_000]);
  expect([PENDING_TTL_MS, UPLOAD_TTL_SECONDS, SNIFF_BYTES]).toStrictEqual([3_600_000, 300, 16]);
  expect(UNUSED_GRACE_MS).toBe(86_400_000);
  expect(CACHE_CONTROL).toBe('private, max-age=3600');
  expect(STORED_TYPES).toStrictEqual(['image/webp', 'image/jpeg']);
});

test('a key lives under the prefix of its owner and is named after the file and its type', () => {
  expect(keyPrefix('ana')).toBe('u/ana/');
  expect(keyFor('ana', 'f1', 'image/webp')).toBe('u/ana/f1.webp');
  expect(keyFor('ana', 'f1', 'image/jpeg')).toBe('u/ana/f1.jpg');
});

test('the type is read back from the key', () => {
  expect(typeOfKey('u/ana/f1.webp')).toBe('image/webp');
  expect(typeOfKey('u/ana/f1.jpg')).toBe('image/jpeg');
  expect(typeOfKey('u/ana/jpg')).toBe('image/webp');
});
