import { describe, expect, it } from 'vitest';
import {
  assertChoicesUsed,
  type FeatureContext,
  featureLevel,
  mapFeature,
  mapFeatures,
  mapSubclasses,
  optionIdsOf,
} from '../../../../src/content/srd-5.2/mapping/features';
import type { ClassFixes } from '../../../../src/content/srd-5.2/mapping/fixes';
import type { Glossary } from '../../../../src/content/srd-5.2/mapping/glossary';
import type { RawClass, RawFeature } from '../../../../src/content/srd-5.2/mapping/raw';
import { makeGlossary } from './glossaryFixture';
import { noFixes, realFixes } from './realFixes';
import { realGlossary } from './realGlossary';

const feature = (index: string, classId: string, level: number, subclass?: string): RawFeature => ({
  index,
  class: { index: classId },
  ...(subclass && { subclass: { index: subclass } }),
  level: { index: `${subclass ?? classId}-${level}` },
});

const levelsOf = (list: readonly RawFeature[]): Map<string, number[]> =>
  new Map(list.map((raw) => [raw.index, [featureLevel(raw)]]));
const contextFor = (
  list: readonly RawFeature[],
  glossary: Glossary,
  fixes: ClassFixes = realFixes,
): FeatureContext => ({ levelsOf: levelsOf(list), glossary, fixes });
const one = (raw: RawFeature, glossary: Glossary, fixes: ClassFixes = realFixes) =>
  mapFeature(raw, contextFor([raw], glossary, fixes));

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
      languageIds: [],
      choices: [],
    });
    expect(one(feature('barbarian-rage', 'barbarian', 5), makeGlossary()).level).toBe(5);
  });

  it('keeps the text of a feature of any level', () => {
    expect(one(feature('barbarian-brutal-strike', 'barbarian', 9), makeGlossary())).toEqual({
      id: 'barbarian-brutal-strike',
      name: 'Golpe brutal',
      level: 9,
      levels: [9],
      description: 'Daño adicional.',
      languageIds: [],
      choices: [],
    });
  });

  it.each([1, 6, 20])('refuses a feature of level %i without text', (level) => {
    const empty = { ...makeGlossary(), classFeatures: { x: { name: 'X', description: '' } } };
    expect(() => one(feature('x', 'barbarian', level), empty)).toThrow(
      'Feature "x" has no Spanish text',
    );
  });

  it('lists every level of a recurring feature and starts at the first', () => {
    const raw = feature('barbarian-rage', 'barbarian', 1);
    expect(
      mapFeature(raw, {
        levelsOf: new Map([['barbarian-rage', [1, 6, 14]]]),
        glossary: makeGlossary(),
        fixes: noFixes,
      }),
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
      mapFeature(feature('barbarian-rage', 'barbarian', 1), {
        levelsOf: levels,
        glossary: makeGlossary(),
        fixes: noFixes,
      }),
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
      'barbarian-epic-boon',
      [{ kind: 'feat', id: 'boon', category: 'epic-boon', alternatives: [], anyFeat: true }],
    ],
    [
      'wizard-ability-score-improvement',
      [{ kind: 'feat', id: 'feat', category: 'general', alternatives: [], anyFeat: true }],
    ],
    [
      'fighter-fighting-style',
      [{ kind: 'feat', id: 'style', category: 'fighting-style', alternatives: [], anyFeat: false }],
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
    ['cleric-blessed-strikes', ['divine-strike', 'cleric-potent-spellcasting']],
    ['druid-elemental-fury', ['primal-strike', 'druid-potent-spellcasting']],
    ['hunter-defensive-tactics', ['multiattack-defense', 'escape-the-horde']],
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

  it('leaves out the grants and the prerequisite an option does not have', () => {
    const [order] = one(feature('cleric-divine-order', 'cleric', 1), realGlossary).choices;
    const [, thaumaturge] = order && 'options' in order ? order.options : [];
    expect(thaumaturge).toStrictEqual({
      id: 'thaumaturge',
      name: 'Taumaturgo',
      description: expect.any(String),
    });
    const [invocations] = one(
      feature('warlock-eldritch-invocations', 'warlock', 2),
      realGlossary,
    ).choices;
    const chain = invocations && 'options' in invocations ? invocations.options : [];
    expect(Object.keys(chain.find(({ id }) => id === 'pact-of-the-chain') ?? {}).sort()).toEqual([
      'description',
      'id',
      'name',
    ]);
    expect(chain.find(({ id }) => id === 'eldritch-smite')?.prerequisite).toStrictEqual({
      level: 5,
      optionId: 'pact-of-the-blade',
    });
    expect(chain.find(({ id }) => id === 'devils-sight')?.prerequisite).toStrictEqual({ level: 2 });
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

  it('gives the sorcerer two of ten metamagic options, counted by their own column', () => {
    const [choice] = one(feature('sorcerer-metamagic', 'sorcerer', 2), realGlossary).choices;
    expect(choice).toMatchObject({
      kind: 'options',
      id: 'metamagic',
      count: 2,
      countProgressionId: 'metamagic',
    });
    expect(choice && 'options' in choice && choice.options).toHaveLength(10);
  });

  it('gives the later picks of the ranger and the champion', () => {
    expect(one(feature('ranger-expertise', 'ranger', 9), realGlossary).choices).toEqual([
      {
        kind: 'skill',
        id: 'expertise',
        count: 2,
        pool: { source: 'proficient', skillIds: null },
      },
    ]);
    expect(
      one(feature('champion-additional-fighting-style', 'fighter', 7, 'champion'), realGlossary)
        .choices,
    ).toEqual([
      { kind: 'feat', id: 'style', category: 'fighting-style', alternatives: [], anyFeat: false },
    ]);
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
      mapFeatures(all, 'barbarian', undefined, contextFor(all, makeGlossary())).map((f) => f.id),
    ).toEqual(['barbarian-rage', 'barbarian-subclass']);
  });

  it('keeps the features of one subclass', () => {
    expect(
      mapFeatures(all, 'barbarian', 'path-of-the-berserker', contextFor(all, makeGlossary())).map(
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
      mapFeatures(same, 'barbarian', undefined, contextFor(same, makeGlossary())).map((f) => f.id),
    ).toEqual(['barbarian-subclass', 'barbarian-rage']);
  });
});

describe('mapSubclasses', () => {
  const noSpells = new Set<string>();

  it('names each subclass and gives it no spell when the fix data has none', () => {
    const raw = {
      index: 'barbarian',
      subclasses: [{ index: 'path-of-the-berserker' }],
    } as unknown as RawClass;
    const all = [feature('berserker-frenzy', 'barbarian', 3, 'path-of-the-berserker')];
    expect(mapSubclasses(raw, all, contextFor(all, makeGlossary()), noSpells)).toEqual([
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
            languageIds: [],
            choices: [],
          },
        ],
        alwaysPreparedSpells: [],
      },
    ]);
  });
});

describe('the always prepared spells of a subclass', () => {
  it('are read from the fix data by subclass id', () => {
    const raw = { index: 'cleric', subclasses: [{ index: 'life-domain' }] } as unknown as RawClass;
    const name = 'Dominio de la vida';
    const glossary = {
      ...makeGlossary(),
      subclasses: { 'life-domain': { name: { masculine: name, feminine: name, neutral: name } } },
    };
    const fixes = {
      ...noFixes,
      subclassSpells: {
        'life-domain': [
          { level: 3, spellIds: ['aid', 'bless'] },
          { level: 7, spellIds: ['death-ward'] },
        ],
      },
    };
    const [subclass] = mapSubclasses(
      raw,
      [],
      contextFor([], glossary, fixes),
      new Set(['aid', 'bless', 'death-ward']),
    );
    expect(subclass?.alwaysPreparedSpells).toStrictEqual([
      { level: 3, spellIds: ['aid', 'bless'] },
      { level: 7, spellIds: ['death-ward'] },
    ]);
  });
});

describe('optionIdsOf', () => {
  it('lists the options of every choice that has them, and nothing else', () => {
    expect(
      optionIdsOf({
        a: [
          { kind: 'language', id: 'l', count: 1 },
          { kind: 'options', id: 'o', count: 1, countProgressionId: null, optionIds: ['x', 'y'] },
        ],
        b: [
          {
            kind: 'feat',
            id: 'f',
            category: 'fighting-style',
            alternativeIds: ['z'],
            anyFeat: false,
          },
          { kind: 'options', id: 'p', count: 1, countProgressionId: null, optionIds: ['w'] },
        ],
      }),
    ).toStrictEqual(['x', 'y', 'w']);
  });
});

describe('assertChoicesUsed', () => {
  const fixes = {
    choices: {
      feature: [
        { kind: 'language' as const, id: 'l', count: 1 },
        { kind: 'options' as const, id: 'o', count: 1, countProgressionId: null, optionIds: ['a'] },
      ],
    },
    optionGrants: { a: { weaponCategories: [], armorCategories: [] } },
    optionPrerequisites: { a: { level: 3 } },
    featureLanguages: { feature: ['thieves-cant'] },
  };
  const features = new Set(['feature']);

  it('accepts the real tables over the features they name', () => {
    expect(() =>
      assertChoicesUsed(
        new Set([...Object.keys(realFixes.choices), ...Object.keys(realFixes.featureLanguages)]),
        realFixes,
      ),
    ).not.toThrow();
  });

  it('accepts options the choices have', () => {
    expect(() => assertChoicesUsed(features, fixes)).not.toThrow();
  });

  it('refuses the languages of a feature the data lacks', () => {
    expect(() =>
      assertChoicesUsed(new Set(['feature']), { ...fixes, featureLanguages: { ghost: ['x'] } }),
    ).toThrow('The languages of feature "ghost" match no feature');
  });

  it('refuses the choices of a feature the data lacks', () => {
    expect(() => assertChoicesUsed(new Set(['other']), fixes)).toThrow(
      'The choices of feature "feature" match no feature',
    );
  });

  it.each([
    ['grants', { optionGrants: { a: {}, ghost: {} } }],
    ['prerequisites', { optionPrerequisites: { ghost: {} } }],
  ])('refuses %s of an option the choices lack', (_name, patch) => {
    expect(() => assertChoicesUsed(features, { ...fixes, ...patch } as never)).toThrow(
      'The data of option "ghost" matches no option',
    );
  });
});
