import { describe, expect, it } from 'vitest';
import {
  assertCreatureTermsUsed,
  CONDITION_IDS,
  CREATURE_SIZE_IDS,
  CREATURE_TYPE_IDS,
  DAMAGE_TYPE_IDS,
  mapConditions,
  mapDamageTypes,
  mapSenses,
  mapSpeedModes,
  SENSE_IDS,
  SPEED_MODE_IDS,
} from '../../../../src/content/srd-5.2/mapping/creatures';
import { MissingTranslationError } from '../../../../src/content/srd-5.2/mapping/glossary';
import { makeGlossary, without } from './glossaryFixture';
import { realGlossary } from './realGlossary';

const glossary = makeGlossary();

describe('the terms of the stat blocks', () => {
  it('names the thirteen types of damage in the order of the Spanish SRD', () => {
    expect(mapDamageTypes(glossary).map(({ name }) => name)).toEqual([
      'Ácido',
      'Contundente',
      'Cortante',
      'Frío',
      'Fuego',
      'Fuerza',
      'Necrótico',
      'Perforante',
      'Psíquico',
      'Radiante',
      'Relámpago',
      'Trueno',
      'Veneno',
    ]);
    expect(mapDamageTypes(glossary)[2]).toEqual({
      id: 'slashing',
      name: 'Cortante',
      examples: 'Garras.',
    });
  });

  it('gives each condition the text of its rule', () => {
    expect(mapConditions(glossary)[0]).toEqual({
      id: 'grappled',
      name: 'Agarrado',
      description: 'Efectos de grappled.',
    });
    expect(() => mapConditions(without(glossary, 'rules', 'grappled'))).toThrow(
      MissingTranslationError,
    );
  });

  it('names the ways to move and the senses', () => {
    expect(mapSpeedModes(glossary).map(({ id, name }) => [id, name])).toEqual([
      ['walk', ''],
      ['burrow', 'Excavar'],
      ['swim', 'Nadar'],
      ['climb', 'Trepar'],
      ['fly', 'Volar'],
    ]);
    expect(mapSenses(glossary).map(({ id, name }) => [id, name])).toEqual([
      ['tremorsense', 'Sentir vibraciones'],
      ['blindsight', 'Visión ciega'],
      ['darkvision', 'Visión en la oscuridad'],
      ['truesight', 'Visión verdadera'],
    ]);
  });

  it('lists the ids the stat blocks use', () => {
    expect(DAMAGE_TYPE_IDS).toHaveLength(13);
    expect(CONDITION_IDS).toHaveLength(15);
    expect(CREATURE_TYPE_IDS).toHaveLength(14);
    expect(CREATURE_SIZE_IDS).toHaveLength(6);
    expect(SPEED_MODE_IDS).toHaveLength(5);
    expect(SENSE_IDS).toHaveLength(4);
  });
});

describe('assertCreatureTermsUsed', () => {
  it('accepts the Spanish names of the SRD', () => {
    expect(() => assertCreatureTermsUsed(realGlossary)).not.toThrow();
    expect(() => assertCreatureTermsUsed(glossary)).not.toThrow();
  });

  it.each(['conditions'] as const)('refuses a name in %s that matches no term', (group) => {
    const stale = { ...glossary, [group]: { ...glossary[group], stale: { name: 'Viejo' } } };
    expect(() => assertCreatureTermsUsed(stale)).toThrow(
      `The Spanish name "stale" of ${group} matches no term`,
    );
  });
});
