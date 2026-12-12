import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../../src/application/board/editor/blankMap';
import { describeCell, describeMap } from '../../../../src/application/board/editor/describeMap';
import {
  paintEdge,
  paintTerrain,
  toggleFog,
} from '../../../../src/application/board/editor/EditorCommand';
import { horizontalIndex, verticalIndex } from '../../../../src/domain/board/edges';

describe('describeMap', () => {
  test('an empty map', () => {
    expect(describeMap(blankMap(12, 8))).toBe(
      'Mapa de 12 por 8 casillas: sin muros, puertas ni terreno todavía. Niebla activada.',
    );
  });

  test('counts each kind, singular and plural, and ignores the empty ones', () => {
    let map = blankMap(8, 8);
    for (let index = 0; index < 12; index++) {
      map = paintEdge(map, { axis: 'horizontal', index }, { kind: 'wall' });
    }
    map = paintEdge(map, { axis: 'vertical', index: 0 }, { kind: 'door', state: 'open' });
    map = paintEdge(map, { axis: 'vertical', index: 1 }, { kind: 'door', state: 'locked' });
    map = paintEdge(map, { axis: 'vertical', index: 2 }, { kind: 'window' });
    map = paintEdge(map, { axis: 'vertical', index: 3 }, { kind: 'secretDoor', state: 'closed' });
    map = paintEdge(map, { axis: 'vertical', index: 4 }, { kind: 'secretDoor', state: 'open' });
    expect(describeMap(map)).toBe(
      'Mapa de 8 por 8 casillas: 12 muros, 2 puertas, 1 ventana, 2 puertas secretas. Niebla activada.',
    );
  });

  test('one of each', () => {
    let map = blankMap(5, 5);
    map = paintEdge(map, { axis: 'vertical', index: 0 }, { kind: 'wall' });
    map = paintEdge(map, { axis: 'vertical', index: 1 }, { kind: 'door', state: 'open' });
    map = paintEdge(map, { axis: 'vertical', index: 2 }, { kind: 'secretDoor', state: 'open' });
    expect(describeMap(map)).toContain('1 muro, 1 puerta, 1 puerta secreta.');
  });

  test('pluralizes windows and the terrain cells', () => {
    let map = blankMap(5, 5);
    map = paintEdge(map, { axis: 'vertical', index: 0 }, { kind: 'window' });
    map = paintEdge(map, { axis: 'vertical', index: 1 }, { kind: 'window' });
    map = paintTerrain(map, { x: 0, y: 0 }, 'water', 1);
    map = paintTerrain(map, { x: 3, y: 3 }, 'impassable', 1);
    map = paintTerrain(map, { x: 4, y: 4 }, 'impassable', 1);
    expect(describeMap(map)).toBe(
      'Mapa de 5 por 5 casillas: 2 ventanas, 1 casilla de agua, 2 casillas intransitables. Niebla activada.',
    );
  });

  test('counts terrain and reports the fog', () => {
    let map = blankMap(5, 5);
    map = paintTerrain(map, { x: 0, y: 0 }, 'difficult', 1);
    map = paintTerrain(map, { x: 2, y: 2 }, 'water', 3);
    map = paintTerrain(map, { x: 4, y: 4 }, 'impassable', 1);
    expect(describeMap(toggleFog(map))).toBe(
      'Mapa de 5 por 5 casillas: 1 casilla de terreno difícil, 9 casillas de agua, 1 casilla intransitable. Niebla desactivada.',
    );
    const more = paintTerrain(map, { x: 0, y: 1 }, 'difficult', 1);
    expect(describeMap(more)).toContain('2 casillas de terreno difícil');
    expect(describeMap(more)).toContain('2 casillas de agua'.replace('2', '9'));
  });
});

describe('describeCell', () => {
  const map = blankMap(5, 5);

  test('a bare cell', () => {
    expect(describeCell(map, { x: 0, y: 0 })).toBe('columna 1, fila 1: terreno normal; sin bordes');
  });

  test('names each terrain', () => {
    const terrain = (kind: 'difficult' | 'water' | 'impassable') =>
      describeCell(paintTerrain(map, { x: 2, y: 3 }, kind, 1), { x: 2, y: 3 });
    expect(terrain('difficult')).toBe('columna 3, fila 4: terreno difícil; sin bordes');
    expect(terrain('water')).toBe('columna 3, fila 4: agua; sin bordes');
    expect(terrain('impassable')).toBe('columna 3, fila 4: intransitable; sin bordes');
  });

  test('lists the sides in order north, east, south, west, each with its own words', () => {
    let drawn = map;
    const at = (
      axis: 'horizontal' | 'vertical',
      index: number,
      edge: Parameters<typeof paintEdge>[2],
    ) => {
      drawn = paintEdge(drawn, { axis, index }, edge);
    };
    at('horizontal', horizontalIndex(5, 2, 2), { kind: 'wall' });
    at('vertical', verticalIndex(5, 3, 2), { kind: 'window' });
    at('horizontal', horizontalIndex(5, 2, 3), { kind: 'door', state: 'locked' });
    at('vertical', verticalIndex(5, 2, 2), { kind: 'secretDoor', state: 'open' });
    expect(describeCell(drawn, { x: 2, y: 2 })).toBe(
      'columna 3, fila 3: terreno normal; muro al norte, ventana al este, puerta con llave al sur, puerta secreta abierta al oeste',
    );
    at('horizontal', horizontalIndex(5, 2, 2), { kind: 'door', state: 'open' });
    expect(describeCell(drawn, { x: 2, y: 2 })).toContain('puerta abierta al norte');
  });

  test('the cells on the border of the map see their outer edges', () => {
    const drawn = paintEdge(
      map,
      { axis: 'vertical', index: verticalIndex(5, 5, 4) },
      { kind: 'wall' },
    );
    expect(describeCell(drawn, { x: 4, y: 4 })).toBe(
      'columna 5, fila 5: terreno normal; muro al este',
    );
  });
});
