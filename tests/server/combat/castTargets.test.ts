import { describe, expect, test } from 'vitest';
import type { ActContext } from '../../../src/server/combat/actContext';
import { restsBy } from '../../../src/server/combat/castTargets';
import { fight } from './fight';
import { ARIA, GOB1 } from './world';

type At = readonly [number, number];

describe('where something sent to a cell comes to rest', () => {
  async function rests(caster: At, at: At, taken: readonly At[], rangeFeet = 60) {
    const w = await fight();
    const { map } = w.boards.board;
    const placed = (token: ReturnType<typeof w.token>, [x, y]: At) => ({ ...token, x, y });
    const token = placed(w.token(ARIA), caster);
    const crowd = taken.map((cell, index) => ({
      ...placed(w.token(GOB1), cell),
      id: `a0000000-0000-4000-8000-00000000090${index}`,
    }));
    const board = { ...w.boards.board, map, tokens: [token, ...crowd] };
    const ctx = { state: { board }, member: { token } } as unknown as ActContext;
    const cell = restsBy(ctx, { x: at[0], y: at[1] }, rangeFeet);
    return cell && [cell.x, cell.y];
  }

  test.each([
    ['that cell when it is free', [1, 3], [6, 3], [], [6, 3]],
    ['the side of a caster at its left', [1, 3], [6, 3], [[6, 3]], [5, 3]],
    ['the side of a caster at its right', [11, 3], [6, 3], [[6, 3]], [7, 3]],
    ['the side of a caster above', [6, 0], [6, 4], [[6, 4]], [6, 3]],
    [
      'the row above first, of two as close',
      [1, 3],
      [6, 3],
      [
        [6, 3],
        [5, 3],
      ],
      [5, 2],
    ],
    [
      'the column at the left first, of two as close',
      [6, 0],
      [6, 4],
      [
        [6, 4],
        [6, 3],
      ],
      [5, 3],
    ],
  ] as const)('is %s', async (_name, caster, at, taken, cell) => {
    expect(await rests(caster, at, taken)).toStrictEqual(cell);
  });

  test('is never further than the spell reaches', async () => {
    const near = [
      [6, 3],
      [5, 2],
      [5, 3],
      [5, 4],
      [6, 2],
      [6, 4],
    ] as const;
    expect(await rests([1, 3], [6, 3], near, 25)).toBeUndefined();
    expect(await rests([1, 3], [6, 3], near, 30)).toStrictEqual([7, 3]);
  });
});
