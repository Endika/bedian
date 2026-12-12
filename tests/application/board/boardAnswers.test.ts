import { describe, expect, test } from 'vitest';
import {
  doorAnswerFromJson,
  moveAnswerFromJson,
} from '../../../src/application/board/boardAnswers';
import { boardToken } from '../../server/board/boardFixtures';

const move = (overrides: Record<string, unknown> = {}) => ({
  version: 8,
  cost: 10,
  tokens: [boardToken()],
  ...overrides,
});

describe('moveAnswerFromJson', () => {
  test('reads the version, the cost and every token', () => {
    const lit = boardToken({
      light: { brightFeet: 20 },
      ownerId: null,
      characterId: 'c1',
      side: 'foe',
    });
    expect(moveAnswerFromJson(move({ tokens: [boardToken(), lit] }))).toStrictEqual({
      version: 8,
      cost: 10,
      tokens: [boardToken(), lit],
    });
    expect(moveAnswerFromJson(move({ tokens: [] }))?.tokens).toStrictEqual([]);
  });

  test.each([
    ['null', null],
    ['no version', move({ version: undefined })],
    ['a cost with decimals', move({ cost: 2.5 })],
    ['tokens that are no list', move({ tokens: {} })],
    ['an extra field', move({ extra: 1 })],
    ['a token with an unknown side', move({ tokens: [{ ...boardToken(), side: 'enemy' }] })],
    [
      'a token with an unknown category',
      move({ tokens: [{ ...boardToken(), category: 'giant' }] }),
    ],
    ['a token with a light that is a list', move({ tokens: [{ ...boardToken(), light: [] }] })],
    ['a token with a light that is text', move({ tokens: [{ ...boardToken(), light: 'on' }] })],
    [
      'a token with a light that is undefined',
      move({ tokens: [{ ...boardToken(), light: undefined }] }),
    ],
    ['a token without hidden', move({ tokens: [{ ...boardToken(), hidden: undefined }] })],
    ['a token with an extra field', move({ tokens: [{ ...boardToken(), secret: 1 }] })],
  ])('refuses %s', (_, raw) => {
    expect(moveAnswerFromJson(raw)).toBeNull();
  });
});

describe('doorAnswerFromJson', () => {
  const door = { version: 4, edge: { axis: 'horizontal', index: 12 }, state: 'closed' };

  test('reads a door', () => {
    expect(doorAnswerFromJson(door)).toStrictEqual(door);
    expect(doorAnswerFromJson({ ...door, state: 'open' })?.state).toBe('open');
  });

  test.each([
    ['a state that is not one', { ...door, state: 'ajar' }],
    ['an axis that is not one', { ...door, edge: { axis: 'up', index: 1 } }],
    ['no edge', { version: 4, state: 'open' }],
    ['null', null],
  ])('refuses %s', (_, raw) => {
    expect(doorAnswerFromJson(raw)).toBeNull();
  });
});
