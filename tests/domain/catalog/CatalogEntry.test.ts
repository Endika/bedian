import { describe, expect, test } from 'vitest';
import { isValidCatalogEntry } from '../../../src/domain/catalog/CatalogEntry';
import { makeDossier } from '../campaign/dossier/dossierFixtures';

const valid = {
  slug: 'la-cripta',
  title: 'La cripta',
  pitch: 'Una vela arde sola.',
  levels: [1, 3],
  durationHours: 3,
  players: [2, 5],
  tags: ['mazmorra'],
  profile: 'srd-5.2',
  dossier: makeDossier(),
};

const check = (overrides: Record<string, unknown>) =>
  isValidCatalogEntry({ ...valid, ...overrides });

describe('valid entries', () => {
  test('accepts a complete entry', () => {
    expect(isValidCatalogEntry(valid)).toBe(true);
  });

  test.each([
    ['highest level', { levels: [20, 20] }],
    ['a full day', { durationHours: 24 }],
  ])('accepts %s', (_, overrides) => {
    expect(check(overrides)).toBe(true);
  });
});

describe('invalid entries', () => {
  test.each([null])('rejects %j', (value) => {
    expect(isValidCatalogEntry(value)).toBe(false);
  });

  test('rejects a missing slug', () => {
    const { slug: _slug, ...rest } = valid;
    expect(isValidCatalogEntry(rest)).toBe(false);
  });

  test.each(['title'])('rejects %s that is blank, missing or not text', (key) => {
    expect(check({ [key]: '' })).toBe(false);
    expect(check({ [key]: '   ' })).toBe(false);
    expect(check({ [key]: 7 })).toBe(false);
    expect(check({ [key]: undefined })).toBe(false);
  });

  test.each([
    ['inverted', [3, 1]],
    ['below one', [0, 1]],
    ['above twenty', [1, 21]],
    ['fractional end', [1, 2.5]],
    ['too long', [1, 2, 3]],
  ])('rejects levels %s', (_, levels) => {
    expect(check({ levels })).toBe(false);
  });

  test.each([
    ['zero', 0],
    ['infinite', Number.POSITIVE_INFINITY],
    ['text', '3'],
  ])('rejects duration %s', (_, durationHours) => {
    expect(check({ durationHours })).toBe(false);
  });

  test.each([
    ['empty', []],
    ['blank among others', ['ok', '  ']],
  ])('rejects tags %s', (_, tags) => {
    expect(check({ tags })).toBe(false);
  });

  test.each([''])('rejects profile %j', (profile) => {
    expect(check({ profile })).toBe(false);
  });
});

describe('dossier', () => {
  test.each([['missing', undefined]])('rejects a dossier %s', (_, dossier) => {
    expect(check({ dossier })).toBe(false);
  });
});
