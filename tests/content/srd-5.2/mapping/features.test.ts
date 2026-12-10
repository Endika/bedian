import { describe, expect, it } from 'vitest';
import {
  assertChoicesUsed,
  featureLevel,
  mapFeature,
  mapFeatures,
  mapSubclasses,
} from '../../../../src/content/srd-5.2/mapping/features';
import type { Glossary } from '../../../../src/content/srd-5.2/mapping/glossary';
import type { RawClass, RawFeature } from '../../../../src/content/srd-5.2/mapping/raw';
import { makeGlossary } from './glossaryFixture';
import { realGlossary } from './realGlossary';

const feature = (index: string, classId: string, level: number, subclass?: string): RawFeature => ({
  index,
  class: { index: classId },
  ...(subclass && { subclass: { index: subclass } }),
  level: { index: `${subclass ?? classId}-${level}` },
});

const levelsOf = (list: readonly RawFeature[]): Map<string, number[]> =>
  new Map(list.map((raw) => [raw.index, [featureLevel(raw)]]));
const one = (raw: RawFeature, glossary: Glossary) => mapFeature(raw, levelsOf([raw]), glossary);

describe('featureLevel', () => {
  it('reads the class level at the end of the level index', () => {
    expect(featureLevel(feature('a', 'barbarian', 17))).toBe(17);
  });

  it.each(['barbarian-x', 'barbarian-0', 'barbarian-1.5', 'barbarian-'])(
    'refuses the level index %s',
    (index) => {
      expect(() => featureLevel({ ...feature('rage', 'barbarian', 1), level: { index } })).toThrow(
        'Feature "rage" has no class level',
      );
    },
  );
});

describe('mapFeature', () => {
  it('translates a feature of level 1 to 5 with its text', () => {
    expect(one(feature('barbarian-rage', 'barbarian', 1), makeGlossary())).toEqual({
      id: 'barbarian-rage',
      name: 'Furia',
      level: 1,
      levels: [1],
      description: 'Te enfureces.',
      choices: [],
    });
    expect(one(feature('barbarian-rage', 'barbarian', 5), makeGlossary()).level).toBe(5);
  });

  it('keeps only the name above level 5', () => {
    expect(one(feature('barbarian-brutal-strike', 'barbarian', 9), makeGlossary())).toEqual({
      id: 'barbarian-brutal-strike',
      name: 'Golpe brutal',
      level: 9,
      levels: [9],
      description: '',
      choices: [],
    });
  });

  it('refuses a feature of level 5 or lower without text, but not of level 6', () => {
    const glossary = makeGlossary();
    const empty = { ...glossary, classFeatures: { x: { name: 'X', description: '' } } };
    expect(() => one(feature('x', 'barbarian', 5), empty)).toThrow(
      'Feature "x" is of level 5 and has no Spanish text',
    );
    expect(one(feature('x', 'barbarian', 6), empty).description).toBe('');
  });

  it('lists every level of a recurring feature and starts at the first', () => {
    const raw = feature('barbarian-rage', 'barbarian', 1);
    expect(
      mapFeature(raw, new Map([['barbarian-rage', [1, 6, 14]]]), makeGlossary()),
    ).toMatchObject({
      level: 1,
      levels: [1, 6, 14],
    });
  });

  it.each([
    ['is in no level row', new Map<string, number[]>()],
    ['starts at another level', new Map([['barbarian-rage', [2, 6]]])],
  ])('refuses a feature that %s', (_name, levels) => {
    expect(() =>
      mapFeature(feature('barbarian-rage', 'barbarian', 1), levels, makeGlossary()),
    ).toThrow('Feature "barbarian-rage" is not in the level rows of its level');
  });

  it('refuses a feature without a translation', () => {
    expect(() => one(feature('unknown', 'barbarian', 1), makeGlossary())).toThrow();
  });

  it('models the order of the cleric with its two options', () => {
    const { choices } = one(feature('cleric-divine-order', 'cleric', 1), realGlossary);
    expect(choices).toEqual([
      {
        kind: 'options',
        id: 'order',
        count: 1,
        countProgressionId: null,
        options: [
          {
            id: 'protector',
            name: 'Protector',
            description: expect.any(String),
            grants: { weaponCategories: ['martial'], armorCategories: ['heavy'] },
          },
          { id: 'thaumaturge', name: 'Taumaturgo', description: expect.any(String) },
        ],
      },
    ]);
  });

  it.each([
    [
      'barbarian-primal-knowledge',
      [{ kind: 'skill', id: 'skill', count: 1, pool: { source: 'class-skills', skillIds: null } }],
    ],
    [
      'bard-expertise',
      [
        {
          kind: 'skill',
          id: 'expertise',
          count: 2,
          pool: { source: 'proficient', skillIds: null },
        },
      ],
    ],
    [
      'rogue-expertise',
      [
        {
          kind: 'skill',
          id: 'expertise',
          count: 2,
          pool: { source: 'proficient', skillIds: null },
        },
      ],
    ],
    [
      'ranger-deft-explorer',
      [
        {
          kind: 'skill',
          id: 'expertise',
          count: 1,
          pool: { source: 'proficient', skillIds: null },
        },
        { kind: 'language', id: 'languages', count: 2 },
      ],
    ],
    [
      'wizard-scholar',
      [
        {
          kind: 'skill',
          id: 'expertise',
          count: 1,
          pool: {
            source: 'proficient',
            skillIds: ['arcana', 'history', 'investigation', 'medicine', 'nature', 'religion'],
          },
        },
      ],
    ],
    [
      'lore-bonus-proficiencies',
      [{ kind: 'skill', id: 'skills', count: 3, pool: { source: 'any', skillIds: null } }],
    ],
    [
      'fighter-fighting-style',
      [{ kind: 'feat', id: 'style', category: 'fighting-style', alternatives: [] }],
    ],
  ])('models the choices of %s', (id, expected) => {
    expect(one(feature(id, 'x', 1), realGlossary).choices).toEqual(expected);
  });

  it.each([
    ['paladin-fighting-style', ['blessed-warrior']],
    ['ranger-fighting-style', ['druidic-warrior']],
  ])('adds the extra style of %s as an alternative', (id, ids) => {
    const [choice] = one(feature(id, 'x', 2), realGlossary).choices;
    expect(choice).toMatchObject({ kind: 'feat', category: 'fighting-style' });
    expect(choice && 'alternatives' in choice && choice.alternatives.map((o) => o.id)).toEqual(ids);
  });

  it.each([
    ['druid-primal-order', ['magician', 'warden']],
    ['hunter-hunters-prey', ['colossus-slayer', 'horde-breaker']],
  ])('offers the options of %s', (id, ids) => {
    const [choice] = one(feature(id, 'x', 1), realGlossary).choices;
    expect(choice && 'options' in choice && choice.options.map((o) => o.id)).toEqual(ids);
  });

  it('gives each order its proficiencies', () => {
    const grants = (id: string, classId: string) => {
      const [choice] = one(feature(id, classId, 1), realGlossary).choices;
      return choice && 'options' in choice
        ? choice.options.map(({ id: optionId, grants }) => [optionId, grants])
        : [];
    };
    expect(grants('cleric-divine-order', 'cleric')).toEqual([
      ['protector', { weaponCategories: ['martial'], armorCategories: ['heavy'] }],
      ['thaumaturge', undefined],
    ]);
    expect(grants('druid-primal-order', 'druid')).toEqual([
      ['magician', undefined],
      ['warden', { weaponCategories: ['martial'], armorCategories: ['medium'] }],
    ]);
  });

  it('calls the choice of the hunter its prey', () => {
    const [choice] = one(
      feature('hunter-hunters-prey', 'ranger', 3, 'hunter'),
      realGlossary,
    ).choices;
    expect(choice).toMatchObject({ kind: 'options', id: 'prey', count: 1 });
  });

  it('lets the rogue pick one language besides thieves cant', () => {
    expect(one(feature('rogue-thieves-cant', 'rogue', 2), realGlossary).choices).toEqual([
      { kind: 'language', id: 'language', count: 1 },
    ]);
  });

  it('gives each invocation the level and the invocation it needs, or none', () => {
    const [choice] = one(
      feature('warlock-eldritch-invocations', 'warlock', 2),
      realGlossary,
    ).choices;
    const options = choice && 'options' in choice ? choice.options : [];
    const prerequisite = (id: string) => options.find((option) => option.id === id)?.prerequisite;
    expect(prerequisite('devils-sight')).toEqual({ level: 2 });
    expect(prerequisite('eldritch-smite')).toEqual({ level: 5, optionId: 'pact-of-the-blade' });
    expect(prerequisite('devouring-blade')).toEqual({ level: 12, optionId: 'thirsting-blade' });
    expect(prerequisite('pact-of-the-chain')).toBeUndefined();
    expect(options.filter(({ prerequisite: p }) => p !== undefined)).toHaveLength(23);
  });

  it('gives the sorcerer two of ten metamagic options', () => {
    const [choice] = one(feature('sorcerer-metamagic', 'sorcerer', 2), realGlossary).choices;
    expect(choice).toMatchObject({
      kind: 'options',
      id: 'metamagic',
      count: 1 + 1,
      countProgressionId: null,
    });
    expect(choice && 'options' in choice && choice.options).toHaveLength(10);
  });

  it('gives the warlock 28 invocations counted by their own column', () => {
    const [choice] = one(
      feature('warlock-eldritch-invocations', 'warlock', 2),
      realGlossary,
    ).choices;
    expect(choice).toMatchObject({
      kind: 'options',
      id: 'invocations',
      count: 1,
      countProgressionId: 'eldritch-invocations',
    });
    expect(choice && 'options' in choice && choice.options).toHaveLength(28);
  });
});

describe('mapFeatures', () => {
  const all = [
    feature('barbarian-subclass', 'barbarian', 3),
    feature('barbarian-rage', 'barbarian', 1),
    feature('berserker-frenzy', 'barbarian', 3, 'path-of-the-berserker'),
    feature('wizard-x', 'wizard', 1),
  ];

  it('keeps the features of the class, not of its subclasses, from the lowest level', () => {
    expect(
      mapFeatures(all, 'barbarian', undefined, levelsOf(all), makeGlossary()).map((f) => f.id),
    ).toEqual(['barbarian-rage', 'barbarian-subclass']);
  });

  it('keeps the features of one subclass', () => {
    expect(
      mapFeatures(all, 'barbarian', 'path-of-the-berserker', levelsOf(all), makeGlossary()).map(
        (f) => f.id,
      ),
    ).toEqual(['berserker-frenzy']);
  });

  it('keeps the order of equal levels', () => {
    const same = [
      feature('barbarian-subclass', 'barbarian', 3),
      feature('barbarian-rage', 'barbarian', 3),
    ];
    expect(
      mapFeatures(same, 'barbarian', undefined, levelsOf(same), makeGlossary()).map((f) => f.id),
    ).toEqual(['barbarian-subclass', 'barbarian-rage']);
  });
});

describe('mapSubclasses', () => {
  it('names each subclass and leaves its always prepared spells for the spells task', () => {
    const raw = {
      index: 'barbarian',
      subclasses: [{ index: 'path-of-the-berserker' }],
    } as unknown as RawClass;
    const all = [feature('berserker-frenzy', 'barbarian', 3, 'path-of-the-berserker')];
    expect(mapSubclasses(raw, all, levelsOf(all), makeGlossary())).toEqual([
      {
        id: 'path-of-the-berserker',
        name: {
          masculine: 'Senda del berserker',
          feminine: 'Senda del berserker',
          neutral: 'Senda del berserker',
        },
        features: [
          {
            id: 'berserker-frenzy',
            name: 'Frenesí',
            level: 3,
            levels: [3],
            description: 'Más daño.',
            choices: [],
          },
        ],
        alwaysPreparedSpells: [],
      },
    ]);
  });
});

describe('assertChoicesUsed', () => {
  const ids = (...extra: string[]) =>
    new Set([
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
      ...extra,
    ]);

  it('accepts the features the data has', () => {
    expect(() => assertChoicesUsed(ids())).not.toThrow();
  });

  it('refuses the choices of a feature the data lacks', () => {
    const features = ids();
    features.delete('bard-expertise');
    expect(() => assertChoicesUsed(features)).toThrow(
      'The choices of feature "bard-expertise" match no feature',
    );
  });

  const tables = {
    choices: {
      feature: [
        { kind: 'options' as const, id: 'o', count: 1, countProgressionId: null, optionIds: ['a'] },
      ],
    },
    grants: { a: {} },
    prerequisites: { a: {} },
  };

  it('accepts options the choices have', () => {
    expect(() => assertChoicesUsed(new Set(['feature']), tables)).not.toThrow();
  });

  it.each([
    ['grants', { grants: { a: {}, ghost: {} } }, 'ghost'],
    ['prerequisites', { prerequisites: { ghost: {} } }, 'ghost'],
  ])('refuses %s of an option the choices lack', (_name, patch, id) => {
    expect(() => assertChoicesUsed(new Set(['feature']), { ...tables, ...patch })).toThrow(
      `The data of option "${id}" matches no option`,
    );
  });

  it('ignores the choices that are not options when looking for options', () => {
    const picks = {
      ...tables,
      choices: { feature: [{ kind: 'language' as const, id: 'l', count: 1 }] },
    };
    expect(() => assertChoicesUsed(new Set(['feature']), picks)).toThrow(
      'The data of option "a" matches no option',
    );
  });
});
