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
    ['single level', { levels: [3, 3] }],
    ['lowest level', { levels: [1, 1] }],
    ['highest level', { levels: [20, 20] }],
    ['full level range', { levels: [1, 20] }],
    ['solo play', { players: [1, 1] }],
    ['biggest table', { players: [1, 8] }],
    ['half an hour', { durationHours: 0.5 }],
    ['a full day', { durationHours: 24 }],
    ['two tags', { tags: ['a', 'b'] }],
    ['single character slug', { slug: 'a' }],
    ['digits in slug', { slug: 'acto-2-b3' }],
    ['numeric segment', { slug: 'zona-09' }],
    ['long segments', { slug: 'ab-cd-ef' }],
  ])('accepts %s', (_, overrides) => {
    expect(check(overrides)).toBe(true);
  });
});

describe('invalid entries', () => {
  test.each([null, undefined, 'texto', 42, true])('rejects %j', (value) => {
    expect(isValidCatalogEntry(value)).toBe(false);
  });

  test('rejects an empty object', () => {
    expect(isValidCatalogEntry({})).toBe(false);
  });

  test.each([
    ['uppercase', 'Ab'],
    ['spaces', 'a b'],
    ['leading space', ' a'],
    ['leading hyphen', '-a'],
    ['trailing hyphen', 'a-'],
    ['double hyphen', 'a--b'],
    ['underscore', 'a_b'],
    ['accent', 'ñ'],
    ['empty', ''],
    ['trailing symbol', 'a!'],
    ['leading symbol', '!a'],
    ['newline', 'a\nb'],
    ['a number', 42],
  ])('rejects slug with %s', (_, slug) => {
    expect(check({ slug })).toBe(false);
  });

  test('rejects a missing slug', () => {
    const { slug: _slug, ...rest } = valid;
    expect(isValidCatalogEntry(rest)).toBe(false);
  });

  test.each(['title', 'pitch'])('rejects %s that is blank, missing or not text', (key) => {
    expect(check({ [key]: '' })).toBe(false);
    expect(check({ [key]: '   ' })).toBe(false);
    expect(check({ [key]: 7 })).toBe(false);
    expect(check({ [key]: undefined })).toBe(false);
  });

  test.each([
    ['inverted', [3, 1]],
    ['below one', [0, 1]],
    ['above twenty', [1, 21]],
    ['both above twenty', [21, 22]],
    ['negative', [-1, 2]],
    ['fractional start', [1.5, 2]],
    ['fractional end', [1, 2.5]],
    ['too short', [1]],
    ['too long', [1, 2, 3]],
    ['not numbers', ['1', '2']],
    ['text start', ['1', 2]],
    ['text end', [1, '2']],
    ['not an array', 'ab'],
    ['missing', undefined],
  ])('rejects levels %s', (_, levels) => {
    expect(check({ levels })).toBe(false);
  });

  test.each([
    ['inverted', [4, 2]],
    ['below one', [0, 4]],
    ['above eight', [1, 9]],
    ['fractional', [1.5, 4]],
    ['too short', [2]],
    ['too long', [1, 2, 3]],
    ['missing', undefined],
  ])('rejects players %s', (_, players) => {
    expect(check({ players })).toBe(false);
  });

  test.each([
    ['zero', 0],
    ['negative', -1],
    ['over a day', 24.5],
    ['infinite', Number.POSITIVE_INFINITY],
    ['not a number', Number.NaN],
    ['text', '3'],
    ['missing', undefined],
  ])('rejects duration %s', (_, durationHours) => {
    expect(check({ durationHours })).toBe(false);
  });

  test.each([
    ['empty', []],
    ['blank tag', ['']],
    ['blank among others', ['ok', '  ']],
    ['non-text tag', [3]],
    ['not an array', 'mazmorra'],
    ['missing', undefined],
  ])('rejects tags %s', (_, tags) => {
    expect(check({ tags })).toBe(false);
  });

  test.each(['srd-5.1', '', undefined])('rejects profile %j', (profile) => {
    expect(check({ profile })).toBe(false);
  });
});

describe('dossier', () => {
  test.each([
    ['missing', undefined],
    ['not an object', 'La cripta'],
    ['without a premise', { ...makeDossier(), premise: '' }],
    ['with a bad id', { ...makeDossier(), scenes: [{ id: 'x', title: 'a', summary: 'b' }] }],
  ])('rejects a dossier %s', (_, dossier) => {
    expect(check({ dossier })).toBe(false);
  });
});
