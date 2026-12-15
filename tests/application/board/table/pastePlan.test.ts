import { describe, expect, test } from 'vitest';
import type { Formation } from '../../../../src/application/board/table/formation';
import { nearestFreeCell, planPaste } from '../../../../src/application/board/table/pastePlan';
import { openMap } from '../../../domain/board/moveFixtures';

const medium = (label: string, dx: number, dy: number) => ({
  label,
  side: 'foe' as const,
  category: 'medium' as const,
  ambientScript: null,
  speedFeet: 30,
  hidden: false,
  ownerId: null,
  characterId: null,
  dx,
  dy,
});
const at = (x: number, y: number, size = 1) => ({ x, y, size });

const square = () => openMap(6, 6);
const group = (): Formation => [medium('a', 0, 0), medium('b', 2, 0), medium('c', 0, 1)];

describe('the nearest free cell', () => {
  test('is the cell itself when it is free', () => {
    expect(nearestFreeCell(square(), [at(0, 0)], 1, { x: 3, y: 3 })).toStrictEqual({ x: 3, y: 3 });
  });

  test('is the closest cell of the first ring that has a free one, the topmost and leftmost of equals', () => {
    expect(nearestFreeCell(square(), [at(3, 3)], 1, { x: 3, y: 3 })).toStrictEqual({ x: 3, y: 2 });
  });

  test('is one beside, not one on a corner, as the corner is further', () => {
    const around = [at(2, 2), at(3, 2), at(4, 2), at(2, 3), at(3, 3), at(2, 4), at(3, 4), at(4, 4)];
    expect(nearestFreeCell(square(), around, 1, { x: 3, y: 3 })).toStrictEqual({ x: 4, y: 3 });
  });

  test('goes on to wider rings while the near ones are all taken', () => {
    const ring = [
      at(2, 2),
      at(3, 2),
      at(4, 2),
      at(2, 3),
      at(3, 3),
      at(4, 3),
      at(2, 4),
      at(3, 4),
      at(4, 4),
    ];
    expect(nearestFreeCell(square(), ring, 1, { x: 3, y: 3 })).toStrictEqual({ x: 3, y: 1 });
  });

  test('keeps a square wholly on the map and clear of the others', () => {
    expect(nearestFreeCell(square(), [at(4, 4, 2)], 2, { x: 4, y: 4 })).toStrictEqual({
      x: 4,
      y: 2,
    });
    expect(nearestFreeCell(square(), [], 2, { x: 9, y: 9 })).toStrictEqual({ x: 4, y: 4 });
    expect(nearestFreeCell(square(), [], 1, { x: -3, y: -3 })).toStrictEqual({ x: 0, y: 0 });
  });

  test('looks as far as the longer side of the map', () => {
    const row = [at(0, 0), at(1, 0), at(2, 0), at(0, 1), at(1, 1), at(2, 1)];
    expect(nearestFreeCell(openMap(6, 2), row, 1, { x: 0, y: 0 })).toStrictEqual({ x: 3, y: 0 });
  });

  test('pulls a big square back from the right edge before it looks for room', () => {
    expect(nearestFreeCell(square(), [at(3, 0, 3)], 3, { x: 9, y: 0 })).toStrictEqual({
      x: 0,
      y: 0,
    });
  });

  test('pulls a big square back from the bottom edge before it looks for room', () => {
    expect(nearestFreeCell(square(), [at(0, 3, 3)], 3, { x: 0, y: 9 })).toStrictEqual({
      x: 0,
      y: 0,
    });
  });

  test('takes a cell left of the map as the first column, so the nearest free cell stays in it', () => {
    expect(nearestFreeCell(square(), [at(0, 2), at(0, 1)], 1, { x: -3, y: 2 })).toStrictEqual({
      x: 1,
      y: 2,
    });
  });

  test('takes a cell above the map as the first row, so the nearest free cell stays in it', () => {
    expect(
      nearestFreeCell(square(), [at(2, 0), at(3, 0), at(1, 0), at(2, 1)], 1, { x: 2, y: -3 }),
    ).toStrictEqual({ x: 1, y: 1 });
  });

  test('is none when the map has no room for a square of that size', () => {
    expect(nearestFreeCell(openMap(2, 2), [at(0, 0)], 2, { x: 0, y: 0 })).toBeNull();
    expect(nearestFreeCell(openMap(1, 1), [at(0, 0)], 1, { x: 0, y: 0 })).toBeNull();
  });
});

const field = () => openMap(8, 8);

describe('pasting a formation', () => {
  test('puts every token where the formation has it from the corner, none of them moved', () => {
    const plan = planPaste(group(), { x: 3, y: 4 }, field(), [at(0, 0)]);
    expect(plan).toStrictEqual({
      ok: true,
      moved: 0,
      spots: [
        { token: group()[0], at: { x: 3, y: 4 }, moved: false },
        { token: group()[1], at: { x: 5, y: 4 }, moved: false },
        { token: group()[2], at: { x: 3, y: 5 }, moved: false },
      ],
    });
  });

  test('moves the token whose place is taken to the nearest free cell and counts it', () => {
    const plan = planPaste(group(), { x: 3, y: 4 }, field(), [at(5, 4)]);
    expect(plan).toMatchObject({ ok: true, moved: 1 });
    expect(plan.ok && plan.spots.map((spot) => [spot.at, spot.moved])).toStrictEqual([
      [{ x: 3, y: 4 }, false],
      [{ x: 5, y: 3 }, true],
      [{ x: 3, y: 5 }, false],
    ]);
  });

  test('moves the token that falls off the map to the nearest cell on it', () => {
    const plan = planPaste(group(), { x: 6, y: 0 }, field(), []);
    expect(plan.ok && plan.spots.map((spot) => [spot.at, spot.moved])).toStrictEqual([
      [{ x: 6, y: 0 }, false],
      [{ x: 7, y: 0 }, true],
      [{ x: 6, y: 1 }, false],
    ]);
  });

  test('lets the tokens that fit keep their places before the others look for one', () => {
    const two: Formation = [medium('a', 0, 0), medium('b', 1, 0)];
    const plan = planPaste(two, { x: 2, y: 2 }, field(), [at(2, 2)]);
    expect(plan.ok && plan.spots.map((spot) => [spot.at, spot.moved])).toStrictEqual([
      [{ x: 2, y: 1 }, true],
      [{ x: 3, y: 2 }, false],
    ]);
  });

  test('gives the displaced tokens different cells', () => {
    const plan = planPaste(group(), { x: 3, y: 4 }, field(), [at(3, 4), at(5, 4), at(3, 5)]);
    const cells = plan.ok ? plan.spots.map((spot) => `${spot.at.x},${spot.at.y}`) : [];
    expect(new Set(cells).size).toBe(3);
    expect(plan).toMatchObject({ ok: true, moved: 3 });
  });

  test('respects the size of a large token when it has to move', () => {
    const big: Formation = [{ ...medium('Ogro', 0, 0), category: 'large' }];
    const plan = planPaste(big, { x: 0, y: 0 }, openMap(3, 2), [at(0, 0)]);
    expect(plan).toStrictEqual({
      ok: true,
      moved: 1,
      spots: [{ token: big[0], at: { x: 1, y: 0 }, moved: true }],
    });
  });

  test('is no plan when a token has no room anywhere', () => {
    expect(planPaste(group(), { x: 0, y: 0 }, openMap(2, 1), [])).toStrictEqual({
      ok: false,
      reason: 'no_room',
    });
  });
});
