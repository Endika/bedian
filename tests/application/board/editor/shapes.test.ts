import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../../src/application/board/editor/blankMap';
import {
  paintEdges,
  paintShape,
  paintTerrainCells,
} from '../../../../src/application/board/editor/commands/paint';
import {
  centreAt,
  cornerAt,
  drawShape,
  NOTHING_TO_DRAW_MESSAGE,
  type ShapeOptions,
} from '../../../../src/application/board/editor/shapes';
import {
  discCells,
  lineEdges,
  ringEdges,
  smoothLine,
  smoothRing,
} from '../../../../src/domain/board/edgeShapes';
import type { Edge } from '../../../../src/domain/board/GridMap';

const CELL = 32;
const layout = { width: 8, height: 6, cellPx: CELL };
/** A point given in cells, as the pointer would report it in map pixels. */
const at = (x: number, y: number) => ({ x: x * CELL, y: y * CELL });

const options = (change: Partial<ShapeOptions> = {}): ShapeOptions => ({
  shape: 'line',
  shapeEdge: 'wall',
  smooth: false,
  arcFrom: 0,
  arcTo: 90,
  diagonal: 'backslash',
  ...change,
});

const lit = (edges: readonly Edge[]) => edges.filter((edge) => edge.kind !== 'none').length;

describe('cornerAt', () => {
  test('is the nearest corner of the grid', () => {
    expect(cornerAt(at(2.4, 3.6), layout)).toEqual({ x: 2, y: 4 });
    expect(cornerAt(at(2.6, 3.4), layout)).toEqual({ x: 3, y: 3 });
  });

  test('keeps to the map on every side', () => {
    expect(cornerAt(at(-3, -2), layout)).toEqual({ x: 0, y: 0 });
    expect(cornerAt(at(11, 9), layout)).toEqual({ x: 8, y: 6 });
  });
});

describe('centreAt', () => {
  test('is the middle of the cell when the press is nearer to it than to a corner', () => {
    expect(centreAt(at(2.5, 3.5), layout)).toEqual({ x2: 5, y2: 7 });
    expect(centreAt(at(2.3, 3.6), layout)).toEqual({ x2: 5, y2: 7 });
  });

  test('is the corner when the press is nearer to it', () => {
    expect(centreAt(at(2.1, 3.1), layout)).toEqual({ x2: 4, y2: 6 });
    expect(centreAt(at(2.9, 3.95), layout)).toEqual({ x2: 6, y2: 8 });
  });

  test('prefers the corner on a tie', () => {
    expect(centreAt(at(0.25, 0.25), layout)).toEqual({ x2: 0, y2: 0 });
  });

  test('keeps to the map', () => {
    expect(centreAt(at(-4, -4), layout)).toEqual({ x2: 0, y2: 0 });
    expect(centreAt(at(20, 20), layout)).toEqual({ x2: 16, y2: 12 });
    expect(centreAt(at(7.7, 5.6), layout)).toEqual({ x2: 15, y2: 11 });
    expect(centreAt(at(8, 5.7), layout)).toEqual({ x2: 16, y2: 12 });
  });
});

describe('drawShape', () => {
  const map = blankMap(8, 6);

  test('a line lays the edges between the two corners it is dragged between', () => {
    const outcome = drawShape(map, options(), at(1.1, 1.2), at(3.9, 4.1), CELL);
    expect(lit(outcome.map.edges.horizontal) + lit(outcome.map.edges.vertical)).toBe(6);
    expect(outcome.message).toBe('Línea: 6 tramos de muro.');
    expect(map.edges.vertical.every((edge) => edge.kind === 'none')).toBe(true);
  });

  test('a line is the same whichever way it is dragged', () => {
    const forward = drawShape(map, options(), at(1, 1), at(4, 3), CELL);
    expect(drawShape(map, options(), at(4, 3), at(1, 1), CELL).map).toEqual(forward.map);
  });

  test('a line of windows says so', () => {
    const outcome = drawShape(map, options({ shapeEdge: 'window' }), at(0, 0), at(1, 0), CELL);
    expect(outcome.map.edges.horizontal[0]).toEqual({ kind: 'window' });
    expect(outcome.message).toBe('Línea: 1 tramo de ventana.');
  });

  test('a line from a corner to itself has nothing to draw', () => {
    const outcome = drawShape(map, options(), at(2, 2), at(2.2, 2.1), CELL);
    expect(outcome).toEqual({ map, message: NOTHING_TO_DRAW_MESSAGE });
  });

  test('a line over the same edges again says it was already so', () => {
    const first = drawShape(map, options(), at(0, 0), at(3, 0), CELL);
    const again = drawShape(first.map, options(), at(0, 0), at(3, 0), CELL);
    expect(again).toEqual({ map: first.map, message: 'Ya estaba así.' });
  });

  test('a circle rings the cells within the radius dragged from the press', () => {
    const outcome = drawShape(map, options({ shape: 'circle' }), at(4, 3), at(6, 3), CELL);
    expect(lit(outcome.map.edges.horizontal) + lit(outcome.map.edges.vertical)).toBe(16);
    expect(outcome.message).toBe('Círculo de radio 2: 16 tramos de muro.');
  });

  test('the radius goes in half cells and is said with a comma', () => {
    const outcome = drawShape(map, options({ shape: 'circle' }), at(3.5, 2.5), at(5, 2.5), CELL);
    expect(outcome.message).toBe('Círculo de radio 1,5: 12 tramos de muro.');
  });

  test('the radius is the distance of the drag, not only its length along one axis', () => {
    const outcome = drawShape(map, options({ shape: 'circle' }), at(4, 3), at(5.5, 4.5), CELL);
    expect(outcome.message).toBe('Círculo de radio 2: 16 tramos de muro.');
    const down = drawShape(map, options({ shape: 'circle' }), at(4, 3), at(4, 4.5), CELL);
    expect(down.message).toBe('Círculo de radio 1,5: 8 tramos de muro.');
  });

  test('the radius is rounded to the nearest half cell', () => {
    const up = drawShape(map, options({ shape: 'circle' }), at(4, 3), at(4.8, 3), CELL);
    expect(up.message).toBe('Círculo de radio 1: 8 tramos de muro.');
    const down = drawShape(map, options({ shape: 'circle' }), at(3.5, 2.5), at(3.5, 3.2), CELL);
    expect(down.message).toBe('Círculo de radio 0,5: 4 tramos de muro.');
  });

  test('the shapes land where the geometry puts them', () => {
    const wall = { kind: 'wall' } as const;
    const at43 = { x2: 8, y2: 6 };
    expect(drawShape(map, options(), at(1, 1), at(4, 3), CELL).map).toEqual(
      paintEdges(map, lineEdges({ x: 1, y: 1 }, { x: 4, y: 3 }, 8, 6), wall),
    );
    expect(drawShape(map, options({ shape: 'circle' }), at(4, 3), at(6, 3), CELL).map).toEqual(
      paintEdges(map, ringEdges(at43, 4, 8, 6), wall),
    );
    expect(
      drawShape(map, options({ shape: 'arc', arcFrom: 10, arcTo: 200 }), at(4, 3), at(6, 3), CELL)
        .map,
    ).toEqual(paintEdges(map, ringEdges(at43, 4, 8, 6, { from: 10, to: 200 }), wall));
    expect(drawShape(map, options({ shape: 'disc' }), at(4, 3), at(6, 3), CELL).map).toEqual(
      paintTerrainCells(map, discCells(at43, 4, 8, 6), 'impassable'),
    );
  });

  test('a circle with no radius, or too small to hold a cell, has nothing to draw', () => {
    expect(drawShape(map, options({ shape: 'circle' }), at(3.5, 2.5), at(3.5, 2.5), CELL)).toEqual({
      map,
      message: NOTHING_TO_DRAW_MESSAGE,
    });
    expect(drawShape(map, options({ shape: 'circle' }), at(4, 3), at(4.5, 3), CELL)).toEqual({
      map,
      message: NOTHING_TO_DRAW_MESSAGE,
    });
  });

  test('half a cell around the middle of a cell rings that cell', () => {
    const outcome = drawShape(map, options({ shape: 'circle' }), at(3.5, 2.5), at(3.5, 3), CELL);
    expect(outcome.message).toBe('Círculo de radio 0,5: 4 tramos de muro.');
  });

  test('an arc keeps only the stretch between its angles, clockwise from east', () => {
    const arc = options({ shape: 'arc', arcFrom: 0, arcTo: 90 });
    const outcome = drawShape(map, arc, at(4, 3), at(6, 3), CELL);
    expect(outcome.message).toBe('Arco de radio 2, de 0° a 90°: 4 tramos de muro.');
    const before = drawShape(map, arc, at(4, 3), at(6, 3), CELL).map;
    const whole = drawShape(map, options({ shape: 'circle' }), at(4, 3), at(6, 3), CELL).map;
    expect(before).not.toEqual(whole);
  });

  test('a circle is clipped to the map and drawn only where it fits', () => {
    const outcome = drawShape(map, options({ shape: 'circle' }), at(0, 0), at(2, 0), CELL);
    expect(outcome.message).toBe('Círculo de radio 2: 4 tramos de muro.');
  });

  test('the fill turns the cells inside into impassable terrain and leaves the edges', () => {
    const outcome = drawShape(map, options({ shape: 'disc' }), at(3.5, 2.5), at(4.5, 2.5), CELL);
    const cells = outcome.map.terrain.flatMap((t, i) => (t === 'impassable' ? [i] : []));
    expect(cells).toEqual([11, 18, 19, 20, 27]);
    expect(outcome.message).toBe('Relleno de radio 1: 5 casillas intransitables.');
    expect(outcome.map.edges).toBe(map.edges);
  });

  test('a fill of a single cell says it in the singular', () => {
    const outcome = drawShape(map, options({ shape: 'disc' }), at(3.5, 2.5), at(3.5, 3), CELL);
    expect(outcome.message).toBe('Relleno de radio 0,5: 1 casilla intransitable.');
  });

  test('a fill over what is already impassable says it was already so', () => {
    const first = drawShape(map, options({ shape: 'disc' }), at(3.5, 2.5), at(4.5, 2.5), CELL);
    const again = drawShape(
      first.map,
      options({ shape: 'disc' }),
      at(3.5, 2.5),
      at(4.5, 2.5),
      CELL,
    );
    expect(again).toEqual({ map: first.map, message: 'Ya estaba así.' });
  });

  test('a fill that takes in no cell has nothing to draw', () => {
    expect(drawShape(map, options({ shape: 'disc' }), at(4, 3), at(4.5, 3), CELL)).toEqual({
      map,
      message: NOTHING_TO_DRAW_MESSAGE,
    });
  });
});

describe('drawShape: smoothed', () => {
  const map = blankMap(8, 6);
  const smooth = (change: Partial<ShapeOptions>) => options({ smooth: true, ...change });
  const marked = (next: typeof map) =>
    next.diagonals.flatMap((d, i) => (d === 'none' ? [] : [`${i}:${d}`]));

  test('a circle lays its edges and its diagonals in one map and counts both', () => {
    const outcome = drawShape(map, smooth({ shape: 'circle' }), at(4, 3), at(7, 3), CELL);
    expect(outcome.message).toBe('Círculo de radio 3: 8 tramos y 8 diagonales.');
    expect(lit(outcome.map.edges.horizontal) + lit(outcome.map.edges.vertical)).toBe(8);
    expect(marked(outcome.map)).toHaveLength(8);
    expect(outcome.map.terrain).toBe(map.terrain);
  });

  test('a circle that is only diagonals says only diagonals', () => {
    const outcome = drawShape(map, smooth({ shape: 'circle' }), at(4, 3), at(5, 3), CELL);
    expect(outcome.message).toBe('Círculo de radio 1: 4 diagonales.');
    expect(outcome.map.edges).toBe(map.edges);
  });

  test('a circle with no step keeps the message of edges alone', () => {
    const outcome = drawShape(map, smooth({ shape: 'circle' }), at(3.5, 2.5), at(3.5, 3), CELL);
    expect(outcome.message).toBe('Círculo de radio 0,5: 4 tramos de muro.');
  });

  test('a line is cut with a diagonal at 45 degrees', () => {
    const outcome = drawShape(map, smooth({}), at(1, 1), at(4, 4), CELL);
    expect(marked(outcome.map)).toEqual(['9:backslash', '18:backslash', '27:backslash']);
    expect(outcome.message).toBe('Línea: 3 diagonales.');
  });

  test('a line with one diagonal says it in the singular', () => {
    const outcome = drawShape(map, smooth({}), at(1, 1), at(2, 2), CELL);
    expect(outcome.message).toBe('Línea: 1 diagonal.');
  });

  test('an arc is cut only within its angles', () => {
    const outcome = drawShape(
      map,
      smooth({ shape: 'arc', arcFrom: 0, arcTo: 180 }),
      at(4, 3),
      at(7, 3),
      CELL,
    );
    expect(outcome.message).toBe('Arco de radio 3, de 0° a 180°: 4 tramos y 4 diagonales.');
  });

  test('the shapes land where the geometry puts them', () => {
    const wall = { kind: 'wall' } as const;
    const centre = { x2: 8, y2: 6 };
    const lands = (shape: ReturnType<typeof smoothRing>) =>
      paintShape(map, shape.edges, wall, shape.diagonals);
    expect(drawShape(map, smooth({}), at(1, 1), at(5, 3), CELL).map).toEqual(
      lands(smoothLine({ x: 1, y: 1 }, { x: 5, y: 3 }, 8, 6)),
    );
    expect(drawShape(map, smooth({ shape: 'circle' }), at(4, 3), at(7, 3), CELL).map).toEqual(
      lands(smoothRing(centre, 6, 8, 6)),
    );
    expect(
      drawShape(map, smooth({ shape: 'arc', arcFrom: 10, arcTo: 200 }), at(4, 3), at(7, 3), CELL)
        .map,
    ).toEqual(lands(smoothRing(centre, 6, 8, 6, { from: 10, to: 200 })));
  });

  test('windows stay a staircase whatever the setting says', () => {
    const outcome = drawShape(
      map,
      smooth({ shape: 'circle', shapeEdge: 'window' }),
      at(4, 3),
      at(7, 3),
      CELL,
    );
    expect(marked(outcome.map)).toEqual([]);
    expect(outcome.message).toBe('Círculo de radio 3: 24 tramos de ventana.');
  });

  test('is the same map when it was already so', () => {
    const first = drawShape(map, smooth({ shape: 'circle' }), at(4, 3), at(7, 3), CELL);
    const again = drawShape(first.map, smooth({ shape: 'circle' }), at(4, 3), at(7, 3), CELL);
    expect(again).toEqual({ map: first.map, message: 'Ya estaba así.' });
  });

  test('a circle wholly off the map has nothing to draw', () => {
    const outcome = drawShape(map, smooth({ shape: 'circle' }), at(0, 0), at(0.5, 0), CELL);
    expect(outcome.message).toBe(NOTHING_TO_DRAW_MESSAGE);
  });
});

describe('drawShape: a diagonal', () => {
  const map = blankMap(8, 6);
  const crossed = (change: Partial<ShapeOptions>) => options({ shape: 'diagonal', ...change });
  const marked = (next: typeof map) =>
    next.diagonals.flatMap((d, i) => (d === 'none' ? [] : [`${i}:${d}`]));

  test('crosses the cell that was pressed, without any drag', () => {
    const outcome = drawShape(map, crossed({}), at(2.5, 1.5), at(2.5, 1.5), CELL);
    expect(marked(outcome.map)).toEqual(['10:backslash']);
    expect(outcome.message).toBe('Muro en diagonal: 1 casilla.');
    expect(outcome.map.edges).toBe(map.edges);
    expect(outcome.map.terrain).toBe(map.terrain);
  });

  test('crosses every cell on the straight run of the drag, with the wall chosen', () => {
    const outcome = drawShape(
      map,
      crossed({ diagonal: 'slash' }),
      at(1.5, 1.5),
      at(4.2, 4.8),
      CELL,
    );
    expect(marked(outcome.map)).toEqual(['9:slash', '18:slash', '27:slash', '36:slash']);
    expect(outcome.message).toBe('Muro en diagonal: 4 casillas.');
  });

  test('takes the walls away with none', () => {
    const first = drawShape(map, crossed({}), at(1.5, 1.5), at(3.5, 3.5), CELL).map;
    const outcome = drawShape(
      first,
      crossed({ diagonal: 'none' }),
      at(2.5, 2.5),
      at(3.5, 3.5),
      CELL,
    );
    expect(marked(outcome.map)).toEqual(['9:backslash']);
    expect(outcome.message).toBe('Diagonales quitadas: 2 casillas.');
  });

  test('keeps to the map when the drag leaves it', () => {
    const outcome = drawShape(map, crossed({}), at(6.5, 4.5), at(12, 9), CELL);
    expect(marked(outcome.map)).toEqual(['38:backslash', '47:backslash']);
    const before = drawShape(map, crossed({}), at(1.5, 1.5), at(-4, -4), CELL);
    expect(marked(before.map)).toEqual(['0:backslash', '9:backslash']);
  });

  test('a drag beyond the bottom or the right of the map ends on its last row or column', () => {
    const outcome = drawShape(map, crossed({}), at(1.5, 1.5), at(4.5, 20), CELL);
    expect(marked(outcome.map)).toEqual([
      '9:backslash',
      '18:backslash',
      '27:backslash',
      '35:backslash',
      '44:backslash',
    ]);
    const wide = drawShape(map, crossed({}), at(1.5, 1.5), at(40, 4.5), CELL);
    expect(marked(wide.map)).toEqual([
      '9:backslash',
      '18:backslash',
      '19:backslash',
      '28:backslash',
      '29:backslash',
      '38:backslash',
      '39:backslash',
    ]);
  });

  test('says it was already so when nothing changes', () => {
    const first = drawShape(map, crossed({}), at(2.5, 1.5), at(2.5, 1.5), CELL);
    expect(drawShape(first.map, crossed({}), at(2.5, 1.5), at(2.5, 1.5), CELL)).toEqual({
      map: first.map,
      message: 'Ya estaba así.',
    });
    expect(drawShape(map, crossed({ diagonal: 'none' }), at(2.5, 1.5), at(2.5, 1.5), CELL)).toEqual(
      {
        map,
        message: 'Ya estaba así.',
      },
    );
  });
});
