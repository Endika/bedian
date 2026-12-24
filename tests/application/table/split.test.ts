import { describe, expect, test } from 'vitest';
import { pushedTo, pushOf } from '../../../src/application/table/split';

describe('the handle between the board and the chat', () => {
  test('a tap goes round: half, all chat, all board and half again', () => {
    expect(pushedTo('half', 'tap')).toBe('panel');
    expect(pushedTo('panel', 'tap')).toBe('board');
    expect(pushedTo('board', 'tap')).toBe('half');
  });

  test('a drag goes one step the way of the finger, and stops at the end', () => {
    expect(['board', 'half', 'panel'].map((from) => pushedTo(from as never, 'up'))).toStrictEqual([
      'half',
      'panel',
      'panel',
    ]);
    expect(['board', 'half', 'panel'].map((from) => pushedTo(from as never, 'down'))).toStrictEqual(
      ['board', 'board', 'half'],
    );
  });

  test.each([
    [-24, 'up'],
    [24, 'down'],
    [-23, null],
    [23, null],
  ])('a finger that has gone %i px pushes %s', (px, push) => {
    expect(pushOf(px)).toBe(push);
  });
});
