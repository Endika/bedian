import { describe, expect, it } from 'vitest';
import { MissingTranslationError } from '../../../../src/content/srd-5.2/mapping/glossary';
import {
  assertPoisonTextsUsed,
  mapPoison,
  mapPoisons,
  mapPoisonTypes,
  PoisonDataError,
} from '../../../../src/content/srd-5.2/mapping/poisons';
import type { RawPoison } from '../../../../src/content/srd-5.2/mapping/raw';
import { makeGlossary, without } from './glossaryFixture';

const glossary = makeGlossary();
const poison = (overrides: Partial<RawPoison> = {}): RawPoison => ({
  index: 'torpor',
  cost: 600,
  type: 'ingested',
  ...overrides,
});

describe('mapPoisonTypes', () => {
  it('names the four types in Spanish', () => {
    expect(mapPoisonTypes(glossary)).toEqual([
      { id: 'contact', name: 'De contacto' },
      { id: 'ingested', name: 'Ingerido' },
      { id: 'inhaled', name: 'Inhalado' },
      { id: 'injury', name: 'Por herida' },
    ]);
  });

  it('refuses a type without a name', () => {
    expect(() => mapPoisonTypes(without(glossary, 'poisonTypes', 'injury'))).toThrow(
      MissingTranslationError,
    );
  });
});

describe('mapPoison', () => {
  it('gives the name, type, price in gold and text', () => {
    expect(mapPoison(poison(), glossary)).toEqual({
      id: 'torpor',
      name: 'Letargo',
      type: 'ingested',
      cost: { currencyId: 'gp', amount: 600 },
      description: 'Otro veneno.',
    });
  });

  it.each(['contact', 'ingested', 'inhaled', 'injury'])('accepts the type %s', (type) => {
    expect(mapPoison(poison({ type }), glossary).type).toBe(type);
  });

  it.each(['gas', 'constructor', ''])('refuses the type "%s"', (type) => {
    expect(() => mapPoison(poison({ type }), glossary)).toThrow(
      `Poison "torpor" has an unsupported type "${type}"`,
    );
    expect(() => mapPoison(poison({ type }), glossary)).toThrow(PoisonDataError);
  });

  it('refuses a poison without text in Spanish', () => {
    expect(() => mapPoison(poison({ index: 'ghost' }), glossary)).toThrow(MissingTranslationError);
  });
});

describe('mapPoisons', () => {
  it('sorts the poisons by id', () => {
    const mapped = mapPoisons([poison(), poison({ index: 'assassins-blood' })], glossary);
    expect(mapped.map(({ id }) => id)).toEqual(['assassins-blood', 'torpor']);
  });
});

describe('assertPoisonTextsUsed', () => {
  it('accepts the texts of poisons that exist', () => {
    expect(() =>
      assertPoisonTextsUsed([poison(), poison({ index: 'assassins-blood' })], glossary),
    ).not.toThrow();
  });

  it('refuses the text of a type that does not exist', () => {
    const extra = { ...glossary, poisonTypes: { ...glossary.poisonTypes, gas: { name: 'Gas' } } };
    expect(() =>
      assertPoisonTextsUsed([poison(), poison({ index: 'assassins-blood' })], extra),
    ).toThrow('The Spanish text of poison type "gas" matches no poison type');
  });

  it('refuses the text of a poison that does not exist', () => {
    expect(() => assertPoisonTextsUsed([poison()], glossary)).toThrow(
      'The Spanish text of poison "assassins-blood" matches no poison',
    );
  });
});

describe('PoisonDataError', () => {
  it('names itself', () => {
    expect(new PoisonDataError('x', 'is odd').name).toBe('PoisonDataError');
  });
});
