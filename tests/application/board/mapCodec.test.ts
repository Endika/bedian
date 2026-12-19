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
  schemaVersionOf,
  summarize,
  toColumns,
  toValidColumns,
} from '../../../src/application/board/mapCodec';
import { emptyEdges, horizontalCount, verticalCount } from '../../../src/domain/board/edges';
import {
  type Edge,
  type GridMap,
  MATERIALS,
  type Material,
  type PlacedProp,
  type Terrain,
  type Zone,
} from '../../../src/domain/board/GridMap';
import { ASSET_ID, simpleMap as paintedMap, randomMap } from '../../domain/board/mapFixtures';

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

test('the schema version is 4, and a map with no material is still written as 3', () => {
  expect(MAP_SCHEMA_VERSION).toBe(4);
  expect(toColumns(simpleMap()).schemaVersion).toBe(3);
  expect(toColumns(paintedMap()).schemaVersion).toBe(4);
  expect(schemaVersionOf(paintedMap())).toBe(4);
});

describe('decoding what was encoded', () => {
  test('is the identity for random maps', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const map = randomMap(seed);
      const stored = fromRecord(record(map));
      expect(stored?.map, `seed ${seed}`).toStrictEqual(map);
    }
  });

  test('is the identity for every kind of edge and terrain', () => {
    const kinds: Edge[] = [
      { kind: 'none' },
      { kind: 'wall' },
      { kind: 'window' },
      ...(['closed', 'open', 'locked'] as const).flatMap((state): Edge[] => [
        { kind: 'door', state },
        { kind: 'secretDoor', state },
      ]),
    ];
    const terrains: Terrain[] = ['normal', 'difficult', 'water', 'impassable'];
    const base = simpleMap();
    const horizontal = base.edges.horizontal.map((_, i) => kinds[i % kinds.length] as Edge);
    const vertical = base.edges.vertical.map((_, i) => kinds[(i + 3) % kinds.length] as Edge);
    const terrain = base.terrain.map((_, i) => terrains[i % 4] as Terrain);
    const map = { ...base, edges: { horizontal, vertical }, terrain };
    expect(fromRecord(record(map))?.map).toStrictEqual(map);
  });

  test('survives the round trip through JSON text', () => {
    const map = randomMap(7);
    const text = JSON.stringify(toColumns(map).data);
    expect(fromRecord(record(map, { data: JSON.parse(text) }))?.map).toStrictEqual(map);
  });

  test('keeps the fog switch, on or off', () => {
    for (const fog of [true, false]) {
      expect(fromRecord(record(simpleMap({ fog })))?.map.fog).toBe(fog);
    }
  });

  test('keeps the name, the id and the version of the record', () => {
    const stored = fromRecord(record(simpleMap(), { name: 'Otra', id: 'x', updatedAt: 'v9' }));
    expect(stored).toMatchObject({ id: 'x', name: 'Otra', updatedAt: 'v9' });
  });

  test('takes the background from its column, none being null', () => {
    const none = simpleMap({ background: null });
    expect(toColumns(none).backgroundAssetId).toBeNull();
    expect(fromRecord(record(none))?.map.background).toBeNull();
    expect(toColumns(simpleMap()).backgroundAssetId).toBe(ASSET_ID);
    expect(fromRecord(record(simpleMap()))?.map.background).toStrictEqual({ assetId: ASSET_ID });
    expect(dataOf(simpleMap())).not.toHaveProperty('background');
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

  const bytesOf = (text: string): number[] => Array.from(atob(text), (char) => char.charCodeAt(0));

  test('writes two values per byte, the first in the high bits', () => {
    const data = packMap(simpleMap());
    const edges = bytesOf(data.edges);
    expect(edges.slice(0, 2)).toStrictEqual([0x00, 0x01]);
    expect(edges[7]).toBe(0x05);
    expect(edges.filter((byte) => byte !== 0)).toStrictEqual([0x01, 0x05]);
    expect(bytesOf(data.terrain)[6]).toBe(0x20);
  });

  test('gives each edge the value of its position in the table', () => {
    const base = simpleMap();
    const kinds: Edge[] = [
      { kind: 'none' },
      { kind: 'wall' },
      { kind: 'window' },
      { kind: 'door', state: 'closed' },
      { kind: 'door', state: 'open' },
      { kind: 'door', state: 'locked' },
      { kind: 'secretDoor', state: 'closed' },
      { kind: 'secretDoor', state: 'open' },
      { kind: 'secretDoor', state: 'locked' },
    ];
    const horizontal = [...kinds, ...base.edges.horizontal.slice(9).map(() => kinds[0] as Edge)];
    const { edges } = packMap({ ...base, edges: { ...base.edges, horizontal } });
    expect(bytesOf(edges).slice(0, 5)).toStrictEqual([0x01, 0x23, 0x45, 0x67, 0x80]);
  });

  test('gives each terrain the value of its position in the table', () => {
    const terrain: Terrain[] = ['normal', 'difficult', 'water', 'impassable', 'water'];
    const base = simpleMap();
    const { terrain: packed } = packMap({
      ...base,
      terrain: [...terrain, ...base.terrain.slice(5)],
    });
    expect(bytesOf(packed).slice(0, 3)).toStrictEqual([0x01, 0x23, 0x20]);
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

  test('a map of 40 by 30 weighs about 3.5 KB of JSON before its content', () => {
    const size = JSON.stringify(packMap(edges40())).length;
    expect(size).toBeGreaterThan(2400);
    expect(size).toBeLessThan(2650);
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

  test('keeps what is written', () => {
    const map = older((data) => {
      for (const token of data.tokens as Record<string, unknown>[]) {
        token.side = 'ambient';
        token.hidden = true;
        token.monsterId = 'goblin';
      }
    });
    expect(map?.tokens.map((t) => [t.side, t.hidden, t.monsterId])).toEqual([
      ['ambient', true, 'goblin'],
      ['ambient', true, 'goblin'],
      ['ambient', true, 'goblin'],
    ]);
    expect(map?.lights.map((l) => l.id)).toEqual(['a', 'b']);
  });

  test('is still null when what is there is not a token or a light, or the lists are not lists', () => {
    expect(older((data) => (data.tokens = [7]))).toBeUndefined();
    expect(older((data) => (data.lights = ['x']))).toBeUndefined();
    expect(older((data) => (data.tokens = 'none'))).toBeUndefined();
    expect(older((data) => (data.lights = null))).toBeUndefined();
  });

  test('refuses a monster id that is not a short text', () => {
    expect(
      older((data) => ((data.tokens as Record<string, unknown>[])[0]!.monsterId = 5)),
    ).toBeUndefined();
    expect(
      older((data) => ((data.tokens as Record<string, unknown>[])[0]!.monsterId = '')),
    ).toBeUndefined();
  });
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
    ];
    const read = fromRecord(withData(map, { zones }))?.map;
    expect(read?.zones).toStrictEqual(zones);
    expect(Object.keys(read?.zones[3] as Zone)).toEqual(Object.keys(map.zones[0] as Zone));
  });

  test('writes the clue of a zone and nothing for a zone without one, as every map before it was written', () => {
    const plain = packMap(map).zones;
    expect(plain.every((zone) => !('clue' in zone))).toBe(true);
    expect(JSON.stringify(packMap(map))).not.toContain('clue');
    const zones = [{ ...(map.zones[0] as Zone), clue }];
    const packed = packMap({ ...map, zones });
    expect(JSON.stringify(packed.zones)).toBe(JSON.stringify(zones));
    expect(
      fromRecord(withData(map, { zones: JSON.parse(JSON.stringify(zones)) }))?.map.zones,
    ).toStrictEqual(zones);
  });

  test('is refused when the clue is not exactly words, a sense and feet', () => {
    const bad = [
      { text: 'x', sense: 'touch', feet: 10 },
      { text: 'x', sense: 'sound' },
      { text: 'x', sense: 'sound', feet: 1.5 },
      { text: 'x', sense: 'sound', feet: '10' },
      { text: 3, sense: 'sound', feet: 10 },
      { ...clue, extra: 1 },
    ];
    for (const wrong of bad) {
      expect(fromRecord(withData(map, { zones: [{ ...map.zones[0], clue: wrong }] }))).toBeNull();
    }
  });

  test('is refused when the trap is not exactly a save, its damage, its condition and whether it rearms', () => {
    const bad = [
      { ...trap, abilityId: 'luck' },
      { ...trap, dc: '13' },
      { ...trap, dc: 1.5 },
      { ...trap, damage: 2 },
      { ...trap, halfOnSuccess: 'yes' },
      { ...trap, conditionId: 1 },
      { ...trap, rearms: undefined },
      { ...trap, extra: 1 },
      { abilityId: 'dex', dc: 13 },
    ];
    for (const wrong of bad) {
      expect(fromRecord(withData(map, { zones: [{ ...map.zones[0], trap: wrong }] }))).toBeNull();
    }
  });

  test('is written back as it was read', () => {
    const zones = [{ ...(map.zones[0] as Zone), clue, trap }];
    const read = fromRecord(withData(map, { zones }))?.map as GridMap;
    expect(packMap(read).zones).toStrictEqual(zones);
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

  test('is null when a part has the wrong type', () => {
    for (const changes of [
      { width: '10' },
      { width: 10.5 },
      { cellFeet: null },
      { grid: { cellPx: 70, offsetX: 0 } },
      { edges: 1 },
      { fog: 'yes' },
      { fog: null },
      { terrain: null },
      { zones: {} },
      { zones: [{ ...map.zones[0], kind: 'lair' }] },
      { zones: [{ ...map.zones[0], dc: '13' }] },
      { zones: [{ ...map.zones[0], extra: 1 }] },
      { zones: [{ ...map.zones[0], clue: 'a hint' }] },
      { zones: [{ ...map.zones[0], trap: [] }] },
      { zones: [{ ...map.zones[0], clue: null }] },
      { zones: ['trap'] },
      { zones: [null] },
      { lights: [{ ...map.lights[0], flicker: 'strobe' }] },
      { lights: [{ ...map.lights[0], color: 5 }] },
      { tokens: [{ ...map.tokens[0], kind: 'dragon' }] },
      { tokens: [{ ...map.tokens[0], side: 'enemy' }] },
      { tokens: [{ ...map.tokens[0], side: undefined }] },
      { tokens: [{ ...map.tokens[0], hidden: 'yes' }] },
      { tokens: [{ ...map.tokens[0], hidden: undefined }] },
      { tokens: [{ ...map.tokens[0], ownerId: 4 }] },
      { tokens: [{ ...map.tokens[0], category: 'colossal' }] },
      { ambience: {} },
      { ambience: undefined },
      { ambience: [{ ...map.ambience[0], kind: 'snow' }] },
      { ambience: [{ ...map.ambience[0], intensity: '2' }] },
      { ambience: [{ ...map.ambience[0], intensity: 1.5 }] },
      { ambience: [{ ...map.ambience[0], cells: 'all' }] },
      { ambience: [{ ...map.ambience[0], id: 4 }] },
      { ambience: [{ ...map.ambience[0], extra: 1 }] },
    ]) {
      expect(fromRecord(withData(map, changes)), JSON.stringify(changes)).toBeNull();
    }
  });

  test('is null when the version is not one it knows', () => {
    for (const schemaVersion of [0, 5, -1, 1.5]) {
      expect(fromRecord(record(map, { schemaVersion }))).toBeNull();
    }
  });

  test('is null when the rules of a map are broken', () => {
    expect(fromRecord(withData(map, { width: 4 }))).toBeNull();
    expect(fromRecord(withData(map, { cellFeet: 10 }))).toBeNull();
    expect(
      fromRecord(withData(map, { ambience: [{ ...map.ambience[0], intensity: 4 }] })),
    ).toBeNull();
    expect(
      fromRecord(withData(map, { ambience: [{ ...map.ambience[0], cells: [500] }] })),
    ).toBeNull();
    expect(fromRecord(withData(map, { tokens: [{ ...map.tokens[0], x: 50 }] }))).toBeNull();
    expect(fromRecord(record(map, { backgroundAssetId: 'not-a-uuid' }))).toBeNull();
  });

  test('is null for a size far outside the map, without allocating anything', () => {
    for (const size of [2 ** 31, 2 ** 32, 30000, Number.MAX_SAFE_INTEGER, 61, 4, 0, -5]) {
      expect(fromRecord(withData(map, { width: size })), `width ${size}`).toBeNull();
      expect(fromRecord(withData(map, { height: size })), `height ${size}`).toBeNull();
    }
    expect(fromRecord(withData(map, { width: 30000, height: 30000 }))).toBeNull();
    expect(fromRecord(withData(map, { width: 2 ** 31, height: 2 ** 31 }))).toBeNull();
  });

  test('is null when the sizes of the packed parts do not match the size of the map', () => {
    expect(fromRecord(withData(map, { width: 11 }))).toBeNull();
    expect(fromRecord(withData(map, { height: 9 }))).toBeNull();
    expect(fromRecord(withData(map, { width: -1, height: -1 }))).toBeNull();
    expect(fromRecord(withData(map, { edges: '' }))).toBeNull();
    expect(fromRecord(withData(map, { terrain: '' }))).toBeNull();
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

  test('is null when the spare half byte of an odd count is not zero', () => {
    const odd: GridMap = {
      ...simpleMap({ zones: [], lights: [], tokens: [], background: null }),
      width: 5,
      height: 5,
      edges: emptyEdges(5, 5),
      terrain: Array.from({ length: 25 }, () => 'normal' as const),
      diagonals: Array.from({ length: 25 }, () => 'none' as const),
      floor: Array.from({ length: 25 }, () => null),
    };
    expect(fromRecord(record(odd))?.map).toStrictEqual(odd);
    const { terrain } = dataOf(odd) as MapData;
    expect(atob(terrain)).toHaveLength(13);
    const spare = retouched(terrain, (bytes) => {
      bytes[12] = 0x01;
    });
    expect(fromRecord(withData(odd, { terrain: spare }))).toBeNull();
  });

  test('does not hide a bug behind a rejection', () => {
    const data = dataOf(map);
    Object.defineProperty(data, 'width', {
      enumerable: true,
      get() {
        throw new RangeError('bug');
      },
    });
    expect(() => fromRecord(record(map, { data }))).toThrow(RangeError);
  });
});

describe('migrateMapData', () => {
  test('reads version 3 as the map without its background', () => {
    const { background: _background, ...body } = simpleMap({ ambientLight: 'bright' });
    expect(migrateMapData(dataOf(simpleMap({ ambientLight: 'bright' })), 3)).toStrictEqual(body);
  });

  test('reads version 2, written before the ambient light, as a dark map', () => {
    const { ambientLight: _ambientLight, ...older } = dataOf(simpleMap());
    const { background: _background, ...body } = simpleMap({ ambientLight: 'dark' });
    expect(migrateMapData(older, 2)).toStrictEqual(body);
  });

  test('reads version 1, written before ambience, as a dark map with none', () => {
    const { ambience: _ambience, ambientLight: _ambientLight, ...older } = dataOf(simpleMap());
    const { background: _background, ...body } = simpleMap({ ambience: [], ambientLight: 'dark' });
    expect(migrateMapData(older, 1)).toStrictEqual(body);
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

  test('refuses, in every version it reads, what is not the data of a map', () => {
    for (const version of [1, 2, 3, 4]) {
      for (const raw of [null, undefined, 'floor', 7, [], {}]) {
        expect(migrateMapData(raw, version), `${version} ${String(raw)}`).toBeNull();
      }
    }
    expect(migrateMapData({ ...dataOf(paintedMap()), floor: 7 }, 4)).toBeNull();
  });

  test('knows no other version', () => {
    for (const version of [0, 5, 99]) {
      expect(migrateMapData(dataOf(simpleMap()), version)).toBeNull();
    }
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

  test('refuses a map that breaks the rules', () => {
    expect(toValidColumns(simpleMap({ width: 4 }))).toBeNull();
    expect(toValidColumns(simpleMap({ background: { assetId: 'x' } }))).toBeNull();
  });

  test('refuses what JSON would turn into something else', () => {
    const base = simpleMap();
    expect(toValidColumns(simpleMap({ grid: { ...base.grid, cellPx: Number.NaN } }))).toBeNull();
  });

  test('refuses what would be stored but could not be read back', () => {
    const base = simpleMap();
    const extra = { ...base.tokens[0], extra: 1 } as never;
    expect(toValidColumns(simpleMap({ tokens: [extra] }))).toBeNull();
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

test('maps of the smallest and the largest size read back', () => {
  for (const [width, height] of [
    [5, 5],
    [60, 60],
    [5, 60],
    [60, 5],
  ] as const) {
    const base = simpleMap({ zones: [], lights: [], tokens: [], background: null });
    const map: GridMap = {
      ...base,
      width,
      height,
      edges: emptyEdges(width, height),
      terrain: Array.from({ length: width * height }, () => 'water' as const),
      diagonals: Array.from({ length: width * height }, () => 'none' as const),
      floor: Array.from({ length: width * height }, () => 'deep' as const),
    };
    expect(fromRecord(record(map))?.map, `${width}x${height}`).toStrictEqual(map);
  }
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
  const unpainted = (width: number, height: number): GridMap => ({
    ...simpleMap({ zones: [], lights: [], tokens: [], background: null }),
    width,
    height,
    edges: emptyEdges(width, height),
    terrain: Array.from({ length: width * height }, () => 'normal' as const),
    diagonals: Array.from({ length: width * height }, () => 'none' as const),
    floor: Array.from({ length: width * height }, () => null),
  });

  test('is left out of the data while no cell has a material', () => {
    expect(dataOf(simpleMap())).not.toHaveProperty('floor');
    expect(dataOf(paintedMap())).toHaveProperty('floor');
  });

  test('round trips every material and the absence of one', () => {
    const base = unpainted(6, 5);
    const kinds = [null, ...MATERIALS];
    const floor = base.floor.map((_, index) => kinds[index % kinds.length] as Material | null);
    expect(fromRecord(record({ ...base, floor }))?.map.floor).toStrictEqual(floor);
  });

  test('reads a version 3 map as one with no material', () => {
    const stored = fromRecord(record(simpleMap(), { schemaVersion: 3 }));
    expect(stored?.map.floor).toStrictEqual(Array.from({ length: 80 }, () => null));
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

  test('weighs at most 2400 characters at 60 by 60, and the worst map fits the 64 KB column', () => {
    const wall: Edge = { kind: 'wall' };
    const base = unpainted(60, 60);
    const worst: GridMap = {
      ...base,
      edges: {
        horizontal: base.edges.horizontal.map(() => wall),
        vertical: base.edges.vertical.map(() => wall),
      },
      terrain: base.terrain.map(
        (_, i) => (['normal', 'difficult', 'water', 'impassable'] as const)[i % 4] as Terrain,
      ),
      floor: base.floor.map((_, i) => MATERIALS[i % MATERIALS.length] as Material),
    };
    const data = packMap(worst);
    expect(data.floor).toHaveLength(2400);
    expect(JSON.stringify(data).length).toBeLessThan(15_000);
    expect(fromRecord(record(worst))?.map).toStrictEqual(worst);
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

  test('are packed two to a byte, in the order of the cells', () => {
    const diagonals = simpleMap().diagonals.map((_, index) =>
      index === 0 ? ('backslash' as const) : index === 1 ? ('slash' as const) : ('none' as const),
    );
    expect(packMap(simpleMap({ diagonals })).diagonals).toBe(
      retouched(packMap(crossed()).diagonals as string, (bytes) => {
        bytes.fill(0);
        bytes[0] = 0x12;
      }),
    );
  });

  test('do not change the version the map is written with, or the flags', () => {
    expect(toColumns(crossed()).schemaVersion).toBe(toColumns(simpleMap()).schemaVersion);
    expect(dataOf(crossed())).not.toHaveProperty('gridShown');
    expect(dataOf(crossed())).not.toHaveProperty('wallsShown');
  });

  test('round trip, with and without a material', () => {
    expect(fromRecord(record(crossed()))?.map).toStrictEqual(crossed());
    const painted = { ...paintedMap(), diagonals: crossed().diagonals };
    expect(fromRecord(record(painted))?.map).toStrictEqual(painted);
  });

  test('read as none the data of every version that has no such field', () => {
    const none = simpleMap().diagonals;
    const { ambience: _ambience, ambientLight: _ambientLight, ...first } = dataOf(simpleMap());
    const { ambientLight: _light, ...second } = dataOf(simpleMap());
    expect(migrateMapData(first, 1)?.diagonals).toStrictEqual(none);
    expect(migrateMapData(second, 2)?.diagonals).toStrictEqual(none);
    expect(migrateMapData(dataOf(simpleMap()), 3)?.diagonals).toStrictEqual(none);
    expect(migrateMapData(dataOf(paintedMap()), 4)?.diagonals).toStrictEqual(none);
  });

  test('are read from versions 1 and 2 too, as any version may carry them', () => {
    const { ambience: _ambience, ambientLight: _ambientLight, ...first } = dataOf(crossed());
    const { ambientLight: _light, ...second } = dataOf(crossed());
    expect(migrateMapData(first, 1)?.diagonals).toStrictEqual(crossed().diagonals);
    expect(migrateMapData(second, 2)?.diagonals).toStrictEqual(crossed().diagonals);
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

  test('are stored by the store only when they are a valid map', () => {
    expect(toValidColumns(crossed())).not.toBeNull();
    expect(toValidColumns(simpleMap({ diagonals: crossed().diagonals.slice(1) }))).toBeNull();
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

  test('are written as the list the map has, with each prop as it is', () => {
    expect(dataOf(furnished()).props).toStrictEqual(furnished().props);
  });

  test('do not change the version the map is written with, or the flags', () => {
    expect(toColumns(furnished()).schemaVersion).toBe(toColumns(simpleMap()).schemaVersion);
    expect(dataOf(furnished())).not.toHaveProperty('gridShown');
    expect(dataOf(furnished())).not.toHaveProperty('diagonals');
  });

  test('round trip, with and without a material', () => {
    expect(fromRecord(record(furnished()))?.map).toStrictEqual(furnished());
    const painted = paintedMap({ props: furnished().props as PlacedProp[] });
    expect(fromRecord(record(painted))?.map).toStrictEqual(painted);
  });

  test('read as none, with no key at all, the data of every version that has no such field', () => {
    const { ambience: _ambience, ambientLight: _ambientLight, ...first } = dataOf(simpleMap());
    const { ambientLight: _light, ...second } = dataOf(simpleMap());
    for (const [data, version] of [
      [first, 1],
      [second, 2],
      [dataOf(simpleMap()), 3],
      [dataOf(paintedMap()), 4],
    ] as const) {
      expect(migrateMapData(data, version)).not.toHaveProperty('props');
    }
    expect(fromRecord(record(simpleMap()))?.map).not.toHaveProperty('props');
  });

  test('are read from versions 1 and 2 too, as any version may carry them', () => {
    const { ambience: _ambience, ambientLight: _ambientLight, ...first } = dataOf(furnished());
    const { ambientLight: _light, ...second } = dataOf(furnished());
    expect(migrateMapData(first, 1)?.props).toStrictEqual(furnished().props);
    expect(migrateMapData(second, 2)?.props).toStrictEqual(furnished().props);
  });

  test('an empty list is read as an empty list', () => {
    expect(migrateMapData({ ...dataOf(simpleMap()), props: [] }, 3)?.props).toStrictEqual([]);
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
