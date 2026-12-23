import { describe, expect, test } from 'vitest';
import { keptAfter, keyFor } from '../../../src/application/combat/requestKeys';

describe('the key of an act', () => {
  test('is a new one when none is kept', () => {
    expect(keyFor(null, 'dash', () => 'k1')).toStrictEqual({ signature: 'dash', value: 'k1' });
  });

  test('does not ask for a new key when it keeps the old one', () => {
    let made = 0;
    keyFor({ signature: 'dash', value: 'k1' }, 'dash', () => `k${++made}`);
    expect(made).toBe(0);
  });
});

describe('the key kept once the act is answered', () => {
  const key = { signature: 'dash', value: 'k1' };

  test('is none when it was done', () => {
    expect(keptAfter(key, { ok: true, value: 1 })).toBeNull();
  });

  test.each(['network'] as const)('is kept when the failure leaves it unknown: %s', (error) => {
    expect(keptAfter(key, { ok: false, error })).toBe(key);
  });

  test.each(['conflict'] as const)('is none when the server answered no: %s', (error) => {
    expect(keptAfter(key, { ok: false, error })).toBeNull();
  });
});
