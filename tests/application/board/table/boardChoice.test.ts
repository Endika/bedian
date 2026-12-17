import { describe, expect, test, vi } from 'vitest';
import type { BoardSummary } from '../../../../src/application/board/BoardGateway';
import {
  boardToFollow,
  chooseBoard,
  readRememberedBoard,
  rememberBoard,
  rememberedBoardKey,
} from '../../../../src/application/board/table/boardChoice';

const board = (id: string, active = false): BoardSummary => ({
  id,
  name: id,
  version: 1,
  createdAt: '',
  active,
});

describe('the key of the remembered board', () => {
  test('is one per campaign', () => {
    expect(rememberedBoardKey('c1')).toBe('bedian.table.board.v1.c1');
    expect(rememberedBoardKey('c2')).not.toBe(rememberedBoardKey('c1'));
  });
});

describe('remembering the board', () => {
  test('is read back from the same campaign and from no other', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
    };
    rememberBoard(storage, 'c1', 'b2');
    expect(values.get('bedian.table.board.v1.c1')).toBe('b2');
    expect(readRememberedBoard(storage, 'c1')).toBe('b2');
    expect(readRememberedBoard(storage, 'c2')).toBeNull();
  });

  test('without storage nothing is read and nothing is written', () => {
    expect(readRememberedBoard(null, 'c1')).toBeNull();
    expect(() => rememberBoard(null, 'c1', 'b1')).not.toThrow();
  });

  test('a browser that refuses is no reason to fail', () => {
    const refusing = {
      getItem: vi.fn(() => {
        throw new Error('denied');
      }),
      setItem: vi.fn(() => {
        throw new Error('denied');
      }),
    };
    expect(readRememberedBoard(refusing, 'c1')).toBeNull();
    expect(() => rememberBoard(refusing, 'c1', 'b1')).not.toThrow();
    expect(refusing.setItem).toHaveBeenCalledWith('bedian.table.board.v1.c1', 'b1');
  });
});

describe('choosing the board to open', () => {
  const boards = [board('a'), board('b'), board('c', true)];

  test('the game master gets the remembered one while it is on the table', () => {
    expect(chooseBoard(boards, 'b', true)).toBe('b');
    expect(chooseBoard(boards, 'a', true)).toBe('a');
  });

  test('the game master gets the active one when nothing is remembered or it is gone', () => {
    expect(chooseBoard(boards, null, true)).toBe('c');
    expect(chooseBoard(boards, 'gone', true)).toBe('c');
  });

  test('the game master gets the first one when none is active', () => {
    expect(chooseBoard([board('a'), board('b')], null, true)).toBe('a');
  });

  test('a player gets the active one, whatever they remember', () => {
    expect(chooseBoard(boards, 'b', false)).toBe('c');
    expect(chooseBoard(boards, null, false)).toBe('c');
  });

  test('a player gets none while no board is active', () => {
    expect(chooseBoard([board('a'), board('b')], 'a', false)).toBeNull();
  });

  test('nobody gets one at an empty table', () => {
    expect(chooseBoard([], null, true)).toBeNull();
    expect(chooseBoard([], 'a', true)).toBeNull();
    expect(chooseBoard([], 'a', false)).toBeNull();
  });
});

describe('following the group to another board', () => {
  const before = [board('a', true), board('b'), board('c')];
  const after = [board('a'), board('b', true), board('c')];

  test('the game master who was looking at the board the group left goes with it', () => {
    expect(boardToFollow(before, after, 'a')).toBe('b');
  });

  test('so does one who remembered nothing, who was shown the active board', () => {
    expect(boardToFollow(before, after, null)).toBe('b');
    expect(boardToFollow(before, after, 'gone')).toBe('b');
  });

  test('one who was looking at another board stays there', () => {
    expect(boardToFollow(before, after, 'c')).toBeNull();
    expect(boardToFollow(before, after, 'b')).toBeNull();
  });

  test('nobody moves while the group stays where it was', () => {
    expect(boardToFollow(before, before, 'a')).toBeNull();
  });

  test('nobody moves when the group had no board, or has none now, or no list was read before', () => {
    const none = [board('a'), board('b')];
    expect(boardToFollow(none, after, null)).toBeNull();
    expect(boardToFollow(before, none, 'a')).toBeNull();
    expect(boardToFollow([], after, null)).toBeNull();
  });
});
