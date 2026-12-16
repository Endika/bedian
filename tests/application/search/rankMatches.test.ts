import { describe, expect, test } from 'vitest';
import { RESULT_LIMIT, rankMatches } from '../../../src/application/search/rankMatches';

const text = (name: string) => name;
const names = (items: readonly string[], query: string, limit?: number) =>
  rankMatches(items, query, text, limit).shown;

describe('rankMatches', () => {
  test('without a query every item comes, alphabetically', () => {
    expect(names(['Orco', 'Ámbar', 'Goblin'], '')).toEqual(['Ámbar', 'Goblin', 'Orco']);
    expect(names(['Orco', 'Goblin'], '   ')).toEqual(['Goblin', 'Orco']);
  });

  test('ignores case and accents on both sides', () => {
    expect(names(['Dragón rojo', 'Goblin'], 'DRAGON')).toEqual(['Dragón rojo']);
    expect(names(['Dragon rojo'], 'dragón')).toEqual(['Dragon rojo']);
  });

  test('needs every word, in any order', () => {
    expect(names(['Dragón rojo', 'Dragón azul'], 'rojo dragon')).toEqual(['Dragón rojo']);
    expect(names(['Dragón rojo'], 'rojo zzz')).toEqual([]);
  });

  test('those that begin with the query come before those that only contain it', () => {
    expect(names(['Antigoblin', 'Zorro goblin', 'Goblin jefe', 'Goblin'], 'gob')).toEqual([
      'Goblin',
      'Goblin jefe',
      'Antigoblin',
      'Zorro goblin',
    ]);
  });

  test('begins with the whole query, not only with its first word', () => {
    expect(names(['Dragón rojo', 'Rojo dragón'], 'rojo dragon')).toEqual([
      'Rojo dragón',
      'Dragón rojo',
    ]);
    expect(names(['Rojo dragón', 'Dragón rojo'], 'dragón r')).toEqual([
      'Dragón rojo',
      'Rojo dragón',
    ]);
  });

  test('breaks ties in Spanish alphabetical order', () => {
    expect(names(['Ñu', 'Nutria', 'Oso'], 'u')).toEqual(['Nutria', 'Ñu']);
  });

  test('cuts at the limit and counts what it cut', () => {
    const many = Array.from({ length: 100 }, (_, n) => `Orco ${String(n).padStart(3, '0')}`);
    const found = rankMatches(many, 'orco', text);
    expect(found.shown).toHaveLength(RESULT_LIMIT);
    expect(found.total).toBe(100);
    expect(found.shown[0]).toBe('Orco 000');
    expect(rankMatches(many, 'orco', text, 100).shown).toHaveLength(100);
    expect(rankMatches(many, 'orco 099', text, 5)).toEqual({ shown: ['Orco 099'], total: 1 });
    expect(rankMatches(many, 'orco', text, 100).total).toBe(100);
    expect(RESULT_LIMIT).toBe(30);
  });

  test('says nothing found as an empty list', () => {
    expect(rankMatches(['Goblin'], 'xyz', text)).toEqual({ shown: [], total: 0 });
  });

  test('leaves the items it was given as they were', () => {
    const given = ['Orco', 'Goblin'];
    names(given, '');
    expect(given).toEqual(['Orco', 'Goblin']);
  });
});
