import { describe, expect, test } from 'vitest';
import { buildCharacter } from '../../../../src/application/character/wizard/build';
import {
  budgetOf,
  bundlePrice,
  categoryPicks,
  chosenPackages,
  coinsOf,
  coinsText,
  equipmentLabels,
  equipmentOf,
  packageCategories,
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

const packageOf = (klass: string, id: string): EquipmentPackage =>
  profile.classes
    .find((candidate) => candidate.id === klass)
    ?.startingEquipment.find((candidate) => candidate.id === id) as EquipmentPackage;
const backgroundPackage = (id: string): EquipmentPackage =>
  soldier?.equipment.find((candidate) => candidate.id === id) as EquipmentPackage;

const monkStart = [
  { type: 'select-class', classId: 'monk' },
  { type: 'select-species', speciesId: 'human' },
  { type: 'select-background', backgroundId: 'acolyte' },
] as const;

describe('the coins left', () => {
  test('use the currencies of the prices and of the money of the packages', () => {
    const electrum: EquipmentPackage = {
      id: 'x',
      items: [],
      money: { amount: 1, currencyId: 'ep' },
    };
    expect(coinsOf(250, [], profile)).toEqual({ gp: 2, sp: 5, cp: 0 });
    expect(coinsOf(250, [electrum], profile)).toEqual({ gp: 2, ep: 1, sp: 0, cp: 0 });
  });

  test('are written with the coins that are held, and none when there are none', () => {
    expect(coinsText({ gp: 18, sp: 5, cp: 0 }, profile.currencies)).toBe('5 pp 18 po');
    expect(coinsText({ gp: 0, sp: 0 }, profile.currencies)).toBe('Sin monedas');
    expect(coinsText({}, profile.currencies)).toBe('Sin monedas');
  });
});

describe('the price of an item', () => {
  test('is the value of one bundle in base units', () => {
    const rope = profile.items.find(({ cost }) => cost !== null) as Item;
    expect(bundlePrice(rope, profile)).toBe(
      (rope.cost?.amount as number) *
        (profile.currencies.find(({ id }) => id === rope.cost?.currencyId)?.valueInBase as number),
    );
  });
});

describe('the categories the packages ask for', () => {
  const bgA = backgroundPackage('a');
  const items = profile.items.filter(({ categories }) => categories.includes('gaming-sets'));

  test('are listed once each, with the items that fit', () => {
    expect(categoryPicks([bgA, bgA], profile)).toEqual([
      { categoryId: 'gaming-sets', options: items },
    ]);
    expect(packageCategories([bgA, bgA, packageOf('fighter', 'a')])).toEqual(['gaming-sets']);
  });
});

describe('the equipment of the character', () => {
  test('only the tools the packages take are kept, in the order picked', () => {
    const draft = {
      ...play([...monkStart, { type: 'set-package', which: 'class', id: 'a' }]).draft,
      toolIds: ['flute', 'lute'],
    };
    const packages = packagesOf(
      chosenPackages(draft, profile.classes.find(({ id }) => id === 'monk') ?? null, null),
    );
    expect(draft.toolIds).toEqual(['flute', 'lute']);
    const held = equipmentOf(draft, packages, profile).map(({ itemId }) => itemId);
    expect(held).toContain('flute');
    expect(held).not.toContain('lute');
    const labels = equipmentLabels(draft, packages, profile);
    expect(labels).toContain('Flauta');
    expect(labels).not.toContain('Laúd');
  });

  test('what is bought is not worn, but for the weapons, and joins what the package gave', () => {
    const base = play([
      { type: 'select-class', classId: 'fighter' },
      { type: 'select-species', speciesId: 'human' },
      { type: 'select-background', backgroundId: 'soldier' },
      { type: 'set-package', which: 'class', id: 'a' },
    ]).draft;
    const packages = [packageOf('fighter', 'a')];
    const draft = {
      ...base,
      purchases: [
        { itemId: 'chain-mail', quantity: 1 },
        { itemId: 'rope', quantity: 2 },
      ],
    };
    const held = equipmentOf(draft, packages, profile);
    expect(held.find(({ itemId }) => itemId === 'chain-mail')).toEqual({
      itemId: 'chain-mail',
      quantity: 2,
      equipped: true,
    });
    expect(held.find(({ itemId }) => itemId === 'rope')).toEqual({
      itemId: 'rope',
      quantity: 2,
      equipped: false,
    });
    expect(held.find(({ itemId }) => itemId === 'greatsword')).toEqual({
      itemId: 'greatsword',
      quantity: 1,
      equipped: true,
    });
    expect(held.filter(({ itemId }) => itemId === 'chain-mail')).toHaveLength(1);
    expect(held.filter(({ equipped }) => !equipped).map(({ itemId }) => itemId)).toEqual([
      'dungeoneer-pack',
      'rope',
    ]);
    expect(
      equipmentOf({ ...base, purchases: [{ itemId: 'chain-mail', quantity: 1 }] }, [], profile),
    ).toEqual([{ itemId: 'chain-mail', quantity: 1, equipped: false }]);
    expect(
      equipmentOf({ ...base, purchases: [{ itemId: 'mace', quantity: 1 }] }, [], profile),
    ).toEqual([{ itemId: 'mace', quantity: 1, equipped: true }]);
  });
});
