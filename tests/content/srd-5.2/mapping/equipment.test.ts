import { describe, expect, it } from 'vitest';
import { mapEquipment, usedCategories } from '../../../../src/content/srd-5.2/mapping/equipment';
import { MissingTranslationError } from '../../../../src/content/srd-5.2/mapping/glossary';
import type { RawEquipment } from '../../../../src/content/srd-5.2/mapping/raw';
import { makeGlossary, without } from './glossaryFixture';

const glossary = makeGlossary();

const categories = (...ids: string[]) => ids.map((index) => ({ index }));
const slashing = { damage_dice: '1d8', damage_type: { index: 'slashing' } };

const longsword: RawEquipment = {
  index: 'longsword',
  equipment_categories: categories('martial-weapons', 'melee-weapons'),
  cost: { quantity: 15, unit: 'gp' },
  weight: 3,
  damage: slashing,
  two_handed_damage: { damage_dice: '1d10', damage_type: { index: 'slashing' } },
  range: { normal: 5 },
  properties: [{ index: 'versatile' }],
  mastery: { index: 'sap' },
};

const longbow: RawEquipment = {
  index: 'longbow',
  equipment_categories: categories('martial-weapons', 'ranged-weapons'),
  cost: { quantity: 50, unit: 'gp' },
  weight: 2,
  damage: { damage_dice: '1d8', damage_type: { index: 'piercing' } },
  range: { normal: 150, long: 600 },
  properties: [{ index: 'ammunition' }],
  mastery: { index: 'slow' },
  ammunition: { index: 'arrows' },
};

const javelin: RawEquipment = {
  index: 'javelin',
  equipment_categories: categories('simple-weapons', 'melee-weapons'),
  cost: { quantity: 5, unit: 'sp' },
  weight: 2,
  damage: { damage_dice: '1d6', damage_type: { index: 'piercing' } },
  range: { normal: 5 },
  throw_range: { normal: 30, long: 120 },
  properties: [{ index: 'thrown' }],
  mastery: { index: 'slow' },
};

const chainMail: RawEquipment = {
  index: 'chain-mail',
  equipment_categories: categories('armor', 'heavy-armor'),
  cost: { quantity: 75, unit: 'gp' },
  weight: 55,
  armor_class: { base: 16, dex_bonus: false, max_bonus: 0 },
  str_minimum: 13,
  stealth_disadvantage: true,
};

const rope: RawEquipment = {
  index: 'rope',
  equipment_categories: categories('adventuring-gear'),
  cost: { quantity: 1, unit: 'gp' },
  weight: 5,
};

describe('mapEquipment', () => {
  it('maps a melee weapon', () => {
    expect(mapEquipment([longsword], glossary, {}).weapons).toEqual([
      {
        id: 'longsword',
        name: 'Espada larga',
        categories: ['martial-weapons', 'melee-weapons'],
        cost: { currencyId: 'gp', amount: 15 },
        weight: 1.5,
        bundleSize: 1,
        category: 'martial',
        ranged: false,
        damage: '1d8',
        versatileDamage: '1d10',
        damageType: 'slashing',
        properties: ['versatile'],
        mastery: 'sap',
        range: null,
        thrownRange: null,
        ammunition: null,
      },
    ]);
  });

  it('maps a ranged weapon with its ammunition and long range in metres', () => {
    expect(mapEquipment([longbow], glossary, {}).weapons[0]).toMatchObject({
      category: 'martial',
      ranged: true,
      range: { normal: 45, long: 180 },
      thrownRange: null,
      ammunition: 'arrows',
      versatileDamage: null,
    });
  });

  it('maps a thrown weapon and a simple one', () => {
    expect(mapEquipment([javelin], glossary, {}).weapons[0]).toMatchObject({
      category: 'simple',
      ranged: false,
      range: null,
      thrownRange: { normal: 9, long: 36 },
      cost: { currencyId: 'sp', amount: 5 },
    });
  });

  it('keeps a weapon without a mastery property as null', () => {
    const { mastery: _mastery, ...improvised } = longsword;
    expect(mapEquipment([improvised], glossary, {}).weapons[0]?.mastery).toBeNull();
    const { properties: _properties, ...bare } = longsword;
    expect(mapEquipment([bare], glossary, {}).weapons[0]?.properties).toEqual([]);
  });

  it('keeps a ranged weapon with no long range as null', () => {
    const short: RawEquipment = { ...longbow, range: { normal: 30 } };
    expect(mapEquipment([short], glossary, {}).weapons[0]?.range).toEqual({
      normal: 9,
      long: null,
    });
  });

  it('rejects a ranged weapon with no range', () => {
    const { range: _range, ...rangeless } = longbow;
    expect(() => mapEquipment([rangeless], glossary, {})).toThrow('Weapon "longbow" has no range');
  });

  it('rejects a weapon of no known weapon category', () => {
    const unsorted: RawEquipment = { ...longsword, equipment_categories: categories('weapons') };
    expect(() => mapEquipment([unsorted], glossary, {})).toThrow(
      '"longsword" has no known weapon category',
    );
  });

  it('keeps the quantity sold together as the bundle size', () => {
    const arrows: RawEquipment = {
      index: 'arrows',
      equipment_categories: categories('ammunition'),
      cost: { quantity: 1, unit: 'gp' },
      weight: 1,
      quantity: 20,
    };
    expect(mapEquipment([arrows], glossary, {}).items[0]).toMatchObject({
      bundleSize: 20,
      weight: 0.5,
    });
    expect(mapEquipment([rope], glossary, {}).items[0]?.bundleSize).toBe(1);
  });

  it('moves the hide armor from the light to the medium armors', () => {
    const hide: RawEquipment = {
      index: 'hide-armor',
      equipment_categories: categories('armor', 'light-armor'),
      armor_class: { base: 12, dex_bonus: true, max_bonus: 2 },
    };
    const [armor] = mapEquipment([hide], glossary, {}).armors;
    expect(armor?.category).toBe('medium');
    expect(armor?.categories).toEqual(['armor', 'medium-armor']);
    expect(usedCategories([hide])).toEqual(['armor', 'medium-armor']);
  });

  it('fails when the fix of a category no longer applies', () => {
    const fixed: RawEquipment = {
      index: 'hide-armor',
      equipment_categories: categories('armor', 'medium-armor'),
      armor_class: { base: 12, dex_bonus: true, max_bonus: 2 },
    };
    expect(() => mapEquipment([fixed], glossary, {})).toThrow(
      'The category fix for "hide-armor" no longer applies',
    );
  });

  it.each(['artisans-tools', 'other-tools', 'gaming-sets', 'musical-instruments'])(
    'also files %s under tools',
    (category) => {
      const kit: RawEquipment = { index: 'rope', equipment_categories: categories(category) };
      expect(mapEquipment([kit], glossary, {}).items[0]?.categories).toEqual([category, 'tools']);
    },
  );

  it('files under tools an item with a tool category among others', () => {
    const kit: RawEquipment = {
      index: 'rope',
      equipment_categories: categories('adventuring-gear', 'other-tools'),
    };
    expect(mapEquipment([kit], glossary, {}).items[0]?.categories).toEqual([
      'adventuring-gear',
      'other-tools',
      'tools',
    ]);
  });

  it('does not repeat tools and leaves other items alone', () => {
    const lute: RawEquipment = {
      index: 'rope',
      equipment_categories: categories('musical-instruments', 'tools'),
    };
    expect(mapEquipment([lute], glossary, {}).items[0]?.categories).toEqual([
      'musical-instruments',
      'tools',
    ]);
    expect(mapEquipment([rope], glossary, {}).items[0]?.categories).toEqual(['adventuring-gear']);
  });

  it('rejects armor whose Dexterity cap breaks the SRD rule of its category', () => {
    const wrong: RawEquipment = {
      ...chainMail,
      equipment_categories: categories('armor', 'medium-armor'),
    };
    expect(() => mapEquipment([wrong], glossary, {})).toThrow(
      'Armor "chain-mail" is medium but has a Dexterity cap of 0',
    );
    const lightWithCap: RawEquipment = {
      ...chainMail,
      equipment_categories: categories('armor', 'light-armor'),
      armor_class: { base: 11, dex_bonus: true, max_bonus: 2 },
    };
    expect(() => mapEquipment([lightWithCap], glossary, {})).toThrow(
      'is light but has a Dexterity cap of 2',
    );
  });

  it('finds the weapon category wherever it is in the list', () => {
    const shuffled: RawEquipment = {
      ...longsword,
      equipment_categories: categories('weapons', 'melee-weapons', 'martial-weapons'),
    };
    expect(mapEquipment([shuffled], glossary, {}).weapons[0]?.category).toBe('martial');
  });

  it('maps armor with no Dexterity cap', () => {
    const leather: RawEquipment = {
      index: 'leather-armor',
      equipment_categories: categories('armor', 'light-armor'),
      cost: { quantity: 10, unit: 'gp' },
      weight: 10,
      armor_class: { base: 11, dex_bonus: true },
      str_minimum: 0,
      stealth_disadvantage: false,
    };
    expect(mapEquipment([leather], glossary, {}).armors).toEqual([
      {
        id: 'leather-armor',
        name: 'Armadura de cuero',
        categories: ['armor', 'light-armor'],
        cost: { currencyId: 'gp', amount: 10 },
        weight: 5,
        bundleSize: 1,
        category: 'light',
        baseAc: 11,
        dexCap: null,
        strengthRequirement: null,
        stealthDisadvantage: false,
      },
    ]);
  });

  it('maps heavy armor with a strength requirement and no Dexterity bonus', () => {
    expect(mapEquipment([chainMail], glossary, {}).armors[0]).toMatchObject({
      category: 'heavy',
      baseAc: 16,
      dexCap: 0,
      strengthRequirement: 13,
      stealthDisadvantage: true,
      weight: 27.5,
    });
  });

  it('maps medium armor and shields', () => {
    const breastplate: RawEquipment = {
      index: 'breastplate',
      equipment_categories: categories('armor', 'medium-armor'),
      armor_class: { base: 14, dex_bonus: true, max_bonus: 2 },
    };
    const shield: RawEquipment = {
      index: 'shield',
      equipment_categories: categories('armor', 'shields'),
      armor_class: { base: 2, dex_bonus: false },
    };
    const [medium, shielded] = mapEquipment([breastplate, shield], glossary, {}).armors;
    expect(medium).toMatchObject({
      category: 'medium',
      dexCap: 2,
      strengthRequirement: null,
      stealthDisadvantage: false,
      cost: null,
      weight: null,
    });
    expect(shielded).toMatchObject({ category: 'shield', baseAc: 2, dexCap: 0 });
  });

  it('rejects armor of no known category', () => {
    const odd: RawEquipment = { ...chainMail, equipment_categories: categories('armor') };
    expect(() => mapEquipment([odd], glossary, {})).toThrow(
      '"chain-mail" has no known armor category',
    );
  });

  it('maps everything else as a plain item with metric weight', () => {
    expect(mapEquipment([rope], glossary, {}).items).toEqual([
      {
        id: 'rope',
        name: 'Cuerda',
        categories: ['adventuring-gear'],
        cost: { currencyId: 'gp', amount: 1 },
        weight: 2.5,
        bundleSize: 1,
      },
    ]);
  });

  it('keeps a weightless or free item as null', () => {
    const dice: RawEquipment = {
      index: 'dice',
      equipment_categories: categories('gaming-sets'),
      weight: 0,
    };
    expect(mapEquipment([dice], glossary, {}).items[0]).toMatchObject({ cost: null, weight: null });
  });

  it('sorts each kind of equipment into its list', () => {
    const mapped = mapEquipment([rope, longsword, chainMail, javelin], glossary, {});
    expect(mapped.items.map((i) => i.id)).toEqual(['rope']);
    expect(mapped.weapons.map((i) => i.id)).toEqual(['longsword', 'javelin']);
    expect(mapped.armors.map((i) => i.id)).toEqual(['chain-mail']);
  });

  describe('pack contents', () => {
    const pack: RawEquipment = { ...rope, index: 'book' };
    const contents = { book: [{ itemId: 'rope', quantity: 2 }] };

    it('gives the pack what it holds and nothing else', () => {
      const { items } = mapEquipment([rope, pack], glossary, contents);
      expect(items[0]).not.toHaveProperty('contents');
      expect(items[1]?.contents).toEqual([{ itemId: 'rope', quantity: 2 }]);
    });

    it('accepts what a weapon or an armor is among the contents', () => {
      expect(() =>
        mapEquipment([longsword, pack], glossary, {
          book: [{ itemId: 'longsword', quantity: 1 }],
        }),
      ).not.toThrow();
    });

    it('fails when a pack is not gear', () => {
      expect(() => mapEquipment([longsword], glossary, { longsword: [] })).toThrow(
        'The pack contents of "longsword" name an item that is not gear',
      );
      expect(() => mapEquipment([chainMail], glossary, { 'chain-mail': [] })).toThrow('not gear');
      expect(() => mapEquipment([rope], glossary, { missing: [] })).toThrow('not gear');
    });

    it('fails when the pack holds an item the equipment lacks', () => {
      expect(() => mapEquipment([pack], glossary, contents)).toThrow(
        'The pack "book" holds "rope", which the equipment lacks',
      );
    });
  });

  it('fails when an item has no translation', () => {
    expect(() => mapEquipment([rope], without(glossary, 'items', 'rope'), {})).toThrow(
      MissingTranslationError,
    );
  });
});

describe('usedCategories', () => {
  it('lists each category once, sorted', () => {
    expect(usedCategories([longsword, longbow, rope])).toEqual([
      'adventuring-gear',
      'martial-weapons',
      'melee-weapons',
      'ranged-weapons',
    ]);
  });
});
