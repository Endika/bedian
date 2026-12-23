import { describe, expect, test } from 'vitest';
import {
  ADDABLE_PAGE,
  addableItems,
  addableSpells,
} from '../../../../src/application/character/sheet/addItem';
import { sharedProfile } from '../../../fakes/fakeProfiles';

const profile = await sharedProfile();

describe('addableItems', () => {
  test('with nothing typed offers the first page of the catalogue, by name', () => {
    const { items, total } = addableItems(profile, '');
    expect(items).toHaveLength(ADDABLE_PAGE);
    expect(total).toBeGreaterThan(ADDABLE_PAGE);
    const names = items.map(({ label }) => label);
    expect(names).toStrictEqual([...names].sort((a, b) => a.localeCompare(b, 'es')));
  });
});

test('the spells are found by their name and say their level', () => {
  expect(addableSpells(profile, 'descarga de fuego').items).toEqual([
    { id: 'fire-bolt', label: 'Descarga de fuego (truco)' },
  ]);
  expect(addableSpells(profile, 'bola de fuego').items).toContainEqual({
    id: 'fireball',
    label: 'Bola de fuego (nivel 3)',
  });
  const all = addableSpells(profile, '');
  expect(all.total).toBe(profile.spells.length);
  expect(all.items).toHaveLength(ADDABLE_PAGE);
});
