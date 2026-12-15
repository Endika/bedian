import { describe, expect, test } from 'vitest';
import type { NewPiece } from '../../../../src/application/board/table/pieces';
import { placingKey, placingReducer } from '../../../../src/application/board/table/placement';
import { openMap } from '../../../domain/board/moveFixtures';

const piece = (category: NewPiece['category'] = 'medium'): NewPiece => ({
  label: 'Orco',
  side: 'foe',
  category,
  ownerId: null,
  characterId: null,
});
const view = () => ({ cellPx: 40, x: 10, y: 20 });
const at = (x: number, y: number, category: NewPiece['category'] = 'medium') => ({
  piece: piece(category),
  cell: { x, y },
});

describe('starting to place a piece', () => {
  test('begins in the middle of what is on screen', () => {
    const next = placingReducer(null, {
      type: 'start',
      piece: piece(),
      view: view(),
      screen: { width: 200, height: 160 },
      map: openMap(8, 8),
    });
    expect(next).toStrictEqual({ piece: piece(), cell: { x: 2, y: 1 } });
  });

  test('begins on the map when the middle of the screen is off it', () => {
    const next = placingReducer(at(0, 0), {
      type: 'start',
      piece: piece('large'),
      view: { cellPx: 40, x: -1000, y: 500 },
      screen: { width: 200, height: 160 },
      map: openMap(8, 8),
    });
    expect(next?.cell).toStrictEqual({ x: 6, y: 0 });
  });
});

describe('moving the piece being placed', () => {
  const step = (state: ReturnType<typeof at> | null, dx: number, dy: number) =>
    placingReducer(state, { type: 'step', step: { dx, dy }, map: openMap(4, 4) });

  test('is a cell in the direction of the step', () => {
    expect(step(at(1, 1), 1, 0)?.cell).toStrictEqual({ x: 2, y: 1 });
    expect(step(at(1, 1), 0, -1)?.cell).toStrictEqual({ x: 1, y: 0 });
  });

  test('stops at the edges, a big piece before its far side leaves the map', () => {
    expect(step(at(0, 0), -1, 0)?.cell).toStrictEqual({ x: 0, y: 0 });
    expect(step(at(0, 0), 0, -1)?.cell).toStrictEqual({ x: 0, y: 0 });
    expect(step(at(3, 3), 1, 1)?.cell).toStrictEqual({ x: 3, y: 3 });
    expect(step(at(2, 2, 'large'), 1, 1)?.cell).toStrictEqual({ x: 2, y: 2 });
  });

  test('keeps the piece', () => {
    expect(step(at(1, 1), 1, 0)?.piece).toStrictEqual(piece());
  });

  test('changes nothing when no piece is being placed', () => {
    expect(step(null, 1, 0)).toBeNull();
  });
});

describe('picking the cell of the piece being placed', () => {
  const pick = (state: ReturnType<typeof at> | null, x: number, y: number) =>
    placingReducer(state, { type: 'pick', cell: { x, y }, map: openMap(8, 8) });

  test('is the cell, kept whole on the map', () => {
    expect(pick(at(0, 0), 5, 2)?.cell).toStrictEqual({ x: 5, y: 2 });
    expect(pick(at(0, 0, 'large'), 7, 7)?.cell).toStrictEqual({ x: 6, y: 6 });
  });

  test('changes nothing when no piece is being placed', () => {
    expect(pick(null, 5, 2)).toBeNull();
  });
});

describe('leaving it', () => {
  test('puts nothing in hand', () => {
    expect(placingReducer(at(1, 1), { type: 'cancel' })).toBeNull();
  });
});

describe('what a key does to a piece being placed', () => {
  test('each arrow is a step of a cell', () => {
    expect(placingKey('ArrowUp')).toStrictEqual({ type: 'step', step: { dx: 0, dy: -1 } });
    expect(placingKey('ArrowDown')).toStrictEqual({ type: 'step', step: { dx: 0, dy: 1 } });
    expect(placingKey('ArrowLeft')).toStrictEqual({ type: 'step', step: { dx: -1, dy: 0 } });
    expect(placingKey('ArrowRight')).toStrictEqual({ type: 'step', step: { dx: 1, dy: 0 } });
  });

  test('Enter places it and Escape leaves it', () => {
    expect(placingKey('Enter')).toStrictEqual({ type: 'confirm' });
    expect(placingKey('Escape')).toStrictEqual({ type: 'cancel' });
  });

  test('any other key is left alone', () => {
    expect(placingKey('q')).toBeNull();
    expect(placingKey('constructor')).toBeNull();
  });
});
