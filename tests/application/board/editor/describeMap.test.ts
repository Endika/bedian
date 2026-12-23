import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../../src/application/board/editor/blankMap';
import { placeLight } from '../../../../src/application/board/editor/commands/lights';
import { setBackground, toggleFog } from '../../../../src/application/board/editor/commands/map';
import { paintEdge, paintTerrain } from '../../../../src/application/board/editor/commands/paint';
import { placeToken } from '../../../../src/application/board/editor/commands/tokens';
import { createZone } from '../../../../src/application/board/editor/commands/zones';
import { describeCell, describeMap } from '../../../../src/application/board/editor/describeMap';
import { setFloor } from '../../../../src/application/board/editor/floor';
import { horizontalIndex, verticalIndex } from '../../../../src/domain/board/edges';
import type { Diagonal, GridMap } from '../../../../src/domain/board/GridMap';

describe('describeMap', () => {
  test('an empty map', () => {
    expect(describeMap(blankMap(12, 8))).toBe(
      'Mapa de 12 por 8 casillas: sin muros, puertas ni terreno todavía. Niebla activada.',
    );
  });

  test('says when there is a picture under the grid, before the fog', () => {
    const map = setBackground(blankMap(12, 8), '0b3f8e1c-5a7d-4c26-9e41-7d2a6f10b3c8', {
      cellPx: 64,
      offsetX: 0,
      offsetY: 0,
    });
    expect(describeMap(map)).toBe(
      'Mapa de 12 por 8 casillas: sin muros, puertas ni terreno todavía. Con imagen de fondo. Niebla activada.',
    );
    expect(describeMap(toggleFog(map))).toBe(
      'Mapa de 12 por 8 casillas: sin muros, puertas ni terreno todavía. Con imagen de fondo. Niebla desactivada.',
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

describe('the floor in words', () => {
  test('the map counts the cells that have a material', () => {
    const map = setFloor(blankMap(8, 8), [0], 'grass');
    expect(describeMap(map)).toContain('1 casilla con suelo pintado');
    expect(describeMap(setFloor(map, [1, 2], 'sand'))).toContain('3 casillas con suelo pintado');
    expect(describeMap(blankMap(8, 8))).not.toContain('suelo');
  });

  test('a cell says its material after its terrain', () => {
    const map = setFloor(blankMap(8, 8), [0], 'cave');
    expect(describeCell(map, { x: 0, y: 0 }, 'm')).toBe(
      'columna 1, fila 1: terreno normal, suelo de roca de cueva; sin bordes',
    );
    const mud = setFloor(blankMap(8, 8), [9], 'mud');
    expect(describeCell(mud, { x: 1, y: 1 }, 'm')).toBe(
      'columna 2, fila 2: terreno difícil, suelo de barro; sin bordes',
    );
    expect(describeCell(blankMap(8, 8), { x: 1, y: 1 }, 'm')).toBe(
      'columna 2, fila 2: terreno normal; sin bordes',
    );
  });
});

describe('diagonal walls in words', () => {
  const crossed = (marks: [number, Diagonal][]): GridMap => ({
    ...blankMap(8, 8),
    diagonals: blankMap(8, 8).diagonals.map((d, i) => marks.find(([at]) => at === i)?.[1] ?? d),
  });

  test('the map counts them next to the walls', () => {
    expect(describeMap(crossed([[0, 'slash']]))).toContain('1 muro en diagonal');
    expect(
      describeMap(
        crossed([
          [0, 'slash'],
          [9, 'backslash'],
        ]),
      ),
    ).toContain('2 muros en diagonal');
    expect(describeMap(blankMap(8, 8))).not.toContain('diagonal');
  });

  test('the map is not empty when it has only diagonals', () => {
    expect(describeMap(crossed([[0, 'slash']]))).not.toContain('sin muros');
  });

  test('a cell says which way its wall runs', () => {
    const map = crossed([
      [0, 'slash'],
      [9, 'backslash'],
    ]);
    expect(describeCell(map, { x: 0, y: 0 }, 'm')).toBe(
      'columna 1, fila 1: terreno normal; sin bordes; muro en diagonal ascendente',
    );
    expect(describeCell(map, { x: 1, y: 1 }, 'm')).toBe(
      'columna 2, fila 2: terreno normal; sin bordes; muro en diagonal descendente',
    );
    expect(describeCell(map, { x: 2, y: 2 }, 'm')).toBe(
      'columna 3, fila 3: terreno normal; sin bordes',
    );
  });
});

describe('describeCell', () => {
  const map = blankMap(5, 5);

  test('a bare cell', () => {
    expect(describeCell(map, { x: 0, y: 0 }, 'm')).toBe(
      'columna 1, fila 1: terreno normal; sin bordes',
    );
  });

  test('names each terrain', () => {
    const terrain = (kind: 'difficult' | 'water' | 'impassable') =>
      describeCell(paintTerrain(map, { x: 2, y: 3 }, kind, 1), { x: 2, y: 3 }, 'm');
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
    expect(describeCell(drawn, { x: 2, y: 2 }, 'm')).toBe(
      'columna 3, fila 3: terreno normal; muro al norte, ventana al este, puerta con llave al sur, puerta secreta abierta al oeste',
    );
    at('horizontal', horizontalIndex(5, 2, 2), { kind: 'door', state: 'open' });
    expect(describeCell(drawn, { x: 2, y: 2 }, 'm')).toContain('puerta abierta al norte');
  });

  test('the cells on the border of the map see their outer edges', () => {
    const drawn = paintEdge(
      map,
      { axis: 'vertical', index: verticalIndex(5, 5, 4) },
      { kind: 'wall' },
    );
    expect(describeCell(drawn, { x: 4, y: 4 }, 'm')).toBe(
      'columna 5, fila 5: terreno normal; muro al este',
    );
  });
});

describe('what lies on the map and on a cell', () => {
  const crowded = () => {
    let map = blankMap(8, 8);
    map = createZone(map, { id: 'a', kind: 'trap', name: 'Dardos', cells: [9, 10] });
    map = createZone(map, { id: 'b', kind: 'secret', name: 'Sala oculta', cells: [9] });
    map = placeLight(map, {
      id: 'l0',
      x: 1,
      y: 1,
      brightFeet: 20,
      dimFeet: 10,
      color: '#ffffff',
      flicker: 'none',
    });
    map = placeToken(map, {
      id: 't',
      x: 1,
      y: 1,
      category: 'large',
      label: 'Ogro',
      kind: 'monster',
      side: 'foe',
      hidden: true,
      monsterId: null,
    });
    return map;
  };

  test('describeMap counts zones, lights and tokens', () => {
    expect(describeMap(crowded())).toBe(
      'Mapa de 8 por 8 casillas: 2 zonas, 1 luz, 1 ficha. Niebla activada.',
    );
    const one = createZone(blankMap(5, 5), { id: 'a', kind: 'area', name: 'S', cells: [0] });
    expect(describeMap(one)).toContain('1 zona.');
    const lights = placeLight(
      placeLight(blankMap(5, 5), {
        id: 'l0',
        x: 0,
        y: 0,
        brightFeet: 5,
        dimFeet: 5,
        color: '#ffffff',
        flicker: 'none',
      }),
      { id: 'l1', x: 1, y: 0, brightFeet: 5, dimFeet: 5, color: '#ffffff', flicker: 'none' },
    );
    expect(describeMap(lights)).toContain('2 luces.');
  });

  test('describeMap pluralizes the tokens', () => {
    const draft = {
      x: 0,
      y: 0,
      category: 'medium' as const,
      label: 'Ogro',
      kind: 'monster' as const,
      side: 'foe' as const,
      hidden: false,
      monsterId: null,
    };
    const map = placeToken(placeToken(blankMap(5, 5), { ...draft, id: 'a' }), {
      ...draft,
      id: 'b',
      x: 2,
    });
    expect(describeMap(map)).toContain('2 fichas.');
  });

  test('describeCell names a light only on its own cell', () => {
    const map = placeLight(blankMap(5, 5), {
      id: 'l0',
      x: 1,
      y: 2,
      brightFeet: 20,
      dimFeet: 10,
      color: '#ffffff',
      flicker: 'none',
    });
    expect(describeCell(map, { x: 1, y: 2 }, 'm')).toContain('luz de 6 m brillante y 3 m tenue');
    expect(describeCell(map, { x: 1, y: 2 }, 'ft')).toContain(
      'luz de 20 pies brillante y 10 pies tenue',
    );
    for (const [x, y] of [
      [1, 0],
      [0, 2],
      [3, 3],
    ] as const) {
      expect(describeCell(map, { x, y }, 'm')).not.toContain('luz');
    }
  });

  test('describeCell names the token, light and zones on the cell, in that order', () => {
    expect(describeCell(crowded(), { x: 1, y: 1 }, 'm')).toBe(
      'columna 2, fila 2: terreno normal; sin bordes; ficha «Ogro» (hostil, grande, oculta); luz de 6 m brillante y 3 m tenue; zona de trampa «Dardos»; zona de secreto «Sala oculta»',
    );
  });

  test('a large token is named on each of its cells and a visible one is not called hidden', () => {
    const map = placeToken(blankMap(5, 5), {
      id: 't',
      x: 2,
      y: 2,
      category: 'large',
      label: 'Troll',
      kind: 'monster',
      side: 'ambient',
      hidden: false,
      monsterId: null,
    });
    expect(describeCell(map, { x: 3, y: 3 }, 'm')).toBe(
      'columna 4, fila 4: terreno normal; sin bordes; ficha «Troll» (escenario, grande)',
    );
    expect(describeCell(map, { x: 4, y: 3 }, 'm')).toBe(
      'columna 5, fila 4: terreno normal; sin bordes',
    );
    expect(describeCell(map, { x: 1, y: 2 }, 'm')).toBe(
      'columna 2, fila 3: terreno normal; sin bordes',
    );
    expect(describeCell(map, { x: 2, y: 4 }, 'm')).toBe(
      'columna 3, fila 5: terreno normal; sin bordes',
    );
    expect(describeCell(map, { x: 2, y: 1 }, 'm')).toBe(
      'columna 3, fila 2: terreno normal; sin bordes',
    );
  });

  test('a zone is named only on its own cells', () => {
    expect(describeCell(crowded(), { x: 2, y: 1 }, 'm')).toContain('zona de trampa «Dardos»');
    expect(describeCell(crowded(), { x: 3, y: 1 }, 'm')).not.toContain('zona');
  });
});

describe('describeCell with ambience', () => {
  test('names each kind and its strength after the rest of what is there', () => {
    const map = {
      ...blankMap(5, 5),
      ambience: [
        { id: 'rain-1', kind: 'rain', intensity: 1, cells: [6] },
        { id: 'dust-3', kind: 'dust', intensity: 3, cells: [6, 7] },
      ],
    } as GridMap;
    expect(describeCell(map, { x: 1, y: 1 }, 'm')).toBe(
      'columna 2, fila 2: terreno normal; sin bordes; ambiente: lluvia (suave), polvo en la luz (intensa)',
    );
    expect(describeCell(map, { x: 2, y: 1 }, 'm')).toBe(
      'columna 3, fila 2: terreno normal; sin bordes; ambiente: polvo en la luz (intensa)',
    );
    expect(describeCell(map, { x: 0, y: 0 }, 'm')).toBe(
      'columna 1, fila 1: terreno normal; sin bordes',
    );
  });
});

describe('props in words', () => {
  const furnished = (): GridMap => ({
    ...blankMap(8, 8),
    props: [
      { id: 'a', propId: 'sarcophagus', x: 2, y: 2, rotation: 0 },
      { id: 'b', propId: 'chair', x: 5, y: 5, rotation: 0 },
    ],
  });

  test('the map counts them', () => {
    expect(describeMap(furnished())).toContain('2 objetos');
    expect(
      describeMap({
        ...blankMap(8, 8),
        props: [{ id: 'a', propId: 'chair', x: 0, y: 0, rotation: 0 }],
      }),
    ).toContain('1 objeto.');
    expect(describeMap(blankMap(8, 8))).not.toContain('objeto');
  });

  test('a cell names the prop that covers it, in each of its cells', () => {
    expect(describeCell(furnished(), { x: 2, y: 2 }, 'm')).toBe(
      'columna 3, fila 3: terreno normal; sin bordes; objeto: sarcófago',
    );
    expect(describeCell(furnished(), { x: 2, y: 3 }, 'm')).toContain('objeto: sarcófago');
    expect(describeCell(furnished(), { x: 3, y: 2 }, 'm')).not.toContain('objeto');
    expect(describeCell(furnished(), { x: 2, y: 4 }, 'm')).not.toContain('objeto');
  });
});
