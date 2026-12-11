import { describe, expect, it } from 'vitest';
import { mapBackgrounds } from '../../../../src/content/srd-5.2/mapping/backgrounds';
import { MissingTranslationError } from '../../../../src/content/srd-5.2/mapping/glossary';
import type {
  RawBackground,
  RawEquipment,
  RawEquipmentOption,
} from '../../../../src/content/srd-5.2/mapping/raw';
import { makeGlossary, without } from './glossaryFixture';

const glossary = makeGlossary();

const item = (index: string, count = 1, extra: object = {}): RawEquipmentOption => ({
  option_type: 'counted_reference',
  count,
  of: { index, url: `/api/2024/equipment/${index}`, ...extra },
});
const money = (count: number, unit = 'gp'): RawEquipmentOption => ({
  option_type: 'money',
  count,
  unit,
});

const equipment = (index: string, categories: string[]): RawEquipment => ({
  index,
  equipment_categories: categories.map((category) => ({ index: category })),
});

const acolyte: RawBackground = {
  index: 'acolyte',
  ability_scores: [{ index: 'int' }, { index: 'wis' }, { index: 'cha' }],
  feat: { index: 'magic-initiate', note: 'Cleric' },
  proficiencies: [
    { index: 'skill-insight' },
    { index: 'skill-religion' },
    { index: 'tool-calligraphers-supplies' },
  ],
  equipment_options: [
    {
      from: {
        options: [
          {
            option_type: 'multiple',
            items: [
              item('calligraphers-supplies'),
              item('book', 1, { note: 'Prayers' }),
              {
                option_type: 'counted_reference',
                count: 1,
                of: { index: 'holy-symbols', url: '/api/2024/equipment-categories/holy-symbols' },
              },
              item('parchment', 10),
              money(8),
            ],
          },
          money(50),
        ],
      },
    },
  ],
};

const gamingSet = (index: string) => ({ item: { index: `tool-${index}` } });
const soldier: RawBackground = {
  ...acolyte,
  index: 'soldier',
  feat: { index: 'savage-attacker' },
  proficiencies: [{ index: 'skill-athletics' }, { index: 'skill-intimidation' }],
  proficiency_choices: [{ from: { options: [gamingSet('dice'), gamingSet('cards')] } }],
  equipment_options: [
    {
      from: {
        options: [
          {
            option_type: 'multiple',
            items: [
              {
                option_type: 'choice',
                choice: { choose: 1, from: { equipment_category: { index: 'gaming-sets' } } },
              },
            ],
          },
        ],
      },
    },
  ],
};

const gear = [
  equipment('dice', ['gaming-sets', 'tools']),
  equipment('cards', ['gaming-sets', 'tools']),
];

describe('mapBackgrounds', () => {
  it('maps a background with a fixed tool, a feat list and two equipment packages', () => {
    expect(mapBackgrounds([acolyte], gear, glossary)).toEqual([
      {
        id: 'acolyte',
        name: 'Acólito',
        forms: { masculine: 'Acólito', feminine: 'Acólito', neutral: 'Acólito' },
        abilityOptions: ['int', 'wis', 'cha'],
        originFeat: 'magic-initiate',
        originFeatOption: 'cleric',
        skillProficiencies: ['insight', 'religion'],
        toolProficiency: { itemId: 'calligraphers-supplies' },
        equipment: [
          {
            id: 'a',
            items: [
              { itemId: 'calligraphers-supplies', quantity: 1 },
              { itemId: 'book', quantity: 1, note: 'de oraciones' },
              { categoryId: 'holy-symbols', quantity: 1 },
              { itemId: 'parchment', quantity: 10 },
            ],
            money: { currencyId: 'gp', amount: 8 },
          },
          { id: 'b', items: [], money: { currencyId: 'gp', amount: 50 } },
        ],
      },
    ]);
  });

  it('lets the tool be any item of the one category the options share', () => {
    const [mapped] = mapBackgrounds([soldier], gear, glossary);
    expect(mapped?.toolProficiency).toEqual({ categoryId: 'gaming-sets' });
    expect(mapped?.originFeatOption).toBeNull();
    expect(mapped?.equipment).toEqual([
      { id: 'a', items: [{ categoryId: 'gaming-sets', quantity: 1 }], money: null },
    ]);
  });

  it('keeps the unit of the money as the currency', () => {
    const copper: RawBackground = {
      ...acolyte,
      equipment_options: [{ from: { options: [money(5, 'sp')] } }],
    };
    expect(mapBackgrounds([copper], gear, glossary)[0]?.equipment).toEqual([
      { id: 'a', items: [], money: { currencyId: 'sp', amount: 5 } },
    ]);
  });

  it('names a third package c', () => {
    const three: RawBackground = {
      ...acolyte,
      equipment_options: [{ from: { options: [money(1), money(2), money(3)] } }],
    };
    expect(mapBackgrounds([three], gear, glossary)[0]?.equipment.map((p) => p.id)).toEqual([
      'a',
      'b',
      'c',
    ]);
  });

  it('treats a reference with no url as an item', () => {
    const plain: RawBackground = {
      ...acolyte,
      equipment_options: [
        {
          from: {
            options: [
              {
                option_type: 'counted_reference',
                count: 2,
                of: { index: 'rope' },
              },
            ],
          },
        },
      ],
    };
    expect(mapBackgrounds([plain], gear, glossary)[0]?.equipment[0]?.items).toEqual([
      { itemId: 'rope', quantity: 2 },
    ]);
  });

  it('has no equipment when the data has no equipment options', () => {
    expect(
      mapBackgrounds([{ ...acolyte, equipment_options: [] }], gear, glossary)[0]?.equipment,
    ).toEqual([]);
    const empty: RawBackground = { ...acolyte, equipment_options: [{ from: { options: [] } }] };
    expect(mapBackgrounds([empty], gear, glossary)[0]?.equipment).toEqual([]);
  });

  it('rejects a group inside a group', () => {
    const nested: RawBackground = {
      ...acolyte,
      equipment_options: [
        {
          from: {
            options: [{ option_type: 'multiple', items: [{ option_type: 'multiple', items: [] }] }],
          },
        },
      ],
    };
    expect(() => mapBackgrounds([nested], gear, glossary)).toThrow(
      'Background equipment package "a" nests a group inside a group',
    );
  });

  it('rejects other than three abilities', () => {
    const two: RawBackground = { ...acolyte, ability_scores: [{ index: 'int' }, { index: 'wis' }] };
    const four: RawBackground = {
      ...acolyte,
      ability_scores: [{ index: 'int' }, { index: 'wis' }, { index: 'cha' }, { index: 'str' }],
    };
    for (const wrong of [two, four]) {
      expect(() => mapBackgrounds([wrong], gear, glossary)).toThrow(
        'Background "acolyte" must offer exactly three abilities',
      );
    }
    const none: RawBackground = { ...acolyte, ability_scores: [] };
    expect(() => mapBackgrounds([none], gear, glossary)).toThrow('exactly three abilities');
    const one: RawBackground = { ...acolyte, ability_scores: [{ index: 'int' }] };
    expect(() => mapBackgrounds([one], gear, glossary)).toThrow('exactly three abilities');
  });

  it('rejects other than two skills', () => {
    const tool = { index: 'tool-calligraphers-supplies' };
    const one: RawBackground = {
      ...acolyte,
      proficiencies: [{ index: 'skill-insight' }, tool],
    };
    const three: RawBackground = {
      ...acolyte,
      proficiencies: [
        { index: 'skill-insight' },
        { index: 'skill-religion' },
        { index: 'skill-history' },
        tool,
      ],
    };
    const none: RawBackground = { ...acolyte, proficiencies: [tool] };
    for (const wrong of [none, one, three]) {
      expect(() => mapBackgrounds([wrong], gear, glossary)).toThrow(
        'Background "acolyte" must have exactly two skill proficiencies',
      );
    }
  });

  it('rejects a background with no tool category to choose from', () => {
    const noTool: RawBackground = { ...soldier, proficiency_choices: [] };
    expect(() => mapBackgrounds([noTool], gear, glossary)).toThrow(
      'Background "soldier" has no single tool category to choose from',
    );
    const unknownTools: RawBackground = {
      ...soldier,
      proficiency_choices: [{ from: { options: [gamingSet('missing')] } }],
    };
    expect(() => mapBackgrounds([unknownTools], gear, glossary)).toThrow('no single tool category');
    const apart = [equipment('dice', ['gaming-sets', 'tools']), equipment('cards', ['tools'])];
    expect(() => mapBackgrounds([soldier], apart, glossary)).toThrow('no single tool category');
    const noChoices: RawBackground = { ...soldier };
    const { proficiency_choices: _choices, ...withoutChoices } = noChoices;
    expect(() => mapBackgrounds([withoutChoices], gear, glossary)).toThrow(
      'no single tool category',
    );
  });

  it('needs every option to be in the category, not just some', () => {
    const three: RawBackground = {
      ...soldier,
      proficiency_choices: [
        { from: { options: [gamingSet('dice'), gamingSet('cards'), gamingSet('lute')] } },
      ],
    };
    const mixed = [...gear, equipment('lute', ['musical-instruments', 'tools'])];
    expect(() => mapBackgrounds([three], mixed, glossary)).toThrow('no single tool category');
  });

  it('rejects options that share several specific categories', () => {
    const two = [
      equipment('dice', ['gaming-sets', 'tools', 'weapons']),
      equipment('cards', ['gaming-sets', 'tools', 'weapons']),
    ];
    expect(() => mapBackgrounds([soldier], two, glossary)).toThrow('no single tool category');
  });

  it('fails on a note or a name the glossary lacks', () => {
    const odd: RawBackground = {
      ...acolyte,
      equipment_options: [{ from: { options: [item('book', 1, { note: 'Secrets' })] } }],
    };
    expect(() => mapBackgrounds([odd], gear, glossary)).toThrow(MissingTranslationError);
    expect(() => mapBackgrounds([odd], gear, glossary)).toThrow(
      'The Spanish glossary has no "itemNotes" entry for "Secrets"',
    );
    const inherited: RawBackground = {
      ...acolyte,
      equipment_options: [{ from: { options: [item('book', 1, { note: 'constructor' })] } }],
    };
    expect(() => mapBackgrounds([inherited], gear, glossary)).toThrow('itemNotes');
    expect(() =>
      mapBackgrounds([acolyte], gear, without(glossary, 'backgrounds', 'acolyte')),
    ).toThrow(MissingTranslationError);
  });
});
