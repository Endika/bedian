import { expect, test } from 'vitest';
import type { CategoryId } from '../../../src/application/compendium/categories';
import { loadListing } from '../../../src/application/compendium/loadListing';
import { createFakeCompendium } from '../../fakes/fakeCompendium';

const EXPECTED: Record<CategoryId, { count: number; loads: string[] }> = {
  spells: { count: 5, loads: ['spells'] },
  monsters: { count: 5, loads: ['monsters'] },
  'magic-items': { count: 5, loads: ['magicItems'] },
  equipment: { count: 9, loads: ['equipment'] },
  feats: { count: 4, loads: ['feats'] },
  rules: { count: 7, loads: ['rules'] },
  classes: { count: 3, loads: ['classes', 'abilities'] },
  species: { count: 2, loads: ['species', 'terms'] },
  backgrounds: { count: 3, loads: ['backgrounds', 'skills'] },
};

for (const [category, expected] of Object.entries(EXPECTED) as [
  CategoryId,
  (typeof EXPECTED)[CategoryId],
][]) {
  test(`${category} loads only what its list needs`, async () => {
    const compendium = createFakeCompendium();
    const listing = await loadListing(category, compendium);
    expect(listing.entries).toHaveLength(expected.count);
    expect([...compendium.calls].sort()).toEqual([...expected.loads].sort());
  });
}

test('a failed load is passed on', async () => {
  const compendium = createFakeCompendium();
  compendium.failNext('spells');
  await expect(loadListing('spells', compendium)).rejects.toThrow();
});
