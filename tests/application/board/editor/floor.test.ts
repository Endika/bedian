import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../../src/application/board/editor/blankMap';
import { paintEdge, paintTerrain } from '../../../../src/application/board/editor/commands/paint';
import {
  connectedFloor,
  fillFloor,
  MATERIAL_LABELS,
  paintFloor,
  setFloor,
} from '../../../../src/application/board/editor/floor';
import { horizontalIndex, verticalIndex } from '../../../../src/domain/board/edges';
import { type Edge, MATERIALS } from '../../../../src/domain/board/GridMap';

const map = blankMap(6, 5);
const at = (x: number, y: number) => y * 6 + x;

describe('the names of the materials', () => {
  test('every material has one, in Spanish and different from the rest', () => {
    expect(Object.keys(MATERIAL_LABELS).sort()).toStrictEqual([...MATERIALS].sort());
    expect(new Set(Object.values(MATERIAL_LABELS)).size).toBe(14);
    expect(MATERIAL_LABELS.cave).toBe('Roca de cueva');
    expect(MATERIAL_LABELS.shallow).toBe('Agua poco profunda');
  });
});

describe('setFloor', () => {
  test('puts the material and the rule it brings on the cells', () => {
    const next = setFloor(map, [at(1, 1), at(2, 1)], 'mud');
    expect(next.floor[at(1, 1)]).toBe('mud');
    expect(next.terrain[at(2, 1)]).toBe('difficult');
    expect(next.floor[at(3, 1)]).toBeNull();
    expect(next.terrain[at(3, 1)]).toBe('normal');
  });

  test('takes the rule of the new material over the one the cell had', () => {
    const rough = paintTerrain(map, { x: 0, y: 0 }, 'difficult', 1);
    expect(setFloor(rough, [0], 'grass').terrain[0]).toBe('normal');
    expect(setFloor(map, [0], 'deep').terrain[0]).toBe('water');
    expect(setFloor(map, [0], 'lava').terrain[0]).toBe('impassable');
  });

  test('keeps a rule the game master changed afterwards', () => {
    const grass = setFloor(map, [0], 'grass');
    const hard = paintTerrain(grass, { x: 0, y: 0 }, 'impassable', 1);
    expect(hard.floor[0]).toBe('grass');
    expect(hard.terrain[0]).toBe('impassable');
  });

  test('none takes the material away and the rule it brought', () => {
    const lava = setFloor(map, [0], 'lava');
    const bare = setFloor(lava, [0], null);
    expect(bare.floor[0]).toBeNull();
    expect(bare.terrain[0]).toBe('normal');
    expect(setFloor(setFloor(map, [0], 'deep'), [0], null).terrain[0]).toBe('normal');
  });

  test('none keeps a rule the game master changed by hand after the material', () => {
    const lava = setFloor(map, [0], 'lava');
    const hand = paintTerrain(lava, { x: 0, y: 0 }, 'difficult', 1);
    const bare = setFloor(hand, [0], null);
    expect(bare.floor[0]).toBeNull();
    expect(bare.terrain[0]).toBe('difficult');
  });

  test('none on a cell with a rule but no material leaves it alone', () => {
    const rough = paintTerrain(map, { x: 0, y: 0 }, 'impassable', 1);
    expect(setFloor(rough, [0], null)).toBe(rough);
  });

  test('none judges each cell by its own material', () => {
    const mixed = setFloor(setFloor(map, [0], 'lava'), [1], 'mud');
    const bare = setFloor(mixed, [0, 1], null);
    expect(bare.terrain[0]).toBe('normal');
    expect(bare.terrain[1]).toBe('normal');
  });

  test('a material that is replaced gives its rule to the new one', () => {
    const next = setFloor(setFloor(map, [0], 'lava'), [0], 'stone');
    expect(next.terrain[0]).toBe('normal');
    expect(setFloor(setFloor(map, [0], 'mud'), [0], 'deep').terrain[0]).toBe('water');
  });

  test('is the same map when nothing changes, and does not touch the one it was given', () => {
    const grass = setFloor(map, [0, 1], 'grass');
    expect(setFloor(grass, [0, 1], 'grass')).toBe(grass);
    expect(setFloor(map, [0], null)).toBe(map);
    expect(map.floor[0]).toBeNull();
  });

  test('a cell that has the material but not its rule changes only the rule', () => {
    const odd = { ...setFloor(map, [0], 'mud'), terrain: map.terrain };
    const next = setFloor(odd, [0], 'mud');
    expect(next).not.toBe(odd);
    expect(next.terrain[0]).toBe('difficult');
  });
});

describe('paintFloor', () => {
  test('paints one cell or the square of three', () => {
    expect(
      paintFloor(map, { x: 2, y: 2 }, 'sand', 1).floor.filter((m) => m === 'sand'),
    ).toHaveLength(1);
    const wide = paintFloor(map, { x: 2, y: 2 }, 'sand', 3);
    expect(wide.floor.filter((m) => m === 'sand')).toHaveLength(9);
    expect(wide.floor[at(1, 1)]).toBe('sand');
    expect(wide.floor[at(3, 3)]).toBe('sand');
  });

  test('is cut at the border and ignores a centre outside the map', () => {
    expect(
      paintFloor(map, { x: 0, y: 0 }, 'sand', 3).floor.filter((m) => m === 'sand'),
    ).toHaveLength(4);
    expect(paintFloor(map, { x: 6, y: 0 }, 'sand', 1)).toBe(map);
  });
});

describe('fillFloor', () => {
  const wall: Edge = { kind: 'wall' };
  /** A wall down the line between column 2 and 3, over the five rows. */
  const split = [0, 1, 2, 3, 4].reduce(
    (current, y) => paintEdge(current, { axis: 'vertical', index: verticalIndex(6, 3, y) }, wall),
    map,
  );

  test('floods the open ground that joins the cell', () => {
    const next = fillFloor(map, { x: 0, y: 0 }, 'grass');
    expect(next.floor.every((m) => m === 'grass')).toBe(true);
  });

  test('stops at walls: only the room of the cell is painted', () => {
    const next = fillFloor(split, { x: 0, y: 0 }, 'wood');
    expect(next.floor.filter((m) => m === 'wood')).toHaveLength(15);
    expect(next.floor[at(3, 0)]).toBeNull();
    expect(connectedFloor(split, { x: 5, y: 4 })).toHaveLength(15);
  });

  test('walks a winding room in every direction: right, left, down and up', () => {
    const snake = [
      [1, 5],
      [2, 0],
      [3, 5],
      [4, 0],
    ].reduce(
      (current, [row, gap]) =>
        [0, 1, 2, 3, 4, 5]
          .filter((x) => x !== gap)
          .reduce(
            (walled, x) =>
              paintEdge(
                walled,
                { axis: 'horizontal', index: horizontalIndex(6, x, row as number) },
                wall,
              ),
            current,
          ),
      map,
    );
    expect(connectedFloor(snake, { x: 0, y: 0 })).toHaveLength(30);
    expect(connectedFloor(snake, { x: 0, y: 4 })).toHaveLength(30);
  });

  test('stops at doors, windows and secret doors as well', () => {
    for (const edge of [
      { kind: 'door', state: 'open' },
      { kind: 'window' },
      { kind: 'secretDoor', state: 'closed' },
    ] as const) {
      const closed = [0, 1, 2, 3, 4].reduce(
        (current, y) =>
          paintEdge(current, { axis: 'vertical', index: verticalIndex(6, 3, y) }, edge),
        map,
      );
      expect(connectedFloor(closed, { x: 0, y: 0 })).toHaveLength(15);
    }
  });

  test('stops at a horizontal wall too, and at a different floor', () => {
    const roof = [0, 1, 2, 3, 4, 5].reduce(
      (current, x) =>
        paintEdge(current, { axis: 'horizontal', index: horizontalIndex(6, x, 2) }, wall),
      map,
    );
    expect(connectedFloor(roof, { x: 0, y: 0 })).toHaveLength(12);
    const river = fillFloor(map, { x: 3, y: 0 }, 'deep');
    const column = paintFloor(river, { x: 3, y: 2 }, null, 1);
    expect(connectedFloor(column, { x: 3, y: 2 })).toHaveLength(1);
  });

  test('fills the cells that have the same material as the one touched, not the others', () => {
    const grass = fillFloor(split, { x: 0, y: 0 }, 'grass');
    const sand = setFloor(grass, [at(1, 1)], 'sand');
    expect(connectedFloor(sand, { x: 1, y: 1 })).toStrictEqual([at(1, 1)]);
    const again = fillFloor(sand, { x: 0, y: 0 }, null);
    expect(again.floor.filter((m) => m === null)).toHaveLength(15 + 14);
    expect(again.floor[at(1, 1)]).toBe('sand');
  });

  test('leaves a pillar and a pool of a map without floor alone, with the rule they have', () => {
    const pillar = paintTerrain(map, { x: 2, y: 2 }, 'impassable', 1);
    const pool = paintTerrain(pillar, { x: 4, y: 3 }, 'water', 1);
    const filled = fillFloor(pool, { x: 0, y: 0 }, 'grass');
    expect(filled.floor.filter((m) => m === 'grass')).toHaveLength(28);
    expect(filled.floor[at(2, 2)]).toBeNull();
    expect(filled.terrain[at(2, 2)]).toBe('impassable');
    expect(filled.terrain[at(4, 3)]).toBe('water');
    expect(connectedFloor(pool, { x: 2, y: 2 })).toStrictEqual([at(2, 2)]);
  });

  test('is the same map when the cell is outside, not a whole cell, or already has the material', () => {
    expect(fillFloor(map, { x: -1, y: 0 }, 'grass')).toBe(map);
    expect(fillFloor(map, { x: 0, y: 5 }, 'grass')).toBe(map);
    expect(fillFloor(map, { x: 6, y: 0 }, 'grass')).toBe(map);
    expect(fillFloor(map, { x: 0, y: -1 }, 'grass')).toBe(map);
    expect(fillFloor(map, { x: 0.5, y: 0 }, 'grass')).toBe(map);
    expect(fillFloor(map, { x: 0, y: 0.5 }, 'grass')).toBe(map);
    const grass = fillFloor(map, { x: 0, y: 0 }, 'grass');
    expect(fillFloor(grass, { x: 2, y: 2 }, 'grass')).toBe(grass);
  });
});
