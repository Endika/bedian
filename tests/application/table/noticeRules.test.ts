import { describe, expect, test } from 'vitest';
import {
  askEvery,
  changesBoardList,
  changesSheets,
  isNoticeOf,
  LIVE_SAFETY_MS,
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
    const stray = { kind: 'rolls', boardId: 'a', version: 9 } as unknown as TableNotice;
    expect(movesBoard(stray, 'a', 4)).toBe(false);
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

describe('askEvery', () => {
  test('keeps the pace of the screen while the link is down', () => {
    expect(askEvery('down', 5000)).toBe(5000);
  });

  test('only keeps a safety net while it is live', () => {
    expect(askEvery('live', 5000)).toBe(LIVE_SAFETY_MS);
    expect(LIVE_SAFETY_MS).toBeGreaterThan(5000);
  });
});

test('a fight and what is told at the table may change the sheets, and a board does not', () => {
  expect(changesSheets({ kind: 'combat' } as TableNotice)).toBe(true);
  expect(changesSheets({ kind: 'events' } as TableNotice)).toBe(true);
  expect(changesSheets({ kind: 'boards' } as TableNotice)).toBe(false);
});
