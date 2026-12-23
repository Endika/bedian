import { expect, it } from 'vitest';
import { MissingTranslationError } from '../../../../src/content/srd-5.2/mapping/glossary';

it('names its error', () => {
  expect(new MissingTranslationError('skills', 'x').name).toBe('MissingTranslationError');
});
