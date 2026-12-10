import { describe, expect, it } from 'vitest';
import { mapFeats } from '../../../../src/content/srd-5.2/mapping/feats';
import { MissingTranslationError } from '../../../../src/content/srd-5.2/mapping/glossary';
import type { RawFeat } from '../../../../src/content/srd-5.2/mapping/raw';
import { makeGlossary, without } from './glossaryFixture';

const glossary = makeGlossary();
const none = { featIncreases: {}, featChoices: {} };

describe('mapFeats', () => {
  it('maps a feat with no prerequisite that cannot be repeated', () => {
    expect(mapFeats([{ index: 'alert', type: 'origin' }], glossary, none)).toEqual([
      {
        id: 'alert',
        name: 'Alerta',
        description: 'Iniciativa.',
        category: 'origin',
        prerequisite: null,
        repeatable: false,
        abilityIncrease: null,
        choices: null,
      },
    ]);
  });

  it('marks as repeatable any feat that says how', () => {
    const [feat] = mapFeats(
      [{ index: 'skilled', type: 'origin', repeatable: 'You can take this feat more than once.' }],
      glossary,
      none,
    );
    expect(feat?.repeatable).toBe(true);
  });

  it('reads a minimum level and a score of one of several abilities', () => {
    const grappler: RawFeat = {
      index: 'grappler',
      type: 'general',
      prerequisites: { minimum_level: 4 },
      prerequisite_options: {
        from: {
          options: [
            { ability_score: { index: 'str' }, minimum_score: 13 },
            { ability_score: { index: 'dex' }, minimum_score: 13 },
          ],
        },
      },
    };
    expect(mapFeats([grappler], glossary, none)[0]).toMatchObject({
      category: 'general',
      prerequisite: {
        minLevel: 4,
        abilityScore: { abilities: ['str', 'dex'], minimum: 13 },
        featureId: null,
      },
    });
  });

  it('reads the required class feature as an id', () => {
    const archery: RawFeat = {
      index: 'archery',
      type: 'fighting-style',
      prerequisites: { feature_named: 'Fighting Style' },
    };
    expect(mapFeats([archery], glossary, none)[0]).toMatchObject({
      category: 'fighting-style',
      prerequisite: { minLevel: null, abilityScore: null, featureId: 'fighting-style' },
    });
  });

  it('reads a prerequisite made only of ability scores', () => {
    const feat: RawFeat = {
      index: 'alert',
      type: 'origin',
      prerequisite_options: {
        from: { options: [{ ability_score: { index: 'str' }, minimum_score: 15 }] },
      },
    };
    expect(mapFeats([feat], glossary, none)[0]?.prerequisite).toEqual({
      minLevel: null,
      abilityScore: { abilities: ['str'], minimum: 15 },
      featureId: null,
    });
  });

  it('reads a prerequisite made only of a level', () => {
    const feat: RawFeat = { index: 'alert', type: 'origin', prerequisites: { minimum_level: 4 } };
    expect(mapFeats([feat], glossary, none)[0]?.prerequisite).toEqual({
      minLevel: 4,
      abilityScore: null,
      featureId: null,
    });
  });

  it('refuses scores that differ from one ability to the next', () => {
    const feat: RawFeat = {
      index: 'grappler',
      type: 'general',
      prerequisite_options: {
        from: {
          options: [
            { ability_score: { index: 'str' }, minimum_score: 13 },
            { ability_score: { index: 'dex' }, minimum_score: 15 },
          ],
        },
      },
    };
    expect(() => mapFeats([feat], glossary, none)).toThrow(
      'Feat "grappler" asks for different scores in each ability',
    );
    const empty: RawFeat = {
      index: 'grappler',
      type: 'general',
      prerequisite_options: { from: { options: [] } },
    };
    expect(() => mapFeats([empty], glossary, none)).toThrow('asks for different scores');
  });

  it('maps an epic boon with its level prerequisite', () => {
    const feat: RawFeat = {
      index: 'boon-of-fate',
      type: 'epic-boon',
      prerequisites: { minimum_level: 19 },
    };
    expect(mapFeats([feat], glossary, none)).toEqual([
      {
        id: 'boon-of-fate',
        name: 'Don del destino',
        description: 'Mejora el destino.',
        category: 'epic-boon',
        prerequisite: { minLevel: 19, abilityScore: null, featureId: null },
        repeatable: false,
        abilityIncrease: null,
        choices: null,
      },
    ]);
  });

  it('rejects a feat type it does not know', () => {
    expect(() => mapFeats([{ index: 'alert', type: 'mystery' }], glossary, none)).toThrow(
      'Feat "alert" has an unsupported type "mystery"',
    );
  });

  it('fails when a feat has no translation', () => {
    expect(() =>
      mapFeats([{ index: 'alert', type: 'origin' }], without(glossary, 'feats', 'alert'), none),
    ).toThrow(MissingTranslationError);
  });

  it('gives a feat the ability increase of the fixes, and none to the rest', () => {
    const grappler = { abilityIds: ['str' as const, 'dex' as const], shapes: [[1]] };
    const feats = mapFeats(
      [
        { index: 'alert', type: 'origin' },
        { index: 'grappler', type: 'general' },
      ],
      glossary,
      { featIncreases: { grappler }, featChoices: {} },
    );
    expect(feats.map(({ abilityIncrease }) => abilityIncrease)).toStrictEqual([null, grappler]);
  });

  it('refuses an increase that belongs to no feat', () => {
    expect(() =>
      mapFeats([{ index: 'alert', type: 'origin' }], glossary, {
        featIncreases: { ghost: { abilityIds: ['str'], shapes: [[1]] } },
        featChoices: {},
      }),
    ).toThrow('The ability increase of "ghost" belongs to no feat');
  });

  it('gives a feat what the fixes say it has its taker pick, and nothing to the rest', () => {
    const skilled = {
      kind: 'proficiencies' as const,
      count: 3,
      skills: true,
      toolCategoryId: null,
    };
    const feats = mapFeats(
      [
        { index: 'alert', type: 'origin' },
        { index: 'skilled', type: 'origin' },
      ],
      glossary,
      { featIncreases: {}, featChoices: { skilled } },
    );
    expect(feats.map(({ choices }) => choices)).toStrictEqual([null, skilled]);
  });

  it('refuses choices that belong to no feat', () => {
    expect(() =>
      mapFeats([{ index: 'alert', type: 'origin' }], glossary, {
        featIncreases: {},
        featChoices: {
          ghost: { kind: 'proficiencies', count: 3, skills: true, toolCategoryId: null },
        },
      }),
    ).toThrow('The choices of "ghost" belong to no feat');
  });
});
