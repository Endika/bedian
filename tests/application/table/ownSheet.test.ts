import { describe, expect, test } from 'vitest';
import { ownCharacterToken } from '../../../src/application/table/ownSheet';
import { boardToken } from '../../server/board/boardFixtures';

describe('ownCharacterToken', () => {
  test('is the first token of the person that stands for a character', () => {
    const tokens = [
      boardToken({ id: 'a', ownerId: 'u1', characterId: null }),
      boardToken({ id: 'b', ownerId: 'u2', characterId: 'c2' }),
      boardToken({ id: 'c', ownerId: 'u1', characterId: 'c1' }),
      boardToken({ id: 'd', ownerId: 'u1', characterId: 'c3' }),
    ];
    expect(ownCharacterToken(tokens, 'u1')?.id).toBe('c');
  });

  test('is none for someone with no such token', () => {
    expect(ownCharacterToken([boardToken({ ownerId: 'u1', characterId: null })], 'u1')).toBeNull();
    expect(ownCharacterToken([], 'u1')).toBeNull();
  });
});
