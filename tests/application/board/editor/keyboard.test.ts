import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../../src/application/board/editor/blankMap';
import { placeLight } from '../../../../src/application/board/editor/commands/lights';
import { paintEdge, paintTerrain } from '../../../../src/application/board/editor/commands/paint';
import { placeProp } from '../../../../src/application/board/editor/commands/props';
import { placeToken } from '../../../../src/application/board/editor/commands/tokens';
import { createZone } from '../../../../src/application/board/editor/commands/zones';
import {
  BRUSH_KEY,
  type EditorState,
  type KeyInput,
  pressKey as pressKeyWith,
  SHAPE_KEYBOARD_MESSAGE,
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

const idSequence = () => {
  let next = 0;
  return () => `id-${++next}`;
};
const pressKey = (from: EditorState, input: KeyInput) => pressKeyWith(from, input, idSequence());

const state = (
  cursor = { x: 2, y: 2 },
  settings: Partial<ToolSettings> = {},
  map = BLANK,
): EditorState => ({
  map,
  cursor,
  settings: { ...DEFAULT_SETTINGS, ...settings },
  selection: null,
});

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

describe('the ambience tool by keyboard', () => {
  const rain = { tool: 'ambience', ambienceKind: 'rain', ambienceIntensity: 3 } as const;

  test('Shift and an arrow point to Space', () => {
    const outcome = pressKey(state({ x: 2, y: 2 }, rain), key('ArrowUp', { shift: true }));
    expect(outcome.handled).toBe(true);
    expect(outcome.map).toBe(BLANK);
    expect(outcome.message).toBe('Con el ambiente, pinta con Espacio o Intro.');
  });

  test('Space paints the cursor cell, takes the key and says what and how strong', () => {
    const outcome = pressKey(state({ x: 2, y: 2 }, rain), key(' '));
    expect(outcome.map.ambience).toEqual([
      { id: 'rain-3', kind: 'rain', intensity: 3, cells: [14] },
    ]);
    expect(outcome.message).toBe('Lluvia (intensa) en la columna 3, fila 3.');
    expect(outcome.handled).toBe(true);
  });

  test('Enter again says it was already so', () => {
    const first = pressKey(state({ x: 2, y: 2 }, rain), key('Enter'));
    const again = pressKey({ ...state({ x: 2, y: 2 }, rain), map: first.map }, key('Enter'));
    expect(again.map).toBe(first.map);
    expect(again.message).toBe('Ya estaba así: columna 3, fila 3.');
  });

  test('in erase mode it takes the kind out of the cell', () => {
    const first = pressKey(state({ x: 2, y: 2 }, rain), key(' '));
    const erased = pressKey(
      { ...state({ x: 2, y: 2 }, { ...rain, ambienceMode: 'erase' }), map: first.map },
      key(' '),
    );
    expect(erased.map.ambience).toEqual([]);
    expect(erased.message).toBe('Se quita lluvia de la columna 3, fila 3.');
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

describe('the floor tool by keyboard', () => {
  const grass = { tool: 'floor', material: 'grass' } as const;

  test('Shift and an arrow point to Space', () => {
    const outcome = pressKey(state({ x: 2, y: 2 }, grass), key('ArrowUp', { shift: true }));
    expect(outcome.map).toBe(BLANK);
    expect(outcome.message).toBe('Con el suelo, pinta con Espacio o Intro.');
  });

  test.each([' ', 'Enter'])('%j lays the material on the cursor cell, with its rule', (name) => {
    const outcome = pressKey(state({ x: 2, y: 2 }, { ...grass, material: 'mud' }), key(name));
    expect(outcome.map.floor[2 * 6 + 2]).toBe('mud');
    expect(outcome.map.terrain[2 * 6 + 2]).toBe('difficult');
    expect(outcome.message).toBe('Suelo (barro) en la columna 3, fila 3.');
    expect(outcome.handled).toBe(true);
  });

  test('uses the brush', () => {
    const outcome = pressKey(state({ x: 2, y: 2 }, { ...grass, brush: 3 }), key(' '));
    expect(outcome.map.floor.filter((m) => m === 'grass')).toHaveLength(9);
  });

  test('fills the area when the mode says so', () => {
    const outcome = pressKey(state({ x: 2, y: 2 }, { ...grass, floorMode: 'fill' }), key(' '));
    expect(outcome.map.floor.every((m) => m === 'grass')).toBe(true);
    expect(outcome.message).toBe('Zona rellenada (hierba) en la columna 3, fila 3.');
  });

  test('says so when there is no material, and when nothing changes', () => {
    const none = pressKey(state({ x: 2, y: 2 }, { ...grass, material: null }), key(' '));
    expect(none.map).toBe(BLANK);
    expect(none.message).toBe('Ya estaba así: columna 3, fila 3.');
    const bare = pressKey(
      state({ x: 2, y: 2 }, { ...grass, material: null, floorMode: 'fill' }),
      key(' '),
    );
    expect(bare.map).toBe(BLANK);
    const painted = pressKey(state({ x: 2, y: 2 }, grass), key(' ')).map;
    const again = pressKey({ ...state({ x: 2, y: 2 }, grass), map: painted }, key(' '));
    expect(again.message).toBe('Ya estaba así: columna 3, fila 3.');
    const erased = pressKey(
      { ...state({ x: 2, y: 2 }, { ...grass, material: null }), map: painted },
      key(' '),
    );
    expect(erased.message).toBe('Suelo (sin material) en la columna 3, fila 3.');
  });

  test('U chooses the tool', () => {
    expect(pressKey(state(), key('u')).message).toBe('Herramienta: Suelo.');
  });
});

describe('the shape tool has no keyboard way to draw', () => {
  test.each([
    ['ArrowUp', { shift: true }],
    [' ', {}],
    ['Enter', {}],
  ])('%s says so and changes nothing', (name, extra) => {
    const outcome = pressKey(state({ x: 2, y: 2 }, { tool: 'shape' }), key(name, extra));
    expect(outcome.handled).toBe(true);
    expect(outcome.message).toBe(SHAPE_KEYBOARD_MESSAGE);
    expect(outcome.map).toBe(BLANK);
  });

  test('a plain arrow still moves the cursor', () => {
    const outcome = pressKey(state({ x: 2, y: 2 }, { tool: 'shape' }), key('ArrowUp'));
    expect(outcome.cursor).toEqual({ x: 2, y: 1 });
  });

  test('other keys fall through to the tool letters', () => {
    expect(pressKey(state({ x: 2, y: 2 }, { tool: 'shape' }), key('m')).settings.tool).toBe('wall');
  });
});

describe('letters', () => {
  test('choose a tool, in either case', () => {
    expect(TOOL_KEYS).toEqual({
      e: 'select',
      z: 'zone',
      l: 'light',
      f: 'token',
      j: 'prop',
      m: 'wall',
      p: 'door',
      v: 'window',
      s: 'secretDoor',
      o: 'shape',
      g: 'eraser',
      t: 'terrain',
      u: 'floor',
      a: 'ambience',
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

describe('the tools for things', () => {
  const pick = (
    settings: Partial<ToolSettings>,
    map = BLANK,
    selection: EditorState['selection'] = null,
    cursor = { x: 2, y: 2 },
  ): EditorState => ({
    ...state(cursor, settings, map),
    selection,
  });
  const goblin = (map = BLANK, x = 2, y = 2) =>
    placeToken(map, {
      id: 't',
      x,
      y,
      category: 'medium',
      label: 'Goblin',
      kind: 'monster',
      side: 'foe',
      hidden: false,
      monsterId: null,
    });

  test('Enter and Space use the tool on the cursor cell', () => {
    for (const name of ['Enter', ' ']) {
      const out = pressKey(pick({ tool: 'zone', zoneKind: 'trigger' }), key(name));
      expect(out.handled).toBe(true);
      expect(out.map.zones[0]).toMatchObject({ id: 'id-1', kind: 'trigger', cells: [2 * 6 + 2] });
      expect(out.selection).toEqual({ type: 'zone', id: 'id-1' });
      expect(out.message).toBe('Zona «Desencadenante 1» creada.');
    }
  });

  test('Enter places a light, then picks it', () => {
    const out = pressKey(pick({ tool: 'light' }), key('Enter'));
    expect(out.map.lights).toHaveLength(1);
    expect(out.selection).toEqual({ type: 'light', id: 'id-1' });
  });

  test('Enter places a token from the draft, or says what is missing', () => {
    const ready = pressKey(
      pick({ tool: 'token', token: { ...DEFAULT_SETTINGS.token, name: 'Orco' } }),
      key('Enter'),
    );
    expect(ready.map.tokens[0]).toMatchObject({ label: 'Orco', x: 2, y: 2 });
    expect(ready.selection).toEqual({ type: 'token', id: 'id-1' });
    const nameless = pressKey(pick({ tool: 'token' }), key('Enter'));
    expect(nameless.map).toBe(BLANK);
    expect(nameless.message).toBe(
      'Elige un monstruo del bestiario o escribe el nombre de una ficha genérica.',
    );
  });

  test('Enter with the select tool cycles through what is on the cell', () => {
    const map = createZone(goblin(), { id: 'z', kind: 'area', name: 'Sala', cells: [14] });
    const first = pressKey(pick({ tool: 'select' }, map), key('Enter'));
    expect(first.selection).toEqual({ type: 'token', id: 't' });
    const second = pressKey(pick({ tool: 'select' }, map, first.selection), key('Enter'));
    expect(second.selection).toEqual({ type: 'zone', id: 'z' });
  });

  test('Delete and Backspace remove the selection and say how to get it back', () => {
    for (const name of ['Delete', 'Backspace']) {
      const out = pressKey(
        pick({ tool: 'select' }, goblin(), { type: 'token', id: 't' }),
        key(name),
      );
      expect(out.handled).toBe(true);
      expect(out.map.tokens).toEqual([]);
      expect(out.selection).toBeNull();
      expect(out.message).toBe('Se ha borrado «Goblin»; Ctrl+Z lo devuelve.');
    }
  });

  test('Delete with nothing selected says so', () => {
    const out = pressKey(pick({ tool: 'select' }), key('Delete'));
    expect(out.handled).toBe(true);
    expect(out.map).toBe(BLANK);
    expect(out.message).toBe('No hay nada elegido que borrar.');
  });

  test('a selection that is no longer on the map is dropped', () => {
    const out = pressKey(
      pick({ tool: 'select' }, BLANK, { type: 'token', id: 'gone' }),
      key('Delete'),
    );
    expect(out.message).toBe('No hay nada elegido que borrar.');
    expect(out.selection).toBeNull();
    const idle = pressKey(pick({ tool: 'select' }, BLANK, { type: 'zone', id: 'gone' }), key('q'));
    expect(idle.selection).toBeNull();
  });

  test('Escape drops the selection; without one it is not handled', () => {
    const out = pressKey(
      pick({ tool: 'select' }, goblin(), { type: 'token', id: 't' }),
      key('Escape'),
    );
    expect(out).toMatchObject({ handled: true, selection: null, message: 'Nada elegido.' });
    expect(pressKey(pick({ tool: 'select' }), key('Escape')).handled).toBe(false);
  });

  test('Shift+arrow moves the selected token and takes the cursor along', () => {
    const out = pressKey(
      pick({ tool: 'select' }, goblin(), { type: 'token', id: 't' }),
      key('ArrowRight', { shift: true }),
    );
    expect(out.map.tokens[0]).toMatchObject({ x: 3, y: 2 });
    expect(out.cursor).toEqual({ x: 3, y: 2 });
    expect(out.handled).toBe(true);
    expect(out.message).toBe('«Goblin» en la columna 4, fila 3.');
    const up = pressKey(
      pick({ tool: 'token' }, goblin(), { type: 'token', id: 't' }),
      key('ArrowUp', { shift: true }),
    );
    expect(up.map.tokens[0]).toMatchObject({ x: 2, y: 1 });
    const left = pressKey(
      pick({ tool: 'zone' }, goblin(), { type: 'token', id: 't' }),
      key('ArrowLeft', { shift: true }),
    );
    expect(left.map.tokens[0]).toMatchObject({ x: 1, y: 2 });
    const down = pressKey(
      pick({ tool: 'light' }, goblin(), { type: 'token', id: 't' }),
      key('ArrowDown', { shift: true }),
    );
    expect(down.map.tokens[0]).toMatchObject({ x: 2, y: 3 });
  });

  test('Shift+arrow moves the selected token, not the first one on the map', () => {
    const two = placeToken(goblin(BLANK, 4, 2), {
      id: 'u',
      x: 1,
      y: 1,
      category: 'medium',
      label: 'U',
      kind: 'npc',
      side: 'foe',
      hidden: false,
      monsterId: null,
    });
    const out = pressKey(
      pick({ tool: 'select' }, two, { type: 'token', id: 'u' }),
      key('ArrowDown', { shift: true }),
    );
    expect(out.map.tokens.map(({ id, x, y }) => ({ id, x, y }))).toEqual([
      { id: 't', x: 4, y: 2 },
      { id: 'u', x: 1, y: 2 },
    ]);
    expect(out.message).toBe('«U» en la columna 2, fila 3.');
  });

  test('Shift+arrow moves a selected light', () => {
    const map = placeLight(BLANK, {
      id: 'l0',
      x: 2,
      y: 2,
      brightFeet: 5,
      dimFeet: 5,
      color: '#ffffff',
      flicker: 'none',
    });
    const out = pressKey(
      pick({ tool: 'select' }, map, { type: 'light', id: 'l0' }),
      key('ArrowDown', { shift: true }),
    );
    expect(out.map.lights[0]).toMatchObject({ x: 2, y: 3 });
    expect(out.message).toBe('«Luz» en la columna 3, fila 4.');
  });

  test('a move that does not fit says why and changes nothing', () => {
    const edge = goblin(BLANK, 5, 2);
    const off = pressKey(
      pick({ tool: 'select' }, edge, { type: 'token', id: 't' }),
      key('ArrowRight', { shift: true }),
    );
    expect(off.map).toBe(edge);
    expect(off.handled).toBe(true);
    expect(off.message).toBe('Ahí no cabe: se sale del plano.');
    const crowded = placeToken(goblin(BLANK, 4, 2), {
      id: 'u',
      x: 3,
      y: 2,
      category: 'medium',
      label: 'U',
      kind: 'npc',
      side: 'foe',
      hidden: false,
      monsterId: null,
    });
    const blocked = pressKey(
      pick({ tool: 'select' }, crowded, { type: 'token', id: 't' }),
      key('ArrowLeft', { shift: true }),
    );
    expect(blocked.message).toBe('Ahí no cabe: ya hay otra ficha.');
    const light = placeLight(BLANK, {
      id: 'l0',
      x: 0,
      y: 0,
      brightFeet: 5,
      dimFeet: 5,
      color: '#ffffff',
      flicker: 'none',
    });
    const lost = pressKey(
      pick({ tool: 'select' }, light, { type: 'light', id: 'l0' }),
      key('ArrowUp', { shift: true }),
    );
    expect(lost.message).toBe('Ahí no cabe: se sale del plano.');
    const twin = placeLight(light, {
      id: 'l1',
      x: 1,
      y: 0,
      brightFeet: 5,
      dimFeet: 5,
      color: '#ffffff',
      flicker: 'none',
    });
    const taken = pressKey(
      pick({ tool: 'select' }, twin, { type: 'light', id: 'l0' }),
      key('ArrowRight', { shift: true }),
    );
    expect(taken.message).toBe('Ahí ya hay otra luz.');
  });

  test('Shift+arrow with nothing movable selected explains', () => {
    const zone = createZone(BLANK, { id: 'z', kind: 'area', name: 'S', cells: [0] });
    for (const selection of [null, { type: 'zone', id: 'z' } as const]) {
      const out = pressKey(
        pick({ tool: 'select' }, zone, selection),
        key('ArrowUp', { shift: true }),
      );
      expect(out.handled).toBe(true);
      expect(out.map).toBe(zone);
      expect(out.message).toBe(
        'Elige una ficha, una luz o un objeto para moverlo con Mayús y las flechas.',
      );
    }
  });

  test('plain arrows announce the things on the cell', () => {
    const map = goblin(BLANK, 3, 2);
    const out = pressKey(pick({ tool: 'select' }, map), key('ArrowRight'));
    expect(out.message).toBe(
      'columna 4, fila 3: terreno normal; sin bordes; ficha «Goblin» (hostil, mediano)',
    );
  });
});

describe('props by keyboard', () => {
  const room = blankMap(6, 5);
  const withChest = placeProp(room, 'chest', { x: 1, y: 1 }, 0, () => 'c');
  const chest = { type: 'prop', id: 'c' } as const;
  const at = (
    settings: Partial<ToolSettings>,
    map = room,
    selection: EditorState['selection'] = null,
    cursor = { x: 2, y: 2 },
  ): EditorState => ({ ...state(cursor, settings, map), selection });

  test('J chooses the prop tool', () => {
    const out = pressKey(state(), key('j'));
    expect(out.settings.tool).toBe('prop');
    expect(out.message).toBe('Herramienta: Objetos.');
  });

  test('Enter puts the prop in hand on the cursor cell and picks it', () => {
    const out = pressKey(
      at({ tool: 'prop', prop: { propId: 'table', rotation: 90 } }),
      key('Enter'),
    );
    expect(out.map.props).toStrictEqual([
      { id: 'id-1', propId: 'table', x: 2, y: 2, rotation: 90 },
    ]);
    expect(out.selection).toEqual({ type: 'prop', id: 'id-1' });
    expect(out.message).toBe('Se ha puesto «Mesa» en la casilla.');
  });

  test('R turns the prop in hand in either case, and says so', () => {
    for (const letter of ['r', 'R']) {
      const out = pressKey(
        at({ tool: 'prop', prop: { propId: 'table', rotation: 0 } }),
        key(letter),
      );
      expect(out.handled).toBe(true);
      expect(out.settings.prop.rotation).toBe(90);
      expect(out.message).toBe('Objeto en la mano girado a 90°.');
    }
  });

  test('R turns the selected prop when the hand is empty', () => {
    const out = pressKey(at({ tool: 'select' }, withChest, chest), key('r'));
    expect(out.handled).toBe(true);
    expect(out.map.props?.[0]?.rotation).toBe(90);
    expect(out.message).toBe('«Cofre» girado a 90°.');
  });

  test('a letter other than R never turns the prop in hand or selected', () => {
    const held = pressKey(at({ tool: 'prop', prop: { propId: 'table', rotation: 0 } }), key('x'));
    expect(held.settings.prop.rotation).toBe(0);
    const picked = pressKey(at({ tool: 'select' }, withChest, chest), key('x'));
    expect(picked.map).toBe(withChest);
    expect(picked.handled).toBe(false);
  });

  test('R means nothing when there is no prop to turn', () => {
    const out = pressKey(state(), key('r'));
    expect(out.handled).toBe(false);
    expect(out.message).toBeNull();
  });

  test('Shift and an arrow move the selected prop and take the cursor along', () => {
    const out = pressKey(
      at({ tool: 'select' }, withChest, chest),
      key('ArrowRight', { shift: true }),
    );
    expect(out.map.props?.[0]).toMatchObject({ x: 2, y: 1 });
    expect(out.cursor).toEqual({ x: 2, y: 1 });
    expect(out.message).toBe('«Cofre» en la columna 3, fila 2.');
  });

  test('a prop that cannot move says why', () => {
    const out = pressKey(
      at({ tool: 'select' }, withChest, chest),
      key('ArrowLeft', { shift: true }),
    );
    expect(out.map.props?.[0]).toMatchObject({ x: 0, y: 1 });
    const stuck = pressKey(
      at(
        { tool: 'select' },
        placeProp(room, 'chest', { x: 0, y: 0 }, 0, () => 'c'),
        chest,
      ),
      key('ArrowLeft', { shift: true }),
    );
    expect(stuck.message).toBe('Ahí no cabe: se sale del plano.');
  });

  test('Delete removes the selected prop by its name', () => {
    const out = pressKey(at({ tool: 'select' }, withChest, chest), key('Delete'));
    expect(out.map.props).toBeUndefined();
    expect(out.message).toBe('Se ha borrado «Cofre»; Ctrl+Z lo devuelve.');
  });
});
