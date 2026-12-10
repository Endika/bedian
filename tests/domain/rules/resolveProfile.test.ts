import { describe, expect, it } from 'vitest';
import type {
  Armor,
  Background,
  CharacterClass,
  Item,
  Species,
  Spell,
  Spellcasting,
  Weapon,
} from '../../../src/domain/rules/RuleProfile';
import {
  ProfileError,
  type ProfileLayer,
  resolveProfile,
} from '../../../src/domain/rules/resolveProfile';

const dwarf: Species = {
  id: 'dwarf',
  name: 'Dwarf',
  sizes: ['medium'],
  speed: 25,
  traits: [{ id: 'darkvision', name: 'Darkvision', description: '60 ft.' }],
};
const elf: Species = { ...dwarf, id: 'elf', name: 'Elf', speed: 30, traits: [] };

const rope: Item = { id: 'rope', name: 'Rope', cost: { currencyId: 'cp', amount: 5 }, weight: 1 };
const longsword: Weapon = {
  id: 'longsword',
  name: 'Longsword',
  cost: { currencyId: 'gp', amount: 15 },
  weight: 3,
  category: 'martial',
  ranged: false,
  damage: '1d8',
  damageType: 'slashing',
  properties: ['versatile'],
  mastery: 'sap',
};
const chainMail: Armor = {
  id: 'chain-mail',
  name: 'Chain Mail',
  cost: { currencyId: 'gp', amount: 75 },
  weight: 55,
  category: 'heavy',
  baseAc: 16,
  dexCap: 0,
  strengthRequirement: 13,
  stealthDisadvantage: true,
};

const fighter: CharacterClass = {
  id: 'fighter',
  name: 'Fighter',
  hitDie: 10,
  primaryAbilities: ['str', 'dex'],
  savingThrows: ['str', 'con'],
  skillChoices: { count: 2, options: ['athletics', 'perception'] },
  armorProficiencies: ['light', 'medium', 'heavy', 'shield'],
  weaponProficiencies: { categories: ['simple', 'martial'], weaponIds: ['longsword'] },
  startingEquipment: [
    {
      id: 'a',
      items: [
        { itemId: 'chain-mail', quantity: 1 },
        { itemId: 'longsword', quantity: 1 },
        { itemId: 'rope', quantity: 1 },
      ],
      money: { currencyId: 'gp', amount: 4 },
    },
  ],
  unarmoredDefense: ['dex'],
  spellcasting: null,
  weaponMasteryByLevel: [3, 3],
  subclassLevel: 3,
  abilityScoreImprovementLevels: [4],
  features: [{ id: 'second-wind', name: 'Second Wind', level: 1, description: 'Heal.' }],
  subclasses: [],
};
const wizardSpellcasting: Spellcasting = {
  ability: 'int',
  cantripsKnown: [3, 3],
  spellsPrepared: [4, 5],
  spellSlots: [[2], [3]],
};
const wizard: CharacterClass = {
  ...fighter,
  id: 'wizard',
  name: 'Wizard',
  hitDie: 6,
  spellcasting: wizardSpellcasting,
};
const soldier: Background = {
  id: 'soldier',
  name: 'Soldier',
  abilityOptions: ['str', 'dex', 'con'],
  originFeat: 'tough',
  skillProficiencies: ['athletics', 'perception'],
  toolProficiency: 'dice',
  equipment: [
    {
      id: 'a',
      items: [{ itemId: 'rope', quantity: 2 }],
      money: { currencyId: 'cp', amount: 14 },
    },
  ],
};
const guidance: Spell = {
  id: 'guidance',
  name: 'Guidance',
  level: 0,
  school: 'divination',
  classes: ['fighter'],
  castingTime: '1 action',
  range: 'Touch',
  components: { verbal: true, somatic: true, material: null },
  duration: '1 minute',
  concentration: true,
  ritual: false,
  description: 'Help.',
};

const baseLayer: ProfileLayer = {
  id: 'fixture',
  name: 'Fixture',
  baseCurrencyId: 'cp',
  maxLevel: 2,
  xpByLevel: [0, 300],
  proficiencyBonusByLevel: [2, 2],
  abilities: ['str', 'dex', 'con', 'int', 'wis'].map((id) => ({
    id: id as 'str',
    name: id,
    abbreviation: id.toUpperCase(),
  })),
  skills: [
    { id: 'athletics', name: 'Athletics', ability: 'str' },
    { id: 'perception', name: 'Perception', ability: 'wis' },
  ],
  species: [dwarf, elf],
  backgrounds: [soldier],
  classes: [fighter],
  feats: [{ id: 'tough', name: 'Tough', category: 'origin', description: 'HP.' }],
  spells: [guidance],
  weapons: [longsword],
  armors: [chainMail],
  items: [rope],
  currencies: [
    { id: 'cp', name: 'Copper', valueInBase: 1 },
    { id: 'gp', name: 'Gold', valueInBase: 100 },
  ],
};

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    for (const child of Object.values(value)) {
      deepFreeze(child);
    }
    Object.freeze(value);
  }
  return value;
}

function expectProfileError(fn: () => unknown, message: string): void {
  expect(fn).toThrow(ProfileError);
  expect(fn).toThrow(message);
}

const without = (key: string): ProfileLayer => {
  const { [key as keyof ProfileLayer]: _omitted, ...rest } = baseLayer;
  return rest;
};

describe('resolveProfile', () => {
  it('resolves a lone base layer to the same content', () => {
    expect(resolveProfile([baseLayer])).toEqual(baseLayer);
  });

  it('lets a house layer rename a currency and keep the rest', () => {
    const house: ProfileLayer = {
      id: 'house',
      currencies: [{ id: 'gp', name: 'Coronas', valueInBase: 100 }],
    };
    const profile = resolveProfile([baseLayer, house]);
    expect(profile.id).toBe('house');
    expect(profile.name).toBe('Fixture');
    expect(profile.baseCurrencyId).toBe('cp');
    expect(profile.currencies).toEqual([
      { id: 'cp', name: 'Copper', valueInBase: 1 },
      { id: 'gp', name: 'Coronas', valueInBase: 100 },
    ]);
    const currencyIds = profile.currencies.map((c) => c.id);
    expect(currencyIds).toContain(profile.armors[0]?.cost?.currencyId);
    expect(currencyIds).toContain(profile.classes[0]?.startingEquipment[0]?.money?.currencyId);
    expect(profile.species).toEqual([dwarf, elf]);
    expect(profile.xpByLevel).toEqual([0, 300]);
  });

  it('lets a house layer swap the base currency', () => {
    const profile = resolveProfile([
      baseWithoutCopperCosts(),
      { baseCurrencyId: 'gp', currencies: [{ id: 'cp', remove: true }] },
    ]);
    expect(profile.baseCurrencyId).toBe('gp');
    expect(profile.currencies).toEqual([{ id: 'gp', name: 'Gold', valueInBase: 100 }]);
  });

  it('removes a species', () => {
    const profile = resolveProfile([baseLayer, { species: [{ id: 'dwarf', remove: true }] }]);
    expect(profile.species).toEqual([elf]);
  });

  it('adds a class after the existing ones', () => {
    const profile = resolveProfile([baseLayer, { classes: [wizard] }]);
    expect(profile.classes).toEqual([fighter, wizard]);
  });

  it('replaces an existing item whole, without merging fields', () => {
    const stub: Species = { id: 'dwarf', name: 'Duergar', sizes: ['small'], speed: 20, traits: [] };
    const profile = resolveProfile([baseLayer, { species: [stub] }]);
    expect(profile.species).toEqual([stub, elf]);
  });

  it('applies the operations of one layer in order', () => {
    const profile = resolveProfile([
      baseLayer,
      {
        species: [
          { id: 'dwarf', remove: true },
          { ...dwarf, name: 'Back again' },
        ],
      },
    ]);
    expect(profile.species).toEqual([elf, { ...dwarf, name: 'Back again' }]);
  });

  it('treats an empty layer as no change', () => {
    expect(resolveProfile([baseLayer, {}])).toEqual(resolveProfile([baseLayer]));
    expect(resolveProfile([baseLayer, { species: [] }])).toEqual(baseLayer);
  });

  it('lets the later layer win', () => {
    const first: ProfileLayer = {
      name: 'First',
      maxLevel: 3,
      xpByLevel: [0, 1, 2],
      proficiencyBonusByLevel: [2, 2, 2],
      classes: [{ ...fighter, weaponMasteryByLevel: [3, 3, 3] }],
    };
    const second: ProfileLayer = { name: 'Second' };
    expect(resolveProfile([baseLayer, first, second]).name).toBe('Second');
    expect(resolveProfile([baseLayer, second, first]).name).toBe('First');
    expect(resolveProfile([baseLayer, first, second]).maxLevel).toBe(3);
  });

  it('does not mutate its inputs', () => {
    const layers = deepFreeze([
      structuredClone(baseLayer),
      {
        name: 'House',
        species: [{ id: 'dwarf', remove: true }],
        classes: [wizard],
      } satisfies ProfileLayer,
    ]);
    const snapshot = structuredClone(layers);
    const first = resolveProfile(layers);
    expect(layers).toEqual(snapshot);
    expect(resolveProfile(layers)).toEqual(first);
  });

  it('accepts a single-level profile', () => {
    const profile = resolveProfile([
      baseLayer,
      {
        maxLevel: 1,
        xpByLevel: [0],
        proficiencyBonusByLevel: [2],
      },
    ]);
    expect(profile.maxLevel).toBe(1);
    expect(profile.xpByLevel).toEqual([0]);
  });

  describe('operations', () => {
    it('throws when removing an unknown id', () => {
      expectProfileError(
        () => resolveProfile([baseLayer, { species: [{ id: 'orc', remove: true }] }]),
        'layers[1] (species) removes unknown id "orc"',
      );
    });

    it('throws when a layer removes the same id twice', () => {
      expectProfileError(
        () =>
          resolveProfile([
            baseLayer,
            {
              species: [
                { id: 'elf', remove: true },
                { id: 'elf', remove: true },
              ],
            },
          ]),
        'layers[1] (species) removes unknown id "elf"',
      );
    });

    it('throws when a layer defines the same id twice', () => {
      expectProfileError(
        () => resolveProfile([baseLayer, { species: [dwarf, dwarf] }]),
        'layers[1] (species) defines id "dwarf" twice',
      );
      expectProfileError(
        () => resolveProfile([{ ...baseLayer, species: [dwarf, elf, { ...elf, speed: 1 }] }]),
        'layers[0] (species) defines id "elf" twice',
      );
    });

    it('allows the same id again in a later layer', () => {
      const profile = resolveProfile([
        baseLayer,
        { species: [{ ...dwarf, speed: 1 }] },
        { species: [{ ...dwarf, speed: 2 }] },
      ]);
      expect(profile.species.map((s) => s.speed)).toEqual([2, 30]);
    });

    it('allows removing and adding the same id in one layer', () => {
      const profile = resolveProfile([
        baseLayer,
        {
          species: [
            { id: 'elf', remove: true },
            { ...elf, speed: 40 },
          ],
        },
      ]);
      expect(profile.species.map((s) => s.speed)).toEqual([25, 40]);
    });

    it('allows adding, removing and adding again in one layer', () => {
      const orc: Species = { ...elf, id: 'orc' };
      const profile = resolveProfile([
        baseLayer,
        { species: [orc, { id: 'orc', remove: true }, { ...orc, speed: 35 }] },
      ]);
      expect(profile.species.map((s) => s.id)).toEqual(['dwarf', 'elf', 'orc']);
      expect(profile.species[2]?.speed).toBe(35);
    });

    it('throws when the base layer removes something', () => {
      expectProfileError(
        () => resolveProfile([{ ...baseLayer, species: [{ id: 'dwarf', remove: true }] }]),
        'layers[0] (species) removes unknown id "dwarf"',
      );
    });
  });

  describe('base layer', () => {
    it('throws when there are no layers', () => {
      expectProfileError(
        () => resolveProfile([]),
        'At least one layer (the base profile) is required',
      );
    });

    it.each(Object.keys(baseLayer))('throws when the base layer lacks %s', (key) => {
      expectProfileError(
        () => resolveProfile([without(key)]),
        `The base layer is incomplete: missing "${key}"`,
      );
    });

    it('does not accept a partial layer completed by a later one', () => {
      expectProfileError(
        () => resolveProfile([{ name: 'Partial' }, baseLayer]),
        'The base layer is incomplete',
      );
    });
  });

  describe('consistency', () => {
    it.each([0, 1.5, -1])('rejects maxLevel %s', (maxLevel) => {
      expectProfileError(
        () => resolveProfile([baseLayer, { maxLevel }]),
        'maxLevel must be a positive integer',
      );
    });

    it('rejects a table that does not cover every level', () => {
      expectProfileError(
        () => resolveProfile([baseLayer, { xpByLevel: [0] }]),
        'xpByLevel must have one entry per level (2)',
      );
      expectProfileError(
        () => resolveProfile([baseLayer, { proficiencyBonusByLevel: [2, 2, 3] }]),
        'proficiencyBonusByLevel must have one entry per level (2)',
      );
    });

    it('rejects a base currency that does not exist', () => {
      expectProfileError(
        () => resolveProfile([baseLayer, { baseCurrencyId: 'crown' }]),
        'baseCurrencyId "crown" is not a known currency',
      );
    });

    it.each([
      ['weaponMasteryByLevel', { weaponMasteryByLevel: [3] }, 'wizard'],
      [
        'spellcasting.cantripsKnown',
        { spellcasting: { ...wizardSpellcasting, cantripsKnown: [3] } },
        'wizard',
      ],
      [
        'spellcasting.spellsPrepared',
        { spellcasting: { ...wizardSpellcasting, spellsPrepared: [4] } },
        'wizard',
      ],
      [
        'spellcasting.spellSlots',
        { spellcasting: { ...wizardSpellcasting, spellSlots: [[2]] } },
        'wizard',
      ],
    ])('rejects a class with a short %s table', (name, patch, id) => {
      expectProfileError(
        () => resolveProfile([baseLayer, { classes: [{ ...wizard, ...patch }] }]),
        `class "${id}" ${name} needs at least 2 entries`,
      );
    });

    it('accepts class tables longer than maxLevel', () => {
      const profile = resolveProfile([
        baseLayer,
        { classes: [{ ...wizard, weaponMasteryByLevel: [3, 3, 3] }] },
      ]);
      expect(profile.classes).toHaveLength(2);
    });
  });

  describe('references', () => {
    const currency = { currencyId: 'sp', amount: 1 };
    it.each<[string, ProfileLayer, string]>([
      [
        'skill ability',
        { skills: [{ id: 'athletics', name: 'A', ability: 'cha' }] },
        'skill "athletics" references unknown ability "cha"',
      ],
      [
        'item cost',
        { items: [{ ...rope, cost: currency }] },
        'item "rope" references unknown currency "sp"',
      ],
      [
        'weapon cost',
        { weapons: [{ ...longsword, cost: currency }] },
        'weapon "longsword" references unknown currency "sp"',
      ],
      [
        'armor cost',
        { armors: [{ ...chainMail, cost: currency }] },
        'armor "chain-mail" references unknown currency "sp"',
      ],
      [
        'background feat',
        { backgrounds: [{ ...soldier, originFeat: 'x' }] },
        'background "soldier" references unknown feat "x"',
      ],
      [
        'background ability',
        { backgrounds: [{ ...soldier, abilityOptions: ['str', 'dex', 'cha'] }] },
        'background "soldier" references unknown ability "cha"',
      ],
      [
        'background skill',
        { backgrounds: [{ ...soldier, skillProficiencies: ['athletics', 'x'] }] },
        'background "soldier" references unknown skill "x"',
      ],
      [
        'background item',
        {
          backgrounds: [
            {
              ...soldier,
              equipment: [{ id: 'a', items: [{ itemId: 'x', quantity: 1 }], money: null }],
            },
          ],
        },
        'background "soldier" references unknown item "x"',
      ],
      [
        'background money',
        { backgrounds: [{ ...soldier, equipment: [{ id: 'a', items: [], money: currency }] }] },
        'background "soldier" references unknown currency "sp"',
      ],
      [
        'class primary ability',
        { classes: [{ ...fighter, primaryAbilities: ['cha'] }] },
        'class "fighter" references unknown ability "cha"',
      ],
      [
        'class saving throw',
        { classes: [{ ...fighter, savingThrows: ['str', 'cha'] }] },
        'class "fighter" references unknown ability "cha"',
      ],
      [
        'class unarmored defense',
        { classes: [{ ...fighter, unarmoredDefense: ['cha'] }] },
        'class "fighter" references unknown ability "cha"',
      ],
      [
        'class spellcasting ability',
        { classes: [{ ...wizard, spellcasting: { ...wizardSpellcasting, ability: 'cha' } }] },
        'class "wizard" references unknown ability "cha"',
      ],
      [
        'class skill option',
        { classes: [{ ...fighter, skillChoices: { count: 1, options: ['x'] } }] },
        'class "fighter" references unknown skill "x"',
      ],
      [
        'class weapon',
        {
          classes: [{ ...fighter, weaponProficiencies: { categories: [], weaponIds: ['x'] } }],
        },
        'class "fighter" references unknown weapon "x"',
      ],
      [
        'class item',
        {
          classes: [
            {
              ...fighter,
              startingEquipment: [{ id: 'a', items: [{ itemId: 'x', quantity: 1 }], money: null }],
            },
          ],
        },
        'class "fighter" references unknown item "x"',
      ],
      [
        'class money',
        { classes: [{ ...fighter, startingEquipment: [{ id: 'a', items: [], money: currency }] }] },
        'class "fighter" references unknown currency "sp"',
      ],
      [
        'spell class',
        { spells: [{ ...guidance, classes: ['fighter', 'ghost'] }] },
        'spell "guidance" references unknown class "ghost"',
      ],
      [
        'removed currency',
        { currencies: [{ id: 'gp', remove: true }] },
        'weapon "longsword" references unknown currency "gp"',
      ],
      [
        'removed feat',
        { feats: [{ id: 'tough', remove: true }] },
        'background "soldier" references unknown feat "tough"',
      ],
      [
        'removed item',
        { items: [{ id: 'rope', remove: true }] },
        'background "soldier" references unknown item "rope"',
      ],
      [
        'removed weapon',
        { weapons: [{ id: 'longsword', remove: true }] },
        'class "fighter" references unknown weapon "longsword"',
      ],
      [
        'removed class',
        { classes: [{ id: 'fighter', remove: true }] },
        'spell "guidance" references unknown class "fighter"',
      ],
      [
        'removed skill',
        { skills: [{ id: 'perception', remove: true }] },
        'background "soldier" references unknown skill "perception"',
      ],
      [
        'removed ability',
        { abilities: [{ id: 'wis', remove: true }] },
        'skill "perception" references unknown ability "wis"',
      ],
    ])('throws on a dangling reference: %s', (_name, layer, message) => {
      expectProfileError(() => resolveProfile([baseLayer, layer]), message);
    });

    it('accepts references to weapons and armors as equipment items', () => {
      expect(() => resolveProfile([baseLayer])).not.toThrow();
    });

    it('accepts a class and its spell added in the same layer', () => {
      const profile = resolveProfile([
        baseLayer,
        { classes: [wizard], spells: [{ ...guidance, id: 'light', classes: ['wizard'] }] },
      ]);
      expect(profile.spells.map((s) => s.id)).toEqual(['guidance', 'light']);
    });

    it('accepts a null cost and null money', () => {
      const profile = resolveProfile([
        baseLayer,
        {
          items: [{ ...rope, cost: null }],
          classes: [{ ...fighter, startingEquipment: [{ id: 'a', items: [], money: null }] }],
        },
      ]);
      expect(profile.items[0]?.cost).toBeNull();
    });
  });

  it('names the error class', () => {
    const error = new ProfileError('x');
    expect(error.name).toBe('ProfileError');
    expect(error.message).toBe('x');
    expect(error).toBeInstanceOf(Error);
  });
});

function baseWithoutCopperCosts(): ProfileLayer {
  return {
    ...baseLayer,
    baseCurrencyId: 'gp',
    items: [{ ...rope, cost: { currencyId: 'gp', amount: 1 } }],
    backgrounds: [
      {
        ...soldier,
        equipment: [{ id: 'a', items: [{ itemId: 'rope', quantity: 2 }], money: null }],
      },
    ],
  };
}
