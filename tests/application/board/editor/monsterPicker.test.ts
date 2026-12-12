import { describe, expect, test } from 'vitest';
import {
  categoryOfMonster,
  findMonsters,
  PICKER_LIMIT,
} from '../../../../src/application/board/editor/monsterPicker';

const monster = (name: string, sizes: string[] = ['medium']) => ({
  id: name,
  name,
  summary: '',
  sizes,
});
const book = [monster('Dragón rojo'), monster('Goblin'), monster('Gnoll'), monster('Orco')];

describe('findMonsters', () => {
  test('keeps the order and finds every word, ignoring case and accents', () => {
    expect(findMonsters(book, '').shown).toEqual(book);
    expect(findMonsters(book, 'DRAGON').shown.map((m) => m.name)).toEqual(['Dragón rojo']);
    expect(findMonsters(book, 'rojo dragon').shown).toHaveLength(1);
    expect(findMonsters(book, 'g').shown.map((m) => m.name)).toEqual([
      'Dragón rojo',
      'Goblin',
      'Gnoll',
    ]);
    expect(findMonsters(book, 'xyz')).toEqual({ shown: [], total: 0 });
  });

  test('cuts at the limit and counts what it cut', () => {
    const many = Array.from({ length: 100 }, (_, n) => monster(`Orco ${n}`));
    const found = findMonsters(many, 'orco');
    expect(found.shown).toHaveLength(PICKER_LIMIT);
    expect(found.total).toBe(100);
    expect(findMonsters(many, 'orco', 100).shown).toHaveLength(100);
    expect(PICKER_LIMIT).toBe(40);
    expect(findMonsters(many, 'orco 99', 5)).toMatchObject({ total: 1 });
  });
});

describe('categoryOfMonster', () => {
  test('is the first size when it is one of the categories', () => {
    expect(categoryOfMonster({ sizes: ['huge'] })).toBe('huge');
    expect(categoryOfMonster({ sizes: ['small', 'medium'] })).toBe('small');
    expect(categoryOfMonster({ sizes: ['tiny'] })).toBe('tiny');
  });
  test('is medium when there is none or it is unknown', () => {
    expect(categoryOfMonster({ sizes: [] })).toBe('medium');
    expect(categoryOfMonster({ sizes: ['colossal'] })).toBe('medium');
  });
});
