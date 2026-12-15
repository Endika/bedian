import { expect, test } from 'vitest';
import { loadMonsterIndex } from '../../../src/content/srd-5.2';
import { createSrdCreatureSource } from '../../../src/infrastructure/compendium/srdCreatureSource';

test('has the monsters of the SRD, with their Spanish names, for the SRD profile', async () => {
  const creatures = await createSrdCreatureSource().load('srd-5.2');
  expect(creatures).toStrictEqual(await loadMonsterIndex());
  expect(creatures?.find((creature) => creature.name === 'Esqueleto')).toMatchObject({
    challengeRating: 0.25,
  });
});

test('has none for a profile it does not know, and reads nothing for it', async () => {
  let reads = 0;
  const source = createSrdCreatureSource(async () => {
    reads += 1;
    return [];
  });
  expect(await source.load('casa')).toBeNull();
  expect(reads).toBe(0);
  expect(await source.load('srd-5.2')).toStrictEqual([]);
  expect(reads).toBe(1);
});
