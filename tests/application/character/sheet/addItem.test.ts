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

  test('finds items by their Spanish name, whatever the accents or the case', () => {
    const { items, total } = addableItems(profile, 'CUERDA');
    expect(items.map(({ id }) => id)).toContain('rope');
    expect(total).toBe(items.length);
    expect(addableItems(profile, 'acido').items).toStrictEqual([{ id: 'acid', label: 'Ácido' }]);
  });

  test('every word must match', () => {
    expect(addableItems(profile, 'cuerda zzz').total).toBe(0);
    expect(addableItems(profile, 'cuerda zzz').items).toStrictEqual([]);
  });

  test('tells apart the names the catalogue repeats', () => {
    const { items } = addableItems(profile, 'bastón');
    const labels = items.map(({ label }) => label);
    expect(new Set(labels).size).toBe(labels.length);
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
