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

  it.each(['barbarian-'])('refuses the level index %s', (index) => {
    expect(() => featureLevel({ ...feature('rage', 'barbarian', 1), level: { index } })).toThrow(
      'Feature "rage" has no class level',
    );
  });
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

  it.each([20])('refuses a feature of level %i without text', (level) => {
    const empty = { ...makeGlossary(), classFeatures: { x: { name: 'X', description: '' } } };
    expect(() => one(feature('x', 'barbarian', level), empty)).toThrow(
      'Feature "x" has no Spanish text',
    );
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

  it.each([['grants', { optionGrants: { a: {}, ghost: {} } }]])(
    'refuses %s of an option the choices lack',
    (_name, patch) => {
      expect(() => assertChoicesUsed(features, { ...fixes, ...patch } as never)).toThrow(
        'The data of option "ghost" matches no option',
      );
    },
  );
});
