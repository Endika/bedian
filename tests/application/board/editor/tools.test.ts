import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../../src/application/board/editor/blankMap';
import { placeLight } from '../../../../src/application/board/editor/commands/lights';
import { placeProp } from '../../../../src/application/board/editor/commands/props';
import { placeToken } from '../../../../src/application/board/editor/commands/tokens';
import { createZone } from '../../../../src/application/board/editor/commands/zones';
import {
  applyToolAt,
  DEFAULT_SETTINGS,
  dragsPieces,
  EMPTY_HAND_MESSAGE,
  edgeOfTool,
  heldProp,
  isEdgeTool,
  isEntityTool,
  moveBlockedMessage,
  moveSelection,
  NAMELESS_TOKEN_MESSAGE,
  paintAmbienceWith,
  paintCellWith,
  paintEdgeWith,
  paintsAlongStroke,
  paintTerrainWith,
  placementMessage,
  propProblemMessage,
  removeSelection,
  TOOL_GROUPS,
  TOOL_LABELS,
  TOOL_ORDER,
  type ToolSettings,
  turnProp,
} from '../../../../src/application/board/editor/tools';
import { NO_EDGE } from '../../../../src/domain/board/edges';
import { placed, withProps } from '../../../domain/board/propFixtures';

describe('tools', () => {
  test('every tool has a label and a place in the palette', () => {
    expect([...TOOL_ORDER].sort()).toEqual(Object.keys(TOOL_LABELS).sort());
  });

  test('the groups of the rail hold every tool once, in the order of the palette', () => {
    expect(TOOL_GROUPS.map(({ label }) => label)).toEqual(['Elegir', 'Trazar', 'Pintar', 'Poner']);
    expect(TOOL_GROUPS.flatMap(({ tools }) => tools)).toEqual(TOOL_ORDER);
    expect(
      TOOL_GROUPS.find(({ label }) => label === 'Trazar')?.tools.every(
        (tool) => isEdgeTool(tool) || tool === 'shape',
      ),
    ).toBe(true);
  });

  test('edge tools lay their edge; the door ones take the door state', () => {
    const settings = { ...DEFAULT_SETTINGS, doorState: 'open' as const };
    expect(edgeOfTool({ ...settings, tool: 'wall' })).toEqual({ kind: 'wall' });
    expect(edgeOfTool({ ...settings, tool: 'window' })).toEqual({ kind: 'window' });
    expect(edgeOfTool({ ...settings, tool: 'door' })).toEqual({ kind: 'door', state: 'open' });
    expect(edgeOfTool({ ...settings, tool: 'secretDoor' })).toEqual({
      kind: 'secretDoor',
      state: 'open',
    });
    expect(edgeOfTool({ ...settings, tool: 'eraser' })).toBe(NO_EDGE);
  });

  test('the tools that are not edge tools are the terrain and the ones for things', () => {
    expect(TOOL_ORDER.filter((tool) => !isEdgeTool(tool))).toEqual([
      'select',
      'shape',
      'terrain',
      'floor',
      'zone',
      'ambience',
      'light',
      'token',
      'prop',
    ]);
    expect(TOOL_ORDER.filter(isEntityTool)).toEqual(['select', 'zone', 'light', 'token', 'prop']);
    expect(isEntityTool('shape')).toBe(false);
    expect(isEdgeTool('shape')).toBe(false);
  });

  test('paintEdgeWith and paintTerrainWith apply the settings', () => {
    const map = blankMap(5, 5);
    const wall = paintEdgeWith(map, DEFAULT_SETTINGS, { axis: 'vertical', index: 3 });
    expect(wall.edges.vertical[3]).toEqual({ kind: 'wall' });
    const water = paintTerrainWith(
      map,
      { ...DEFAULT_SETTINGS, terrain: 'water', brush: 3 },
      { x: 2, y: 2 },
    );
    expect(water.terrain.filter((t) => t === 'water')).toHaveLength(9);
  });

  test('the ambience tool starts on water, medium, painting', () => {
    expect(DEFAULT_SETTINGS.ambienceKind).toBe('water');
    expect(DEFAULT_SETTINGS.ambienceIntensity).toBe(2);
    expect(DEFAULT_SETTINGS.ambienceMode).toBe('paint');
    expect(TOOL_LABELS.ambience).toBe('Ambiente');
  });

  test('paintAmbienceWith paints the brush at the kind and strength, or erases the kind', () => {
    const map = blankMap(5, 5);
    const settings = {
      ...DEFAULT_SETTINGS,
      tool: 'ambience' as const,
      ambienceKind: 'rain' as const,
      ambienceIntensity: 3,
      brush: 3 as const,
    };
    const painted = paintAmbienceWith(map, settings, { x: 0, y: 0 });
    expect(painted.ambience).toEqual([
      { id: 'rain-3', kind: 'rain', intensity: 3, cells: [0, 1, 5, 6] },
    ]);
    const erased = paintAmbienceWith(
      painted,
      { ...settings, ambienceMode: 'erase', brush: 1 },
      { x: 1, y: 1 },
    );
    expect(erased.ambience[0]?.cells).toEqual([0, 1, 5]);
    const other = paintAmbienceWith(
      painted,
      { ...settings, ambienceMode: 'erase', ambienceKind: 'mist' },
      { x: 1, y: 1 },
    );
    expect(other).toBe(painted);
  });

  test('paintCellWith goes to the ambience for its tool and to the terrain for the rest', () => {
    const map = blankMap(5, 5);
    const ambience = paintCellWith(map, { ...DEFAULT_SETTINGS, tool: 'ambience' }, { x: 1, y: 1 });
    expect(ambience.ambience).toHaveLength(1);
    expect(ambience.terrain).toBe(map.terrain);
    const terrain = paintCellWith(
      map,
      { ...DEFAULT_SETTINGS, tool: 'terrain', terrain: 'water' },
      { x: 1, y: 1 },
    );
    expect(terrain.terrain[6]).toBe('water');
    expect(terrain.ambience).toBe(map.ambience);
  });
});

describe('the floor tool', () => {
  const lay = (over: Partial<ToolSettings> = {}) => ({
    ...DEFAULT_SETTINGS,
    tool: 'floor' as const,
    ...over,
  });

  test('is not a tool of things and is the one after terrain in the rail', () => {
    expect(isEntityTool('floor')).toBe(false);
    expect(TOOL_ORDER.indexOf('floor')).toBe(TOOL_ORDER.indexOf('terrain') + 1);
    expect(TOOL_LABELS.floor).toBe('Suelo');
    expect(DEFAULT_SETTINGS).toMatchObject({ material: 'stone', floorMode: 'brush' });
  });

  test('paintCellWith lays the material under the brush and the rule it brings', () => {
    const map = blankMap(5, 5);
    const one = paintCellWith(map, lay({ material: 'mud' }), { x: 1, y: 1 });
    expect(one.floor[6]).toBe('mud');
    expect(one.terrain[6]).toBe('difficult');
    expect(one.ambience).toBe(map.ambience);
    const nine = paintCellWith(map, lay({ material: 'grass', brush: 3 }), { x: 2, y: 2 });
    expect(nine.floor.filter((m) => m === 'grass')).toHaveLength(9);
  });

  test('in fill mode it floods the area that joins the cell', () => {
    const map = blankMap(5, 5);
    const filled = paintCellWith(map, lay({ material: 'sand', floorMode: 'fill', brush: 3 }), {
      x: 0,
      y: 0,
    });
    expect(filled.floor.every((m) => m === 'sand')).toBe(true);
  });

  test('with no material it takes the material away', () => {
    const map = paintCellWith(blankMap(5, 5), lay({ material: 'grass' }), { x: 0, y: 0 });
    const bare = paintCellWith(map, lay({ material: null }), { x: 0, y: 0 });
    expect(bare.floor[0]).toBeNull();
  });

  test('a stroke goes on painting as the pointer moves, unless it fills', () => {
    expect(paintsAlongStroke(lay())).toBe(true);
    expect(paintsAlongStroke(lay({ floorMode: 'fill' }))).toBe(false);
    expect(paintsAlongStroke({ ...DEFAULT_SETTINGS, tool: 'terrain', floorMode: 'fill' })).toBe(
      true,
    );
  });
});

const ids = () => {
  let n = 0;
  return () => `new-${++n}`;
};
const using = (over: Partial<ToolSettings>): ToolSettings => ({ ...DEFAULT_SETTINGS, ...over });
const generic = (name: string, over: Partial<ToolSettings['token']> = {}) => ({
  ...DEFAULT_SETTINGS.token,
  name,
  ...over,
});

describe('the zone tool', () => {
  const settings = using({ tool: 'zone' });
  test('starts a zone of the chosen kind, named by its number, and picks it', () => {
    const out = applyToolAt(
      blankMap(6, 6),
      using({ tool: 'zone', zoneKind: 'secret' }),
      { x: 2, y: 1 },
      null,
      ids(),
    );
    expect(out.map.zones).toStrictEqual([
      { id: 'new-1', kind: 'secret', name: 'Secreto 1', dc: null, skillId: null, cells: [8] },
    ]);
    expect(out.selection).toEqual({ type: 'zone', id: 'new-1' });
    expect(out.message).toBe('Zona «Secreto 1» creada.');
  });

  test('with a zone picked, adds the cell to it', () => {
    const first = applyToolAt(blankMap(6, 6), settings, { x: 0, y: 0 }, null, ids());
    const second = applyToolAt(first.map, settings, { x: 1, y: 0 }, first.selection, ids());
    expect(second.map.zones).toHaveLength(1);
    expect(second.map.zones[0]?.cells).toEqual([0, 1]);
    expect(second.selection).toEqual({ type: 'zone', id: 'new-1' });
    expect(second.message).toBe('Casilla añadida a «Trampa 1».');
  });

  test('with something else picked, starts a new zone', () => {
    const map = placeToken(blankMap(6, 6), {
      id: 't',
      x: 3,
      y: 3,
      category: 'medium',
      label: 'X',
      kind: 'npc',
      side: 'foe',
      hidden: false,
      monsterId: null,
    });
    const out = applyToolAt(map, settings, { x: 0, y: 0 }, { type: 'token', id: 't' }, ids());
    expect(out.selection).toEqual({ type: 'zone', id: 'new-1' });
  });

  test('works on the picked zone whatever its place in the list', () => {
    const two = createZone(
      createZone(blankMap(6, 6), { id: 'a', kind: 'area', name: 'Sala', cells: [0] }),
      { id: 'b', kind: 'trap', name: 'Foso', cells: [7] },
    );
    const pick = { type: 'zone', id: 'b' } as const;
    const added = applyToolAt(two, settings, { x: 2, y: 0 }, pick, ids());
    expect(added.map.zones.map((z) => z.cells)).toEqual([[0], [2, 7]]);
    const erase = using({ tool: 'zone', zoneMode: 'erase' });
    const gone = applyToolAt(two, erase, { x: 1, y: 1 }, pick, ids());
    expect(gone.map.zones.map((z) => z.id)).toEqual(['a']);
    expect(gone.selection).toBeNull();
    expect(gone.message).toBe('Se ha borrado la zona «Foso»: se quedó sin casillas.');
  });

  test('a light that shares its id with a zone is not that zone', () => {
    const map = createZone(blankMap(6, 6), { id: 'z', kind: 'area', name: 'Sala', cells: [0] });
    const out = applyToolAt(map, settings, { x: 1, y: 0 }, { type: 'light', id: 'z' }, ids());
    expect(out.map.zones).toHaveLength(2);
    expect(out.map.zones[0]?.cells).toEqual([0]);
  });

  test('in erase mode takes the cell from the picked zone and drops the pick when it is gone', () => {
    const erase = using({ tool: 'zone', zoneMode: 'erase' });
    let map = createZone(blankMap(6, 6), { id: 'z', kind: 'area', name: 'Sala', cells: [0, 1] });
    const pick = { type: 'zone', id: 'z' } as const;
    const first = applyToolAt(map, erase, { x: 0, y: 0 }, pick, ids());
    expect(first.map.zones[0]?.cells).toEqual([1]);
    expect(first.selection).toEqual(pick);
    expect(first.message).toBe('Casilla quitada de «Sala».');
    map = first.map;
    const last = applyToolAt(map, erase, { x: 1, y: 0 }, pick, ids());
    expect(last.map.zones).toEqual([]);
    expect(last.selection).toBeNull();
    expect(last.message).toBe('Se ha borrado la zona «Sala»: se quedó sin casillas.');
  });

  test('in erase mode with no zone picked asks for one and changes nothing', () => {
    const map = blankMap(6, 6);
    const out = applyToolAt(
      map,
      using({ tool: 'zone', zoneMode: 'erase' }),
      { x: 0, y: 0 },
      null,
      ids(),
    );
    expect(out.map).toBe(map);
    expect(out.message).toBe('Elige una zona para quitarle casillas.');
    const other = applyToolAt(
      map,
      using({ tool: 'zone', zoneMode: 'erase' }),
      { x: 0, y: 0 },
      { type: 'zone', id: 'gone' },
      ids(),
    );
    expect(other.message).toBe('Elige una zona para quitarle casillas.');
  });
});

describe('the light tool', () => {
  const settings = using({ tool: 'light' });
  test('places the chosen preset on an empty cell and picks it', () => {
    const out = applyToolAt(
      blankMap(6, 6),
      using({ tool: 'light', presetId: 'candle' }),
      { x: 4, y: 2 },
      null,
      ids(),
    );
    expect(out.map.lights).toStrictEqual([
      {
        id: 'new-1',
        x: 4,
        y: 2,
        brightFeet: 5,
        dimFeet: 5,
        color: '#ffe08a',
        flicker: 'torch',
        tokenId: null,
      },
    ]);
    expect(out.selection).toEqual({ type: 'light', id: 'new-1' });
    expect(out.message).toBe('Se ha puesto «Vela» en la casilla.');
  });

  test('picks the light by its id, not its place in the list', () => {
    const next = ids();
    const first = applyToolAt(blankMap(6, 6), settings, { x: 0, y: 0 }, null, next);
    const second = applyToolAt(first.map, settings, { x: 1, y: 0 }, null, next);
    expect(second.selection).toEqual({ type: 'light', id: 'new-2' });
  });

  test('picks the light that is already there instead of placing another', () => {
    const first = applyToolAt(blankMap(6, 6), settings, { x: 0, y: 0 }, null, ids());
    const again = applyToolAt(first.map, settings, { x: 0, y: 0 }, null, ids());
    expect(again.map).toBe(first.map);
    expect(again.selection).toEqual({ type: 'light', id: 'new-1' });
    expect(again.message).toBe('Luz elegida.');
  });

  test('places a light on a cell that only has a token or a zone', () => {
    let map = createZone(blankMap(6, 6), { id: 'z', kind: 'area', name: 'S', cells: [0] });
    map = placeToken(map, {
      id: 't',
      x: 3,
      y: 3,
      category: 'medium',
      label: 'X',
      kind: 'npc',
      side: 'foe',
      hidden: false,
      monsterId: null,
    });
    for (const cell of [
      { x: 0, y: 0 },
      { x: 3, y: 3 },
    ]) {
      const out = applyToolAt(map, settings, cell, null, ids());
      expect(out.map.lights).toHaveLength(1);
      expect(out.selection).toEqual({ type: 'light', id: 'new-1' });
    }
  });

  test('falls back to the first preset when the chosen one is unknown', () => {
    const out = applyToolAt(
      blankMap(6, 6),
      using({ tool: 'light', presetId: 'nope' }),
      { x: 0, y: 0 },
      null,
      ids(),
    );
    expect(out.map.lights[0]).toMatchObject({ brightFeet: 20, dimFeet: 20, flicker: 'torch' });
  });
});

describe('the token tool', () => {
  const settings = (name: string, over: Partial<ToolSettings['token']> = {}) =>
    using({ tool: 'token', token: generic(name, over) });

  test('places a generic token as an npc with the chosen side, size and hidden flag', () => {
    const out = applyToolAt(
      blankMap(6, 6),
      settings('Guardia', { category: 'large', side: 'neutral', hidden: true }),
      { x: 1, y: 2 },
      null,
      ids(),
    );
    expect(out.map.tokens).toStrictEqual([
      {
        id: 'new-1',
        x: 1,
        y: 2,
        size: 2,
        category: 'large',
        label: 'Guardia',
        kind: 'npc',
        side: 'neutral',
        hidden: true,
        monsterId: null,
        ownerId: null,
      },
    ]);
    expect(out.selection).toEqual({ type: 'token', id: 'new-1' });
    expect(out.message).toBe('Se ha puesto «Guardia», grande, en la casilla.');
  });

  test('a token from the compendium is a monster', () => {
    const out = applyToolAt(
      blankMap(6, 6),
      settings('Goblin', { source: 'compendium' }),
      { x: 0, y: 0 },
      null,
      ids(),
    );
    expect(out.map.tokens[0]?.kind).toBe('monster');
  });

  test('places a token on a cell that only has a light or a zone', () => {
    let map = createZone(blankMap(6, 6), { id: 'z', kind: 'area', name: 'S', cells: [0] });
    map = placeLight(map, {
      id: 'l0',
      x: 2,
      y: 2,
      brightFeet: 5,
      dimFeet: 5,
      color: '#ffffff',
      flicker: 'none',
    });
    for (const cell of [
      { x: 0, y: 0 },
      { x: 2, y: 2 },
    ]) {
      const out = applyToolAt(map, settings('Guardia'), cell, null, ids());
      expect(out.map.tokens).toHaveLength(1);
      expect(out.selection).toEqual({ type: 'token', id: 'new-1' });
    }
  });

  test('keeps the monster of the compendium and drops it for a generic token', () => {
    const place = (source: 'compendium' | 'generic') =>
      applyToolAt(
        blankMap(6, 6),
        settings('Goblin', { source, monsterId: 'goblin' }),
        { x: 0, y: 0 },
        null,
        ids(),
      ).map.tokens[0];
    expect(place('compendium')).toMatchObject({ kind: 'monster', monsterId: 'goblin' });
    expect(place('generic')).toMatchObject({ kind: 'npc', monsterId: null });
  });

  test('picks the token that is there instead of placing another', () => {
    const first = applyToolAt(blankMap(6, 6), settings('A'), { x: 0, y: 0 }, null, ids());
    const again = applyToolAt(first.map, settings('B'), { x: 0, y: 0 }, null, ids());
    expect(again.map).toBe(first.map);
    expect(again.selection).toEqual({ type: 'token', id: 'new-1' });
    expect(again.message).toBe('Ficha elegida.');
  });

  test('without a name it asks for one', () => {
    const map = blankMap(6, 6);
    for (const name of ['', '   ']) {
      const out = applyToolAt(map, settings(name), { x: 0, y: 0 }, null, ids());
      expect(out.map).toBe(map);
      expect(out.message).toBe(NAMELESS_TOKEN_MESSAGE);
    }
  });

  test('says why a token does not fit: off the map or on another token', () => {
    const map = blankMap(6, 6);
    const off = applyToolAt(
      map,
      settings('G', { category: 'gargantuan' }),
      { x: 3, y: 0 },
      null,
      ids(),
    );
    expect(off.map).toBe(map);
    expect(off.message).toBe('Ahí no cabe: se sale del plano.');
    const fits = applyToolAt(
      map,
      settings('G', { category: 'gargantuan' }),
      { x: 2, y: 2 },
      null,
      ids(),
    );
    expect(fits.map.tokens).toHaveLength(1);
    const over = applyToolAt(
      fits.map,
      settings('H', { category: 'large' }),
      { x: 1, y: 1 },
      null,
      ids(),
    );
    expect(over.map).toBe(fits.map);
    expect(over.message).toBe('Ahí no cabe: ya hay otra ficha.');
    expect(over.selection).toBeNull();
  });

  test('an invalid name is refused with a message and the pick stays', () => {
    const pick = { type: 'zone', id: 'z' } as const;
    const out = applyToolAt(blankMap(6, 6), settings('a'.repeat(41)), { x: 0, y: 0 }, pick, ids());
    expect(out.message).toBe('Esa ficha no es válida: revisa su nombre.');
    expect(out.selection).toBe(pick);
  });
});

describe('the select tool', () => {
  const settings = using({ tool: 'select' });
  const map = placeToken(
    createZone(blankMap(6, 6), { id: 'z', kind: 'area', name: 'Sala', cells: [0, 1] }),
    {
      id: 't',
      x: 0,
      y: 0,
      category: 'medium',
      label: 'X',
      kind: 'npc',
      side: 'foe',
      hidden: false,
      monsterId: null,
    },
  );

  test('picks what is on the cell, topmost first, cycling or keeping what is picked', () => {
    const first = applyToolAt(map, settings, { x: 0, y: 0 }, null, ids());
    expect(first.selection).toEqual({ type: 'token', id: 't' });
    expect(first.message).toBe('Se ha elegido la ficha «X».');
    const next = applyToolAt(map, settings, { x: 0, y: 0 }, first.selection, ids());
    expect(next.selection).toEqual({ type: 'zone', id: 'z' });
    const still = applyToolAt(map, settings, { x: 0, y: 0 }, first.selection, ids(), 'keep');
    expect(still.selection).toEqual({ type: 'token', id: 't' });
  });

  test('on an empty cell drops the pick and says so', () => {
    const out = applyToolAt(map, settings, { x: 5, y: 5 }, { type: 'zone', id: 'z' }, ids());
    expect(out.selection).toBeNull();
    expect(out.message).toBe('No hay nada en esa casilla.');
    expect(out.map).toBe(map);
  });
});

describe('removeSelection and moveSelection', () => {
  const base = placeLight(
    placeToken(createZone(blankMap(6, 6), { id: 'z', kind: 'area', name: 'S', cells: [0] }), {
      id: 't',
      x: 3,
      y: 3,
      category: 'medium',
      label: 'X',
      kind: 'npc',
      side: 'foe',
      hidden: false,
      monsterId: null,
    }),
    { id: 'l0', x: 1, y: 1, brightFeet: 5, dimFeet: 5, color: '#ffffff', flicker: 'none' },
  );

  test('remove takes away a zone, a light or a token', () => {
    expect(removeSelection(base, { type: 'zone', id: 'z' }).zones).toEqual([]);
    expect(removeSelection(base, { type: 'light', id: 'l0' }).lights).toEqual([]);
    expect(removeSelection(base, { type: 'token', id: 't' }).tokens).toEqual([]);
  });

  test('move shifts a token or a light and leaves a zone', () => {
    expect(moveSelection(base, { type: 'token', id: 't' }, { x: 4, y: 4 }).tokens[0]).toMatchObject(
      { x: 4, y: 4 },
    );
    expect(
      moveSelection(base, { type: 'light', id: 'l0' }, { x: 2, y: 2 }).lights[0],
    ).toMatchObject({ x: 2, y: 2 });
    expect(moveSelection(base, { type: 'zone', id: 'z' }, { x: 2, y: 2 })).toBe(base);
    expect(moveSelection(base, { type: 'zone', id: 'l0' }, { x: 2, y: 2 })).toBe(base);
  });

  test('moveBlockedMessage says why', () => {
    const token = { type: 'token', id: 't' } as const;
    const light = { type: 'light', id: 'l0' } as const;
    expect(moveBlockedMessage(base, token, { x: 6, y: 3 })).toBe('Ahí no cabe: se sale del plano.');
    expect(moveBlockedMessage(base, token, { x: 3, y: 3 })).toBe('');
    expect(moveBlockedMessage(base, light, { x: -1, y: 1 })).toBe(
      'Ahí no cabe: se sale del plano.',
    );
    expect(moveBlockedMessage(base, light, { x: 1, y: 1 })).toBe('');
    expect(moveBlockedMessage(base, light, { x: 1, y: 9 })).toBe('Ahí no cabe: se sale del plano.');
    expect(moveBlockedMessage(base, light, { x: 9, y: 1 })).toBe('Ahí no cabe: se sale del plano.');
    const twin = placeLight(base, {
      id: 'l1',
      x: 2,
      y: 1,
      brightFeet: 5,
      dimFeet: 5,
      color: '#ffffff',
      flicker: 'none',
    });
    expect(moveBlockedMessage(twin, light, { x: 2, y: 1 })).toBe('Ahí ya hay otra luz.');
    const carried = {
      ...twin,
      tokens: twin.tokens,
      lights: twin.lights.map((l) => (l.id === 'l0' ? { ...l, tokenId: 't' } : l)),
    };
    expect(moveBlockedMessage(carried, light, { x: 4, y: 4 })).toBe(
      'Esa luz va con su ficha: mueve la ficha.',
    );
    const crowded = placeToken(base, {
      id: 'u',
      x: 4,
      y: 3,
      category: 'medium',
      label: 'U',
      kind: 'npc',
      side: 'foe',
      hidden: false,
      monsterId: null,
    });
    expect(moveBlockedMessage(crowded, token, { x: 4, y: 3 })).toBe(
      'Ahí no cabe: ya hay otra ficha.',
    );
  });

  test('placementMessage words each problem', () => {
    expect(placementMessage('outside')).toBe('Ahí no cabe: se sale del plano.');
    expect(placementMessage('overlap')).toBe('Ahí no cabe: ya hay otra ficha.');
  });
});

describe('the prop tool', () => {
  const hand = (propId: string | null, rotation: 0 | 90 | 180 | 270 = 0) =>
    using({ tool: 'prop', prop: { propId, rotation } });
  const room = blankMap(6, 6);

  test('places the prop in hand with its top left cell on the cell, and picks it', () => {
    const out = applyToolAt(room, hand('sarcophagus', 90), { x: 2, y: 3 }, null, ids());
    expect(out.map.props).toStrictEqual([
      { id: 'new-1', propId: 'sarcophagus', x: 2, y: 3, rotation: 90 },
    ]);
    expect(out.selection).toEqual({ type: 'prop', id: 'new-1' });
    expect(out.message).toBe('Se ha puesto «Sarcófago» en la casilla.');
  });

  test('picks the prop on the cell even when a light is stacked below it in the list', () => {
    const lit = placeLight(withProps(room, [placed('chest', 1, 1, 0, 'c')]), {
      id: 'l',
      x: 1,
      y: 1,
      brightFeet: 5,
      dimFeet: 5,
      color: '#ffffff',
      flicker: 'none',
    });
    const out = applyToolAt(lit, hand(null), { x: 1, y: 1 }, null, ids());
    expect(out.selection).toEqual({ type: 'prop', id: 'c' });
    expect(out.message).toBe('Objeto elegido.');
  });

  test('asks for a prop when the hand is empty, and keeps what was picked', () => {
    const picked = { type: 'zone', id: 'z' } as const;
    const out = applyToolAt(room, hand(null), { x: 0, y: 0 }, picked, ids());
    expect(out.map).toBe(room);
    expect(out.selection).toBe(picked);
    expect(out.message).toBe(EMPTY_HAND_MESSAGE);
  });

  test('picks the prop that is on the cell, with the hand empty or full', () => {
    const map = withProps(room, [placed('chest', 1, 1, 0, 'c')]);
    for (const settings of [hand(null), hand('chest')]) {
      const out = applyToolAt(map, settings, { x: 1, y: 1 }, null, ids());
      expect(out.map).toBe(map);
      expect(out.selection).toEqual({ type: 'prop', id: 'c' });
      expect(out.message).toBe('Objeto elegido.');
    }
  });

  test('says why it does not fit and changes nothing', () => {
    const picked = { type: 'light', id: 'l' } as const;
    const outside = applyToolAt(room, hand('sarcophagus'), { x: 0, y: 5 }, picked, ids());
    expect(outside.map).toBe(room);
    expect(outside.selection).toBe(picked);
    expect(outside.message).toBe('Ahí no cabe: se sale del plano.');
    const map = withProps(room, [placed('chest', 1, 2, 0, 'c')]);
    const over = applyToolAt(map, hand('sarcophagus'), { x: 1, y: 1 }, null, ids());
    expect(over.map).toBe(map);
    expect(over.message).toBe('Ahí no cabe: ya hay otro objeto.');
  });

  test('has a reason for each problem', () => {
    expect(propProblemMessage('unknown')).toBe('Ahí no cabe: ese objeto no existe.');
    expect(propProblemMessage('out_of_bounds')).toBe('Ahí no cabe: se sale del plano.');
    expect(propProblemMessage('overlap')).toBe('Ahí no cabe: ya hay otro objeto.');
    expect(propProblemMessage('too_many')).toBe(
      'Ahí no cabe: el mapa ya tiene el máximo de objetos.',
    );
  });

  test('puts the select tool and the prop tool with an empty hand in charge of dragging', () => {
    expect(dragsPieces(using({ tool: 'select' }))).toBe(true);
    expect(dragsPieces(hand(null))).toBe(true);
    expect(dragsPieces(hand('chest'))).toBe(false);
    expect(dragsPieces(using({ tool: 'light' }))).toBe(false);
  });

  test('holds a prop only with the prop tool and something in hand', () => {
    expect(heldProp(hand('chest', 180))).toStrictEqual({ propId: 'chest', rotation: 180 });
    expect(heldProp(hand(null))).toBeNull();
    expect(heldProp({ ...hand('chest'), tool: 'select' })).toBeNull();
  });
});

describe('turning props', () => {
  const room = blankMap(6, 6);
  const map = withProps(room, [placed('sarcophagus', 1, 1, 0, 'a')]);
  const inHand = using({ tool: 'prop', prop: { propId: 'chest', rotation: 270 } });

  test('turns the prop in hand a quarter, round to the start, and leaves the map', () => {
    const out = turnProp(map, inHand, { type: 'prop', id: 'a' });
    expect(out?.settings.prop).toStrictEqual({ propId: 'chest', rotation: 0 });
    expect(out?.map).toBe(map);
    expect(out?.message).toBe('Objeto en la mano girado a 0°.');
    expect(
      turnProp(map, using({ tool: 'prop', prop: { propId: 'chest', rotation: 0 } }), null)?.message,
    ).toBe('Objeto en la mano girado a 90°.');
  });

  test('turns the selected prop when there is nothing in hand', () => {
    for (const settings of [DEFAULT_SETTINGS, using({ tool: 'prop' })]) {
      const out = turnProp(map, settings, { type: 'prop', id: 'a' });
      expect(out?.map.props?.[0]?.rotation).toBe(90);
      expect(out?.settings).toBe(settings);
      expect(out?.message).toBe('«Sarcófago» girado a 90°.');
    }
  });

  test('says when the selected prop does not fit turned', () => {
    const edge = withProps(room, [placed('sarcophagus', 5, 0, 0, 'a')]);
    const out = turnProp(edge, DEFAULT_SETTINGS, { type: 'prop', id: 'a' });
    expect(out?.map).toBe(edge);
    expect(out?.message).toBe('«Sarcófago» no cabe girado.');
  });

  test('has nothing to turn without a prop in hand or selected', () => {
    expect(turnProp(map, DEFAULT_SETTINGS, null)).toBeNull();
    expect(turnProp(map, DEFAULT_SETTINGS, { type: 'zone', id: 'a' })).toBeNull();
    expect(turnProp(map, using({ tool: 'prop' }), null)).toBeNull();
  });

  test('the prop in hand is for the prop tool only', () => {
    const select = { ...inHand, tool: 'select' as const };
    expect(turnProp(map, select, { type: 'prop', id: 'a' })?.map.props?.[0]?.rotation).toBe(90);
  });
});

describe('props and the selection', () => {
  const room = blankMap(6, 6);
  const map = placeProp(room, 'sarcophagus', { x: 1, y: 1 }, 0, () => 'a');
  const prop = { type: 'prop', id: 'a' } as const;

  test('moveSelection does not treat a zone sharing a prop id as that prop', () => {
    expect(moveSelection(map, { type: 'zone', id: 'a' }, { x: 3, y: 3 })).toBe(map);
  });

  test('removeSelection takes the prop away and moveSelection shifts it', () => {
    expect(removeSelection(map, prop).props).toBeUndefined();
    expect(moveSelection(map, prop, { x: 3, y: 3 }).props?.[0]).toMatchObject({ x: 3, y: 3 });
  });

  test('moveBlockedMessage says why a prop stays, and nothing when it would not move', () => {
    expect(moveBlockedMessage(map, prop, { x: 1, y: 5 })).toBe('Ahí no cabe: se sale del plano.');
    expect(moveBlockedMessage(map, prop, { x: 1, y: 1 })).toBe('');
    const crowded = withProps(map, [...(map.props ?? []), placed('chest', 4, 4, 0, 'b')]);
    expect(moveBlockedMessage(crowded, prop, { x: 4, y: 3 })).toBe(
      'Ahí no cabe: ya hay otro objeto.',
    );
  });
});
