import { describe, expect, test, vi } from 'vitest';
import type { BoardSummary } from '../../../../src/application/board/BoardGateway';
import {
  chooseBoard,
  readRememberedBoard,
  rememberBoard,
  rememberedBoardKey,
} from '../../../../src/application/board/table/boardChoice';

const board = (id: string): BoardSummary => ({ id, name: id, version: 1, createdAt: '' });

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
  const boards = [board('a'), board('b'), board('c')];

  test('is the remembered one while it is on the table', () => {
    expect(chooseBoard(boards, 'b')).toBe('b');
    expect(chooseBoard(boards, 'c')).toBe('c');
  });

  test('is the first one when nothing is remembered or it is gone', () => {
    expect(chooseBoard(boards, null)).toBe('a');
    expect(chooseBoard(boards, 'gone')).toBe('a');
  });

  test('is none on an empty table', () => {
    expect(chooseBoard([], null)).toBeNull();
    expect(chooseBoard([], 'a')).toBeNull();
  });
});
