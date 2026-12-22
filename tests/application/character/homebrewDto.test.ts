import { describe, expect, test } from 'vitest';
import {
  migrateCharacterData,
  toColumns,
  toValidColumns,
} from '../../../src/application/character/characterDto';
import { parseHomebrewItem } from '../../../src/application/character/homebrewDto';
import { readOrNull } from '../../../src/application/character/schema';
import type { HomebrewItem } from '../../../src/domain/character/Homebrew';
import { wizardCharacter } from '../../domain/character/creationFixtures';
import { homebrew } from '../../domain/character/homebrewFixtures';

const scimitar = homebrew();

const read = (value: unknown) => readOrNull(parseHomebrewItem, value);

describe('an item', () => {
  test.each<Partial<HomebrewItem>>([
    {},
    { effects: [{ kind: 'armor-class', bonus: 1 }] },
    {
      effects: [
        {
          kind: 'damage',
          dice: '1d6',
          damageTypeId: 'fire',
          against: { kind: 'words', text: 'goblins' },
        },
        { kind: 'damage', dice: '1d4', damageTypeId: null, against: null },
      ],
    },
    {
      effects: [
        { kind: 'healing', dice: '2d4+2' },
        { kind: 'resistance', damageTypeId: 'fire' },
        { kind: 'words', text: 'Oyes lo último que se dijo detrás de una puerta.' },
      ],
    },
    {
      effects: [
        { kind: 'advantage', on: { kind: 'ability', abilityId: 'cha' } },
        { kind: 'advantage', on: { kind: 'skill', skillId: 'stealth' } },
        { kind: 'advantage', on: { kind: 'save', abilityId: 'con' } },
      ],
    },
    { uses: { kind: 'daily', spent: true } },
    { uses: { kind: 'charges', maximum: 3, left: 1, whenSpent: 'plain' } },
    { uses: { kind: 'charges', maximum: 1, left: 0, whenSpent: 'gone' } },
    { uses: { kind: 'charges', maximum: 1, left: 0, whenSpent: 'recharge' } },
    { origin: { kind: 'campaign', campaignId: 'c1', campaignName: 'La cripta' }, offRules: true },
  ])('is read back as it was written: %j', (over) => {
    const item = { ...scimitar, ...over };
    expect(read(JSON.parse(JSON.stringify(item)))).toEqual(item);
  });

  test.each([
    ['an effect that does not exist', { effects: [{ kind: 'wish' }] }],
    ['a bonus that is not whole', { effects: [{ kind: 'attack', bonus: 0.5 }] }],
    ['uses that do not exist', { uses: { kind: 'weekly' } }],
    [
      'an ending that does not exist',
      { uses: { kind: 'charges', maximum: 1, left: 1, whenSpent: 'explodes' } },
    ],
    [
      'an ability that does not exist',
      { effects: [{ kind: 'advantage', on: { kind: 'save', abilityId: 'luck' } }] },
    ],
    ['a field that is not known', { rarity: 'rare' }],
  ])('is refused with %s', (_, over) => {
    expect(read({ ...scimitar, ...over })).toBeNull();
  });
});

test('may have a picture of its own, by the file it is kept in', () => {
  const pictured = { ...scimitar, imageAssetId: 'a1' };
  expect(read(pictured)).toStrictEqual(pictured);
  expect(read(scimitar)).not.toHaveProperty('imageAssetId');
  expect(read({ ...scimitar, imageAssetId: 5 })).toBeNull();
});

test('may be made from a spell, and from nothing else that is no item', () => {
  const spell = { ...scimitar, baseItemId: 'shield', baseKind: 'spell' };
  expect(read(spell)).toStrictEqual(spell);
  expect(read(scimitar)).not.toHaveProperty('baseKind');
  expect(read({ ...scimitar, baseKind: 'creature' })).toBeNull();
});

describe('the sheet', () => {
  test('keeps its homebrew items when it is stored', () => {
    const character = wizardCharacter({ homebrew: [scimitar] });
    expect(toValidColumns(character)?.data).toEqual(toColumns(character).data);
  });

  test('says nothing of them when it has none, as the sheets of before', () => {
    const { data } = toColumns(wizardCharacter());
    expect(data).not.toHaveProperty('homebrew');
    expect(migrateCharacterData(data, 1)).not.toHaveProperty('homebrew');
  });

  test('is refused with an item that cannot be read', () => {
    const { data } = toColumns(wizardCharacter());
    expect(
      migrateCharacterData({ ...(data as object), homebrew: [{ ...scimitar, uses: null }] }, 1),
    ).toBeNull();
  });
});
