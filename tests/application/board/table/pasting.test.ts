import { describe, expect, test } from 'vitest';
import { type Pasting, pastingReducer } from '../../../../src/application/board/table/pasting';
import type { Formation } from '../../../../src/domain/board/formation';
import { openMap } from '../../../domain/board/moveFixtures';

const piece = (dx: number, dy: number) => ({
  label: 't',
  side: 'foe' as const,
  category: 'medium' as const,
  ambientScript: null,
  monsterId: null,
  defaultPortrait: null,
  speedFeet: 30,
  hidden: false,
  noticeDc: null,
  ownerId: null,
  characterId: null,
  dx,
  dy,
});
const formation: Formation = [piece(0, 0), piece(2, 1)];
const at = (x: number, y: number): Pasting => ({ formation, corner: { x, y } });

describe('starting to paste', () => {
  test('begins in the middle of what is on screen', () => {
    const next = pastingReducer(null, {
      type: 'start',
      formation,
      view: { cellPx: 40, x: 10, y: 20 },
      screen: { width: 200, height: 160 },
      map: openMap(8, 8),
    });
    expect(next).toStrictEqual({ formation, corner: { x: 2, y: 1 } });
  });
});

describe('moving what is being pasted', () => {
  const map = openMap(6, 5);

  test('a step moves the corner a cell and keeps the formation on the map', () => {
    expect(
      pastingReducer(at(1, 1), { type: 'step', step: { dx: 1, dy: 0 }, map })?.corner,
    ).toStrictEqual({
      x: 2,
      y: 1,
    });
    expect(
      pastingReducer(at(3, 3), { type: 'step', step: { dx: 1, dy: 1 }, map })?.corner,
    ).toStrictEqual({
      x: 3,
      y: 3,
    });
    expect(
      pastingReducer(at(0, 0), { type: 'step', step: { dx: -1, dy: -1 }, map })?.corner,
    ).toStrictEqual({
      x: 0,
      y: 0,
    });
  });

  test('a pick sends the corner to the cell, kept on the map', () => {
    expect(
      pastingReducer(at(0, 0), { type: 'pick', cell: { x: 2, y: 2 }, map })?.corner,
    ).toStrictEqual({
      x: 2,
      y: 2,
    });
    expect(
      pastingReducer(at(0, 0), { type: 'pick', cell: { x: 5, y: 4 }, map })?.corner,
    ).toStrictEqual({
      x: 3,
      y: 3,
    });
  });
});
