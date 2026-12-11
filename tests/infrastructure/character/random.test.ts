import { describe, expect, test, vi } from 'vitest';
import { createCryptoRandom } from '../../../src/infrastructure/character/cryptoRandom';
import { createSrdProfileSource } from '../../../src/infrastructure/character/srdProfileSource';
import { sharedProfile } from '../../fakes/fakeProfiles';

describe('the random source', () => {
  test('the seed and the id come from the crypto of the browser', () => {
    const source = {
      getRandomValues: (array: Uint32Array) => {
        array[0] = 4242;
        return array;
      },
      randomUUID: () => 'a-uuid',
    } as unknown as Crypto;
    const random = createCryptoRandom(source);
    expect(random.seed()).toBe(4242);
    expect(random.characterId()).toBe('a-uuid');
  });

  test('the default is the global crypto', () => {
    expect(Number.isInteger(createCryptoRandom().seed())).toBe(true);
    expect(createCryptoRandom().characterId()).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('the profile source', () => {
  test('it loads once and shares the answer', async () => {
    const profile = await sharedProfile();
    const load = vi.fn(async () => profile);
    const source = createSrdProfileSource(load);
    expect(await Promise.all([source.load(), source.load()])).toEqual([profile, profile]);
    await source.load();
    expect(load).toHaveBeenCalledTimes(1);
  });

  test('after a failure it tries again', async () => {
    const profile = await sharedProfile();
    const load = vi.fn<() => Promise<typeof profile>>().mockRejectedValueOnce(new Error('offline'));
    load.mockResolvedValue(profile);
    const source = createSrdProfileSource(load);
    await expect(source.load()).rejects.toThrow('offline');
    expect(await source.load()).toBe(profile);
    expect(load).toHaveBeenCalledTimes(2);
  });

  test('by default it opens the lean SRD layer', async () => {
    const profile = await createSrdProfileSource().load();
    expect(profile.classes.map(({ id }) => id)).toContain('fighter');
    expect(profile.monsters).toEqual([]);
  });
});
