import { describe, expect, test } from 'vitest';
import { categoryOfMonster } from '../../../src/domain/board/monsterCategory';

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
