import { describe, expect, test } from 'vitest';
import {
  fromRecord,
  isMapId,
  isMapName,
  MAP_SCHEMA_VERSION,
  type MapData,
  type MapRecord,
  migrateMapData,
  packMap,
  summarize,
  toColumns,
  toValidColumns,
} from '../../../src/application/board/mapCodec';
import { emptyEdges, horizontalCount, verticalCount } from '../../../src/domain/board/edges';
import type { Edge, GridMap, Light, Zone } from '../../../src/domain/board/GridMap';
import { simpleMap as paintedMap, randomMap } from '../../domain/board/mapFixtures';

/** The fixture map with no material anywhere, which is what versions before 4 could store. */
const simpleMap = (overrides: Partial<GridMap> = {}): GridMap =>
  paintedMap({ floor: Array.from({ length: 80 }, () => null), ...overrides });

const ID = '11111111-1111-4111-8111-111111111111';

const record = (map: GridMap, overrides: Partial<MapRecord> = {}): MapRecord => {
  const { schemaVersion, data, backgroundAssetId } = toColumns(map);
  return {
    id: ID,
    name: 'Cripta',
    schemaVersion,
    data: JSON.parse(JSON.stringify(data)),
    backgroundAssetId,
    updatedAt: 'v1',
    ...overrides,
  };
};

const dataOf = (map: GridMap): Record<string, unknown> =>
  JSON.parse(JSON.stringify(packMap(map))) as Record<string, unknown>;

/** The text with its bytes changed by `change`, written back as base64. */
const retouched = (text: string, change: (bytes: number[]) => void): string => {
  const bytes = Array.from(atob(text), (char) => char.charCodeAt(0));
  change(bytes);
  return btoa(String.fromCharCode(...bytes));
};

const withData = (map: GridMap, changes: Record<string, unknown>): MapRecord =>
  record(map, { data: { ...dataOf(map), ...changes } });

describe('decoding what was encoded', () => {
  test('is the identity for random maps', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const map = randomMap(seed);
      const stored = fromRecord(record(map));
      expect(stored?.map, `seed ${seed}`).toStrictEqual(map);
    }
  });
});

describe('the encoding', () => {
  const edges40 = (): GridMap => {
    const base = emptyEdges(40, 30);
    const wall: Edge = { kind: 'wall' };
    return {
      ...simpleMap({ zones: [], lights: [], tokens: [], ambience: [], background: null }),
      width: 40,
      height: 30,
      edges: {
        horizontal: base.horizontal.map(() => wall),
        vertical: base.vertical.map(() => wall),
      },
      terrain: Array.from({ length: 1200 }, () => 'water' as const),
      diagonals: Array.from({ length: 1200 }, () => 'none' as const),
    };
  };

  test('packs the edges of 40 by 30 in 1235 bytes and the terrain in 600', () => {
    const data = packMap(edges40());
    expect(horizontalCount(40, 30) + verticalCount(40, 30)).toBe(2470);
    expect(atob(data.edges)).toHaveLength(1235);
    expect(data.edges).toHaveLength(1648);
    expect(atob(data.terrain)).toHaveLength(600);
    expect(data.terrain).toHaveLength(800);
  });

  test('keeps the other parts as they are, in lists of their own', () => {
    const map = simpleMap();
    const data = packMap(map);
    expect(data.zones).toStrictEqual(map.zones);
    expect(data.lights).toStrictEqual(map.lights);
    expect(data.tokens).toStrictEqual(map.tokens);
    expect(data.ambience).toStrictEqual(map.ambience);
    expect(data.ambience).not.toBe(map.ambience);
    expect(data.ambientLight).toBe('dim');
    expect(packMap({ ...map, ambientLight: 'bright' }).ambientLight).toBe('bright');
    expect(data.fog).toBe(true);
    expect(packMap({ ...map, fog: false }).fog).toBe(false);
    expect(data.zones).not.toBe(map.zones);
    expect(Object.keys(data)).toStrictEqual([
      'width',
      'height',
      'cellFeet',
      'grid',
      'edges',
      'terrain',
      'zones',
      'lights',
      'tokens',
      'ambience',
      'ambientLight',
      'fog',
    ]);
  });
});

describe('a record written before tokens had a side and lights an id', () => {
  const older = (changes: (data: Record<string, unknown>) => void) => {
    const map = simpleMap({
      tokens: [
        { ...simpleMap().tokens[0], id: 'p', kind: 'player', side: 'party' },
        {
          ...simpleMap().tokens[0],
          id: 'm',
          x: 5,
          y: 5,
          kind: 'monster',
          side: 'foe',
          ownerId: null,
        },
        { ...simpleMap().tokens[0], id: 'n', x: 7, y: 5, kind: 'npc', side: 'foe', ownerId: null },
      ] as never,
      lights: [
        { ...simpleMap().lights[0], id: 'a', tokenId: null },
        { ...simpleMap().lights[0], id: 'b', x: 3, tokenId: null },
      ] as never,
    });
    const data = dataOf(map);
    changes(data);
    return fromRecord(record(map, { data }))?.map;
  };

  test('takes the side from the kind, nothing hidden, no monster, and the id of a light from its place', () => {
    const map = older((data) => {
      for (const token of data.tokens as Record<string, unknown>[]) {
        delete token.side;
        delete token.hidden;
        delete token.monsterId;
      }
      for (const light of data.lights as Record<string, unknown>[]) {
        delete light.id;
      }
    });
    expect(map?.tokens.map((t) => [t.id, t.side, t.hidden, t.monsterId])).toEqual([
      ['p', 'party', false, null],
      ['m', 'foe', false, null],
      ['n', 'foe', false, null],
    ]);
    expect(map?.lights.map((l) => l.id)).toEqual(['l0', 'l1']);
  });
});

test('a light keeps whether its mark is hidden, and says nothing when nobody chose', () => {
  const [light] = simpleMap().lights as [Light];
  const lights = [light, { ...light, id: 'dark', x: 3, hidden: true }];
  expect(fromRecord(record(simpleMap({ lights })))?.map.lights).toStrictEqual(lights);
});

describe('a zone with a clue or a trap', () => {
  const map = simpleMap();
  const clue = { text: 'Un arañazo', sense: 'sound', feet: 10 } as const;
  const trap = {
    abilityId: 'dex',
    dc: 13,
    damage: '2d10',
    damageTypeId: 'bludgeoning',
    halfOnSuccess: true,
    conditionId: null,
    rearms: false,
  } as const;

  test('is read with them as they are, which an older reader does not write but keeps', () => {
    const zones = [
      { ...(map.zones[0] as Zone), clue },
      { ...(map.zones[0] as Zone), id: 'z2', trap },
      { ...(map.zones[0] as Zone), id: 'z3', clue, trap },
      { ...(map.zones[0] as Zone), id: 'z4' },
      { ...(map.zones[0] as Zone), id: 'z5', trap: { ...trap, burstFeet: 10 } },
    ];
    const read = fromRecord(withData(map, { zones }))?.map;
    expect(read?.zones).toStrictEqual(zones);
    expect(Object.keys(read?.zones[3] as Zone)).toEqual(Object.keys(map.zones[0] as Zone));
  });
});

describe('a record that cannot be read', () => {
  const map = simpleMap();

  test('is null when the data is not an object of the exact keys', () => {
    for (const data of [null, undefined, [], 'x', 1]) {
      expect(fromRecord(record(map, { data }))).toBeNull();
    }
    const { width: _width, ...missing } = dataOf(map);
    expect(fromRecord(record(map, { data: missing }))).toBeNull();
    expect(fromRecord(record(map, { data: { ...dataOf(map), extra: 1 } }))).toBeNull();
  });

  test('is null for a size far outside the map, without allocating anything', () => {
    for (const size of [2 ** 31, 2 ** 32, 30000, Number.MAX_SAFE_INTEGER, 61, 4, 0, -5]) {
      expect(fromRecord(withData(map, { width: size })), `width ${size}`).toBeNull();
      expect(fromRecord(withData(map, { height: size })), `height ${size}`).toBeNull();
    }
    expect(fromRecord(withData(map, { width: 30000, height: 30000 }))).toBeNull();
    expect(fromRecord(withData(map, { width: 2 ** 31, height: 2 ** 31 }))).toBeNull();
  });

  test('is null when the packed text is not base64 or not exactly what is written', () => {
    const data = dataOf(map) as MapData;
    expect(fromRecord(withData(map, { edges: '!!!!' }))).toBeNull();
    expect(fromRecord(withData(map, { terrain: data.terrain.replace(/=+$/, '') }))).toBeNull();
    expect(fromRecord(withData(map, { terrain: ` ${data.terrain}` }))).toBeNull();
    expect(
      fromRecord(withData(map, { edges: retouched(data.edges, (bytes) => bytes.pop()) })),
    ).toBeNull();
    expect(
      fromRecord(withData(map, { edges: retouched(data.edges, (bytes) => bytes.push(0)) })),
    ).toBeNull();
  });

  test('is null when a value is not in its table, or the spare bits are not zero', () => {
    const data = dataOf(map) as MapData;
    for (const code of [9, 15]) {
      const edges = retouched(data.edges, (bytes) => {
        bytes[0] = code << 4;
      });
      expect(fromRecord(withData(map, { edges })), `edge ${code}`).toBeNull();
      const low = retouched(data.edges, (bytes) => {
        bytes[0] = code;
      });
      expect(fromRecord(withData(map, { edges: low })), `edge ${code} low`).toBeNull();
    }
    for (const code of [4, 15]) {
      const terrain = retouched(data.terrain, (bytes) => {
        bytes[0] = code << 4;
      });
      expect(fromRecord(withData(map, { terrain })), `terrain ${code}`).toBeNull();
      const low = retouched(data.terrain, (bytes) => {
        bytes[0] = code;
      });
      expect(fromRecord(withData(map, { terrain: low })), `terrain ${code} low`).toBeNull();
    }
  });
});

describe('migrateMapData', () => {
  test('reads version 3 as the map without its background', () => {
    const { background: _background, ...body } = simpleMap({ ambientLight: 'bright' });
    expect(migrateMapData(dataOf(simpleMap({ ambientLight: 'bright' })), 3)).toStrictEqual(body);
  });

  test('reads an older record whole, keeping everything else', () => {
    const map = simpleMap();
    const { ambience: _ambience, ambientLight: _ambientLight, ...first } = dataOf(map);
    expect(fromRecord(record(map, { schemaVersion: 1, data: first }))?.map).toStrictEqual({
      ...map,
      ambience: [],
      ambientLight: 'dark',
    });
    const { ambientLight: _light, ...second } = dataOf(map);
    expect(fromRecord(record(map, { schemaVersion: 2, data: second }))?.map).toStrictEqual({
      ...map,
      ambientLight: 'dark',
    });
  });

  test('refuses data that has fields its version does not know, or lacks those it has', () => {
    expect(migrateMapData(dataOf(simpleMap()), 1)).toBeNull();
    expect(migrateMapData(dataOf(simpleMap()), 2)).toBeNull();
    const { ambientLight: _ambientLight, ...older } = dataOf(simpleMap());
    expect(migrateMapData(older, 3)).toBeNull();
    expect(migrateMapData({ ...dataOf(simpleMap()), ambientLight: 'pitch' }, 3)).toBeNull();
  });
});

describe('toValidColumns', () => {
  test('gives the columns of a valid map, with data that is plain JSON', () => {
    const map = randomMap(3);
    const columns = toValidColumns(map);
    expect(columns).toStrictEqual({
      schemaVersion: 4,
      data: JSON.parse(JSON.stringify(packMap(map))),
      backgroundAssetId: map.background?.assetId ?? null,
    });
  });

  test('does not hide a bug behind a refusal', () => {
    const map = simpleMap();
    Object.defineProperty(map, 'width', {
      get() {
        throw new RangeError('bug');
      },
    });
    expect(() => toValidColumns(map)).toThrow(RangeError);
  });
});

test('the id of a map is a uuid', () => {
  expect(isMapId(ID)).toBe(true);
  expect(isMapId(ID.toUpperCase())).toBe(true);
  for (const id of ['', 'x', `${ID}0`, ` ${ID}`, `${ID}\n`, ID.slice(1)]) {
    expect(isMapId(id)).toBe(false);
  }
});

test('the name of a map is 1 to 80 characters, counted as code points', () => {
  expect(isMapName('a')).toBe(true);
  expect(isMapName(' a ')).toBe(true);
  expect(isMapName('a'.repeat(80))).toBe(true);
  expect(isMapName('😀'.repeat(80))).toBe(true);
  expect(isMapName('')).toBe(false);
  expect(isMapName('a'.repeat(81))).toBe(false);
  expect(isMapName('😀'.repeat(81))).toBe(false);
  for (const bad of ['a\u0000', 'a\nb', '\ud800', 'a\udc00', ' ', '   ', '\u00a0', '\u2003'])
    expect(isMapName(bad)).toBe(false);
});

test('the summary is the id, the name, the size and the version', () => {
  const stored = fromRecord(record(simpleMap(), { updatedAt: 'v3' }));
  expect(stored && summarize(stored)).toStrictEqual({
    id: ID,
    name: 'Cripta',
    width: 10,
    height: 8,
    updatedAt: 'v3',
  });
});

describe('the floor', () => {
  test('is left out of the data while no cell has a material', () => {
    expect(dataOf(simpleMap())).not.toHaveProperty('floor');
    expect(dataOf(paintedMap())).toHaveProperty('floor');
  });

  test('is refused by version 3, which does not know the key', () => {
    expect(migrateMapData(dataOf(paintedMap()), 3)).toBeNull();
  });

  test('reads version 4 data with or without the key', () => {
    expect(migrateMapData(dataOf(simpleMap()), 4)).not.toBeNull();
    expect(migrateMapData(dataOf(paintedMap()), 4)).not.toBeNull();
  });

  test('is refused when it is not text, has the wrong size, a spare nibble or an unknown code', () => {
    const map = paintedMap();
    const { floor } = dataOf(map) as MapData;
    expect(fromRecord(withData(map, { floor: 5 }))).toBeNull();
    expect(fromRecord(withData(map, { floor: 'AAAA' }))).toBeNull();
    expect(fromRecord(withData(map, { floor: '!!' }))).toBeNull();
    const unknown = retouched(floor as string, (bytes) => {
      bytes[0] = 0xf0;
    });
    expect(fromRecord(withData(map, { floor: unknown }))).toBeNull();
  });
});

describe('the grid of the map being hidden', () => {
  const hidden = (): GridMap => simpleMap({ gridShown: false });

  test('is left out of the data while the grid is shown, so that a client from before it reads the map', () => {
    expect(dataOf(simpleMap())).not.toHaveProperty('gridShown');
    expect(dataOf(hidden())).toHaveProperty('gridShown', false);
  });

  test('does not change the version the map is written with', () => {
    expect(toColumns(hidden()).schemaVersion).toBe(toColumns(simpleMap()).schemaVersion);
    expect(toColumns({ ...paintedMap(), gridShown: false }).schemaVersion).toBe(MAP_SCHEMA_VERSION);
  });

  test('round trips, with and without a material', () => {
    expect(fromRecord(record(hidden()))?.map.gridShown).toBe(false);
    expect(fromRecord(record({ ...paintedMap(), gridShown: false }))?.map.gridShown).toBe(false);
    expect(fromRecord(record(simpleMap()))?.map.gridShown).toBe(true);
  });

  test('reads as shown the data of every version that has no such field', () => {
    const { ambience: _ambience, ambientLight: _ambientLight, ...first } = dataOf(simpleMap());
    const { ambientLight: _light, ...second } = dataOf(simpleMap());
    expect(migrateMapData(first, 1)?.gridShown).toBe(true);
    expect(migrateMapData(second, 2)?.gridShown).toBe(true);
    expect(migrateMapData(dataOf(simpleMap()), 3)?.gridShown).toBe(true);
    expect(migrateMapData(dataOf(paintedMap()), 4)?.gridShown).toBe(true);
  });

  test('is read from versions 1 and 2 too, as any version may carry it', () => {
    const { ambience: _ambience, ambientLight: _ambientLight, ...first } = dataOf(hidden());
    const { ambientLight: _light, ...second } = dataOf(hidden());
    expect(migrateMapData(first, 1)?.gridShown).toBe(false);
    expect(migrateMapData(second, 2)?.gridShown).toBe(false);
  });

  test('is read when written as true, which a later writer may do', () => {
    expect(migrateMapData({ ...dataOf(simpleMap()), gridShown: true }, 3)?.gridShown).toBe(true);
  });

  test('is refused when it is not a boolean, or when the rest is not a map', () => {
    expect(migrateMapData({ ...dataOf(simpleMap()), gridShown: 'no' }, 3)).toBeNull();
    expect(migrateMapData({ ...dataOf(simpleMap()), gridShown: null }, 3)).toBeNull();
    expect(migrateMapData({ gridShown: false }, 3)).toBeNull();
  });
});

describe('the walls of the map being hidden', () => {
  const hidden = (): GridMap => simpleMap({ wallsShown: false });

  test('are left out of the data while the walls are shown, so that a client from before it reads the map', () => {
    expect(dataOf(simpleMap())).not.toHaveProperty('wallsShown');
    expect(dataOf(hidden())).toHaveProperty('wallsShown', false);
    expect(dataOf(hidden())).not.toHaveProperty('gridShown');
    expect(dataOf(simpleMap({ gridShown: false }))).not.toHaveProperty('wallsShown');
  });

  test('do not change the version the map is written with', () => {
    expect(toColumns(hidden()).schemaVersion).toBe(toColumns(simpleMap()).schemaVersion);
    expect(toColumns({ ...paintedMap(), wallsShown: false }).schemaVersion).toBe(
      MAP_SCHEMA_VERSION,
    );
  });

  test('round trip, with and without a material, and apart from the grid', () => {
    expect(fromRecord(record(hidden()))?.map).toMatchObject({ wallsShown: false, gridShown: true });
    expect(fromRecord(record({ ...paintedMap(), wallsShown: false }))?.map.wallsShown).toBe(false);
    expect(fromRecord(record(simpleMap({ gridShown: false })))?.map).toMatchObject({
      wallsShown: true,
      gridShown: false,
    });
    expect(fromRecord(record(simpleMap()))?.map.wallsShown).toBe(true);
  });

  test('read as shown the data of every version that has no such field', () => {
    const { ambience: _ambience, ambientLight: _ambientLight, ...first } = dataOf(simpleMap());
    const { ambientLight: _light, ...second } = dataOf(simpleMap());
    expect(migrateMapData(first, 1)?.wallsShown).toBe(true);
    expect(migrateMapData(second, 2)?.wallsShown).toBe(true);
    expect(migrateMapData(dataOf(simpleMap()), 3)?.wallsShown).toBe(true);
    expect(migrateMapData(dataOf(paintedMap()), 4)?.wallsShown).toBe(true);
  });

  test('are read from versions 1 and 2 too, as any version may carry them', () => {
    const { ambience: _ambience, ambientLight: _ambientLight, ...first } = dataOf(hidden());
    const { ambientLight: _light, ...second } = dataOf(hidden());
    expect(migrateMapData(first, 1)?.wallsShown).toBe(false);
    expect(migrateMapData(second, 2)?.wallsShown).toBe(false);
  });

  test('are read when written as true, which a later writer may do', () => {
    expect(migrateMapData({ ...dataOf(simpleMap()), wallsShown: true }, 3)?.wallsShown).toBe(true);
  });

  test('are refused when not a boolean, or when the rest is not a map', () => {
    expect(migrateMapData({ ...dataOf(simpleMap()), wallsShown: 'no' }, 3)).toBeNull();
    expect(migrateMapData({ ...dataOf(simpleMap()), wallsShown: null }, 3)).toBeNull();
    expect(migrateMapData({ wallsShown: false }, 3)).toBeNull();
    expect(migrateMapData('map', 3)).toBeNull();
  });
});

describe('the diagonal walls of the map', () => {
  const crossed = (): GridMap => {
    const base = simpleMap();
    const diagonals = base.diagonals.slice();
    diagonals[0] = 'backslash';
    diagonals[79] = 'slash';
    diagonals[40] = 'backslash';
    return { ...base, diagonals };
  };

  test('are left out of the data while no cell has one, so that a client from before them reads the map', () => {
    expect(dataOf(simpleMap())).not.toHaveProperty('diagonals');
    expect(dataOf(crossed())).toHaveProperty('diagonals', expect.any(String));
  });

  test('are refused when they are not text, or do not unpack to the cells of the map', () => {
    const text = dataOf(crossed()).diagonals as string;
    expect(migrateMapData({ ...dataOf(simpleMap()), diagonals: 3 }, 3)).toBeNull();
    expect(migrateMapData({ ...dataOf(simpleMap()), diagonals: null }, 3)).toBeNull();
    expect(migrateMapData({ ...dataOf(simpleMap()), diagonals: 'no es base64!' }, 3)).toBeNull();
    expect(migrateMapData({ ...dataOf(simpleMap()), diagonals: text.slice(4) }, 3)).toBeNull();
    expect(migrateMapData({ ...dataOf(simpleMap()), diagonals: `${text}AAAA` }, 3)).toBeNull();
    const three = retouched(text, (bytes) => {
      bytes[0] = 0x30;
    });
    expect(migrateMapData({ ...dataOf(simpleMap()), diagonals: three }, 3)).toBeNull();
    const low = retouched(text, (bytes) => {
      bytes[0] = 0x03;
    });
    expect(migrateMapData({ ...dataOf(simpleMap()), diagonals: low }, 3)).toBeNull();
    expect(migrateMapData({ ...dataOf(simpleMap()), diagonals: text }, 3)?.diagonals).toHaveLength(
      80,
    );
  });
});

describe('the ways to other boards', () => {
  const passages = [{ to: 'b2', x: 2, y: 3 }];

  test('are written once the party has left, and read back as they were', () => {
    expect(dataOf(simpleMap())).not.toHaveProperty('passages');
    const data = dataOf(simpleMap({ passages }));
    expect(migrateMapData(data, 3)?.passages).toStrictEqual(passages);
    expect(migrateMapData(dataOf(simpleMap()), 3)).not.toHaveProperty('passages');
  });

  test('are refused when they are no list of cells and boards', () => {
    const data = dataOf(simpleMap());
    for (const wrong of [null, 'door', [{ x: 1, y: 1 }], [{ to: 'b2', x: 1.5, y: 2 }]]) {
      expect(migrateMapData({ ...data, passages: wrong }, 3)).toBeNull();
    }
  });

  test('a map with the one cell that was kept before is read without it', () => {
    const map = migrateMapData({ ...dataOf(simpleMap()), leftAt: { x: 1, y: 1 } }, 3);
    expect(map).not.toBeNull();
    expect(map).not.toHaveProperty('leftAt');
  });
});

describe('the props of the map', () => {
  const furnished = (): GridMap =>
    simpleMap({
      props: [
        { id: 'p1', propId: 'sarcophagus', x: 6, y: 5, rotation: 90 },
        { id: 'p2', propId: 'column', x: 9, y: 0, rotation: 0 },
      ],
    });

  test('are left out of the data while the map has none, so that a client from before them reads the map', () => {
    expect(dataOf(simpleMap())).not.toHaveProperty('props');
    expect(dataOf(simpleMap({ props: [] }))).not.toHaveProperty('props');
    expect(dataOf(furnished())).toHaveProperty('props');
  });

  test('are refused when they are not a list of props as written, quarter turns included', () => {
    const base = dataOf(simpleMap());
    const prop = { id: 'p1', propId: 'chair', x: 1, y: 1, rotation: 0 };
    expect(migrateMapData({ ...base, props: [prop] }, 3)?.props).toStrictEqual([prop]);
    for (const props of [
      'chair',
      null,
      {},
      [null],
      [{ ...prop, rotation: 45 }],
      [{ ...prop, rotation: '90' }],
      [{ ...prop, x: 1.5 }],
      [{ ...prop, id: 3 }],
      [{ ...prop, propId: null }],
      [{ ...prop, extra: true }],
      [{ id: 'p1', propId: 'chair', x: 1, y: 1 }],
    ]) {
      expect(migrateMapData({ ...base, props }, 3)).toBeNull();
    }
    for (const rotation of [0, 90, 180, 270]) {
      expect(migrateMapData({ ...base, props: [{ ...prop, rotation }] }, 3)).not.toBeNull();
    }
  });

  test('are stored by the store only when they are a valid map', () => {
    expect(toValidColumns(furnished())).not.toBeNull();
    const outside = { id: 'p1', propId: 'sarcophagus', x: 9, y: 7, rotation: 0 } as const;
    expect(toValidColumns(simpleMap({ props: [outside] }))).toBeNull();
    const clash = [
      { id: 'a', propId: 'chair', x: 1, y: 1, rotation: 0 },
      { id: 'b', propId: 'chair', x: 1, y: 1, rotation: 0 },
    ] as const;
    expect(toValidColumns(simpleMap({ props: clash }))).toBeNull();
  });

  test('a map from the store with a prop outside of it, or unknown to the catalogue, is not a map', () => {
    const stored = record(furnished());
    const data = stored.data as MapData;
    const props = data.props ?? [];
    expect(
      fromRecord({ ...stored, data: { ...data, props: [{ ...props[0], propId: 'dragon' }] } }),
    ).toBeNull();
    expect(
      fromRecord({ ...stored, data: { ...data, props: [{ ...props[0], x: 20 }] } }),
    ).toBeNull();
  });
});
