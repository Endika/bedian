import { describe, expect, test } from 'vitest';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import { idsFromKey, uuidFromKey } from '../../../src/server/combat/uuidFromKey';

const KEY = 'e0000000-0000-4000-8000-000000000001';

describe('an id from a key', () => {
  test('is shaped as a UUID of version 5 and the RFC variant', async () => {
    for (let n = 0; n < 20; n += 1) {
      expect(await uuidFromKey(webCryptoSha256, KEY, n)).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
    }
  });

  test('numbers the ids of an action one after the other, the same every time', async () => {
    const ids = idsFromKey(webCryptoSha256, KEY);
    const run = [await ids(), await ids(), await ids()];
    expect(new Set(run).size).toBe(3);
    expect(run[0]).toBe(await uuidFromKey(webCryptoSha256, KEY, 0));
    expect(run[2]).toBe(await uuidFromKey(webCryptoSha256, KEY, 2));
    const again = idsFromKey(webCryptoSha256, KEY);
    expect(await again()).toBe(run[0]);
  });
});
