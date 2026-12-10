import { describe, expect, it } from 'vitest';
import { mapFeats } from '../../../../src/content/srd-5.2/mapping/feats';
import { MissingTranslationError } from '../../../../src/content/srd-5.2/mapping/glossary';
import type { RawFeat } from '../../../../src/content/srd-5.2/mapping/raw';
import { makeGlossary, without } from './glossaryFixture';

const glossary = makeGlossary();

describe('mapFeats', () => {
  it('maps a feat with no prerequisite that cannot be repeated', () => {
    expect(mapFeats([{ index: 'alert', type: 'origin' }], glossary)).toEqual([
      {
        id: 'alert',
        name: 'Alerta',
        description: 'Iniciativa.',
        category: 'origin',
        prerequisite: null,
        repeatable: false,
      },
    ]);
  });

  it('marks as repeatable any feat that says how', () => {
    const [feat] = mapFeats(
      [{ index: 'skilled', type: 'origin', repeatable: 'You can take this feat more than once.' }],
      glossary,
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
    expect(mapFeats([grappler], glossary)[0]).toMatchObject({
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
    expect(mapFeats([archery], glossary)[0]).toMatchObject({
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
    expect(mapFeats([feat], glossary)[0]?.prerequisite).toEqual({
      minLevel: null,
      abilityScore: { abilities: ['str'], minimum: 15 },
      featureId: null,
    });
  });

  it('reads a prerequisite made only of a level', () => {
    const feat: RawFeat = { index: 'alert', type: 'origin', prerequisites: { minimum_level: 4 } };
    expect(mapFeats([feat], glossary)[0]?.prerequisite).toEqual({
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
    expect(() => mapFeats([feat], glossary)).toThrow(
      'Feat "grappler" asks for different scores in each ability',
    );
    const empty: RawFeat = {
      index: 'grappler',
      type: 'general',
      prerequisite_options: { from: { options: [] } },
    };
    expect(() => mapFeats([empty], glossary)).toThrow('asks for different scores');
  });

  it('maps an epic boon with its level prerequisite', () => {
    const feat: RawFeat = {
      index: 'boon-of-fate',
      type: 'epic-boon',
      prerequisites: { minimum_level: 19 },
    };
    expect(mapFeats([feat], glossary)).toEqual([
      {
        id: 'boon-of-fate',
        name: 'Don del destino',
        description: 'Mejora el destino.',
        category: 'epic-boon',
        prerequisite: { minLevel: 19, abilityScore: null, featureId: null },
        repeatable: false,
      },
    ]);
  });

  it('rejects a feat type it does not know', () => {
    expect(() => mapFeats([{ index: 'alert', type: 'mystery' }], glossary)).toThrow(
      'Feat "alert" has an unsupported type "mystery"',
    );
  });

  it('fails when a feat has no translation', () => {
    expect(() =>
      mapFeats([{ index: 'alert', type: 'origin' }], without(glossary, 'feats', 'alert')),
    ).toThrow(MissingTranslationError);
  });
});
