import { describe, expect, test } from 'vitest';
import {
  AMBIENCE_LABELS,
  ambienceId,
  brushCells,
  describeAmbience,
  eraseAmbience,
  INTENSITIES,
  INTENSITY_LABELS,
  paintAmbience,
} from '../../../../src/application/board/ambience/AmbienceLayer';
import { assertGridMap } from '../../../../src/domain/board/assertGridMap';
import type { AmbienceLayer, GridMap } from '../../../../src/domain/board/GridMap';
import { simpleMap } from '../../../domain/board/mapFixtures';

const layer = (overrides: Partial<AmbienceLayer> = {}): AmbienceLayer => ({
  id: 'rain-2',
  kind: 'rain',
  intensity: 2,
  cells: [4, 5],
  ...overrides,
});
const mapWith = (...ambience: AmbienceLayer[]): GridMap => simpleMap({ ambience });

test('each kind and each strength has its words', () => {
  expect(AMBIENCE_LABELS).toStrictEqual({
    water: 'Agua que brilla',
    mist: 'Niebla que deriva',
    rain: 'Lluvia',
    dust: 'Polvo en la luz',
  });
  expect(INTENSITIES).toStrictEqual([1, 2, 3]);
  expect(INTENSITY_LABELS).toStrictEqual({ 1: 'Suave', 2: 'Media', 3: 'Intensa' });
});

test('the id of a layer is its kind and strength', () => {
  expect(ambienceId('mist', 3)).toBe('mist-3');
});

describe('brushCells', () => {
  const map = simpleMap();
  test('a single cell is its own index', () => {
    expect(brushCells(map, { x: 3, y: 2 }, 1)).toStrictEqual([23]);
  });
  test('three by three is the square around the cell, row by row', () => {
    expect(brushCells(map, { x: 3, y: 2 }, 3)).toStrictEqual([12, 13, 14, 22, 23, 24, 32, 33, 34]);
  });
  test('is cut at every border', () => {
    expect(brushCells(map, { x: 0, y: 0 }, 3)).toStrictEqual([0, 1, 10, 11]);
    expect(brushCells(map, { x: 9, y: 7 }, 3)).toStrictEqual([68, 69, 78, 79]);
  });
  test('is nothing when the centre is outside or not whole, even with a brush that would reach in', () => {
    for (const cell of [
      { x: -1, y: 0 },
      { x: 0, y: -1 },
      { x: 10, y: 0 },
      { x: 0, y: 8 },
      { x: 1.5, y: 0 },
      { x: 0, y: 1.5 },
    ]) {
      expect(brushCells(map, cell, 1)).toStrictEqual([]);
      expect(brushCells(map, cell, 3)).toStrictEqual([]);
    }
  });
});

describe('paintAmbience', () => {
  test('starts a layer for the kind and strength, with its cells in order', () => {
    const next = paintAmbience(mapWith(), [7, 3, 7], 'mist', 1);
    expect(next.ambience).toStrictEqual([
      { id: 'mist-1', kind: 'mist', intensity: 1, cells: [3, 7] },
    ]);
    assertGridMap(next);
  });

  test('adds to the layer of the same kind and strength, in order', () => {
    const map = mapWith(layer());
    const next = paintAmbience(map, [2, 5, 9], 'rain', 2);
    expect(next.ambience).toStrictEqual([layer({ cells: [2, 4, 5, 9] })]);
    expect(map.ambience[0]?.cells).toStrictEqual([4, 5]);
  });

  test('moves cells from another strength of the same kind, dropping the layer it empties', () => {
    const map = mapWith(layer({ id: 'rain-1', intensity: 1, cells: [4] }), layer());
    const next = paintAmbience(map, [4], 'rain', 2);
    expect(next.ambience).toStrictEqual([layer()]);
    const partly = paintAmbience(
      mapWith(layer({ id: 'rain-1', intensity: 1, cells: [3, 4] })),
      [4],
      'rain',
      2,
    );
    expect(partly.ambience).toStrictEqual([
      layer({ id: 'rain-1', intensity: 1, cells: [3] }),
      layer({ cells: [4] }),
    ]);
    assertGridMap(partly);
  });

  test('leaves other kinds alone, even on the same cell', () => {
    const mist = layer({ id: 'mist-1', kind: 'mist', intensity: 1, cells: [4] });
    const next = paintAmbience(mapWith(mist), [4], 'rain', 3);
    expect(next.ambience).toStrictEqual([mist, layer({ id: 'rain-3', intensity: 3, cells: [4] })]);
  });

  test('is the same map when nothing changes', () => {
    const map = mapWith(layer());
    expect(paintAmbience(map, [4], 'rain', 2)).toBe(map);
    expect(paintAmbience(map, [4, 5], 'rain', 2)).toBe(map);
  });

  test('is the same map for no cells, cells outside the map, or a kind or strength that does not exist', () => {
    const map = mapWith(layer());
    expect(paintAmbience(map, [], 'rain', 2)).toBe(map);
    expect(paintAmbience(map, [], 'mist', 3)).toBe(map);
    expect(paintAmbience(map, [-1, 80, 1.5], 'rain', 2)).toBe(map);
    expect(paintAmbience(map, [1], 'snow' as never, 2)).toBe(map);
    for (const intensity of [0, 4, 1.5, Number.NaN]) {
      expect(paintAmbience(map, [1], 'rain', intensity)).toBe(map);
    }
  });

  test('accepts the first and the last cell, and each strength from 1 to 3', () => {
    const next = paintAmbience(mapWith(), [0, 79], 'water', 3);
    expect(next.ambience[0]?.cells).toStrictEqual([0, 79]);
    expect(paintAmbience(mapWith(), [1], 'dust', 1).ambience).toHaveLength(1);
    expect(paintAmbience(mapWith(), [-1, 80, 3], 'dust', 1).ambience[0]?.cells).toStrictEqual([3]);
  });
});

describe('eraseAmbience', () => {
  test('takes the cells out of the kind at every strength', () => {
    const map = mapWith(
      layer({ id: 'rain-1', intensity: 1, cells: [3, 4] }),
      layer({ cells: [4, 5, 6] }),
    );
    const next = eraseAmbience(map, [4, 5], 'rain');
    expect(next.ambience).toStrictEqual([
      layer({ id: 'rain-1', intensity: 1, cells: [3] }),
      layer({ cells: [6] }),
    ]);
    assertGridMap(next);
  });

  test('drops a layer left with no cells', () => {
    expect(eraseAmbience(mapWith(layer()), [5, 4], 'rain').ambience).toStrictEqual([]);
  });

  test('leaves other kinds alone', () => {
    const mist = layer({ id: 'mist-2', kind: 'mist', cells: [4] });
    expect(eraseAmbience(mapWith(mist), [4], 'rain').ambience).toStrictEqual([mist]);
  });

  test('is the same map when no cell of the kind was there, or the input is not valid', () => {
    const map = mapWith(layer());
    expect(eraseAmbience(map, [9], 'rain')).toBe(map);
    expect(eraseAmbience(map, [4], 'mist')).toBe(map);
    expect(eraseAmbience(map, [], 'rain')).toBe(map);
    expect(eraseAmbience(map, [-1, 80], 'rain')).toBe(map);
    expect(eraseAmbience(map, [4], 'snow' as never)).toBe(map);
    expect(eraseAmbience(mapWith(), [4], 'rain').ambience).toStrictEqual([]);
  });

  test('never starts a layer', () => {
    const map = mapWith();
    expect(eraseAmbience(map, [4], 'rain')).toBe(map);
  });
});

describe('describeAmbience', () => {
  test('is empty for a cell with none', () => {
    expect(describeAmbience(mapWith(layer()), 0)).toBe('');
  });
  test('names each kind with its strength, in the order of the layers', () => {
    const map = mapWith(
      layer(),
      layer({ id: 'mist-3', kind: 'mist', intensity: 3, cells: [4] }),
      layer({ id: 'dust-1', kind: 'dust', intensity: 1, cells: [9] }),
    );
    expect(describeAmbience(map, 4)).toBe('lluvia (media), niebla que deriva (intensa)');
    expect(describeAmbience(map, 5)).toBe('lluvia (media)');
    expect(describeAmbience(map, 9)).toBe('polvo en la luz (suave)');
  });
});
