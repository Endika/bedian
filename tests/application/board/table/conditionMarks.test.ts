import { describe, expect, test } from 'vitest';
import {
  badgeLayout,
  conditionMarks,
  conditionsSummary,
} from '../../../../src/application/board/table/conditionMarks';
import { boardToken } from '../../../server/board/boardFixtures';

describe('the marks of the conditions', () => {
  test('are one for each token that carries a condition or a level of exhaustion, where it stands', () => {
    const tokens = [
      boardToken({ id: 'a', label: 'Aldara', x: 1, y: 2, size: 1 }),
      boardToken({ id: 'b', label: 'Orco', x: 3, y: 4, size: 2, conditions: ['prone', 'blinded'] }),
      boardToken({ id: 'c', label: 'Lobo', x: 5, y: 6, size: 1, exhaustion: 1 }),
    ];
    expect(conditionMarks(tokens)).toStrictEqual([
      {
        id: 'b',
        x: 3,
        y: 4,
        size: 2,
        badges: [
          { id: 'blinded', name: 'Cegado', code: 'Ce' },
          { id: 'prone', name: 'Derribado', code: 'De' },
        ],
        text: 'Orco: Cegado, Derribado',
      },
      {
        id: 'c',
        x: 5,
        y: 6,
        size: 1,
        badges: [{ name: 'Cansancio 1', code: 'C1' }],
        text: 'Lobo: Cansancio 1',
      },
    ]);
  });

  test('are none when nobody carries any', () => {
    expect(conditionMarks([boardToken()])).toStrictEqual([]);
    expect(conditionsSummary([])).toBe('');
  });

  test('are told in the summary of the board, token by token', () => {
    const marks = conditionMarks([
      boardToken({ id: 'a', label: 'Aldara', conditions: ['stunned'] }),
      boardToken({ id: 'b', label: 'Orco', conditions: ['prone'], exhaustion: 3 }),
    ]);
    expect(conditionsSummary(marks)).toBe(
      'Condiciones: Aldara: Aturdido; Orco: Derribado, Cansancio 3.',
    );
  });
});

describe('the layout of the badges along a token', () => {
  const layout = (cellPx: number, size: number, count: number) => {
    const { inset, ...rest } = badgeLayout(cellPx, size, count);
    return { inset: Math.round(inset * 100) / 100, ...rest };
  };

  test('puts them all in a row when they fit, each 30 % of a cell, at least 10 and at most 16 pixels', () => {
    expect(layout(60, 1, 2)).toStrictEqual({ inset: 3.6, badge: 16, shown: 2, hidden: 0 });
    expect(layout(40, 1, 1)).toStrictEqual({ inset: 2.4, badge: 12, shown: 1, hidden: 0 });
    expect(layout(20, 1, 1)).toStrictEqual({ inset: 2, badge: 10, shown: 1, hidden: 0 });
  });

  test('leaves the last place to a «+N» when they do not fit, and counts what it holds', () => {
    expect(layout(60, 1, 3)).toStrictEqual({ inset: 3.6, badge: 16, shown: 1, hidden: 2 });
    expect(layout(60, 1, 5)).toStrictEqual({ inset: 3.6, badge: 16, shown: 1, hidden: 4 });
  });

  test('has room for one place at least, so a token that is very small has the «+N» only', () => {
    expect(layout(20, 1, 3)).toStrictEqual({ inset: 2, badge: 10, shown: 0, hidden: 3 });
  });

  test('has more places on a big token, as many as fit in its width', () => {
    expect(layout(60, 3, 8)).toStrictEqual({ inset: 3.6, badge: 16, shown: 8, hidden: 0 });
    expect(layout(60, 3, 9)).toStrictEqual({ inset: 3.6, badge: 16, shown: 7, hidden: 2 });
  });
});
