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

  test('is the same for the same key and number, and another for another of either', async () => {
    const first = await uuidFromKey(webCryptoSha256, KEY, 0);
    expect(await uuidFromKey(webCryptoSha256, KEY, 0)).toBe(first);
    expect(await uuidFromKey(webCryptoSha256, KEY, 1)).not.toBe(first);
    expect(await uuidFromKey(webCryptoSha256, `${KEY}x`, 0)).not.toBe(first);
  });

  test('is the hash of the key and the number, whatever the hash is', async () => {
    const seen: string[] = [];
    const sha256 = async (data: Uint8Array<ArrayBuffer>) => {
      seen.push(new TextDecoder().decode(data));
      return Uint8Array.from({ length: 32 }, (_, index) => index);
    };
    expect(await uuidFromKey(sha256, 'k', 7)).toBe('00010203-0405-5607-8809-0a0b0c0d0e0f');
    expect(seen).toStrictEqual(['bedian.combat.v1:k:7']);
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
