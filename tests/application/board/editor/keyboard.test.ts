import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../../src/application/board/editor/blankMap';
import { paintEdge, paintTerrain } from '../../../../src/application/board/editor/EditorCommand';
import {
  BRUSH_KEY,
  type EditorState,
  pressKey,
  shortcutOf,
  sideAddress,
  TOOL_KEYS,
} from '../../../../src/application/board/editor/keyboard';
import {
  DEFAULT_SETTINGS,
  type ToolSettings,
} from '../../../../src/application/board/editor/tools';
import { horizontalIndex, NO_EDGE, verticalIndex } from '../../../../src/domain/board/edges';
import type { Edge } from '../../../../src/domain/board/GridMap';

const key = (name: string, extra: Partial<{ shift: boolean; ctrl: boolean }> = {}) => ({
  key: name,
  shift: false,
  ctrl: false,
  ...extra,
});

const BLANK = blankMap(6, 5);

const state = (
  cursor = { x: 2, y: 2 },
  settings: Partial<ToolSettings> = {},
  map = BLANK,
): EditorState => ({ map, cursor, settings: { ...DEFAULT_SETTINGS, ...settings } });

describe('shortcutOf', () => {
  test('Ctrl+Z undoes, Ctrl+Y and Ctrl+Shift+Z redo', () => {
    expect(shortcutOf(key('z', { ctrl: true }))).toBe('undo');
    expect(shortcutOf(key('Z', { ctrl: true }))).toBe('undo');
    expect(shortcutOf(key('z', { ctrl: true, shift: true }))).toBe('redo');
    expect(shortcutOf(key('Z', { ctrl: true, shift: true }))).toBe('redo');
    expect(shortcutOf(key('y', { ctrl: true }))).toBe('redo');
    expect(shortcutOf(key('Y', { ctrl: true }))).toBe('redo');
  });

  test('nothing without Ctrl or for other letters', () => {
    expect(shortcutOf(key('z'))).toBeNull();
    expect(shortcutOf(key('y'))).toBeNull();
    expect(shortcutOf(key('x', { ctrl: true }))).toBeNull();
  });
});

describe('sideAddress', () => {
  test('the four sides of a cell', () => {
    const cell = { x: 2, y: 3 };
    expect(sideAddress(6, cell, 'north')).toEqual({
      axis: 'horizontal',
      index: horizontalIndex(6, 2, 3),
    });
    expect(sideAddress(6, cell, 'south')).toEqual({
      axis: 'horizontal',
      index: horizontalIndex(6, 2, 4),
    });
    expect(sideAddress(6, cell, 'west')).toEqual({
      axis: 'vertical',
      index: verticalIndex(6, 2, 3),
    });
    expect(sideAddress(6, cell, 'east')).toEqual({
      axis: 'vertical',
      index: verticalIndex(6, 3, 3),
    });
  });
});

describe('moving the cursor', () => {
  test.each([
    ['ArrowUp', { x: 2, y: 1 }, 'columna 3, fila 2: terreno normal; sin bordes'],
    ['ArrowDown', { x: 2, y: 3 }, 'columna 3, fila 4: terreno normal; sin bordes'],
    ['ArrowLeft', { x: 1, y: 2 }, 'columna 2, fila 3: terreno normal; sin bordes'],
    ['ArrowRight', { x: 3, y: 2 }, 'columna 4, fila 3: terreno normal; sin bordes'],
  ])('%s', (name, cursor, message) => {
    const outcome = pressKey(state(), key(name));
    expect(outcome.cursor).toEqual(cursor);
    expect(outcome.handled).toBe(true);
    expect(outcome.message).toBe(message);
    expect(outcome.map).toBe(BLANK);
  });

  test('stops at each border of the map', () => {
    expect(pressKey(state({ x: 0, y: 0 }), key('ArrowUp')).cursor).toEqual({ x: 0, y: 0 });
    expect(pressKey(state({ x: 0, y: 0 }), key('ArrowLeft')).cursor).toEqual({ x: 0, y: 0 });
    expect(pressKey(state({ x: 5, y: 4 }), key('ArrowDown')).cursor).toEqual({ x: 5, y: 4 });
    expect(pressKey(state({ x: 5, y: 4 }), key('ArrowRight')).cursor).toEqual({ x: 5, y: 4 });
    expect(pressKey(state({ x: 5, y: 4 }), key('ArrowUp')).cursor).toEqual({ x: 5, y: 3 });
    expect(pressKey(state({ x: 5, y: 4 }), key('ArrowLeft')).cursor).toEqual({ x: 4, y: 4 });
  });

  test('a cursor left outside by a smaller map is brought back in', () => {
    const outcome = pressKey(state({ x: 9, y: 9 }), key('q'));
    expect(outcome.cursor).toEqual({ x: 5, y: 4 });
    expect(outcome.handled).toBe(false);
  });

  test('a cursor at (9, 9) on a 5 by 5 map is clamped to (4, 4) and the side is painted there', () => {
    const small = blankMap(5, 5);
    const outcome = pressKey(state({ x: 9, y: 9 }, {}, small), key('ArrowDown', { shift: true }));
    expect(outcome.cursor).toEqual({ x: 4, y: 4 });
    expect(outcome.map.edges.horizontal[horizontalIndex(5, 4, 5)]).toEqual({ kind: 'wall' });
    expect(outcome.map.edges.horizontal.filter((edge) => edge.kind === 'wall')).toHaveLength(1);
    expect(outcome.message).toBe('Muro en el lado sur de la columna 5, fila 5.');
    const east = pressKey(state({ x: 9, y: 9 }, {}, small), key('ArrowRight', { shift: true }));
    expect(east.map.edges.vertical[verticalIndex(5, 5, 4)]).toEqual({ kind: 'wall' });
    const moved = pressKey(state({ x: 9, y: 2 }, {}, small), key('ArrowUp'));
    expect(moved.cursor).toEqual({ x: 4, y: 1 });
    const down = pressKey(state({ x: 2, y: 9 }, {}, small), key('ArrowLeft'));
    expect(down.cursor).toEqual({ x: 1, y: 4 });
  });

  test('moving says what is in the cell: terrain and the sides', () => {
    let map = blankMap(6, 5);
    map = paintTerrain(map, { x: 3, y: 4 }, 'water', 1);
    map = paintEdge(map, { axis: 'horizontal', index: horizontalIndex(6, 3, 4) }, { kind: 'wall' });
    map = paintEdge(
      map,
      { axis: 'vertical', index: verticalIndex(6, 4, 4) },
      { kind: 'door', state: 'closed' },
    );
    const outcome = pressKey(state({ x: 3, y: 3 }, {}, map), key('ArrowDown'));
    expect(outcome.message).toBe('columna 4, fila 5: agua; muro al norte, puerta cerrada al este');
  });
});

describe('Shift and an arrow put the tool on a side', () => {
  test.each([
    [
      'ArrowUp',
      'horizontal',
      horizontalIndex(6, 2, 2),
      'Muro en el lado norte de la columna 3, fila 3.',
    ],
    [
      'ArrowDown',
      'horizontal',
      horizontalIndex(6, 2, 3),
      'Muro en el lado sur de la columna 3, fila 3.',
    ],
    [
      'ArrowLeft',
      'vertical',
      verticalIndex(6, 2, 2),
      'Muro en el lado oeste de la columna 3, fila 3.',
    ],
    [
      'ArrowRight',
      'vertical',
      verticalIndex(6, 3, 2),
      'Muro en el lado este de la columna 3, fila 3.',
    ],
  ] as const)('%s', (name, axis, index, message) => {
    const outcome = pressKey(state(), key(name, { shift: true }));
    expect(outcome.handled).toBe(true);
    expect(outcome.message).toBe(message);
    expect(outcome.map.edges[axis][index]).toEqual({ kind: 'wall' });
    expect(outcome.cursor).toEqual({ x: 2, y: 2 });
  });

  test('uses the door state and the other edge kinds', () => {
    const door = pressKey(
      state({ x: 2, y: 2 }, { tool: 'door', doorState: 'locked' }),
      key('ArrowUp', { shift: true }),
    );
    expect(door.map.edges.horizontal[horizontalIndex(6, 2, 2)]).toEqual({
      kind: 'door',
      state: 'locked',
    });
    expect(door.message).toBe('Puerta en el lado norte de la columna 3, fila 3.');
    const window = pressKey(
      state({ x: 2, y: 2 }, { tool: 'window' }),
      key('ArrowUp', { shift: true }),
    );
    expect(window.map.edges.horizontal[horizontalIndex(6, 2, 2)]).toEqual({ kind: 'window' });
    const secret = pressKey(
      state({ x: 2, y: 2 }, { tool: 'secretDoor' }),
      key('ArrowUp', { shift: true }),
    );
    expect(secret.message).toBe('Puerta secreta en el lado norte de la columna 3, fila 3.');
  });

  test('works on the outer border', () => {
    const outcome = pressKey(state({ x: 0, y: 0 }), key('ArrowUp', { shift: true }));
    expect(outcome.map.edges.horizontal[0]).toEqual({ kind: 'wall' });
    const west = pressKey(state({ x: 0, y: 0 }), key('ArrowLeft', { shift: true }));
    expect(west.map.edges.vertical[0]).toEqual({ kind: 'wall' });
    const last = pressKey(state({ x: 5, y: 4 }), key('ArrowRight', { shift: true }));
    expect(last.map.edges.vertical[verticalIndex(6, 6, 4)]).toEqual({ kind: 'wall' });
    const south = pressKey(state({ x: 5, y: 4 }), key('ArrowDown', { shift: true }));
    expect(south.map.edges.horizontal[horizontalIndex(6, 5, 5)]).toEqual({ kind: 'wall' });
  });

  test('the eraser clears the side', () => {
    const wall: Edge = { kind: 'wall' };
    const map = paintEdge(
      blankMap(6, 5),
      { axis: 'horizontal', index: horizontalIndex(6, 2, 2) },
      wall,
    );
    const outcome = pressKey(
      state({ x: 2, y: 2 }, { tool: 'eraser' }, map),
      key('ArrowUp', { shift: true }),
    );
    expect(outcome.map.edges.horizontal[horizontalIndex(6, 2, 2)]).toBe(NO_EDGE);
    expect(outcome.message).toBe('Lado norte de la columna 3, fila 3 despejado.');
  });

  test('says so when nothing changes', () => {
    const outcome = pressKey(
      state({ x: 2, y: 2 }, { tool: 'eraser' }),
      key('ArrowUp', { shift: true }),
    );
    expect(outcome.map).toBe(BLANK);
    expect(outcome.message).toBe('Ya estaba así: lado norte de la columna 3, fila 3.');
  });

  test('with a terrain tool it points to Space', () => {
    const outcome = pressKey(
      state({ x: 2, y: 2 }, { tool: 'terrain' }),
      key('ArrowUp', { shift: true }),
    );
    expect(outcome.handled).toBe(true);
    expect(outcome.map).toBe(BLANK);
    expect(outcome.cursor).toEqual({ x: 2, y: 2 });
    expect(outcome.message).toBe('Con el terreno, pinta con Espacio o Intro.');
  });
});

describe('Space and Enter paint terrain', () => {
  test.each([' ', 'Enter'])('%j paints the cursor cell', (name) => {
    const outcome = pressKey(
      state({ x: 2, y: 2 }, { tool: 'terrain', terrain: 'water' }),
      key(name),
    );
    expect(outcome.map.terrain[2 * 6 + 2]).toBe('water');
    expect(outcome.map.terrain.filter((t) => t === 'water')).toHaveLength(1);
    expect(outcome.message).toBe('Terreno agua en la columna 3, fila 3.');
    expect(outcome.handled).toBe(true);
  });

  test('uses the brush', () => {
    const outcome = pressKey(
      state({ x: 2, y: 2 }, { tool: 'terrain', terrain: 'water', brush: 3 }),
      key(' '),
    );
    expect(outcome.map.terrain.filter((t) => t === 'water')).toHaveLength(9);
  });

  test('says so when nothing changes', () => {
    const outcome = pressKey(
      state({ x: 2, y: 2 }, { tool: 'terrain', terrain: 'normal' }),
      key(' '),
    );
    expect(outcome.map).toBe(BLANK);
    expect(outcome.message).toBe('Ya estaba así: columna 3, fila 3.');
  });

  test('with an edge tool it points to Shift and an arrow', () => {
    const outcome = pressKey(state(), key(' '));
    expect(outcome.handled).toBe(true);
    expect(outcome.map).toBe(BLANK);
    expect(outcome.message).toBe(
      'Con muros y puertas, usa Mayús y una flecha para elegir el lado.',
    );
  });
});

describe('letters', () => {
  test('choose a tool, in either case', () => {
    expect(TOOL_KEYS).toEqual({
      m: 'wall',
      p: 'door',
      v: 'window',
      s: 'secretDoor',
      g: 'eraser',
      t: 'terrain',
    });
    for (const [letter, tool] of Object.entries(TOOL_KEYS)) {
      for (const typed of [letter, letter.toUpperCase()]) {
        const outcome = pressKey(state(), key(typed));
        expect(outcome.settings.tool).toBe(tool);
        expect(outcome.handled).toBe(true);
        expect(outcome.message).toMatch(/^Herramienta: /);
      }
    }
    expect(pressKey(state(), key('p')).message).toBe('Herramienta: Puerta.');
  });

  test('B switches the brush between 1 and 3', () => {
    expect(BRUSH_KEY).toBe('b');
    const three = pressKey(state(), key('b'));
    expect(three.settings.brush).toBe(3);
    expect(three.message).toBe('Pincel de 3 por 3.');
    expect(three.handled).toBe(true);
    const one = pressKey(state(undefined, { brush: 3 }), key('B'));
    expect(one.settings.brush).toBe(1);
    expect(one.message).toBe('Pincel de 1 por 1.');
  });

  test('other keys are not handled', () => {
    const outcome = pressKey(state(), key('q'));
    expect(outcome.handled).toBe(false);
    expect(outcome.message).toBeNull();
    expect(outcome.settings).toEqual(DEFAULT_SETTINGS);
  });

  test('keys with Ctrl are left to the shortcuts', () => {
    for (const name of ['ArrowUp', 'm', 'b', ' ', 'z']) {
      expect(pressKey(state(), key(name, { ctrl: true })).handled).toBe(false);
    }
    expect(pressKey(state(), key('ArrowUp', { ctrl: true, shift: true })).handled).toBe(false);
  });
});
