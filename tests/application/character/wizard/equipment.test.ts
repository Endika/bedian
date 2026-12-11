import { describe, expect, test } from 'vitest';
import { buildCharacter } from '../../../../src/application/character/wizard/build';
import {
  budgetOf,
  bundlePrice,
  chosenPackages,
  coinsOf,
  packagesOf,
} from '../../../../src/application/character/wizard/equipment';
import type { EquipmentPackage, Item, RuleProfile } from '../../../../src/domain/rules/RuleProfile';
import { play, profile } from './wizardHarness';

const fighter = profile.classes.find(({ id }) => id === 'fighter');
const soldier = profile.backgrounds.find(({ id }) => id === 'soldier');

const noMoney: EquipmentPackage = {
  id: 'x',
  items: [],
  money: null,
} as unknown as EquipmentPackage;

describe('packages', () => {
  test('without a class or a background there is no package', () => {
    const draft = play([]).draft;
    expect(packagesOf(chosenPackages(draft, null, null))).toEqual([]);
    expect(chosenPackages(draft, fighter ?? null, soldier ?? null)).toEqual({
      classPackage: null,
      backgroundPackage: null,
    });
  });

  test('a package without coins adds nothing to the budget and to the denominations', () => {
    expect(budgetOf([noMoney], profile)).toBe(0);
    expect(coinsOf(250, [noMoney], profile)).toEqual({ gp: 2, sp: 5, cp: 0 });
  });
});

describe('items without a price', () => {
  const free: Item = { ...(profile.items[0] as Item), id: 'free-thing', cost: null };
  const withFree: RuleProfile = { ...profile, items: [...profile.items, free] };

  test('they have no price in the shop, and do not set the denominations', () => {
    expect(bundlePrice(free, withFree)).toBeNull();
    expect(coinsOf(100, [], withFree)).toEqual(coinsOf(100, [], profile));
  });
});

describe('the character of a draft that does not fit the profile', () => {
  test('it keeps its placeholder hit points when the stats cannot be derived', () => {
    const draft = play([
      { type: 'select-class', classId: 'fighter' },
      { type: 'select-species', speciesId: 'human' },
      { type: 'select-background', backgroundId: 'soldier' },
    ]).draft;
    expect(buildCharacter(draft, profile)?.hitPoints).toEqual({ current: 9, temporary: 0 });
    const odd = { ...draft, skillIds: ['no-such-skill'] };
    expect(buildCharacter(odd, profile)?.hitPoints).toEqual({ current: 1, temporary: 0 });
  });
});
