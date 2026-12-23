import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../../src/application/board/editor/blankMap';
import {
  deleteLight,
  moveLight,
  placeLight,
  updateLight,
} from '../../../../src/application/board/editor/commands/lights';
import {
  asDrawnInEditor,
  clearBackground,
  resizeMap,
  setAmbientLight,
  setBackground,
  setGrid,
  setGridShown,
  setWallsShown,
  toggleFog,
} from '../../../../src/application/board/editor/commands/map';
import {
  eraseEdge,
  paintDiagonalCells,
  paintEdge,
  paintEdges,
  paintShape,
  paintTerrain,
  paintTerrainCells,
} from '../../../../src/application/board/editor/commands/paint';
import {
  deleteProp,
  moveProp,
  nextRotation,
  placeProp,
  rotateProp,
} from '../../../../src/application/board/editor/commands/props';
import {
  deleteToken,
  moveToken,
  placementProblem,
  placeToken,
  type TokenDraft,
  updateToken,
} from '../../../../src/application/board/editor/commands/tokens';
import {
  addZoneCells,
  applySrdTrap,
  createZone,
  deleteZone,
  removeZoneCells,
  setZoneClue,
  setZoneTrap,
  updateZone,
} from '../../../../src/application/board/editor/commands/zones';
import { assertGridMap } from '../../../../src/domain/board/assertGridMap';
import {
  horizontalCount,
  horizontalIndex,
  NO_EDGE,
  verticalCount,
  verticalIndex,
} from '../../../../src/domain/board/edges';
import type { Diagonal, Edge, GridMap, Terrain } from '../../../../src/domain/board/GridMap';
import { MAX_PROPS } from '../../../../src/domain/board/GridMap';
import { SRD_TRAPS } from '../../../../src/domain/board/secrets/srdTraps';
import { randomMap, simpleMap } from '../../../domain/board/mapFixtures';
import { placed, withProps } from '../../../domain/board/propFixtures';

const ASSET_ID = '0b3f8e1c-5a7d-4c26-9e41-7d2a6f10b3c8';

const wall: Edge = { kind: 'wall' };
const at = (map: GridMap, axis: 'horizontal' | 'vertical', index: number): Edge =>
  map.edges[axis][index] as Edge;

describe('blankMap', () => {
  test('is a valid empty map with fog that shows its grid', () => {
    const map = blankMap(7, 9);
    expect(() => assertGridMap(map)).not.toThrow();
    expect(map.fog).toBe(true);
    expect(map.gridShown).toBe(true);
    expect(map.wallsShown).toBe(true);
    expect(map.background).toBeNull();
    expect(map.edges.horizontal).toHaveLength(horizontalCount(7, 9));
    expect(map.edges.vertical).toHaveLength(verticalCount(7, 9));
    expect(map.terrain.every((cell) => cell === 'normal')).toBe(true);
    expect(map.edges.horizontal.every((edge) => edge === NO_EDGE)).toBe(true);
  });
});

describe('paintEdges', () => {
  const map = blankMap(5, 5);
  const addresses = [
    { axis: 'horizontal', index: 7 },
    { axis: 'vertical', index: 4 },
    { axis: 'vertical', index: 5 },
  ] as const;

  test('lays the edge on every address, as one new map, leaving the first one alone', () => {
    const next = paintEdges(map, addresses, wall);
    expect(at(next, 'horizontal', 7)).toEqual(wall);
    expect(at(next, 'vertical', 4)).toEqual(wall);
    expect(at(next, 'vertical', 5)).toEqual(wall);
    expect(next.edges.horizontal.filter((e) => e !== NO_EDGE)).toHaveLength(1);
    expect(next.edges.vertical.filter((e) => e !== NO_EDGE)).toHaveLength(2);
    expect(map.edges.vertical[4]).toBe(NO_EDGE);
  });

  test('is the same map when every address already has the edge, or there are none', () => {
    const laid = paintEdges(map, addresses, wall);
    expect(paintEdges(laid, addresses, wall)).toBe(laid);
    expect(paintEdges(map, [], wall)).toBe(map);
  });

  test('changes the addresses that differ and leaves the ones that match', () => {
    const laid = paintEdges(map, addresses.slice(0, 1), wall);
    const next = paintEdges(laid, addresses, wall);
    expect(next).not.toBe(laid);
    expect(at(next, 'vertical', 5)).toEqual(wall);
  });
});

describe('paintTerrainCells', () => {
  const map = blankMap(4, 4);

  test('puts the terrain on the cells and nowhere else', () => {
    const next = paintTerrainCells(map, [0, 5, 15], 'impassable');
    expect(next.terrain.flatMap((t, i) => (t === 'impassable' ? [i] : []))).toEqual([0, 5, 15]);
    expect(map.terrain.every((t) => t === 'normal')).toBe(true);
  });

  test('is the same map when nothing changes', () => {
    const next = paintTerrainCells(map, [1, 2], 'water');
    expect(paintTerrainCells(next, [1, 2], 'water')).toBe(next);
    expect(paintTerrainCells(map, [], 'water')).toBe(map);
    expect(paintTerrainCells(next, [1, 3], 'water')).not.toBe(next);
  });
});

describe('paintShape', () => {
  const map = blankMap(4, 4);
  const wall = { kind: 'wall' } as const;
  const edges = [{ axis: 'horizontal', index: 0 }] as const;

  test('lays the edges and each diagonal, all in one map', () => {
    const next = paintShape(map, edges, wall, [
      { cell: 5, diagonal: 'backslash' },
      { cell: 6, diagonal: 'slash' },
    ]);
    expect(next.edges.horizontal[0]).toEqual(wall);
    expect(next.diagonals.flatMap((d, i) => (d === 'none' ? [] : [`${i}:${d}`]))).toEqual([
      '5:backslash',
      '6:slash',
    ]);
    expect(map.diagonals.every((d) => d === 'none')).toBe(true);
  });

  test('lays only the edges, or only the diagonals, when that is all there is', () => {
    expect(paintShape(map, edges, wall, []).diagonals).toBe(map.diagonals);
    expect(paintShape(map, [], wall, [{ cell: 2, diagonal: 'slash' }]).edges).toBe(map.edges);
  });

  test('is the same map when nothing changes', () => {
    const next = paintShape(map, edges, wall, [{ cell: 5, diagonal: 'slash' }]);
    expect(paintShape(next, edges, wall, [{ cell: 5, diagonal: 'slash' }])).toBe(next);
  });
});

describe('paintDiagonalCells', () => {
  const map = blankMap(4, 4);

  test('puts the diagonal on the cells and nowhere else', () => {
    const next = paintDiagonalCells(map, [0, 5, 15], 'slash');
    expect(next.diagonals.flatMap((d, i) => (d === 'slash' ? [i] : []))).toEqual([0, 5, 15]);
    expect(map.diagonals.every((d) => d === 'none')).toBe(true);
    expect(next.terrain).toBe(map.terrain);
  });

  test('takes it away with none, and swaps one for the other', () => {
    const next = paintDiagonalCells(map, [1, 2], 'slash');
    expect(paintDiagonalCells(next, [1], 'none').diagonals.slice(0, 3)).toEqual([
      'none',
      'none',
      'slash',
    ]);
    expect(paintDiagonalCells(next, [2], 'backslash').diagonals.slice(0, 3)).toEqual([
      'none',
      'slash',
      'backslash',
    ]);
  });

  test('is the same map when nothing changes', () => {
    const next = paintDiagonalCells(map, [1, 2], 'backslash');
    expect(paintDiagonalCells(next, [1, 2], 'backslash')).toBe(next);
    expect(paintDiagonalCells(map, [], 'slash')).toBe(map);
    expect(paintDiagonalCells(map, [3], 'none')).toBe(map);
    expect(paintDiagonalCells(next, [1, 3], 'backslash')).not.toBe(next);
  });
});

describe('paintEdge', () => {
  const map = blankMap(5, 5);

  test.each([
    { kind: 'wall' },
    { kind: 'window' },
    { kind: 'door', state: 'closed' },
    { kind: 'door', state: 'open' },
    { kind: 'door', state: 'locked' },
    { kind: 'secretDoor', state: 'closed' },
  ] satisfies Edge[])('paints $kind on a horizontal edge without touching the rest', (edge) => {
    const next = paintEdge(map, { axis: 'horizontal', index: 7 }, edge);
    expect(at(next, 'horizontal', 7)).toEqual(edge);
    expect(next.edges.horizontal.filter((e) => e !== NO_EDGE)).toHaveLength(1);
    expect(next.edges.vertical).toBe(map.edges.vertical);
    expect(map.edges.horizontal[7]).toBe(NO_EDGE);
  });

  test('paints a vertical edge', () => {
    const next = paintEdge(map, { axis: 'vertical', index: 4 }, wall);
    expect(at(next, 'vertical', 4)).toEqual(wall);
    expect(next.edges.horizontal).toBe(map.edges.horizontal);
  });

  test('paints the outer border: first and last of each axis', () => {
    const last = horizontalCount(5, 5) - 1;
    expect(at(paintEdge(map, { axis: 'horizontal', index: 0 }, wall), 'horizontal', 0)).toEqual(
      wall,
    );
    expect(
      at(paintEdge(map, { axis: 'horizontal', index: last }, wall), 'horizontal', last),
    ).toEqual(wall);
    const lastV = verticalCount(5, 5) - 1;
    expect(at(paintEdge(map, { axis: 'vertical', index: 0 }, wall), 'vertical', 0)).toEqual(wall);
    expect(at(paintEdge(map, { axis: 'vertical', index: lastV }, wall), 'vertical', lastV)).toEqual(
      wall,
    );
  });

  test('ignores addresses outside the map', () => {
    expect(paintEdge(map, { axis: 'horizontal', index: -1 }, wall)).toBe(map);
    expect(paintEdge(map, { axis: 'horizontal', index: horizontalCount(5, 5) }, wall)).toBe(map);
    expect(paintEdge(map, { axis: 'vertical', index: verticalCount(5, 5) }, wall)).toBe(map);
    expect(paintEdge(map, { axis: 'vertical', index: 1.5 }, wall)).toBe(map);
  });

  test('painting what is already there returns the same map', () => {
    const next = paintEdge(map, { axis: 'vertical', index: 2 }, wall);
    expect(paintEdge(next, { axis: 'vertical', index: 2 }, wall)).toBe(next);
    expect(paintEdge(map, { axis: 'vertical', index: 2 }, NO_EDGE)).toBe(map);
  });

  test('changing the door state replaces the edge', () => {
    const closed = paintEdge(
      map,
      { axis: 'vertical', index: 2 },
      { kind: 'door', state: 'closed' },
    );
    const open = paintEdge(closed, { axis: 'vertical', index: 2 }, { kind: 'door', state: 'open' });
    expect(open).not.toBe(closed);
    expect(at(open, 'vertical', 2)).toEqual({ kind: 'door', state: 'open' });
  });

  test('keeps the rest of the map', () => {
    const base = simpleMap();
    const next = paintEdge(base, { axis: 'horizontal', index: 0 }, wall);
    expect({ ...next, edges: base.edges }).toEqual(base);
  });
});

describe('eraseEdge', () => {
  test('puts nothing back', () => {
    const map = blankMap(5, 5);
    const drawn = paintEdge(map, { axis: 'horizontal', index: 3 }, wall);
    expect(at(eraseEdge(drawn, { axis: 'horizontal', index: 3 }), 'horizontal', 3)).toEqual(
      NO_EDGE,
    );
    expect(eraseEdge(map, { axis: 'horizontal', index: 3 })).toBe(map);
  });
});

describe('paintTerrain', () => {
  const map = blankMap(6, 5);
  const painted = (next: GridMap): number[] =>
    next.terrain.flatMap((t, i) => (t === 'water' ? [i] : []));

  test('paints one cell', () => {
    expect(painted(paintTerrain(map, { x: 2, y: 3 }, 'water', 1))).toEqual([3 * 6 + 2]);
  });

  test('paints a 3 by 3 square centred on the cell', () => {
    expect(painted(paintTerrain(map, { x: 2, y: 2 }, 'water', 3))).toEqual([
      7, 8, 9, 13, 14, 15, 19, 20, 21,
    ]);
  });

  test('cuts the brush at every border of the map', () => {
    expect(painted(paintTerrain(map, { x: 0, y: 0 }, 'water', 3))).toEqual([0, 1, 6, 7]);
    expect(painted(paintTerrain(map, { x: 5, y: 4 }, 'water', 3))).toEqual([22, 23, 28, 29]);
    expect(painted(paintTerrain(map, { x: 5, y: 0 }, 'water', 3))).toEqual([4, 5, 10, 11]);
    expect(painted(paintTerrain(map, { x: 0, y: 4 }, 'water', 3))).toEqual([18, 19, 24, 25]);
  });

  test('a cell outside the map paints nothing', () => {
    for (const cell of [
      { x: -1, y: 0 },
      { x: 0, y: -1 },
      { x: 6, y: 0 },
      { x: 0, y: 5 },
      { x: 1.5, y: 1 },
      { x: 1, y: 1.5 },
    ]) {
      expect(paintTerrain(map, cell, 'water', 3)).toBe(map);
    }
  });

  test('painting the same terrain returns the same map', () => {
    expect(paintTerrain(map, { x: 1, y: 1 }, 'normal', 3)).toBe(map);
    const once = paintTerrain(map, { x: 1, y: 1 }, 'water', 1);
    expect(paintTerrain(once, { x: 1, y: 1 }, 'water', 1)).toBe(once);
  });

  test('a brush that overlaps old paint changes only the new cells', () => {
    const once = paintTerrain(map, { x: 1, y: 1 }, 'water', 1);
    const twice = paintTerrain(once, { x: 1, y: 1 }, 'water', 3);
    expect(twice).not.toBe(once);
    expect(painted(twice)).toHaveLength(9);
  });

  test('does not alter the original', () => {
    paintTerrain(map, { x: 1, y: 1 }, 'water', 3);
    expect(map.terrain.every((t) => t === 'normal')).toBe(true);
  });

  test.each(['difficult', 'impassable'] as Terrain[])('paints %s', (terrain) => {
    expect(paintTerrain(map, { x: 0, y: 0 }, terrain, 1).terrain[0]).toBe(terrain);
  });
});

describe('setAmbientLight', () => {
  test('sets the light and leaves the rest and the original alone', () => {
    const map = blankMap(5, 5);
    expect(map.ambientLight).toBe('dim');
    const dark = setAmbientLight(map, 'dark');
    expect(dark).toStrictEqual({ ...map, ambientLight: 'dark' });
    expect(setAmbientLight(dark, 'bright').ambientLight).toBe('bright');
    expect(map.ambientLight).toBe('dim');
  });
});

describe('toggleFog', () => {
  test('flips and flips back', () => {
    const map = blankMap(5, 5);
    const off = toggleFog(map);
    expect(off.fog).toBe(false);
    expect(toggleFog(off).fog).toBe(true);
    expect(map.fog).toBe(true);
  });
});

describe('setGridShown', () => {
  test('hides and shows the grid, and keeps the map it was given', () => {
    const map = blankMap(5, 5);
    const hidden = setGridShown(map, false);
    expect(hidden.gridShown).toBe(false);
    expect(setGridShown(hidden, true).gridShown).toBe(true);
    expect(map.gridShown).toBe(true);
  });

  test('is the same map when it already is so', () => {
    const map = blankMap(5, 5);
    expect(setGridShown(map, true)).toBe(map);
    const hidden = setGridShown(map, false);
    expect(setGridShown(hidden, false)).toBe(hidden);
  });
});

describe('setWallsShown', () => {
  test('hides and shows the walls, and keeps the map it was given', () => {
    const map = blankMap(5, 5);
    const hidden = setWallsShown(map, false);
    expect(hidden.wallsShown).toBe(false);
    expect(setWallsShown(hidden, true).wallsShown).toBe(true);
    expect(map.wallsShown).toBe(true);
  });

  test('is the same map when it already is so, and leaves the grid alone', () => {
    const map = blankMap(5, 5);
    expect(setWallsShown(map, true)).toBe(map);
    const hidden = setWallsShown(map, false);
    expect(setWallsShown(hidden, false)).toBe(hidden);
    expect(hidden.gridShown).toBe(true);
    expect(setGridShown(map, false).wallsShown).toBe(true);
  });
});

test('placing a picture or calibrating the grid keeps whether the walls are shown', () => {
  const hidden = setWallsShown(blankMap(5, 5), false);
  const grid = { cellPx: 64, offsetX: 3, offsetY: 4 };
  expect(setBackground(hidden, ASSET_ID, grid).wallsShown).toBe(false);
  expect(setGrid(hidden, grid).wallsShown).toBe(false);
  expect(clearBackground(setBackground(hidden, ASSET_ID, grid)).wallsShown).toBe(false);
});

test('placing a picture or calibrating the grid keeps whether the grid is shown', () => {
  const hidden = setGridShown(blankMap(5, 5), false);
  const grid = { cellPx: 64, offsetX: 3, offsetY: 4 };
  expect(setBackground(hidden, ASSET_ID, grid).gridShown).toBe(false);
  expect(setGrid(hidden, grid).gridShown).toBe(false);
  expect(clearBackground(setBackground(hidden, ASSET_ID, grid)).gridShown).toBe(false);
});

describe('asDrawnInEditor', () => {
  const hidden = setGridShown(blankMap(5, 5), false);

  test('draws the grid of a map that hides it, to place walls', () => {
    expect(asDrawnInEditor(hidden, false).gridShown).toBe(true);
    expect(hidden.gridShown).toBe(false);
  });

  test('draws it as the table will when previewing', () => {
    expect(asDrawnInEditor(hidden, true)).toBe(hidden);
  });

  test('draws the walls of a map that hides them, and keeps hiding its grid apart', () => {
    const noWalls = setWallsShown(blankMap(5, 5), false);
    expect(asDrawnInEditor(noWalls, false)).toMatchObject({ gridShown: true, wallsShown: true });
    expect(asDrawnInEditor(hidden, false).wallsShown).toBe(true);
    expect(asDrawnInEditor(noWalls, true)).toBe(noWalls);
    expect(noWalls.wallsShown).toBe(false);
  });

  test('is the same map when its grid is shown', () => {
    const shown = blankMap(5, 5);
    expect(asDrawnInEditor(shown, false)).toBe(shown);
    expect(asDrawnInEditor(shown, true)).toBe(shown);
  });
});

describe('resizeMap', () => {
  test('growing keeps the content and adds empty space', () => {
    const base = paintEdge(
      paintTerrain(blankMap(5, 5), { x: 4, y: 4 }, 'water', 1),
      { axis: 'horizontal', index: horizontalIndex(5, 4, 5) },
      wall,
    );
    const next = resizeMap(base, 8, 7);
    expect(next.width).toBe(8);
    expect(next.height).toBe(7);
    expect(next.terrain[4 * 8 + 4]).toBe('water');
    expect(next.terrain.filter((t) => t === 'water')).toHaveLength(1);
    expect(at(next, 'horizontal', horizontalIndex(8, 4, 5))).toEqual(wall);
    expect(next.edges.horizontal.filter((e) => e !== NO_EDGE)).toHaveLength(1);
    expect(next.terrain).toHaveLength(56);
    expect(next.edges.horizontal).toHaveLength(horizontalCount(8, 7));
    expect(next.edges.vertical).toHaveLength(verticalCount(8, 7));
    expect(() => assertGridMap(next)).not.toThrow();
  });

  test('keeps the material of the cells that stay and leaves the new ones bare', () => {
    const base = { ...blankMap(5, 5), floor: Array.from({ length: 25 }, () => 'grass' as const) };
    const next = resizeMap(base, 7, 6);
    for (let y = 0; y < 6; y++) {
      for (let x = 0; x < 7; x++) {
        expect(next.floor[y * 7 + x]).toBe(x < 5 && y < 5 ? 'grass' : null);
      }
    }
  });

  test('keeps the diagonal walls of the cells that stay, drops the ones that fall outside and leaves the new cells none', () => {
    const diagonals = Array.from({ length: 25 }, (_, index): Diagonal => {
      return index === 6 ? 'slash' : index === 24 ? 'backslash' : 'none';
    });
    const base = { ...blankMap(5, 5), diagonals };
    const grown = resizeMap(base, 7, 6);
    expect(grown.diagonals).toHaveLength(42);
    expect(grown.diagonals.filter((d) => d !== 'none')).toHaveLength(2);
    expect(grown.diagonals[1 * 7 + 1]).toBe('slash');
    expect(grown.diagonals[4 * 7 + 4]).toBe('backslash');
    const shrunk = resizeMap(grown, 5, 5);
    expect(shrunk.diagonals).toStrictEqual(diagonals);
    expect(resizeMap(base, 5, 6).diagonals.slice(25)).toStrictEqual([
      'none',
      'none',
      'none',
      'none',
      'none',
    ]);
    expect(resizeMap(base, 5, 5)).toBe(base);
    expect(resizeMap(base, 6, 5).diagonals[4 * 6 + 4]).toBe('backslash');
    expect(resizeMap(base, 6, 5).diagonals[4 * 6 + 5]).toBe('none');
  });

  test('keeps the props that still lie inside the map, whole, and drops those that would stick out', () => {
    const inside = placed('sarcophagus', 1, 1, 0, 'in');
    const low = placed('table', 3, 5, 0, 'low');
    const sideways = placed('sarcophagus', 4, 1, 90, 'sideways');
    const base = { ...blankMap(8, 8), props: [inside, low, sideways] };
    const shrunk = resizeMap(base, 5, 5);
    expect(shrunk.props).toStrictEqual([inside]);
    expect(resizeMap(base, 6, 5).props).toStrictEqual([inside, sideways]);
    expect(resizeMap(base, 5, 6).props).toStrictEqual([inside, low]);
    expect(resizeMap(base, 6, 6).props).toStrictEqual([inside, low, sideways]);
    expect(resizeMap(base, 9, 9).props).toStrictEqual([inside, low, sideways]);
    assertGridMap(shrunk);
  });

  test('drops a prop the catalogue does not know, which could cover no cell', () => {
    const base = {
      ...blankMap(8, 8),
      props: [placed('dragon', 1, 1, 0, 'gone'), placed('chair', 2, 2, 0, 'kept')],
    };
    expect(resizeMap(base, 6, 6).props?.map(({ id }) => id)).toStrictEqual(['kept']);
  });

  test('a map without props has none after it is resized either', () => {
    expect(resizeMap(blankMap(5, 5), 7, 7)).not.toHaveProperty('props');
  });

  test('new cells are normal terrain and never borrow from the next row', () => {
    const base = { ...blankMap(5, 5), terrain: Array.from({ length: 25 }, (): Terrain => 'water') };
    const next = resizeMap(base, 7, 7);
    for (let y = 0; y < 7; y++) {
      for (let x = 0; x < 7; x++) {
        expect(next.terrain[y * 7 + x]).toBe(x < 5 && y < 5 ? 'water' : 'normal');
      }
    }
  });

  test('keeps the vertical edges where they were', () => {
    const base = paintEdge(
      blankMap(5, 5),
      { axis: 'vertical', index: verticalIndex(5, 5, 2) },
      wall,
    );
    const next = resizeMap(base, 6, 5);
    expect(at(next, 'vertical', verticalIndex(6, 5, 2))).toEqual(wall);
    expect(next.edges.vertical.filter((e) => e !== NO_EDGE)).toHaveLength(1);
  });

  test('shrinking to the minimum 5 by 5 drops what falls outside', () => {
    let base = blankMap(9, 8);
    base = paintTerrain(base, { x: 4, y: 4 }, 'water', 1);
    base = paintTerrain(base, { x: 5, y: 4 }, 'difficult', 1);
    base = paintTerrain(base, { x: 4, y: 5 }, 'difficult', 1);
    base = paintEdge(base, { axis: 'horizontal', index: horizontalIndex(9, 2, 1) }, wall);
    base = paintEdge(base, { axis: 'horizontal', index: horizontalIndex(9, 5, 1) }, wall);
    base = paintEdge(base, { axis: 'vertical', index: verticalIndex(9, 1, 7) }, wall);
    base = paintEdge(base, { axis: 'vertical', index: verticalIndex(9, 5, 2) }, wall);
    const next = resizeMap(base, 5, 5);
    expect(next.terrain).toHaveLength(25);
    expect(next.terrain.filter((t) => t !== 'normal')).toEqual(['water']);
    expect(next.terrain[4 * 5 + 4]).toBe('water');
    expect(at(next, 'horizontal', horizontalIndex(5, 2, 1))).toEqual(wall);
    expect(next.edges.horizontal.filter((e) => e !== NO_EDGE)).toHaveLength(1);
    expect(at(next, 'vertical', verticalIndex(5, 5, 2))).toEqual(wall);
    expect(next.edges.vertical.filter((e) => e !== NO_EDGE)).toHaveLength(1);
    expect(() => assertGridMap(next)).not.toThrow();
  });

  test('grows to the maximum 60 by 60', () => {
    const next = resizeMap(blankMap(5, 5), 60, 60);
    expect(next.width).toBe(60);
    expect(next.height).toBe(60);
    expect(next.terrain).toHaveLength(3600);
    expect(() => assertGridMap(next)).not.toThrow();
  });

  test('refuses sizes out of range or not whole', () => {
    const map = blankMap(10, 10);
    for (const [w, h] of [
      [4, 10],
      [10, 4],
      [61, 10],
      [10, 61],
      [10.5, 10],
      [10, 10.5],
      [Number.NaN, 10],
    ] as const) {
      expect(resizeMap(map, w, h)).toBe(map);
    }
  });

  test('the same size is the same map; one side alone changes', () => {
    const map = blankMap(10, 10);
    expect(resizeMap(map, 10, 10)).toBe(map);
    expect(resizeMap(map, 11, 10)).not.toBe(map);
    expect(resizeMap(map, 10, 11)).not.toBe(map);
  });

  test('re-indexes zones and drops the ones left with no cells', () => {
    const base = {
      ...blankMap(8, 8),
      zones: [
        {
          id: 'a',
          kind: 'trap',
          name: 'A',
          dc: null,
          skillId: null,
          cells: [0, 9, 7, 63, 4 * 8 + 4],
        },
        { id: 'b', kind: 'area', name: 'B', dc: null, skillId: null, cells: [7, 63] },
      ],
    } satisfies GridMap;
    const next = resizeMap(base, 5, 5);
    expect(next.zones).toEqual([
      { id: 'a', kind: 'trap', name: 'A', dc: null, skillId: null, cells: [0, 6, 24] },
    ]);
    expect(() => assertGridMap(next)).not.toThrow();
  });

  test('a zone cell in a column or row that is cut is dropped, one at the new edge stays', () => {
    const zone = (cells: number[]) => ({
      id: 'z',
      kind: 'area' as const,
      name: 'Z',
      dc: null,
      skillId: null,
      cells,
    });
    const base = { ...blankMap(8, 8), zones: [zone([5, 4, 0, 4 * 8, 5 * 8 + 1, 7 * 8 + 7])] };
    const narrower = resizeMap(base, 5, 8);
    expect(narrower.zones[0]?.cells).toEqual([4, 0, 20, 26]);
    const shorter = resizeMap(base, 8, 5);
    expect(shorter.zones[0]?.cells).toEqual([5, 4, 0, 32]);
    expect(resizeMap({ ...blankMap(8, 8), zones: [zone([5])] }, 5, 8).zones).toEqual([]);
  });

  test('re-indexes the ambience like zones, cuts it at the new border and drops the layers left with no cells', () => {
    const layer = (kind: 'rain' | 'mist', cells: number[]) => ({
      id: `${kind}-1`,
      kind,
      intensity: 1,
      cells,
    });
    const base = {
      ...blankMap(8, 8),
      ambience: [layer('rain', [0, 4, 5, 8 + 7, 5 * 8 + 1]), layer('mist', [7])],
    };
    const narrower = resizeMap(base, 5, 8);
    expect(narrower.ambience).toStrictEqual([layer('rain', [0, 4, 26])]);
    const wider = resizeMap(base, 10, 8);
    expect(wider.ambience).toStrictEqual([layer('rain', [0, 4, 5, 17, 51]), layer('mist', [7])]);
    expect(() => assertGridMap(narrower)).not.toThrow();
  });

  test('drops tokens that no longer fit and frees the lights they carried', () => {
    const token = (id: string, x: number, y: number, size: number) => ({
      id,
      x,
      y,
      size,
      category: size === 1 ? ('medium' as const) : ('large' as const),
      label: id,
      kind: 'npc' as const,
      side: 'neutral' as const,
      hidden: false,
      monsterId: null,
      ownerId: null,
    });
    const light = (id: string, x: number, y: number, tokenId: string | null) => ({
      id,
      x,
      y,
      brightFeet: 10,
      dimFeet: 10,
      color: '#ffffff',
      flicker: 'none' as const,
      tokenId,
    });
    const base = {
      ...blankMap(8, 8),
      tokens: [
        token('in', 0, 0, 1),
        token('edge', 3, 3, 2),
        token('big', 4, 4, 2),
        token('out', 6, 6, 1),
      ],
      lights: [
        light('a', 0, 0, 'in'),
        light('b', 4, 4, 'big'),
        light('c', 5, 2, null),
        light('d', 2, 5, null),
        light('e', 6, 6, 'out'),
      ],
    } satisfies GridMap;
    const next = resizeMap(base, 5, 5);
    expect(next.tokens.map((t) => t.id)).toEqual(['in', 'edge']);
    expect(next.lights).toEqual([light('a', 0, 0, 'in'), light('b', 4, 4, null)]);
    expect(() => assertGridMap(next)).not.toThrow();
  });

  test('a token that sticks out only below or only to the right is dropped', () => {
    const token = (id: string, x: number, y: number) => ({
      id,
      x,
      y,
      size: 2,
      category: 'large' as const,
      label: id,
      kind: 'npc' as const,
      ownerId: null,
      side: 'neutral' as const,
      hidden: false,
      monsterId: null,
    });
    const base = {
      ...blankMap(8, 8),
      tokens: [token('below', 0, 4), token('right', 4, 0), token('fits', 3, 3)],
    } satisfies GridMap;
    expect(resizeMap(base, 5, 5).tokens.map((t) => t.id)).toEqual(['fits']);
    expect(resizeMap(base, 8, 5).tokens.map((t) => t.id)).toEqual(['right', 'fits']);
  });

  test('keeps everything else of a random map valid', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const map = randomMap(seed);
      const next = resizeMap(map, Math.max(5, map.width - 3), Math.min(60, map.height + 4));
      expect(() => assertGridMap(next)).not.toThrow();
      expect(next.fog).toBe(map.fog);
      expect(next.background).toEqual(map.background);
    }
  });
});

const valid = (map: GridMap): GridMap => {
  assertGridMap(map);
  return map;
};

describe('zones', () => {
  const base = blankMap(8, 6);
  const draft = { id: 'z1', kind: 'trap' as const, name: 'Dardos', cells: [9, 1, 9, 17] };
  const withZone = () => valid(createZone(base, draft));

  test('createZone adds a zone of the painted cells, sorted and without repeats, with no check or skill', () => {
    const next = valid(createZone(base, draft));
    expect(next.zones).toStrictEqual([
      { id: 'z1', kind: 'trap', name: 'Dardos', dc: null, skillId: null, cells: [1, 9, 17] },
    ]);
    expect(base.zones).toHaveLength(0);
  });

  test('createZone takes the first and the last cell of the map', () => {
    expect(createZone(base, { ...draft, cells: [0, 47] }).zones[0]?.cells).toEqual([0, 47]);
  });

  test('createZone refuses what the board would not accept, returning the same map', () => {
    expect(createZone(base, { ...draft, cells: [] })).toBe(base);
    expect(createZone(base, { ...draft, cells: [48] })).toBe(base);
    expect(createZone(base, { ...draft, cells: [-1] })).toBe(base);
    expect(createZone(base, { ...draft, cells: [1.5] })).toBe(base);
    expect(createZone(base, { ...draft, name: '' })).toBe(base);
    expect(createZone(base, { ...draft, name: '  ' })).toBe(base);
    expect(createZone(base, { ...draft, name: 'a'.repeat(81) })).toBe(base);
    expect(createZone(base, { ...draft, name: 'a'.repeat(80) }).zones).toHaveLength(1);
    const one = withZone();
    expect(createZone(one, draft)).toBe(one);
  });

  test('createZone refuses an id that is already used', () => {
    const one = withZone();
    expect(createZone(one, { ...draft, cells: [3] })).toBe(one);
    expect(createZone(one, { ...draft, id: 'z2', cells: [3] }).zones).toHaveLength(2);
  });

  test('addZoneCells adds the new cells in order', () => {
    const next = valid(addZoneCells(withZone(), 'z1', [5, 9, 40, 5]));
    expect(next.zones[0]?.cells).toEqual([1, 5, 9, 17, 40]);
  });

  test('addZoneCells is a no-op when everything is there, the zone is unknown or a cell is outside', () => {
    const one = withZone();
    expect(addZoneCells(one, 'z1', [1, 9])).toBe(one);
    expect(addZoneCells(one, 'z1', [])).toBe(one);
    expect(addZoneCells(one, 'nope', [2])).toBe(one);
    expect(addZoneCells(one, 'z1', [48])).toBe(one);
    expect(addZoneCells(one, 'z1', [47]).zones[0]?.cells).toEqual([1, 9, 17, 47]);
  });

  test('removeZoneCells takes cells out and deletes the zone left with none', () => {
    const one = withZone();
    expect(removeZoneCells(one, 'z1', [9, 99]).zones[0]?.cells).toEqual([1, 17]);
    expect(removeZoneCells(one, 'z1', [1, 9, 17]).zones).toEqual([]);
    expect(removeZoneCells(one, 'z1', [1, 9]).zones[0]?.cells).toEqual([17]);
  });

  test('removeZoneCells is a no-op when none of the cells is in the zone or the zone is unknown', () => {
    const one = withZone();
    expect(removeZoneCells(one, 'z1', [2])).toBe(one);
    expect(removeZoneCells(one, 'z1', [])).toBe(one);
    expect(removeZoneCells(one, 'nope', [1])).toBe(one);
  });

  test('updateZone changes the kind, name, check and skill, one at a time', () => {
    const one = withZone();
    expect(updateZone(one, 'z1', { kind: 'secret' }).zones[0]?.kind).toBe('secret');
    expect(updateZone(one, 'z1', { name: 'Pozo' }).zones[0]?.name).toBe('Pozo');
    expect(updateZone(one, 'z1', { dc: 15 }).zones[0]?.dc).toBe(15);
    expect(updateZone(one, 'z1', { skillId: 'perception' }).zones[0]?.skillId).toBe('perception');
    const full = updateZone(one, 'z1', { kind: 'area', name: 'Sala', dc: 12, skillId: 'insight' });
    expect(full.zones[0]).toStrictEqual({
      id: 'z1',
      kind: 'area',
      name: 'Sala',
      dc: 12,
      skillId: 'insight',
      cells: [1, 9, 17],
    });
  });

  test('updateZone accepts the check from 1 to 30 and none, and refuses the rest', () => {
    const one = withZone();
    expect(updateZone(one, 'z1', { dc: 1 }).zones[0]?.dc).toBe(1);
    expect(updateZone(one, 'z1', { dc: 30 }).zones[0]?.dc).toBe(30);
    expect(updateZone(one, 'z1', { dc: 0 })).toBe(one);
    expect(updateZone(one, 'z1', { dc: 31 })).toBe(one);
    expect(updateZone(one, 'z1', { dc: 12.5 })).toBe(one);
    const checked = updateZone(one, 'z1', { dc: 10 });
    expect(updateZone(checked, 'z1', { dc: null }).zones[0]?.dc).toBeNull();
  });

  test('updateZone refuses a bad name or skill and does nothing for what is already so', () => {
    const one = withZone();
    expect(updateZone(one, 'z1', { name: '' })).toBe(one);
    expect(updateZone(one, 'z1', { name: 'a'.repeat(81) })).toBe(one);
    expect(updateZone(one, 'z1', { skillId: '' })).toBe(one);
    expect(updateZone(one, 'z1', { kind: 'trap' })).toBe(one);
    expect(updateZone(one, 'z1', { name: 'Dardos', dc: null })).toBe(one);
    expect(updateZone(one, 'z1', {})).toBe(one);
    expect(updateZone(one, 'nope', { name: 'X' })).toBe(one);
  });

  test('updateZone changes the zone with that id, whatever its place in the list', () => {
    const two = createZone(withZone(), { id: 'z2', kind: 'area', name: 'Sala', cells: [20] });
    expect(updateZone(two, 'z2', { kind: 'trap' }).zones[1]?.kind).toBe('trap');
    expect(updateZone(two, 'z2', { kind: 'trap' }).zones[0]).toBe(two.zones[0]);
  });

  describe('the clue of a zone', () => {
    const clue = { text: 'Un siseo', sense: 'sound', feet: 15 } as const;
    const clued = () => setZoneClue(withZone(), 'z1', clue);

    test('setZoneClue gives it, changes it and takes it away, and the zone has no key without one', () => {
      const one = withZone();
      expect(one.zones[0]).not.toHaveProperty('clue');
      const given = setZoneClue(one, 'z1', clue);
      expect(given.zones[0]?.clue).toStrictEqual(clue);
      const louder = setZoneClue(given, 'z1', { ...clue, feet: 30 });
      expect(louder.zones[0]?.clue?.feet).toBe(30);
      const gone = setZoneClue(louder, 'z1', null);
      expect(gone.zones[0]).toStrictEqual(one.zones[0]);
      expect(gone.zones[0]).not.toHaveProperty('clue');
    });

    test('updateZone keeps the clue with the rest of a zone that goes on hiding something', () => {
      const given = clued();
      expect(updateZone(given, 'z1', { name: 'Pozo' }).zones[0]).toStrictEqual({
        ...given.zones[0],
        name: 'Pozo',
      });
    });

    test('setZoneClue does nothing for what is already so, an unknown zone or a clue the map would not take', () => {
      const given = clued();
      expect(setZoneClue(given, 'z1', { ...clue })).toBe(given);
      expect(setZoneClue(given, 'z1', { ...clue, text: 'Otro' })).not.toBe(given);
      expect(setZoneClue(given, 'z1', { ...clue, sense: 'smell' })).not.toBe(given);
      expect(setZoneClue(given, 'z1', { ...clue, feet: 20 })).not.toBe(given);
      const one = withZone();
      expect(setZoneClue(one, 'z1', null)).toBe(one);
      expect(setZoneClue(one, 'nope', clue)).toBe(one);
      expect(setZoneClue(one, 'z1', { ...clue, text: '' })).toBe(one);
      expect(setZoneClue(one, 'z1', { ...clue, feet: 4 })).toBe(one);
      expect(
        setZoneClue(updateZone(one, 'z1', { kind: 'area' }), 'z1', clue).zones[0],
      ).not.toHaveProperty('clue');
    });

    test('updateZone keeps the clue while the zone hides something and drops it when it does not', () => {
      const given = clued();
      expect(updateZone(given, 'z1', { name: 'Pozo' }).zones[0]?.clue).toStrictEqual(clue);
      expect(updateZone(given, 'z1', { kind: 'secret' }).zones[0]?.clue).toStrictEqual(clue);
      for (const kind of ['trigger', 'area'] as const) {
        const changed = updateZone(given, 'z1', { kind }).zones[0];
        expect(changed?.kind).toBe(kind);
        expect(changed).not.toHaveProperty('clue');
      }
    });
  });

  describe('the trap of a zone', () => {
    const trap = {
      abilityId: 'dex',
      dc: 13,
      damage: '2d10',
      damageTypeId: 'bludgeoning',
      halfOnSuccess: true,
      conditionId: null,
      rearms: false,
    } as const;
    const trapped = () => setZoneTrap(withZone(), 'z1', trap);

    test('setZoneTrap gives it, changes it and takes it away, and the zone has no key without one', () => {
      const one = withZone();
      const given = setZoneTrap(one, 'z1', trap);
      expect(given.zones[0]?.trap).toStrictEqual(trap);
      const harder = setZoneTrap(given, 'z1', { ...trap, dc: 20 });
      expect(harder.zones[0]?.trap?.dc).toBe(20);
      const gone = setZoneTrap(harder, 'z1', null);
      expect(gone.zones[0]).toStrictEqual(one.zones[0]);
      expect(gone.zones[0]).not.toHaveProperty('trap');
    });

    test('setZoneTrap does nothing for what is already so, an unknown zone, a zone that is not a trap or a trap the map would not take', () => {
      const given = trapped();
      expect(setZoneTrap(given, 'z1', { ...trap })).toBe(given);
      for (const other of [
        { ...trap, abilityId: 'con' },
        { ...trap, dc: 14 },
        { ...trap, damage: '1d6' },
        { ...trap, damageTypeId: 'fire' },
        { ...trap, halfOnSuccess: false },
        { ...trap, conditionId: 'restrained' },
        { ...trap, rearms: true },
      ] as const) {
        expect(setZoneTrap(given, 'z1', other)).not.toBe(given);
      }
      const one = withZone();
      expect(setZoneTrap(one, 'z1', null)).toBe(one);
      expect(setZoneTrap(one, 'nope', trap)).toBe(one);
      expect(setZoneTrap(one, 'z1', { ...trap, dc: 31 })).toBe(one);
      expect(setZoneTrap(one, 'z1', { ...trap, damageTypeId: null })).toBe(one);
      expect(
        setZoneTrap(updateZone(one, 'z1', { kind: 'secret' }), 'z1', trap).zones[0],
      ).not.toHaveProperty('trap');
    });

    test('updateZone keeps it while the zone is a trap and drops it when it is not', () => {
      const given = trapped();
      expect(updateZone(given, 'z1', { name: 'Pozo' }).zones[0]?.trap).toStrictEqual(trap);
      for (const kind of ['secret', 'trigger', 'area'] as const) {
        const changed = updateZone(given, 'z1', { kind }).zones[0];
        expect(changed?.kind).toBe(kind);
        expect(changed).not.toHaveProperty('trap');
      }
    });

    test('applySrdTrap makes the zone the trap of the SRD, once', () => {
      const [srd] = SRD_TRAPS;
      if (!srd) throw new Error('the SRD has traps');
      const made = applySrdTrap(withZone(), 'z1', srd);
      expect(made.zones[0]).toMatchObject({
        name: srd.name,
        dc: srd.dc,
        skillId: srd.skillId,
        trap: srd.trap,
      });
      expect(applySrdTrap(made, 'z1', srd)).toBe(made);
      for (const other of [
        { ...srd, name: 'Otra' },
        { ...srd, dc: 12 },
        { ...srd, skillId: 'investigation' },
        { ...srd, trap: { ...srd.trap, dc: 12 } },
      ]) {
        expect(applySrdTrap(made, 'z1', other)).not.toBe(made);
      }
      expect(applySrdTrap(made, 'nope', srd)).toBe(made);
      const secret = updateZone(withZone(), 'z1', { kind: 'secret' });
      expect(applySrdTrap(secret, 'z1', srd)).toBe(secret);
    });
  });

  test('deleteZone removes it, or does nothing for an unknown id', () => {
    const one = withZone();
    expect(deleteZone(one, 'z1').zones).toEqual([]);
    expect(deleteZone(one, 'nope')).toBe(one);
  });
});

describe('lights', () => {
  const base = blankMap(8, 6);
  const torch = {
    id: 'l1',
    x: 2,
    y: 3,
    brightFeet: 20,
    dimFeet: 20,
    color: '#ffb347',
    flicker: 'torch' as const,
  };
  const lit = () => valid(placeLight(base, torch));
  const other = { ...torch, id: 'l2', x: 5, y: 5 };

  test('placeLight adds a fixed light', () => {
    expect(lit().lights).toStrictEqual([{ ...torch, tokenId: null }]);
  });

  test('placeLight takes the corners of the map and refuses what is past them', () => {
    expect(placeLight(base, { ...torch, x: 0, y: 0 }).lights).toHaveLength(1);
    expect(placeLight(base, { ...torch, x: 7, y: 5 }).lights).toHaveLength(1);
    expect(placeLight(base, { ...torch, x: 8 })).toBe(base);
    expect(placeLight(base, { ...torch, y: 6 })).toBe(base);
    expect(placeLight(base, { ...torch, x: -1 })).toBe(base);
    expect(placeLight(base, { ...torch, y: -1 })).toBe(base);
  });

  test('placeLight refuses a cell that already has a light and a repeated id', () => {
    const one = lit();
    expect(placeLight(one, { ...torch, id: 'l9', brightFeet: 5 })).toBe(one);
    expect(placeLight(one, { ...torch, id: 'l9', x: 3 }).lights).toHaveLength(2);
    expect(placeLight(one, { ...torch, id: 'l9', y: 4 }).lights).toHaveLength(2);
    expect(placeLight(one, { ...torch, x: 3 })).toBe(one);
    expect(placeLight(base, { ...torch, id: '' })).toBe(base);
  });

  test('placeLight accepts a radius of 0 on one side only, up to 1000 feet', () => {
    expect(placeLight(base, { ...torch, brightFeet: 0 }).lights).toHaveLength(1);
    expect(placeLight(base, { ...torch, dimFeet: 0 }).lights).toHaveLength(1);
    expect(placeLight(base, { ...torch, brightFeet: 0, dimFeet: 0 })).toBe(base);
    expect(placeLight(base, { ...torch, brightFeet: -5 })).toBe(base);
    expect(placeLight(base, { ...torch, dimFeet: -1 })).toBe(base);
    expect(placeLight(base, { ...torch, brightFeet: 1000 }).lights).toHaveLength(1);
    expect(placeLight(base, { ...torch, brightFeet: 1001 })).toBe(base);
    expect(placeLight(base, { ...torch, dimFeet: 1001 })).toBe(base);
    expect(placeLight(base, { ...torch, dimFeet: 2.5 })).toBe(base);
  });

  test('placeLight refuses a colour that is not #rrggbb', () => {
    expect(placeLight(base, { ...torch, color: 'red' })).toBe(base);
    expect(placeLight(base, { ...torch, color: '#fff' })).toBe(base);
  });

  test('moveLight moves it, or does nothing when it stays, is blocked or outside', () => {
    const two = placeLight(lit(), other);
    expect(moveLight(two, 'l1', { x: 0, y: 0 }).lights[0]).toMatchObject({ x: 0, y: 0 });
    expect(moveLight(two, 'l1', { x: 7, y: 5 }).lights[0]).toMatchObject({ x: 7, y: 5 });
    expect(moveLight(two, 'l1', { x: 2, y: 3 })).toBe(two);
    expect(moveLight(two, 'l1', { x: 5, y: 5 })).toBe(two);
    expect(moveLight(two, 'l1', { x: 8, y: 5 })).toBe(two);
    expect(moveLight(two, 'l1', { x: 0, y: 6 })).toBe(two);
    expect(moveLight(two, 'nope', { x: 0, y: 0 })).toBe(two);
    expect(valid(moveLight(two, 'l2', { x: 1, y: 1 })).lights[1]).toMatchObject({ x: 1, y: 1 });
  });

  test('updateLight sets radii, colour and flicker', () => {
    const one = lit();
    expect(updateLight(one, 'l1', { brightFeet: 30 }).lights[0]?.brightFeet).toBe(30);
    expect(updateLight(one, 'l1', { dimFeet: 0 }).lights[0]?.dimFeet).toBe(0);
    expect(updateLight(one, 'l1', { color: '#00ff00' }).lights[0]?.color).toBe('#00ff00');
    expect(updateLight(one, 'l1', { flicker: 'magic' }).lights[0]?.flicker).toBe('magic');
  });

  test('updateLight refuses a negative radius, no radius at all and a bad colour', () => {
    const one = lit();
    expect(updateLight(one, 'l1', { brightFeet: -1 })).toBe(one);
    expect(updateLight(one, 'l1', { brightFeet: 0, dimFeet: 0 })).toBe(one);
    expect(updateLight(one, 'l1', { brightFeet: 0 }).lights[0]?.brightFeet).toBe(0);
    expect(updateLight(one, 'l1', { color: 'blue' })).toBe(one);
  });

  test('updateLight does nothing for what is already so or an unknown light', () => {
    const one = lit();
    expect(updateLight(one, 'l1', { brightFeet: 20, flicker: 'torch' })).toBe(one);
    expect(updateLight(one, 'l1', {})).toBe(one);
    expect(updateLight(one, 'nope', { brightFeet: 5 })).toBe(one);
  });

  test('deleteLight removes the light with that id, whatever its place in the list', () => {
    const two = placeLight(lit(), other);
    expect(deleteLight(two, 'l1').lights).toEqual([two.lights[1]]);
    expect(deleteLight(two, 'l2').lights).toEqual([two.lights[0]]);
    expect(deleteLight(two, 'nope')).toBe(two);
  });

  test('a light is the same light after another one is deleted', () => {
    const two = placeLight(lit(), other);
    const left = deleteLight(two, 'l1');
    expect(updateLight(left, 'l2', { brightFeet: 5 }).lights).toEqual([
      { ...other, tokenId: null, brightFeet: 5 },
    ]);
  });

  test('updateLight changes the light with that id, whatever its place in the list', () => {
    const two = placeLight(lit(), { ...other, brightFeet: 30 });
    expect(updateLight(two, 'l2', { brightFeet: 20 }).lights[1]?.brightFeet).toBe(20);
  });

  test('moveLight leaves a carried light where it is even when another one is fixed', () => {
    const carried = {
      ...placeToken(base, goblinAt(1, 1)),
      lights: [
        { ...torch, tokenId: null },
        { ...other, x: 1, y: 1, tokenId: 'g1' },
      ],
    };
    expect(moveLight(carried, 'l2', { x: 4, y: 4 })).toBe(carried);
    expect(moveLight(carried, 'l1', { x: 4, y: 4 }).lights[0]).toMatchObject({ x: 4, y: 4 });
  });

  test('a light a token carries is not moved by itself', () => {
    const carried = {
      ...placeToken(base, goblinAt(1, 1)),
      lights: [{ ...torch, x: 1, y: 1, tokenId: 'g1' }],
    };
    expect(moveLight(carried, 'l1', { x: 4, y: 4 })).toBe(carried);
  });
});

const goblinAt = (x: number, y: number): TokenDraft => ({
  id: 'g1',
  x,
  y,
  category: 'small',
  label: 'Goblin',
  kind: 'monster',
  side: 'foe',
  hidden: false,
  monsterId: null,
});

describe('tokens', () => {
  const base = blankMap(10, 8);
  const goblin: TokenDraft = {
    id: 'g1',
    x: 2,
    y: 2,
    category: 'small',
    label: 'Goblin',
    kind: 'monster',
    side: 'foe',
    hidden: false,
    monsterId: null,
  };
  const withGoblin = () => valid(placeToken(base, goblin));

  test('placeToken adds a token with the footprint of its size', () => {
    expect(withGoblin().tokens).toStrictEqual([
      {
        id: 'g1',
        x: 2,
        y: 2,
        size: 1,
        category: 'small',
        label: 'Goblin',
        kind: 'monster',
        side: 'foe',
        hidden: false,
        monsterId: null,
        ownerId: null,
      },
    ]);
    const sizes = (['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'] as const).map(
      (category) => placeToken(base, { ...goblin, category }).tokens[0]?.size,
    );
    expect(sizes).toEqual([1, 1, 1, 2, 3, 4]);
  });

  test('placeToken keeps the hidden flag and the side', () => {
    const hidden = placeToken(base, { ...goblin, hidden: true, side: 'ambient' }).tokens[0];
    expect(hidden).toMatchObject({ hidden: true, side: 'ambient' });
    expect(placeToken(base, { ...goblin, side: 'neutral' }).tokens[0]?.side).toBe('neutral');
  });

  test('the party is not placed from the editor', () => {
    expect(placeToken(base, { ...goblin, side: 'party' as never })).toBe(base);
  });

  test('placeToken at the edges: a token fits when its last cell is the last of the map', () => {
    const placed = (category: TokenDraft['category'], x: number, y: number) =>
      placeToken(base, { ...goblin, category, x, y }) !== base;
    expect(placed('medium', 0, 0)).toBe(true);
    expect(placed('medium', 9, 7)).toBe(true);
    expect(placed('medium', 10, 7)).toBe(false);
    expect(placed('medium', 9, 8)).toBe(false);
    expect(placed('medium', -1, 0)).toBe(false);
    expect(placed('medium', 0, -1)).toBe(false);
    expect(placed('large', 8, 6)).toBe(true);
    expect(placed('large', 9, 6)).toBe(false);
    expect(placed('large', 8, 7)).toBe(false);
    expect(placed('huge', 7, 5)).toBe(true);
    expect(placed('huge', 8, 5)).toBe(false);
    expect(placed('huge', 7, 6)).toBe(false);
    expect(placed('gargantuan', 6, 4)).toBe(true);
    expect(placed('gargantuan', 7, 4)).toBe(false);
    expect(placed('gargantuan', 6, 5)).toBe(false);
    expect(placed('medium', 1.5, 1)).toBe(false);
    expect(placed('medium', 1, 1.5)).toBe(false);
  });

  test('placeToken refuses an overlap with any cell of another token', () => {
    const one = placeToken(base, { ...goblin, id: 'big', category: 'large', x: 4, y: 4 });
    const tries = (x: number, y: number, category: TokenDraft['category'] = 'medium') =>
      placeToken(one, { ...goblin, category, x, y }) !== one;
    expect(tries(4, 4)).toBe(false);
    expect(tries(5, 5)).toBe(false);
    expect(tries(3, 4)).toBe(true);
    expect(tries(6, 4)).toBe(true);
    expect(tries(4, 3)).toBe(true);
    expect(tries(4, 6)).toBe(true);
    expect(tries(3, 3, 'large')).toBe(false);
    expect(tries(2, 2, 'large')).toBe(true);
    expect(tries(6, 6, 'large')).toBe(true);
  });

  test('placeToken refuses a repeated id, a blank label and a label of 41 characters', () => {
    const one = withGoblin();
    expect(placeToken(one, { ...goblin, x: 6 })).toBe(one);
    expect(placeToken(base, { ...goblin, label: '' })).toBe(base);
    expect(placeToken(base, { ...goblin, label: '   ' })).toBe(base);
    expect(placeToken(base, { ...goblin, label: 'a'.repeat(41) })).toBe(base);
    expect(placeToken(base, { ...goblin, label: 'a'.repeat(40) }).tokens).toHaveLength(1);
  });

  test('placementProblem says outside before overlap, and ignores the token that is moving', () => {
    const one = withGoblin();
    expect(placementProblem(one, { x: 2, y: 2 }, 1)).toBe('overlap');
    expect(placementProblem(one, { x: 2, y: 2 }, 1, 'g1')).toBeNull();
    expect(placementProblem(one, { x: 3, y: 2 }, 1)).toBeNull();
    expect(placementProblem(one, { x: 10, y: 2 }, 1)).toBe('outside');
    expect(placementProblem(one, { x: 9, y: 2 }, 2)).toBe('outside');
    expect(placementProblem(one, { x: 1, y: 1 }, 2)).toBe('overlap');
    expect(placementProblem(one, { x: 0, y: 0 }, 2)).toBeNull();
  });

  test('placementProblem lets a token touch another one on every side', () => {
    const map = placeToken(base, { ...goblin, id: 'big', category: 'large', x: 3, y: 3 });
    for (const [x, y] of [
      [2, 3],
      [5, 3],
      [3, 2],
      [3, 5],
      [2, 2],
      [5, 5],
    ] as const) {
      expect(placementProblem(map, { x, y }, 1)).toBeNull();
    }
    for (const [x, y] of [
      [3, 3],
      [4, 4],
      [4, 3],
      [3, 4],
    ] as const) {
      expect(placementProblem(map, { x, y }, 1)).toBe('overlap');
    }
    expect(placementProblem(map, { x: 1, y: 3 }, 2)).toBeNull();
    expect(placementProblem(map, { x: 2, y: 3 }, 2)).toBe('overlap');
  });

  test('moveToken moves it along one axis only', () => {
    const moved = (to: { x: number; y: number }) =>
      moveToken(withGoblin(), 'g1', to).tokens[0] as { x: number; y: number };
    expect(moved({ x: 2, y: 5 })).toMatchObject({ x: 2, y: 5 });
    expect(moved({ x: 6, y: 2 })).toMatchObject({ x: 6, y: 2 });
  });

  test('deleteToken removes the token with that id, whatever its place in the list', () => {
    const two = valid(placeToken(withGoblin(), { ...goblin, id: 'g2', x: 6, y: 6 }));
    expect(deleteToken(two, 'g2').tokens).toEqual([two.tokens[0]]);
    expect(deleteToken(two, 'g1').tokens).toEqual([two.tokens[1]]);
  });

  test('moveToken moves it, even onto cells it already covers', () => {
    const big = valid(placeToken(base, { ...goblin, category: 'large', x: 4, y: 4 }));
    expect(moveToken(big, 'g1', { x: 5, y: 5 }).tokens[0]).toMatchObject({ x: 5, y: 5, size: 2 });
    expect(moveToken(big, 'g1', { x: 8, y: 6 }).tokens[0]).toMatchObject({ x: 8, y: 6 });
    expect(moveToken(big, 'g1', { x: 0, y: 0 }).tokens[0]).toMatchObject({ x: 0, y: 0 });
  });

  test('moveToken does nothing when it stays, is outside, is blocked or unknown', () => {
    const big = valid(placeToken(base, { ...goblin, category: 'large', x: 4, y: 4 }));
    const two = placeToken(big, { ...goblin, id: 'g2', x: 0, y: 0 });
    expect(moveToken(two, 'g1', { x: 4, y: 4 })).toBe(two);
    expect(moveToken(two, 'g1', { x: 9, y: 6 })).toBe(two);
    expect(moveToken(two, 'g1', { x: 8, y: 7 })).toBe(two);
    expect(moveToken(two, 'g1', { x: -1, y: 0 })).toBe(two);
    expect(moveToken(two, 'g1', { x: 0, y: 0 })).toBe(two);
    expect(moveToken(two, 'g1', { x: 1, y: 0 }).tokens[0]).toMatchObject({ x: 1, y: 0 });
    expect(moveToken(two, 'g1', { x: 0, y: 1 }).tokens[0]).toMatchObject({ x: 0, y: 1 });
    expect(moveToken(two, 'g2', { x: 4, y: 3 }).tokens[1]).toMatchObject({ x: 4, y: 3 });
    expect(moveToken(two, 'nope', { x: 3, y: 3 })).toBe(two);
  });

  test('updateToken renames, changes side and hides or shows', () => {
    const one = withGoblin();
    expect(updateToken(one, 'g1', { label: 'Jefe' }).tokens[0]?.label).toBe('Jefe');
    expect(updateToken(one, 'g1', { side: 'neutral' }).tokens[0]?.side).toBe('neutral');
    const hidden = updateToken(one, 'g1', { hidden: true });
    expect(hidden.tokens[0]?.hidden).toBe(true);
    expect(updateToken(hidden, 'g1', { hidden: false }).tokens[0]?.hidden).toBe(false);
  });

  test('updateToken resizes from the top left cell when there is room', () => {
    const one = withGoblin();
    const huge = updateToken(one, 'g1', { category: 'huge' });
    expect(huge.tokens[0]).toMatchObject({ x: 2, y: 2, size: 3, category: 'huge' });
    const small = updateToken(huge, 'g1', { category: 'tiny' });
    expect(small.tokens[0]).toMatchObject({ size: 1, category: 'tiny' });
  });

  test('updateToken refuses a size that runs off the map or onto another token', () => {
    const edge = valid(placeToken(base, { ...goblin, x: 9, y: 7 }));
    expect(updateToken(edge, 'g1', { category: 'large' })).toBe(edge);
    const corner = valid(placeToken(base, { ...goblin, x: 8, y: 6 }));
    expect(updateToken(corner, 'g1', { category: 'large' }).tokens[0]?.size).toBe(2);
    expect(updateToken(corner, 'g1', { category: 'huge' })).toBe(corner);
    const near = placeToken(corner, { ...goblin, id: 'g2', x: 6, y: 6 });
    expect(updateToken(near, 'g1', { category: 'large' }).tokens[0]?.size).toBe(2);
    const touching = placeToken(corner, { ...goblin, id: 'g2', x: 9, y: 7 });
    expect(updateToken(touching, 'g1', { category: 'large' })).toBe(touching);
  });

  test('updateToken does nothing for what is already so, a bad label or an unknown token', () => {
    const one = withGoblin();
    expect(updateToken(one, 'g1', { label: 'Goblin', side: 'foe', hidden: false })).toBe(one);
    expect(updateToken(one, 'g1', {})).toBe(one);
    expect(updateToken(one, 'g1', { label: '' })).toBe(one);
    expect(updateToken(one, 'g1', { label: '  ' })).toBe(one);
    expect(updateToken(one, 'nope', { label: 'X' })).toBe(one);
  });

  const carrier = () => {
    const two = placeToken(withGoblin(), { ...goblin, id: 'g2', x: 6, y: 6 });
    const light = (id: string, token: { id: string; x: number; y: number } | null, x = 0) => ({
      id,
      x: token?.x ?? x,
      y: token?.y ?? 0,
      brightFeet: 20,
      dimFeet: 20,
      color: '#ffffff',
      flicker: 'none' as const,
      tokenId: token?.id ?? null,
    });
    return valid({
      ...two,
      lights: [
        light('la', { id: 'g1', x: 2, y: 2 }),
        light('lb', { id: 'g2', x: 6, y: 6 }),
        light('lc', null, 1),
      ],
    });
  };

  test('deleteToken removes the token and leaves the light it carried where the token was', () => {
    const lit = carrier();
    const next = valid(deleteToken(lit, 'g1'));
    expect(next.tokens.map((t) => t.id)).toEqual(['g2']);
    expect(next.lights.map((l) => [l.id, l.x, l.y, l.tokenId])).toEqual([
      ['la', 2, 2, null],
      ['lb', 6, 6, 'g2'],
      ['lc', 1, 0, null],
    ]);
    expect(deleteToken(lit, 'nope')).toBe(lit);
  });

  test('moveToken takes the light it carries along, and only that one', () => {
    const next = valid(moveToken(carrier(), 'g1', { x: 4, y: 1 }));
    expect(next.lights.map((l) => [l.id, l.x, l.y])).toEqual([
      ['la', 4, 1],
      ['lb', 6, 6],
      ['lc', 1, 0],
    ]);
  });

  test('updateToken takes the carried light along when it resizes, and refuses the party', () => {
    const lit = carrier();
    expect(updateToken(lit, 'g1', { side: 'party' })).toBe(lit);
    const next = valid(updateToken(lit, 'g1', { category: 'large' }));
    expect(next.tokens[0]).toMatchObject({ x: 2, y: 2, size: 2 });
    expect(next.lights[0]).toMatchObject({ x: 2, y: 2, tokenId: 'g1' });
  });

  test('every command leaves a valid map', () => {
    let map = base;
    map = createZone(map, { id: 'z', kind: 'secret', name: 'Puerta', cells: [3, 4] });
    map = placeLight(map, {
      id: 'l1',
      x: 1,
      y: 1,
      brightFeet: 5,
      dimFeet: 5,
      color: '#ffe08a',
      flicker: 'none',
    });
    map = placeToken(map, goblin);
    map = moveToken(map, 'g1', { x: 9, y: 7 });
    map = updateToken(map, 'g1', { hidden: true });
    map = resizeMap(map, 5, 5);
    expect(() => assertGridMap(map)).not.toThrow();
    expect(map.tokens).toHaveLength(0);
    expect(map.zones[0]?.cells).toEqual([3, 4]);
    expect(map.lights).toHaveLength(1);
  });
});

describe('the background', () => {
  const ASSET = '0b3f8e1c-5a7d-4c26-9e41-7d2a6f10b3c8';
  const OTHER_ASSET = '1c4a9f2d-6b8e-4d37-8f52-8e3b7a21c4d9';
  const grid = { cellPx: 70, offsetX: 12, offsetY: 5 };

  test('setBackground puts the picture and the grid on the map and keeps the rest', () => {
    const map = blankMap(8, 6);
    const next = setBackground(map, ASSET, grid);
    expect(next).toStrictEqual({ ...map, background: { assetId: ASSET }, grid });
    expect(next.terrain).toBe(map.terrain);
  });

  test('setBackground changes the picture alone when the grid is the same', () => {
    const map = setBackground(blankMap(8, 6), ASSET, grid);
    expect(setBackground(map, OTHER_ASSET, grid).background).toStrictEqual({
      assetId: OTHER_ASSET,
    });
  });

  test('setBackground changes the grid alone when the picture is the same', () => {
    const map = setBackground(blankMap(8, 6), ASSET, grid);
    const moved = { ...grid, offsetY: 6 };
    expect(setBackground(map, ASSET, moved).grid).toStrictEqual(moved);
    expect(setBackground(map, ASSET, { ...grid, offsetX: 13 }).grid.offsetX).toBe(13);
    expect(setBackground(map, ASSET, { ...grid, cellPx: 71 }).grid.cellPx).toBe(71);
  });

  test('setBackground returns the same map when nothing changes', () => {
    const map = setBackground(blankMap(8, 6), ASSET, grid);
    expect(setBackground(map, ASSET, { ...grid })).toBe(map);
  });

  test('setBackground refuses what is not an id of a stored file or not a grid of a map', () => {
    const map = blankMap(8, 6);
    expect(setBackground(map, 'not-an-id', grid)).toBe(map);
    expect(setBackground(map, ASSET, { cellPx: 7, offsetX: 0, offsetY: 0 })).toBe(map);
    expect(setBackground(map, ASSET, { cellPx: 513, offsetX: 0, offsetY: 0 })).toBe(map);
    expect(setBackground(map, ASSET, { cellPx: 70, offsetX: 70, offsetY: 0 })).toBe(map);
    expect(setBackground(map, ASSET, { cellPx: 70, offsetX: 0, offsetY: -1 })).toBe(map);
    expect(setBackground(map, ASSET, { cellPx: 70.5, offsetX: 0, offsetY: 0 })).toBe(map);
  });

  test('clearBackground takes the picture off and keeps the grid', () => {
    const map = setBackground(blankMap(8, 6), ASSET, grid);
    const cleared = clearBackground(map);
    expect(cleared).toStrictEqual({ ...map, background: null });
    expect(cleared.grid).toBe(map.grid);
  });

  test('clearBackground returns the same map when there is no picture', () => {
    const map = blankMap(8, 6);
    expect(clearBackground(map)).toBe(map);
  });

  test('setGrid places the grid, accepting the limits of a map', () => {
    const map = blankMap(8, 6);
    expect(setGrid(map, grid)).toStrictEqual({ ...map, grid });
    expect(setGrid(map, { cellPx: 8, offsetX: 7, offsetY: 0 }).grid.cellPx).toBe(8);
    expect(setGrid(map, { cellPx: 512, offsetX: 511, offsetY: 511 }).grid.cellPx).toBe(512);
  });

  test('setGrid returns the same map for the grid it has, or one a map cannot have', () => {
    const map = blankMap(8, 6);
    expect(setGrid(map, { ...map.grid })).toBe(map);
    expect(setGrid(map, { cellPx: 7, offsetX: 0, offsetY: 0 })).toBe(map);
    expect(setGrid(map, { cellPx: 64, offsetX: 64, offsetY: 0 })).toBe(map);
  });

  test('setGrid notices a change of each of the three numbers', () => {
    const map = blankMap(8, 6);
    expect(setGrid(map, { ...map.grid, cellPx: 65 })).not.toBe(map);
    expect(setGrid(map, { ...map.grid, offsetX: 1 })).not.toBe(map);
    expect(setGrid(map, { ...map.grid, offsetY: 1 })).not.toBe(map);
  });
});

describe('props', () => {
  const room = blankMap(8, 6);
  const ids = () => {
    let n = 0;
    return () => `prop-${++n}`;
  };

  describe('placeProp', () => {
    test('puts the prop on the map with the id it is given, leaving the map it came from alone', () => {
      const next = placeProp(room, 'sarcophagus', { x: 2, y: 3 }, 90, ids());
      expect(next.props).toStrictEqual([
        { id: 'prop-1', propId: 'sarcophagus', x: 2, y: 3, rotation: 90 },
      ]);
      expect(room.props).toBeUndefined();
      expect(() => assertGridMap(next)).not.toThrow();
    });

    test('keeps the props that were there, in order', () => {
      const newId = ids();
      const one = placeProp(room, 'chest', { x: 0, y: 0 }, 0, newId);
      const two = placeProp(one, 'chest', { x: 1, y: 0 }, 0, newId);
      expect(two.props?.map((prop) => prop.id)).toStrictEqual(['prop-1', 'prop-2']);
    });

    test('fits up to the last row and column, and not one cell more', () => {
      expect(placeProp(room, 'sarcophagus', { x: 7, y: 4 }, 0, ids()).props).toHaveLength(1);
      expect(placeProp(room, 'sarcophagus', { x: 6, y: 5 }, 90, ids()).props).toHaveLength(1);
      expect(placeProp(room, 'sarcophagus', { x: 7, y: 5 }, 0, ids())).toBe(room);
      expect(placeProp(room, 'sarcophagus', { x: 7, y: 5 }, 90, ids())).toBe(room);
      expect(placeProp(room, 'sarcophagus', { x: 8, y: 0 }, 0, ids())).toBe(room);
      expect(placeProp(room, 'sarcophagus', { x: -1, y: 0 }, 0, ids())).toBe(room);
      expect(placeProp(room, 'sarcophagus', { x: 0, y: -1 }, 0, ids())).toBe(room);
    });

    test('takes the turn into account: a sarcophagus turned is wide, not tall', () => {
      expect(placeProp(room, 'sarcophagus', { x: 6, y: 5 }, 90, ids())).not.toBe(room);
      expect(placeProp(room, 'sarcophagus', { x: 7, y: 4 }, 90, ids())).toBe(room);
    });

    test('refuses a cell that another prop covers, but not the one beside', () => {
      const newId = ids();
      const one = placeProp(room, 'sarcophagus', { x: 2, y: 2 }, 0, newId);
      expect(placeProp(one, 'chest', { x: 2, y: 3 }, 0, newId)).toBe(one);
      expect(placeProp(one, 'chest', { x: 3, y: 3 }, 0, newId)).not.toBe(one);
    });

    test('refuses an id that is not in the catalogue', () => {
      expect(placeProp(room, 'dragon', { x: 0, y: 0 }, 0, ids())).toBe(room);
    });

    test('lets a prop stand over a wall, a token and a light', () => {
      let map = placeToken(room, {
        id: 't',
        x: 1,
        y: 1,
        category: 'medium',
        label: 'Ana',
        kind: 'npc',
        side: 'neutral',
        hidden: false,
        monsterId: null,
      });
      map = paintEdge(map, { axis: 'horizontal', index: 9 }, wall);
      expect(placeProp(map, 'chest', { x: 1, y: 1 }, 0, ids()).props).toHaveLength(1);
    });

    test('stops at the most props a map can hold', () => {
      const wide = { ...blankMap(20, 20) };
      const full = withProps(
        wide,
        Array.from({ length: MAX_PROPS }, (_, n) =>
          placed('chest', n % 20, Math.floor(n / 20), 0, `f${n}`),
        ),
      );
      expect(placeProp(full, 'chest', { x: 0, y: 19 }, 0, ids())).toBe(full);
      const almost = withProps(wide, full.props?.slice(1) ?? []);
      expect(placeProp(almost, 'chest', { x: 0, y: 0 }, 0, ids()).props).toHaveLength(MAX_PROPS);
    });
  });

  describe('moveProp', () => {
    const base = withProps(room, [
      placed('sarcophagus', 1, 1, 0, 'a'),
      placed('chest', 5, 1, 0, 'b'),
    ]);

    test('moves one prop and leaves the other', () => {
      const next = moveProp(base, 'a', { x: 3, y: 3 });
      expect(next.props).toStrictEqual([
        { id: 'a', propId: 'sarcophagus', x: 3, y: 3, rotation: 0 },
        base.props?.[1],
      ]);
    });

    test('may move over the cells it covers now', () => {
      expect(moveProp(base, 'a', { x: 1, y: 2 }).props?.[0]).toMatchObject({ x: 1, y: 2 });
    });

    test('stays when the new place is outside, over another prop, or the prop does not exist', () => {
      expect(moveProp(base, 'a', { x: 1, y: 5 })).toBe(base);
      expect(moveProp(base, 'a', { x: 5, y: 1 })).toBe(base);
      expect(moveProp(base, 'nobody', { x: 0, y: 0 })).toBe(base);
    });

    test('moves up to the last cell it fits in', () => {
      expect(moveProp(base, 'a', { x: 7, y: 4 })).not.toBe(base);
      expect(moveProp(base, 'a', { x: 7, y: 5 })).toBe(base);
    });
  });

  describe('rotateProp', () => {
    test('turns a quarter clockwise, round to where it began', () => {
      let map = withProps(room, [placed('sarcophagus', 2, 2, 0, 'a')]);
      const seen: number[] = [];
      for (let turn = 0; turn < 4; turn++) {
        map = rotateProp(map, 'a');
        seen.push(map.props?.[0]?.rotation as number);
      }
      expect(seen).toStrictEqual([90, 180, 270, 0]);
    });

    test('stays when the turned prop would leave the plan or cover another prop', () => {
      const edge = withProps(room, [placed('sarcophagus', 7, 0, 0, 'a')]);
      expect(rotateProp(edge, 'a')).toBe(edge);
      const beside = withProps(room, [
        placed('sarcophagus', 2, 2, 0, 'a'),
        placed('chest', 3, 2, 0, 'b'),
      ]);
      expect(rotateProp(beside, 'a')).toBe(beside);
    });

    test('stays when there is no such prop', () => {
      expect(rotateProp(room, 'a')).toBe(room);
    });
  });

  describe('nextRotation', () => {
    test.each([
      [0, 90],
      [90, 180],
      [180, 270],
      [270, 0],
    ] as const)('after %i comes %i', (from, to) => {
      expect(nextRotation(from)).toBe(to);
    });
  });

  describe('deleteProp', () => {
    test('removes the prop and keeps the others', () => {
      const map = withProps(room, [placed('chest', 0, 0, 0, 'a'), placed('chest', 1, 0, 0, 'b')]);
      expect(deleteProp(map, 'a').props?.map((prop) => prop.id)).toStrictEqual(['b']);
    });

    test('leaves the map without the key when the last prop goes, as a map with none always was', () => {
      const map = withProps(room, [placed('chest', 0, 0, 0, 'a')]);
      expect('props' in deleteProp(map, 'a')).toBe(false);
    });

    test('is the same map when there is no such prop', () => {
      expect(deleteProp(room, 'a')).toBe(room);
      const map = withProps(room, [placed('chest', 0, 0, 0, 'b')]);
      expect(deleteProp(map, 'a')).toBe(map);
    });
  });
});
