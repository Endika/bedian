import { describe, expect, test } from 'vitest';
import { searchText, searchWhy } from '../../../../src/application/board/secrets/searchText';

describe('searchText', () => {
  test('says only the roll when something was found', () => {
    expect(searchText('Aldara', { total: 17, found: true })).toBe('Buscas con Aldara y sacas 17.');
  });

  test('says nothing was found when it was not, whatever the reason', () => {
    expect(searchText('Aldara', { total: 4, found: false })).toBe(
      'Buscas con Aldara y sacas 4. No encuentras nada.',
    );
  });
});

describe('searchWhy', () => {
  test('asks the game master for a token and a player for one of their own', () => {
    expect(searchWhy(true)).toBe('Elige una ficha para buscar con ella');
    expect(searchWhy(false)).toBe('Elige una ficha tuya para buscar con ella');
  });
});
