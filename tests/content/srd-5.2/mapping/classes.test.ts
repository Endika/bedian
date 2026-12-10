import { describe, expect, it } from 'vitest';
import {
  assertClassTablesUsed,
  type ClassSource,
  mapClasses,
} from '../../../../src/content/srd-5.2/mapping/classes';
import type {
  RawClass,
  RawFeature,
  RawLevel,
  RawSpell,
} from '../../../../src/content/srd-5.2/mapping/raw';
import { makeGlossary } from './glossaryFixture';
import { noFixes } from './realFixes';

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

const levelRows = (list: readonly RawFeature[]): RawLevel[] =>
  Array.from({ length: 20 }, (_, i) => ({
    level: i + 1,
    prof_bonus: 2,
    class: ref('barbarian'),
    features: list
      .filter((f) => f.level.index.endsWith(`-${i + 1}`))
      .map(({ index }) => ref(index)),
    class_specific: { rage_count: 2, rage_damage_bonus: 2 },
  }));
const levels = levelRows(features);

const fixes = { ...noFixes, unarmoredDefense: { barbarian: ['con'] } };

const source: ClassSource = { classes: [barbarian], levels, features, spells: [] };

describe('mapClasses', () => {
  const [mapped] = mapClasses(source, [{ id: 'greataxe' }], makeGlossary(), fixes);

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
      mapClasses({ ...source, classes: [{ ...barbarian, hit_die }] }, [], makeGlossary(), fixes)[0]
        ?.hitDie,
    ).toBe(hit_die);
  });

  it('refuses another hit die', () => {
    expect(() =>
      mapClasses({ ...source, classes: [{ ...barbarian, hit_die: 7 }] }, [], makeGlossary(), fixes),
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
          fixes,
        ),
      ).toThrow(`Class "barbarian" has no "${name}" levels`);
    },
  );

  it('lists the levels of a recurring feature', () => {
    const recurring = levels.map((row) =>
      row.level === 8 ? { ...row, features: [ref('barbarian-ability-score-improvement')] } : row,
    );
    const [found] = mapClasses({ ...source, levels: recurring }, [], makeGlossary(), fixes);
    expect(found?.abilityScoreImprovementLevels).toEqual([4, 8]);
    expect(
      found?.features.find((f) => f.id === 'barbarian-ability-score-improvement')?.levels,
    ).toEqual([4, 8]);
  });

  it('refuses Unarmored Defense out of step with the data, both ways', () => {
    const without = features.filter((f) => f.index !== 'barbarian-unarmored-defense');
    expect(() => mapClasses({ ...source, features: without }, [], makeGlossary(), fixes)).toThrow(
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
        {
          classes: [{ ...barbarian, index: 'bard' }],
          levels: bardLevels,
          features: bardFeatures,
          spells: [],
        },
        [],
        withBard,
        fixes,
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
        fixes,
      ),
    ).toThrow('1 features of the data belong to no class or subclass');
  });
});

describe('weapon mastery', () => {
  const glossary = makeGlossary();
  const text = { name: 'Maestría', description: 'Texto.' };
  const withGlossary = {
    ...glossary,
    classFeatures: { ...glossary.classFeatures, 'barbarian-weapon-mastery': text },
  };
  const list = [...features, feature('barbarian-weapon-mastery', 1)];
  const withMastery: ClassSource = { ...source, features: list, levels: levelRows(list) };

  it('gives the number of weapons the fix table has to a class with the feature', () => {
    const table = { ...fixes, weaponMastery: { barbarian: 2 } };
    expect(mapClasses(withMastery, [], withGlossary, table)[0]?.weaponMasteryByLevel).toEqual(
      Array(20).fill(2),
    );
  });

  it('refuses a class with the feature and no number of weapons', () => {
    expect(() => mapClasses(withMastery, [], withGlossary, fixes)).toThrow(
      'Class "barbarian" has Weapon Mastery but no number of weapons',
    );
  });
});

describe('the spells of the subclasses', () => {
  it('passes the spells of the data to the subclass rows', () => {
    const lifeFeatures = [
      ...features.filter((f) => f.index !== 'berserker-frenzy'),
      feature('berserker-frenzy', 3, 'life-domain'),
    ];
    const rawSpell = (index: string, level: number): RawSpell => ({
      index,
      level,
      school: ref('evocation'),
      classes: [],
      casting_time: 'Action',
      ritual: false,
      range: 'Self',
      components: ['V'],
      duration: 'Instantaneous',
      concentration: false,
    });
    const name = 'Vida';
    const [mapped] = mapClasses(
      {
        classes: [{ ...barbarian, subclasses: [ref('life-domain')] }],
        levels,
        features: lifeFeatures,
        spells: [rawSpell('aid', 2), rawSpell('bless', 1), rawSpell('death-ward', 4)],
      },
      [],
      {
        ...makeGlossary(),
        subclasses: { 'life-domain': { name: { masculine: name, feminine: name, neutral: name } } },
      },
      {
        ...fixes,
        subclassSpells: {
          'life-domain': [
            { level: 3, spellIds: ['aid', 'bless'] },
            { level: 7, spellIds: ['death-ward'] },
          ],
        },
      },
    );
    expect(mapped?.subclasses[0]?.alwaysPreparedSpells).toStrictEqual([
      { level: 3, spellIds: ['aid', 'bless'] },
      { level: 7, spellIds: ['death-ward'] },
    ]);
  });
});

describe('the extra table columns', () => {
  it('adds the columns of the fix data to the class progression', () => {
    const column = { id: 'rage-bonus', unit: 'count' as const, values: Array(20).fill(1) };
    const glossary = makeGlossary();
    const named = {
      ...glossary,
      progressions: { ...glossary.progressions, 'rage-bonus': { name: 'Bono de furia' } },
    };
    const [mapped] = mapClasses(source, [{ id: 'greataxe' }], named, {
      ...fixes,
      progressionColumns: { barbarian: [column] },
    });
    expect(mapped?.progression.map((entry) => entry.id)).toEqual([
      'rages',
      'rage-damage',
      'rage-bonus',
    ]);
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
  const used = {
    ...noFixes,
    packages: { 'wizard:a': [] },
    toolCategories: { bard: ['musical-instruments'] },
    choices: { 'bard-expertise': [] },
    subclassSpells: { 'life-domain': [] },
    progressionColumns: { wizard: [] },
  };
  const full: ClassSource = {
    classes: ['bard', 'wizard'].map((id) => ({
      ...classOf(id),
      subclasses: id === 'bard' ? [ref('life-domain')] : [],
    })),
    levels: [],
    features: [feature('bard-expertise', 2)],
    spells: [],
  };

  it('accepts data that still needs every table', () => {
    expect(() => assertClassTablesUsed(full, used)).not.toThrow();
  });

  it('refuses the extra table columns of a class the data lacks', () => {
    const stale = { ...used, progressionColumns: { wizard: [], ghost: [] } };
    expect(() => assertClassTablesUsed(full, stale)).toThrow(
      'The extra table columns of class "ghost" match no class',
    );
  });

  it.each([
    ['an equipment fix', { classes: [classOf('bard')] }, '"wizard:a"'],
    [
      'a tool choice',
      { classes: full.classes.map((c) => ({ ...c, proficiency_choices: [] })) },
      'tool choice',
    ],
    ['the choices of a feature', { features: [] }, 'bard-expertise'],
    [
      'the spells of a subclass',
      { classes: full.classes.map((c) => ({ ...c, subclasses: [] })) },
      'The spells of subclass "life-domain" match no subclass',
    ],
  ])('refuses a stale table: %s', (_name, patch, message) => {
    expect(() => assertClassTablesUsed({ ...full, ...patch }, used)).toThrow(message);
  });
});
