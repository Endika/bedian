import { expect, test } from 'vitest';
import { isValidAmbientScript } from '../../../src/domain/ambient/AmbientScript';
import { createContentAmbientLibrary } from '../../../src/infrastructure/ambient/contentAmbientLibrary';

test('serves the scripts of the library, all of them valid', async () => {
  const scripts = await createContentAmbientLibrary().scripts();
  expect(scripts.length).toBeGreaterThan(0);
  expect(scripts.every(isValidAmbientScript)).toBe(true);
});

test('serves what the loader gives', async () => {
  const none = await createContentAmbientLibrary(async () => []).scripts();
  expect(none).toStrictEqual([]);
});
