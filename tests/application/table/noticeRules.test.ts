import { describe, expect, test } from 'vitest';
import {
  changesBoardList,
  isNoticeOf,
  movesBoard,
} from '../../../src/application/table/noticeRules';
import type { TableNotice } from '../../../src/application/table/TableEvents';

const moved = (boardId: string, version: number): TableNotice => ({
  kind: 'board',
  boardId,
  version,
});

describe('movesBoard', () => {
  test('is news only when the version is past the one shown', () => {
    expect(movesBoard(moved('a', 5), 'a', 4)).toBe(true);
    expect(movesBoard(moved('a', 4), 'a', 4)).toBe(false);
    expect(movesBoard(moved('a', 3), 'a', 4)).toBe(false);
  });

  test('is about its own board and about boards only', () => {
    expect(movesBoard(moved('b', 9), 'a', 4)).toBe(false);
    expect(movesBoard({ kind: 'boards' }, 'a', 4)).toBe(false);
    expect(movesBoard({ kind: 'rolls' }, 'a', 4)).toBe(false);
  });
});

describe('changesBoardList', () => {
  test('a coming or going of boards always does', () => {
    expect(changesBoardList({ kind: 'boards' }, ['a'])).toBe(true);
    expect(changesBoardList({ kind: 'boards' }, [])).toBe(true);
  });

  test('a board that is not on the list does, one that is does not', () => {
    expect(changesBoardList(moved('b', 2), ['a'])).toBe(true);
    expect(changesBoardList(moved('a', 2), ['a'])).toBe(false);
  });

  test('anything else does not', () => {
    expect(changesBoardList({ kind: 'rolls' }, ['a'])).toBe(false);
    expect(changesBoardList({ kind: 'seats' }, [])).toBe(false);
  });
});

test('isNoticeOf tells the kind it was made for', () => {
  const rolls = isNoticeOf('rolls');
  expect(rolls({ kind: 'rolls' })).toBe(true);
  expect(rolls({ kind: 'seats' })).toBe(false);
  expect(rolls(moved('a', 1))).toBe(false);
});
