import { describe, expect, it } from 'vitest';
import {
  assertClassTablesUsed,
  type ClassSource,
  mapClasses,
} from '../../../../src/content/srd-5.2/mapping/classes';
import type { RawClass, RawFeature, RawLevel } from '../../../../src/content/srd-5.2/mapping/raw';
import { makeGlossary } from './glossaryFixture';

const ref = (index: string) => ({ index });

const barbarian: RawClass = {
  index: 'barbarian',
  hit_die: 12,
  primary_ability: { ability_scores: [ref('str')] },
  proficiency_choices: [
    {
      choose: 2,
      from: { options: [{ item: ref('skill-athletics') }, { item: ref('skill-history') }] },
    },
  ],
  proficiencies: [
    ref('light-armor'),
    ref('simple-weapons'),
    ref('saving-throw-str'),
    ref('saving-throw-con'),
  ],
  saving_throws: [ref('str'), ref('con')],
  starting_equipment_options: [
    {
      from: {
        options: [
          {
            option_type: 'multiple',
            items: [
              { option_type: 'counted_reference', count: 1, of: ref('greataxe') },
              { option_type: 'money', count: 15, unit: 'gp' },
            ],
          },
          { option_type: 'money', count: 75, unit: 'gp' },
        ],
      },
    },
  ],
  subclasses: [ref('path-of-the-berserker')],
};

const feature = (index: string, level: number, subclass?: string): RawFeature => ({
  index,
  class: ref('barbarian'),
  ...(subclass && { subclass: ref(subclass) }),
  level: { index: `${subclass ?? 'barbarian'}-${level}` },
});

const features: RawFeature[] = [
  feature('barbarian-rage', 1),
  feature('barbarian-subclass', 3),
  feature('barbarian-ability-score-improvement', 4),
  feature('barbarian-unarmored-defense', 1),
  feature('barbarian-brutal-strike', 9),
  feature('berserker-frenzy', 3, 'path-of-the-berserker'),
];

const levels: RawLevel[] = Array.from({ length: 20 }, (_, i) => ({
  level: i + 1,
  prof_bonus: 2,
  class: ref('barbarian'),
  features: features
    .filter((f) => f.level.index.endsWith(`-${i + 1}`))
    .map(({ index }) => ref(index)),
  class_specific: { rage_count: 2, rage_damage_bonus: 2 },
}));

const source: ClassSource = { classes: [barbarian], levels, features };

describe('mapClasses', () => {
  const [mapped] = mapClasses(source, [{ id: 'greataxe' }], makeGlossary());

  it('describes the class in Spanish', () => {
    expect(mapped).toMatchObject({
      id: 'barbarian',
      name: { masculine: 'Bárbaro', feminine: 'Bárbara', neutral: 'Bárbare' },
      hitDie: 12,
      primaryAbilities: ['str'],
      savingThrows: ['str', 'con'],
      skillChoices: { count: 2, options: ['athletics', 'history'] },
      armorProficiencies: ['light'],
      weaponProficiencies: { categories: ['simple'], weaponIds: [] },
      toolProficiencies: { granted: [], choices: [] },
      unarmoredDefense: ['con'],
      spellcasting: null,
      subclassLevel: 3,
      abilityScoreImprovementLevels: [4],
    });
    expect(mapped?.startingEquipment).toEqual([
      {
        id: 'a',
        items: [{ itemId: 'greataxe', quantity: 1 }],
        money: { currencyId: 'gp', amount: 15 },
      },
      { id: 'b', items: [], money: { currencyId: 'gp', amount: 75 } },
    ]);
  });

  it('keeps the tables, features and subclasses', () => {
    expect(mapped?.weaponMasteryByLevel).toEqual(Array(20).fill(0));
    expect(mapped?.progression.map((column) => column.id)).toEqual(['rages', 'rage-damage']);
    expect(mapped?.features.map((f) => f.id)).toEqual([
      'barbarian-rage',
      'barbarian-unarmored-defense',
      'barbarian-subclass',
      'barbarian-ability-score-improvement',
      'barbarian-brutal-strike',
    ]);
    expect(mapped?.subclasses.map((s) => [s.id, s.features.length])).toEqual([
      ['path-of-the-berserker', 1],
    ]);
  });

  it.each([6, 8, 10, 12])('accepts a hit die of d%s', (hit_die) => {
    expect(
      mapClasses({ ...source, classes: [{ ...barbarian, hit_die }] }, [], makeGlossary())[0]
        ?.hitDie,
    ).toBe(hit_die);
  });

  it('refuses another hit die', () => {
    expect(() =>
      mapClasses({ ...source, classes: [{ ...barbarian, hit_die: 7 }] }, [], makeGlossary()),
    ).toThrow('Class "barbarian" has an unsupported hit die 7');
  });

  it.each(['subclass', 'ability-score-improvement'])(
    'refuses a class that never gets %s',
    (name) => {
      const id = `barbarian-${name}`;
      const without = levels.map((row) => ({
        ...row,
        features: (row.features ?? []).filter(({ index }) => index !== id),
      }));
      expect(() =>
        mapClasses(
          { ...source, levels: without, features: features.filter((f) => f.index !== id) },
          [],
          makeGlossary(),
        ),
      ).toThrow(`Class "barbarian" has no "${name}" levels`);
    },
  );

  it('lists the levels of a recurring feature', () => {
    const recurring = levels.map((row) =>
      row.level === 8 ? { ...row, features: [ref('barbarian-ability-score-improvement')] } : row,
    );
    const [found] = mapClasses({ ...source, levels: recurring }, [], makeGlossary());
    expect(found?.abilityScoreImprovementLevels).toEqual([4, 8]);
    expect(
      found?.features.find((f) => f.id === 'barbarian-ability-score-improvement')?.levels,
    ).toEqual([4, 8]);
  });

  it('refuses Unarmored Defense out of step with the data, both ways', () => {
    const without = features.filter((f) => f.index !== 'barbarian-unarmored-defense');
    expect(() => mapClasses({ ...source, features: without }, [], makeGlossary())).toThrow(
      'Class "barbarian" has Unarmored Defense out of step with the data',
    );
    const glossary = makeGlossary();
    const text = { name: 'X', description: 'Texto.' };
    const withBard = {
      ...glossary,
      classFeatures: {
        ...glossary.classFeatures,
        'bard-subclass': text,
        'bard-unarmored-defense': text,
      },
    };
    const bardFeatures = [
      { ...feature('bard-subclass', 3), class: ref('bard') },
      { ...feature('bard-unarmored-defense', 1), class: ref('bard') },
    ].map((f) => ({ ...f, level: { index: f.level.index.replace('barbarian', 'bard') } }));
    const bardLevels = levels.map((l) => ({ ...l, class: ref('bard') }));
    expect(() =>
      mapClasses(
        { classes: [{ ...barbarian, index: 'bard' }], levels: bardLevels, features: bardFeatures },
        [],
        withBard,
      ),
    ).toThrow('Class "bard" has Unarmored Defense out of step with the data');
  });

  it('refuses features that belong to no class', () => {
    expect(() =>
      mapClasses(
        {
          ...source,
          features: [...features, { ...feature('barbarian-rage', 2), class: ref('ghost') }],
        },
        [],
        makeGlossary(),
      ),
    ).toThrow('1 features of the data belong to no class or subclass');
  });
});

describe('assertClassTablesUsed', () => {
  const toolChoice = { choose: 1, from: { options: [{}] } };
  const classOf = (index: string): RawClass => ({
    ...barbarian,
    index,
    proficiency_choices: [...barbarian.proficiency_choices, toolChoice],
    starting_equipment_options: [
      { from: { options: [{ option_type: 'money', count: 1, unit: 'gp' }] } },
    ],
  });
  const featureIdsOf = [
    'barbarian-primal-knowledge',
    'rogue-thieves-cant',
    'bard-expertise',
    'rogue-expertise',
    'ranger-deft-explorer',
    'wizard-scholar',
    'lore-bonus-proficiencies',
    'cleric-divine-order',
    'druid-primal-order',
    'hunter-hunters-prey',
    'fighter-fighting-style',
    'paladin-fighting-style',
    'ranger-fighting-style',
    'sorcerer-metamagic',
    'warlock-eldritch-invocations',
  ];
  const full: ClassSource = {
    classes: ['bard', 'druid', 'monk', 'warlock', 'wizard'].map(classOf),
    levels: [],
    features: featureIdsOf.map((id) => feature(id, 1)),
  };

  it('accepts data that still needs every table', () => {
    expect(() => assertClassTablesUsed(full)).not.toThrow();
  });

  it.each([
    [
      'an equipment fix',
      { classes: full.classes.filter((c) => c.index !== 'wizard') },
      '"wizard:a"',
    ],
    [
      'a tool choice',
      { classes: full.classes.map((c) => ({ ...c, proficiency_choices: [] })) },
      'tool choice',
    ],
    [
      'the choices of a feature',
      { features: full.features.slice(1) },
      'barbarian-primal-knowledge',
    ],
  ])('refuses a stale table: %s', (_name, patch, message) => {
    expect(() => assertClassTablesUsed({ ...full, ...patch })).toThrow(message);
  });
});
