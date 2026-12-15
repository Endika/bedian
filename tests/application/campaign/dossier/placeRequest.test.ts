import { describe, expect, test } from 'vitest';
import { placeRequest } from '../../../../src/application/campaign/dossier/placeRequest';
import { isCleanText } from '../../../../src/domain/board/cleanText';
import { MAX_MAP_REQUEST_LENGTH } from '../../../../src/domain/board/plan/mapRequest';

describe('placeRequest', () => {
  test('is the name and the description, in one line', () => {
    expect(placeRequest({ name: 'La cripta', description: 'Húmeda y fría.' })).toBe(
      'La cripta: Húmeda y fría.',
    );
  });

  test('is the name alone, or the description alone, when the other is empty', () => {
    expect(placeRequest({ name: 'La cripta', description: '  ' })).toBe('La cripta');
    expect(placeRequest({ name: '', description: 'Húmeda y fría.' })).toBe('Húmeda y fría.');
  });

  test('is null when the place has neither', () => {
    expect(placeRequest({ name: ' ', description: '\n' })).toBeNull();
  });

  test('puts the new lines and the runs of spaces of a long text in one line of clean text', () => {
    const request = placeRequest({
      name: ' La  cripta ',
      description: 'Una sala.\n\nOtra\tsala.\u0007',
    });
    expect(request).toBe('La cripta: Una sala. Otra sala.');
    expect(isCleanText(request as string)).toBe(true);
  });

  test('is cut to what a request may hold, counted in characters, with no space left at the end', () => {
    // "Nido: " takes 6 characters, so the cut falls right on the space.
    const description = `${'🐉'.repeat(MAX_MAP_REQUEST_LENGTH - 7)} ${'a'.repeat(50)}`;
    const request = placeRequest({ name: 'Nido', description }) as string;
    expect([...request]).toHaveLength(MAX_MAP_REQUEST_LENGTH - 1);
    expect(request.endsWith('🐉')).toBe(true);
  });

  test('keeps a request of exactly the longest length whole', () => {
    const name = 'a'.repeat(MAX_MAP_REQUEST_LENGTH);
    expect(placeRequest({ name, description: '' })).toBe(name);
  });
});
