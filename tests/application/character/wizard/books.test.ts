import { describe, expect, test } from 'vitest';
import { equipmentBookOf } from '../../../../src/application/character/wizard/books';
import { profile } from './wizardHarness';

describe('the equipment book', () => {
  test('is the equipment of the profile, under the names the compendium texts read', () => {
    expect(equipmentBookOf(profile)).toStrictEqual({
      items: profile.items,
      weapons: profile.weapons,
      armors: profile.armors,
      categories: profile.itemCategories,
      properties: profile.weaponProperties,
      masteries: profile.weaponMasteries,
      poisons: profile.poisons,
      poisonTypes: profile.poisonTypes,
      currencies: profile.currencies,
      damageTypes: profile.damageTypes,
    });
    expect(profile.items.length).toBeGreaterThan(0);
  });
});
