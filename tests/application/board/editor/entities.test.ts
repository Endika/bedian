import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../../src/application/board/editor/blankMap';
import { placeLight } from '../../../../src/application/board/editor/commands/lights';
import { placeToken } from '../../../../src/application/board/editor/commands/tokens';
import { createZone } from '../../../../src/application/board/editor/commands/zones';
import {
  anchorOf,
  CATEGORY_LABELS,
  entitiesAt,
  isNewZone,
  LIGHT_PRESETS,
  lightPresetText,
  nextNumberedZoneName,
  nextZoneName,
  PLACEABLE_SIDES,
  pickAt,
  pickedMessage,
  SIDE_LABELS,
  sameSelection,
  selectionExists,
  selectionName,
  ZONE_KIND_LABELS,
  ZONE_KINDS,
} from '../../../../src/application/board/editor/entities';
import { SIZE_CATEGORIES, TOKEN_SIDES } from '../../../../src/domain/board/GridMap';
import { placed, withProps } from '../../../domain/board/propFixtures';

const crowded = () => {
  let map = blankMap(8, 6);
  map = createZone(map, { id: 'a', kind: 'trap', name: 'Trampa 1', cells: [9, 10] });
  map = createZone(map, { id: 'b', kind: 'area', name: 'Sala', cells: [9] });
  map = placeLight(map, {
    id: 'l0',
    x: 1,
    y: 1,
    brightFeet: 5,
    dimFeet: 5,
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
    hidden: false,
    monsterId: null,
  });
  return map;
};

describe('sameSelection', () => {
  test('compares the kind and the id or index', () => {
    expect(sameSelection(null, null)).toBe(true);
    expect(sameSelection(null, { type: 'zone', id: 'a' })).toBe(false);
    expect(sameSelection({ type: 'zone', id: 'a' }, null)).toBe(false);
    expect(sameSelection({ type: 'zone', id: 'a' }, { type: 'zone', id: 'a' })).toBe(true);
    expect(sameSelection({ type: 'zone', id: 'a' }, { type: 'zone', id: 'b' })).toBe(false);
    expect(sameSelection({ type: 'zone', id: 'a' }, { type: 'token', id: 'a' })).toBe(false);
    expect(sameSelection({ type: 'token', id: 'a' }, { type: 'light', id: 'l0' })).toBe(false);
    expect(sameSelection({ type: 'light', id: 'l1' }, { type: 'light', id: 'l1' })).toBe(true);
    expect(sameSelection({ type: 'light', id: 'l1' }, { type: 'light', id: 'l0' })).toBe(false);
    expect(sameSelection({ type: 'light', id: 'l0' }, { type: 'zone', id: '0' })).toBe(false);
  });
});

describe('isNewZone', () => {
  const before = crowded();
  test('is true for a zone the map before did not have', () => {
    expect(isNewZone(before, { type: 'zone', id: 'fresh' })).toBe(true);
  });
  test('is false for a zone the map already had', () => {
    expect(isNewZone(before, { type: 'zone', id: 'a' })).toBe(false);
  });
  test('is false for a light, a token or nothing, even if they are not on the map', () => {
    expect(isNewZone(before, { type: 'light', id: 'fresh' })).toBe(false);
    expect(isNewZone(before, { type: 'token', id: 'fresh' })).toBe(false);
    expect(isNewZone(before, null)).toBe(false);
  });
});

describe('anchorOf', () => {
  test('is the cell of the piece, and the first of a zone', () => {
    const map = withProps(
      createZone(crowded(), { id: 'c', kind: 'area', name: 'Pozo', cells: [21] }),
      [placed('table', 5, 4, 0, 'other'), placed('table', 3, 4, 0, 'desk')],
    );
    const lit = placeLight(map, {
      id: 'far',
      x: 6,
      y: 2,
      brightFeet: 5,
      dimFeet: 5,
      color: '#ffffff',
      flicker: 'none',
    });
    expect(anchorOf(lit, { type: 'zone', id: 'c' })).toEqual({ x: 5, y: 2 });
    expect(anchorOf(lit, { type: 'light', id: 'far' })).toEqual({ x: 6, y: 2 });
    expect(anchorOf(lit, { type: 'prop', id: 'desk' })).toEqual({ x: 3, y: 4 });
    expect(anchorOf(lit, { type: 'token', id: 't' })).toEqual({ x: 1, y: 1 });
  });
});

describe('selectionExists', () => {
  const map = crowded();
  test('is true for what is on the map', () => {
    expect(selectionExists(map, { type: 'zone', id: 'a' })).toBe(true);
    expect(selectionExists(map, { type: 'token', id: 't' })).toBe(true);
    expect(selectionExists(map, { type: 'light', id: 'l0' })).toBe(true);
  });
  test('looks through every light and token', () => {
    const light = { brightFeet: 5, dimFeet: 5, color: '#ffffff', flicker: 'none' as const };
    const token = {
      category: 'medium' as const,
      label: 'Ogro',
      kind: 'monster' as const,
      side: 'foe' as const,
      hidden: false,
      monsterId: null,
    };
    let many = placeLight(map, { ...light, id: 'l2', x: 5, y: 5 });
    many = placeToken(many, { ...token, id: 't2', x: 6, y: 4 });
    for (const id of ['l0', 'l2']) expect(selectionExists(many, { type: 'light', id })).toBe(true);
    for (const id of ['t', 't2']) expect(selectionExists(many, { type: 'token', id })).toBe(true);
  });
  test('is false for what is not', () => {
    expect(selectionExists(map, { type: 'zone', id: 'z' })).toBe(false);
    expect(selectionExists(map, { type: 'token', id: 'z' })).toBe(false);
    expect(selectionExists(map, { type: 'light', id: 'l1' })).toBe(false);
    expect(selectionExists(map, { type: 'light', id: 'lx1' })).toBe(false);
  });
});

describe('entitiesAt', () => {
  const map = crowded();
  test('lists the light, then tokens, then the zones: the order they are painted from the top', () => {
    expect(entitiesAt(map, { x: 1, y: 1 })).toEqual([
      { type: 'light', id: 'l0' },
      { type: 'token', id: 't' },
      { type: 'zone', id: 'a' },
      { type: 'zone', id: 'b' },
    ]);
  });
  test('a large token answers on all its cells and not beside them', () => {
    expect(entitiesAt(map, { x: 2, y: 2 }).map((e) => e.type)).toEqual(['token']);
    expect(entitiesAt(map, { x: 3, y: 1 })).toEqual([]);
    expect(entitiesAt(map, { x: 0, y: 1 })).toEqual([]);
    expect(entitiesAt(map, { x: 1, y: 3 })).toEqual([]);
    expect(entitiesAt(map, { x: 1, y: 0 })).toEqual([]);
  });
  test('zones answer on their cells only', () => {
    expect(entitiesAt(map, { x: 2, y: 1 })).toEqual([
      { type: 'token', id: 't' },
      { type: 'zone', id: 'a' },
    ]);
  });
});

describe('pickAt', () => {
  const map = crowded();
  const here = { x: 1, y: 1 };
  const light = { type: 'light', id: 'l0' } as const;
  const token = { type: 'token', id: 't' } as const;
  test('picks the topmost thing, or null on an empty cell', () => {
    expect(pickAt(map, here, null, 'next')).toEqual(light);
    expect(pickAt(map, { x: 7, y: 5 }, null, 'next')).toBeNull();
    expect(pickAt(map, { x: 7, y: 5 }, { type: 'zone', id: 'a' }, 'next')).toBeNull();
    expect(pickAt(map, { x: 7, y: 5 }, { type: 'zone', id: 'a' }, 'keep')).toBeNull();
  });
  test('next goes to the one below each time and wraps around', () => {
    const order = [];
    let current = null as ReturnType<typeof pickAt>;
    for (let n = 0; n < 5; n++) {
      current = pickAt(map, here, current, 'next');
      order.push(current);
    }
    expect(order).toEqual([
      light,
      token,
      { type: 'zone', id: 'a' },
      { type: 'zone', id: 'b' },
      light,
    ]);
  });
  test('a selection that is not on the cell starts from the top', () => {
    expect(pickAt(map, here, { type: 'zone', id: 'zzz' }, 'next')).toEqual(light);
    expect(pickAt(map, here, { type: 'zone', id: 'zzz' }, 'keep')).toEqual(light);
  });
  test('keep holds on to what is picked while it is there, so that it can be dragged', () => {
    expect(pickAt(map, here, token, 'keep')).toEqual(token);
    expect(pickAt(map, here, { type: 'zone', id: 'b' }, 'keep')).toEqual({ type: 'zone', id: 'b' });
  });
  test('a single thing stays picked when cycling', () => {
    expect(pickAt(map, { x: 2, y: 2 }, { type: 'token', id: 't' }, 'next')).toEqual({
      type: 'token',
      id: 't',
    });
  });
});

describe('selectionName', () => {
  const map = crowded();
  test('names a zone, a token and a light', () => {
    expect(selectionName(map, { type: 'zone', id: 'b' })).toBe('Sala');
    expect(selectionName(map, { type: 'token', id: 't' })).toBe('Ogro');
    expect(selectionName(map, { type: 'light', id: 'l0' })).toBe('Luz');
  });
  test('is empty for what is gone', () => {
    expect(selectionName(map, { type: 'zone', id: 'x' })).toBe('');
    expect(selectionName(map, { type: 'token', id: 'x' })).toBe('');
  });
});

describe('pickedMessage', () => {
  test('tells which zone, token or light was picked', () => {
    const map = crowded();
    expect(pickedMessage(map, { type: 'zone', id: 'b' })).toBe('Se ha elegido la zona «Sala».');
    expect(pickedMessage(map, { type: 'token', id: 't' })).toBe('Se ha elegido la ficha «Ogro».');
    expect(pickedMessage(map, { type: 'light', id: 'l0' })).toBe('Se ha elegido la luz.');
  });
});

describe('nextZoneName', () => {
  test('numbers each kind from 1 and skips the names taken', () => {
    const map = blankMap(5, 5);
    expect(nextZoneName(map, 'trap')).toBe('Trampa 1');
    const one = createZone(map, { id: 'a', kind: 'trap', name: 'Trampa 1', cells: [0] });
    expect(nextZoneName(one, 'trap')).toBe('Trampa 2');
    expect(nextZoneName(one, 'secret')).toBe('Secreto 1');
    const gap = createZone(one, { id: 'b', kind: 'trap', name: 'Trampa 3', cells: [1] });
    expect(nextZoneName(gap, 'trap')).toBe('Trampa 2');
  });

  test('numbers any label the same way', () => {
    const map = blankMap(5, 5);
    expect(nextNumberedZoneName(map, 'Puerta secreta')).toBe('Puerta secreta 1');
    const one = createZone(map, { id: 'a', kind: 'secret', name: 'Puerta secreta 1', cells: [0] });
    expect(nextNumberedZoneName(one, 'Puerta secreta')).toBe('Puerta secreta 2');
    expect(nextZoneName(one, 'secret')).toBe('Secreto 1');
  });
});

describe('the tables', () => {
  test('every kind of zone has a label and a different letter', () => {
    expect(ZONE_KINDS).toEqual(['trap', 'secret', 'trigger', 'area']);
    expect(Object.values(ZONE_KIND_LABELS)).toEqual([
      'Trampa',
      'Secreto',
      'Desencadenante',
      'Área',
    ]);
  });
  test('every side and size has a label, and the party is not placeable', () => {
    expect(Object.keys(SIDE_LABELS)).toEqual([...TOKEN_SIDES]);
    expect(Object.keys(CATEGORY_LABELS)).toEqual([...SIZE_CATEGORIES]);
    expect(PLACEABLE_SIDES).toEqual(['foe', 'neutral', 'ambient']);
  });
  test('the presets are the SRD ones', () => {
    expect(LIGHT_PRESETS.map(({ id, brightFeet, dimFeet }) => [id, brightFeet, dimFeet])).toEqual([
      ['torch', 20, 20],
      ['lantern', 30, 30],
      ['candle', 5, 5],
      ['light-spell', 20, 20],
    ]);
    expect(LIGHT_PRESETS.map((p) => p.label)).toEqual(['Antorcha', 'Linterna', 'Vela', 'Luz']);
    for (const preset of LIGHT_PRESETS) expect(preset.color).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('a light preset as its button says it', () => {
  const torch = LIGHT_PRESETS.find((preset) => preset.id === 'torch');
  test('is in metres at a table in metres', () => {
    expect(torch && lightPresetText(torch, 'm')).toBe('Antorcha 6/6 m');
  });
  test('is in feet at a table in feet', () => {
    expect(torch && lightPresetText(torch, 'ft')).toBe('Antorcha 20/20 pies');
  });
});

describe('props among the things of the editor', () => {
  const map = withProps(crowded(), [
    placed('sarcophagus', 1, 1, 0, 'p'),
    placed('table', 4, 4, 90, 'q'),
  ]);

  test('a prop exists while the map has it', () => {
    expect(selectionExists(map, { type: 'prop', id: 'p' })).toBe(true);
    expect(selectionExists(map, { type: 'prop', id: 'q' })).toBe(true);
    expect(selectionExists(map, { type: 'prop', id: 'x' })).toBe(false);
    expect(selectionExists(crowded(), { type: 'prop', id: 'p' })).toBe(false);
  });

  test('answers on every cell it covers, turned, between the tokens and the zones', () => {
    expect(entitiesAt(map, { x: 1, y: 1 })).toEqual([
      { type: 'light', id: 'l0' },
      { type: 'token', id: 't' },
      { type: 'prop', id: 'p' },
      { type: 'zone', id: 'a' },
      { type: 'zone', id: 'b' },
    ]);
    expect(entitiesAt(map, { x: 1, y: 2 }).map((e) => e.type)).toContain('prop');
    expect(entitiesAt(map, { x: 4, y: 4 })).toEqual([{ type: 'prop', id: 'q' }]);
    expect(entitiesAt(map, { x: 4, y: 5 })).toEqual([{ type: 'prop', id: 'q' }]);
    expect(entitiesAt(map, { x: 5, y: 4 })).toEqual([]);
    expect(entitiesAt(map, { x: 3, y: 4 })).toEqual([]);
    expect(entitiesAt(map, { x: 4, y: 3 })).toEqual([]);
  });

  test('is named by the catalogue, and tells when it was picked', () => {
    expect(selectionName(map, { type: 'prop', id: 'p' })).toBe('Sarcófago');
    expect(selectionName(map, { type: 'prop', id: 'x' })).toBe('');
    expect(pickedMessage(map, { type: 'prop', id: 'q' })).toBe('Se ha elegido el objeto «Mesa».');
  });
});
