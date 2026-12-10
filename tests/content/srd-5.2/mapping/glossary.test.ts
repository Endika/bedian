import { expect, it } from 'vitest';
import {
  MissingTranslationError,
  translate,
} from '../../../../src/content/srd-5.2/mapping/glossary';
import { makeGlossary } from './glossaryFixture';

it('returns the entry of an id', () => {
  expect(translate(makeGlossary(), 'skills', 'acrobatics')).toEqual({ name: 'Acrobacias' });
  expect(translate(makeGlossary(), 'abilities', 'str')).toEqual({
    name: 'Fuerza',
    abbreviation: 'Fue',
  });
});

it('fails loudly when an id has no entry', () => {
  expect(() => translate(makeGlossary(), 'skills', 'survival')).toThrow(MissingTranslationError);
  expect(() => translate(makeGlossary(), 'skills', 'survival')).toThrow(
    'The Spanish glossary has no "skills" entry for "survival"',
  );
});

it('does not take inherited properties for entries', () => {
  expect(() => translate(makeGlossary(), 'skills', 'constructor')).toThrow(
    'The Spanish glossary has no "skills" entry for "constructor"',
  );
});

it('names its error', () => {
  expect(new MissingTranslationError('skills', 'x').name).toBe('MissingTranslationError');
});
