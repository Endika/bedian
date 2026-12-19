import { describe, expect, test } from 'vitest';
import { assertGridMap } from '../../../src/domain/board/assertGridMap';
import { emptyEdges } from '../../../src/domain/board/edges';
import {
  type AmbienceLayer,
  CLUE_SENSES,
  type Clue,
  type ClueSense,
  DIAGONALS,
  type Diagonal,
  type GridMap,
  type MapToken,
  TRAP_ABILITIES,
  type Trap,
  type Zone,
} from '../../../src/domain/board/GridMap';
import { GridMapError, type GridMapReason } from '../../../src/domain/board/GridMapError';
import { ASSET_ID, randomMap, simpleMap } from './mapFixtures';
import { placed } from './propFixtures';

const catching = (map: GridMap): GridMapError | undefined => {
  try {
    assertGridMap(map);
  } catch (error) {
    if (error instanceof GridMapError) return error;
    throw error;
  }
  return undefined;
};

const rejects = (map: GridMap, reason: GridMapReason, subject: string) => {
  const error = catching(map);
  expect({ reason: error?.reason, subject: error?.subject }).toStrictEqual({ reason, subject });
};

const accepts = (map: GridMap) => expect(catching(map)).toBeUndefined();

const sized = (width: number, height: number, extra: Partial<GridMap> = {}): GridMap => ({
  ...simpleMap({ zones: [], lights: [], tokens: [], background: null }),
  width,
  height,
  edges: emptyEdges(width, height),
  terrain: Array.from({ length: width * height }, () => 'normal' as const),
  diagonals: Array.from({ length: width * height }, () => 'none' as const),
  floor: Array.from({ length: width * height }, () => null),
  ...extra,
});

const CATEGORY_OF_SIZE = ['medium', 'medium', 'large', 'huge', 'gargantuan'] as const;

const token = (overrides: Partial<MapToken> = {}): MapToken => ({
  id: 't1',
  x: 1,
  y: 1,
  size: 1,
  category: CATEGORY_OF_SIZE[overrides.size ?? 1] ?? 'medium',
  label: 'Aldara',
  kind: 'player',
  side: 'party',
  hidden: false,
  monsterId: null,
  ownerId: null,
  ...overrides,
});

const zone = (overrides: Partial<Zone> = {}): Zone => ({
  id: 'z1',
  kind: 'area',
  name: 'Sala',
  dc: null,
  skillId: null,
  cells: [0],
  ...overrides,
});

test('the error names the reason and the subject, and is for logs', () => {
  const error = new GridMapError('zone-empty', 'z1');
  expect(error.name).toBe('GridMapError');
  expect(error.message).toBe('zone-empty: "z1"');
  expect(error.reason).toBe('zone-empty');
  expect(error.subject).toBe('z1');
});

test('the fixtures are valid maps', () => {
  accepts(simpleMap());
  for (let seed = 1; seed <= 40; seed++) accepts(randomMap(seed));
});

describe('the size', () => {
  test('accepts 5 and 60 on each side', () => {
    accepts(sized(5, 5));
    accepts(sized(60, 60));
  });

  test('refuses 4 and 61 on each side', () => {
    rejects(sized(4, 5), 'width-out-of-range', '4');
    rejects(sized(61, 5), 'width-out-of-range', '61');
    rejects(sized(5, 4), 'height-out-of-range', '4');
    rejects(sized(5, 61), 'height-out-of-range', '61');
  });

  test('refuses a size that is not a whole number', () => {
    rejects(sized(5.5, 5), 'width-out-of-range', '5.5');
    rejects(sized(5, Number.NaN), 'height-out-of-range', 'NaN');
  });

  test('a cell is five feet', () => {
    rejects(simpleMap({ cellFeet: 10 }), 'cell-feet-invalid', '10');
    rejects(simpleMap({ cellFeet: 4 }), 'cell-feet-invalid', '4');
  });
});

describe('the grid', () => {
  const grid = (cellPx: number, offsetX: number, offsetY: number) =>
    simpleMap({ grid: { cellPx, offsetX, offsetY } });

  test('a cell is from 8 to 512 pixels', () => {
    accepts(grid(8, 0, 0));
    accepts(grid(512, 0, 0));
    rejects(grid(7, 0, 0), 'grid-cell-size-invalid', '7');
    rejects(grid(513, 0, 0), 'grid-cell-size-invalid', '513');
    rejects(grid(70.5, 0, 0), 'grid-cell-size-invalid', '70.5');
  });

  test('the offset is inside the first cell', () => {
    accepts(grid(70, 69, 69));
    rejects(grid(70, 70, 0), 'grid-offset-invalid', 'x');
    rejects(grid(70, -1, 0), 'grid-offset-invalid', 'x');
    rejects(grid(70, 0, 70), 'grid-offset-invalid', 'y');
    rejects(grid(70, 0, -1), 'grid-offset-invalid', 'y');
    rejects(grid(70, 0.5, 0), 'grid-offset-invalid', 'x');
  });
});

describe('the edges and the terrain', () => {
  test('one edge short or long on either axis is refused', () => {
    const map = simpleMap();
    const { horizontal, vertical } = map.edges;
    rejects(
      simpleMap({ edges: { horizontal: horizontal.slice(1), vertical } }),
      'edges-size-mismatch',
      'horizontal',
    );
    rejects(
      simpleMap({ edges: { horizontal: [...horizontal, { kind: 'wall' }], vertical } }),
      'edges-size-mismatch',
      'horizontal',
    );
    rejects(
      simpleMap({ edges: { horizontal, vertical: vertical.slice(1) } }),
      'edges-size-mismatch',
      'vertical',
    );
    rejects(
      simpleMap({ edges: { horizontal, vertical: [...vertical, { kind: 'wall' }] } }),
      'edges-size-mismatch',
      'vertical',
    );
  });

  test('one cell short or long is refused', () => {
    const { terrain } = simpleMap();
    rejects(simpleMap({ terrain: terrain.slice(1) }), 'terrain-size-mismatch', 'terrain');
    rejects(simpleMap({ terrain: [...terrain, 'normal'] }), 'terrain-size-mismatch', 'terrain');
  });

  test('a floor one cell short or long is refused', () => {
    const { floor } = simpleMap();
    rejects(simpleMap({ floor: floor.slice(1) }), 'floor-size-mismatch', 'floor');
    rejects(simpleMap({ floor: [...floor, null] }), 'floor-size-mismatch', 'floor');
  });

  test('diagonals one cell short or long are refused', () => {
    const { diagonals } = simpleMap();
    rejects(simpleMap({ diagonals: diagonals.slice(1) }), 'diagonals-size-mismatch', 'diagonals');
    rejects(
      simpleMap({ diagonals: [...diagonals, 'none'] }),
      'diagonals-size-mismatch',
      'diagonals',
    );
  });

  test('a diagonal that is not none, backslash or slash is refused, naming its cell', () => {
    const { diagonals } = simpleMap();
    const wrong = diagonals.map((diagonal, index) =>
      index === 7 ? ('wall' as unknown as Diagonal) : diagonal,
    );
    rejects(simpleMap({ diagonals: wrong }), 'diagonal-invalid', '7');
  });

  test('every kind of diagonal is accepted', () => {
    const { diagonals } = simpleMap();
    accepts(simpleMap({ diagonals: diagonals.map((_, i) => DIAGONALS[i % 3] as Diagonal) }));
  });
});

describe('the zones', () => {
  const withZones = (...zones: Zone[]) => simpleMap({ zones });

  test('accept a name of 1 to 80 characters', () => {
    accepts(withZones(zone({ name: 'a' })));
    accepts(withZones(zone({ name: 'a'.repeat(80) })));
    accepts(withZones(zone({ name: 'ñ'.repeat(80) })));
    rejects(withZones(zone({ name: '' })), 'zone-name-invalid', 'z1');
    rejects(withZones(zone({ name: '   ' })), 'zone-name-invalid', 'z1');
    rejects(withZones(zone({ name: 'a'.repeat(81) })), 'zone-name-invalid', 'z1');
  });

  test('refuse control characters and lone surrogates in the name', () => {
    for (const bad of ['a\u0000b', 'a\nb', 'a\tb', 'a\u007fb', 'a\ud800b', '\udc00']) {
      rejects(withZones(zone({ name: bad })), 'text-invalid', 'z1');
    }
    accepts(withZones(zone({ name: 'Sala 😀' })));
  });

  test('accept a difficulty class of 1 to 30 or none', () => {
    accepts(withZones(zone({ dc: 1 })));
    accepts(withZones(zone({ dc: 30 })));
    rejects(withZones(zone({ dc: 0 })), 'zone-dc-invalid', 'z1');
    rejects(withZones(zone({ dc: 31 })), 'zone-dc-invalid', 'z1');
    rejects(withZones(zone({ dc: 12.5 })), 'zone-dc-invalid', 'z1');
  });

  test('accept a skill of 1 to 64 characters or none', () => {
    accepts(withZones(zone({ skillId: 'a'.repeat(64) })));
    rejects(withZones(zone({ skillId: '' })), 'zone-skill-invalid', 'z1');
    rejects(withZones(zone({ skillId: 'a\u0000' })), 'zone-skill-invalid', 'z1');
    rejects(withZones(zone({ skillId: 'a'.repeat(65) })), 'zone-skill-invalid', 'z1');
  });

  describe('with a clue', () => {
    const clued = (clue: Partial<Clue>, overrides: Partial<Zone> = {}) =>
      withZones(
        zone({
          kind: 'trap',
          clue: { text: 'Un olor a humo', sense: 'smell', feet: 10, ...clue },
          ...overrides,
        }),
      );

    test('accept a trap or a secret with words of 1 to 160 characters, a sense and feet of 5 to 300', () => {
      accepts(clued({}));
      accepts(clued({}, { kind: 'secret' }));
      accepts(clued({ text: 'a'.repeat(160) }));
      accepts(clued({ text: 'ñ😀'.repeat(80) }));
      accepts(clued({ feet: 5 }));
      accepts(clued({ feet: 300 }));
      for (const sense of CLUE_SENSES) accepts(clued({ sense }));
    });

    test('refuse words that are empty, only spaces or longer than 160', () => {
      rejects(clued({ text: '' }), 'zone-clue-invalid', 'z1');
      rejects(clued({ text: '   ' }), 'zone-clue-invalid', 'z1');
      rejects(clued({ text: 'a'.repeat(161) }), 'zone-clue-invalid', 'z1');
    });

    test('refuse control characters and lone surrogates in the words', () => {
      for (const bad of ['a\u0000b', 'a\nb', 'a\ud800b']) {
        rejects(clued({ text: bad }), 'text-invalid', 'z1');
      }
    });

    test('refuse a sense that is not sight, sound or smell', () => {
      rejects(clued({ sense: 'touch' as ClueSense }), 'zone-clue-invalid', 'z1');
    });

    test('refuse feet outside 5 to 300 or not whole', () => {
      rejects(clued({ feet: 4 }), 'zone-clue-invalid', 'z1');
      rejects(clued({ feet: 301 }), 'zone-clue-invalid', 'z1');
      rejects(clued({ feet: 7.5 }), 'zone-clue-invalid', 'z1');
    });

    test('refuse a clue on a zone that hides nothing', () => {
      rejects(clued({}, { kind: 'trigger' }), 'zone-clue-invalid', 'z1');
      rejects(clued({}, { kind: 'area' }), 'zone-clue-invalid', 'z1');
    });
  });

  describe('with a trap', () => {
    const trapped = (trap: Partial<Trap>, overrides: Partial<Zone> = {}) =>
      withZones(
        zone({
          kind: 'trap',
          trap: {
            abilityId: 'dex',
            dc: 13,
            damage: '2d10',
            damageTypeId: 'bludgeoning',
            halfOnSuccess: true,
            conditionId: null,
            rearms: false,
            ...trap,
          },
          ...overrides,
        }),
      );

    test('accept a trap with its save, damage and condition, in any of the six abilities', () => {
      accepts(trapped({}));
      accepts(trapped({ damage: null, damageTypeId: null, conditionId: 'restrained' }));
      accepts(trapped({ damage: '5' }));
      accepts(trapped({ conditionId: 'poisoned', rearms: true, halfOnSuccess: false }));
      for (const abilityId of TRAP_ABILITIES) accepts(trapped({ abilityId }));
    });

    test('accept a difficulty of 1 to 30 and refuse the rest or a fraction', () => {
      accepts(trapped({ dc: 1 }));
      accepts(trapped({ dc: 30 }));
      rejects(trapped({ dc: 0 }), 'zone-trap-invalid', 'z1');
      rejects(trapped({ dc: 31 }), 'zone-trap-invalid', 'z1');
      rejects(trapped({ dc: 12.5 }), 'zone-trap-invalid', 'z1');
    });

    test('refuse an ability that is not one of the six', () => {
      rejects(trapped({ abilityId: 'luck' as Trap['abilityId'] }), 'zone-trap-invalid', 'z1');
    });

    test('refuse damage that is not plain dice, or has no type, or a type without damage', () => {
      rejects(trapped({ damage: '2d10kh1' }), 'zone-trap-invalid', 'z1');
      rejects(trapped({ damage: 'fire' }), 'zone-trap-invalid', 'z1');
      rejects(trapped({ damage: '' }), 'zone-trap-invalid', 'z1');
      rejects(trapped({ damageTypeId: null }), 'zone-trap-invalid', 'z1');
      rejects(trapped({ damage: null }), 'zone-trap-invalid', 'z1');
      rejects(trapped({ damageTypeId: '' }), 'zone-trap-invalid', 'z1');
      rejects(trapped({ damageTypeId: 'a'.repeat(65) }), 'zone-trap-invalid', 'z1');
    });

    test('refuse a condition that is not an id', () => {
      rejects(trapped({ conditionId: '' }), 'zone-trap-invalid', 'z1');
      rejects(trapped({ conditionId: 'a'.repeat(65) }), 'zone-trap-invalid', 'z1');
    });

    test('refuse a trap on a zone that is not a trap', () => {
      for (const kind of ['secret', 'trigger', 'area'] as const) {
        rejects(trapped({}, { kind }), 'zone-trap-invalid', 'z1');
      }
    });
  });

  test('refuse an empty zone', () => {
    rejects(withZones(zone({ cells: [] })), 'zone-empty', 'z1');
  });

  test('refuse a cell outside the map, the first and the last inside it are fine', () => {
    accepts(withZones(zone({ cells: [0, 79] })));
    rejects(withZones(zone({ cells: [80] })), 'zone-cell-outside', 'z1');
    rejects(withZones(zone({ cells: [-1] })), 'zone-cell-outside', 'z1');
    rejects(withZones(zone({ cells: [1.5] })), 'zone-cell-outside', 'z1');
  });

  test('refuse a cell twice, and cells out of order', () => {
    rejects(withZones(zone({ cells: [3, 4, 4] })), 'zone-cell-duplicate', 'z1');
    rejects(withZones(zone({ cells: [3, 3] })), 'zone-cell-duplicate', 'z1');
    rejects(withZones(zone({ cells: [4, 3] })), 'zone-cells-unsorted', 'z1');
    rejects(withZones(zone({ cells: [3, 4, 3] })), 'zone-cells-unsorted', 'z1');
    accepts(withZones(zone({ cells: [0, 3, 4] })));
  });

  test('may share cells with another zone', () => {
    accepts(withZones(zone(), zone({ id: 'z2' })));
  });

  test('need an id of 1 to 64 characters, not used by another zone', () => {
    accepts(withZones(zone({ id: 'a'.repeat(64) })));
    rejects(withZones(zone({ id: '' })), 'zone-id-invalid', '');
    rejects(withZones(zone({ id: 'a\u0000' })), 'zone-id-invalid', 'a\u0000');
    rejects(withZones(zone({ id: 'a'.repeat(65) })), 'zone-id-invalid', 'a'.repeat(65));
    rejects(withZones(zone(), zone()), 'zone-id-duplicate', 'z1');
  });
});

describe('the ambience', () => {
  const layer = (overrides: Partial<AmbienceLayer> = {}): AmbienceLayer => ({
    id: 'a1',
    kind: 'rain',
    intensity: 2,
    cells: [4, 5],
    ...overrides,
  });
  const withLayers = (...ambience: AmbienceLayer[]) => simpleMap({ ambience });

  test('may be none', () => {
    accepts(withLayers());
  });

  test('accept every kind and refuse any other', () => {
    for (const kind of ['water', 'mist', 'rain', 'dust'] as const)
      accepts(withLayers(layer({ kind })));
    rejects(withLayers(layer({ kind: 'snow' as never })), 'ambience-kind-invalid', 'a1');
  });

  test('have an intensity from 1 to 3', () => {
    for (const intensity of [1, 2, 3]) accepts(withLayers(layer({ intensity })));
    for (const intensity of [0, 4, 1.5, -1, Number.NaN]) {
      rejects(withLayers(layer({ intensity })), 'ambience-intensity-invalid', 'a1');
    }
  });

  test('refuse an empty layer', () => {
    rejects(withLayers(layer({ cells: [] })), 'ambience-empty', 'a1');
  });

  test('refuse a cell outside the map, the first and the last inside it are fine', () => {
    accepts(withLayers(layer({ cells: [0, 79] })));
    rejects(withLayers(layer({ cells: [80] })), 'ambience-cell-outside', 'a1');
    rejects(withLayers(layer({ cells: [-1] })), 'ambience-cell-outside', 'a1');
    rejects(withLayers(layer({ cells: [1.5] })), 'ambience-cell-outside', 'a1');
  });

  test('refuse a cell twice, and cells out of order', () => {
    rejects(withLayers(layer({ cells: [3, 4, 4] })), 'ambience-cell-duplicate', 'a1');
    rejects(withLayers(layer({ cells: [3, 3] })), 'ambience-cell-duplicate', 'a1');
    rejects(withLayers(layer({ cells: [4, 3] })), 'ambience-cells-unsorted', 'a1');
    rejects(withLayers(layer({ cells: [3, 4, 3] })), 'ambience-cells-unsorted', 'a1');
    accepts(withLayers(layer({ cells: [0, 3, 4] })));
  });

  test('need an id of 1 to 64 characters, not used by another layer', () => {
    accepts(withLayers(layer({ id: 'a'.repeat(64) })));
    rejects(withLayers(layer({ id: '' })), 'ambience-id-invalid', '');
    rejects(withLayers(layer({ id: 'a\u0000' })), 'ambience-id-invalid', 'a\u0000');
    rejects(withLayers(layer({ id: 'a'.repeat(65) })), 'ambience-id-invalid', 'a'.repeat(65));
    rejects(
      withLayers(layer(), layer({ kind: 'mist', cells: [9] })),
      'ambience-id-duplicate',
      'a1',
    );
  });

  test('may share a cell between kinds but not within one', () => {
    accepts(withLayers(layer(), layer({ id: 'a2', kind: 'mist' })));
    accepts(withLayers(layer(), layer({ id: 'a2', cells: [6] })));
    rejects(
      withLayers(layer(), layer({ id: 'a2', intensity: 1, cells: [5, 6] })),
      'ambience-overlap',
      'a2',
    );
    rejects(
      withLayers(layer({ cells: [5] }), layer({ id: 'a2', cells: [5] })),
      'ambience-overlap',
      'a2',
    );
  });

  test('keep the overlap check per kind for each of the four kinds', () => {
    for (const kind of ['water', 'mist', 'rain', 'dust'] as const) {
      rejects(withLayers(layer({ kind }), layer({ id: 'a2', kind })), 'ambience-overlap', 'a2');
    }
  });
});

describe('the tokens', () => {
  const withTokens = (...tokens: MapToken[]) => simpleMap({ tokens, lights: [] });

  test('have a size category that agrees with their footprint', () => {
    for (const [category, size] of [
      ['tiny', 1],
      ['small', 1],
      ['medium', 1],
      ['large', 2],
      ['huge', 3],
      ['gargantuan', 4],
    ] as const) {
      accepts(withTokens(token({ category, size, x: 0, y: 0 })));
    }
    rejects(withTokens(token({ category: 'large', size: 1 })), 'token-category-invalid', 't1');
    rejects(withTokens(token({ category: 'tiny', size: 2 })), 'token-category-invalid', 't1');
    rejects(withTokens(token({ category: 'huge', size: 2 })), 'token-category-invalid', 't1');
    rejects(withTokens(token({ category: 'medium', size: 4 })), 'token-category-invalid', 't1');
    rejects(withTokens(token({ category: 'dragon' as never })), 'token-category-invalid', 't1');
  });

  test('are from 1 to 4 cells wide', () => {
    accepts(withTokens(token({ size: 4, x: 0, y: 0 })));
    rejects(withTokens(token({ size: 0 })), 'token-size-invalid', 't1');
    rejects(withTokens(token({ size: 5 })), 'token-size-invalid', 't1');
    rejects(withTokens(token({ size: 1.5 })), 'token-size-invalid', 't1');
  });

  test('fit in the map, the corners included', () => {
    accepts(withTokens(token({ x: 0, y: 0 })));
    accepts(withTokens(token({ x: 9, y: 7 })));
    accepts(withTokens(token({ x: 8, y: 6, size: 2 })));
    rejects(withTokens(token({ x: -1 })), 'token-outside', 't1');
    rejects(withTokens(token({ y: -1 })), 'token-outside', 't1');
    rejects(withTokens(token({ x: 10 })), 'token-outside', 't1');
    rejects(withTokens(token({ y: 8 })), 'token-outside', 't1');
    rejects(withTokens(token({ x: 9, size: 2 })), 'token-outside', 't1');
    rejects(withTokens(token({ y: 7, size: 2 })), 'token-outside', 't1');
    rejects(withTokens(token({ x: 0.5 })), 'token-outside', 't1');
    rejects(withTokens(token({ y: 0.5 })), 'token-outside', 't1');
  });

  test('have a label without control characters or lone surrogates', () => {
    for (const bad of ['a\u0000b', 'a\nb', 'a\ud800b', '\udc00']) {
      rejects(withTokens(token({ label: bad })), 'text-invalid', 't1');
    }
    accepts(withTokens(token({ label: 'Orco 😀' })));
  });

  test('have a label of 1 to 40 characters', () => {
    accepts(withTokens(token({ label: 'a' })));
    accepts(withTokens(token({ label: 'ñ'.repeat(40) })));
    rejects(withTokens(token({ label: '' })), 'token-label-invalid', 't1');
    rejects(withTokens(token({ label: 'a'.repeat(41) })), 'token-label-invalid', 't1');
  });

  test('have an owner of 1 to 64 characters or none', () => {
    accepts(withTokens(token({ ownerId: 'a'.repeat(64) })));
    rejects(withTokens(token({ monsterId: '' })), 'token-monster-invalid', 't1');
    rejects(withTokens(token({ ownerId: '' })), 'token-owner-invalid', 't1');
    rejects(withTokens(token({ ownerId: 'a\u0000' })), 'token-owner-invalid', 't1');
    rejects(withTokens(token({ ownerId: 'a'.repeat(65) })), 'token-owner-invalid', 't1');
  });

  test('have one of the four sides', () => {
    for (const side of ['party', 'foe', 'neutral', 'ambient'] as const) {
      accepts(withTokens(token({ side })));
    }
    rejects(withTokens(token({ side: 'enemy' as never })), 'token-side-invalid', 't1');
    rejects(withTokens(token({ side: undefined as never })), 'token-side-invalid', 't1');
  });

  test('are hidden or not, nothing else', () => {
    accepts(withTokens(token({ hidden: true })));
    accepts(withTokens(token({ hidden: false })));
    rejects(withTokens(token({ hidden: 1 as never })), 'token-hidden-invalid', 't1');
    rejects(withTokens(token({ hidden: undefined as never })), 'token-hidden-invalid', 't1');
  });

  test('a large token that runs off the map is refused, wherever it runs off', () => {
    rejects(withTokens(token({ x: 9, y: 0, size: 2, category: 'large' })), 'token-outside', 't1');
    rejects(withTokens(token({ x: 0, y: 7, size: 2, category: 'large' })), 'token-outside', 't1');
    rejects(
      withTokens(token({ x: 8, y: 5, size: 4, category: 'gargantuan' })),
      'token-outside',
      't1',
    );
    accepts(withTokens(token({ x: 6, y: 4, size: 4, category: 'gargantuan' })));
  });

  test('cannot overlap, however big, but may touch', () => {
    accepts(withTokens(token(), token({ id: 't2', x: 2 }), token({ id: 't3', y: 2 })));
    rejects(withTokens(token(), token({ id: 't2' })), 'token-overlap', 't2');
    rejects(withTokens(token({ size: 3 }), token({ id: 't2', x: 3, y: 3 })), 'token-overlap', 't2');
    accepts(withTokens(token({ size: 3 }), token({ id: 't2', x: 4, y: 4 })));
    rejects(
      withTokens(token({ x: 2, y: 2 }), token({ id: 't2', x: 1, y: 1, size: 2 })),
      'token-overlap',
      't2',
    );
  });

  test('need an id of 1 to 64 characters, not used by another token', () => {
    accepts(withTokens(token({ id: 'a'.repeat(64) })));
    rejects(withTokens(token({ id: '' })), 'token-id-invalid', '');
    rejects(withTokens(token({ id: 'a\u0000' })), 'token-id-invalid', 'a\u0000');
    rejects(withTokens(token({ id: 'a'.repeat(65) })), 'token-id-invalid', 'a'.repeat(65));
    rejects(withTokens(token(), token({ x: 5 })), 'token-id-duplicate', 't1');
  });
});

describe('the lights', () => {
  const light = (overrides = {}) => ({ ...simpleMap().lights[0], ...overrides }) as never;
  const withLight = (overrides = {}) => simpleMap({ lights: [light(overrides)] });

  test('stand on a cell of the map', () => {
    accepts(withLight({ x: 0, y: 0 }));
    accepts(withLight({ x: 9, y: 7 }));
    rejects(withLight({ x: -1 }), 'light-outside', '0');
    rejects(withLight({ y: -1 }), 'light-outside', '0');
    rejects(withLight({ x: 10 }), 'light-outside', '0');
    rejects(withLight({ y: 8 }), 'light-outside', '0');
    rejects(withLight({ x: 1.5 }), 'light-outside', '0');
    rejects(withLight({ y: 1.5 }), 'light-outside', '0');
  });

  test('name the light by its position in the list', () => {
    rejects(simpleMap({ lights: [light(), light({ id: 'l2', x: 10 })] }), 'light-outside', '1');
  });

  test('have an id of their own, not shared with another light', () => {
    accepts(simpleMap({ lights: [light(), light({ id: 'l2' })] }));
    rejects(withLight({ id: '' }), 'light-id-invalid', '0');
    rejects(withLight({ id: 'a'.repeat(65) }), 'light-id-invalid', '0');
    accepts(withLight({ id: 'a'.repeat(64) }));
    rejects(simpleMap({ lights: [light(), light()] }), 'light-id-duplicate', '1');
  });

  test('have radii from 0 to 1000 feet and not both zero', () => {
    accepts(withLight({ brightFeet: 0, dimFeet: 5 }));
    accepts(withLight({ brightFeet: 5, dimFeet: 0 }));
    accepts(withLight({ brightFeet: 1000, dimFeet: 1000 }));
    rejects(withLight({ brightFeet: 0, dimFeet: 0 }), 'light-radius-invalid', '0');
    rejects(withLight({ brightFeet: -1 }), 'light-radius-invalid', '0');
    rejects(withLight({ dimFeet: -1 }), 'light-radius-invalid', '0');
    rejects(withLight({ brightFeet: 1001 }), 'light-radius-invalid', '0');
    rejects(withLight({ dimFeet: 1001 }), 'light-radius-invalid', '0');
    rejects(withLight({ brightFeet: 2.5 }), 'light-radius-invalid', '0');
  });

  test('have a color of the form #rrggbb', () => {
    accepts(withLight({ color: '#FFcc00' }));
    for (const color of ['ffcc00', '#ffcc0', '#ffcc000', '#gggggg', '', '#ffcc00\n', 'x#ffcc00']) {
      rejects(withLight({ color }), 'light-color-invalid', '0');
    }
  });

  test('are carried only by a token of the map', () => {
    accepts(withLight({ tokenId: null }));
    rejects(withLight({ tokenId: 'nobody' }), 'light-token-unknown', '0');
  });
});

describe('the props', () => {
  const furnished = (...props: ReturnType<typeof placed>[]) => sized(8, 6, { props });

  test('a map with none, an empty list or props in bounds is accepted', () => {
    accepts(sized(8, 6));
    accepts(furnished());
    accepts(furnished(placed('table', 1, 1), placed('chair', 3, 1), placed('sarcophagus', 6, 4)));
  });

  test('a prop may stand against every border of the map, turned or not', () => {
    accepts(furnished(placed('sarcophagus', 0, 0)));
    accepts(furnished(placed('sarcophagus', 7, 4)));
    accepts(furnished(placed('sarcophagus', 6, 5, 90)));
    accepts(furnished(placed('table', 0, 0, 270)));
    accepts(furnished(placed('table', 6, 5, 180)));
  });

  test('a prop that sticks out of the map, on any side, is refused', () => {
    rejects(furnished(placed('sarcophagus', 7, 5, 0, 'a')), 'prop-outside', 'a');
    rejects(furnished(placed('sarcophagus', 7, 4, 90, 'a')), 'prop-outside', 'a');
    rejects(furnished(placed('table', 7, 0, 0, 'a')), 'prop-outside', 'a');
    rejects(furnished(placed('table', 6, 5, 90, 'a')), 'prop-outside', 'a');
    rejects(furnished(placed('chair', -1, 0, 0, 'a')), 'prop-outside', 'a');
    rejects(furnished(placed('chair', 0, -1, 0, 'a')), 'prop-outside', 'a');
    rejects(furnished(placed('chair', 8, 0, 0, 'a')), 'prop-outside', 'a');
    rejects(furnished(placed('chair', 0, 6, 0, 'a')), 'prop-outside', 'a');
  });

  test('a prop off the grid lines is refused', () => {
    rejects(furnished(placed('chair', 1.5, 1, 0, 'a')), 'prop-outside', 'a');
    rejects(furnished(placed('chair', 1, 1.5, 0, 'a')), 'prop-outside', 'a');
  });

  test('a prop that is not in the catalogue is refused', () => {
    rejects(furnished(placed('dragon', 1, 1, 0, 'a')), 'prop-unknown', 'a');
  });

  test('a rotation that is not a quarter turn is refused', () => {
    rejects(
      furnished({ ...placed('chair', 1, 1, 0, 'a'), rotation: 45 as 0 }),
      'prop-rotation-invalid',
      'a',
    );
  });

  test('ids must be clean, not too long and not repeated', () => {
    rejects(furnished(placed('chair', 1, 1, 0, '')), 'prop-id-invalid', '');
    rejects(furnished(placed('chair', 1, 1, 0, 'x'.repeat(65))), 'prop-id-invalid', 'x'.repeat(65));
    accepts(furnished(placed('chair', 1, 1, 0, 'x'.repeat(64))));
    rejects(
      furnished(placed('chair', 1, 1, 0, 'a'), placed('chair', 3, 3, 0, 'a')),
      'prop-id-duplicate',
      'a',
    );
  });

  test('two props may not share a cell, in any part of either', () => {
    rejects(furnished(placed('chair', 1, 1), placed('chair', 1, 1, 0, 'b')), 'prop-overlap', 'b');
    rejects(furnished(placed('table', 1, 1), placed('chair', 2, 1, 0, 'b')), 'prop-overlap', 'b');
    rejects(
      furnished(placed('table', 1, 1, 90), placed('chair', 1, 2, 0, 'b')),
      'prop-overlap',
      'b',
    );
    accepts(furnished(placed('table', 1, 1), placed('chair', 3, 1)));
    accepts(furnished(placed('table', 1, 1, 90), placed('chair', 2, 1), placed('chair', 1, 3)));
  });

  test('a prop may lie over walls, terrain, tokens and lights', () => {
    const map = simpleMap();
    accepts({ ...map, props: [placed('chair', map.tokens[0]?.x ?? 0, map.tokens[0]?.y ?? 0)] });
  });

  test('at most two hundred', () => {
    const rows = Array.from({ length: 200 }, (_, index) =>
      placed('chair', index % 30, Math.floor(index / 30)),
    );
    accepts(sized(30, 8, { props: rows }));
    rejects(
      sized(30, 8, { props: [...rows, placed('chair', 20, 7, 0, 'extra')] }),
      'props-too-many',
      '201',
    );
  });
});

describe('the background', () => {
  test('is an asset id of the form of a uuid, or none', () => {
    accepts(simpleMap({ background: null }));
    accepts(simpleMap({ background: { assetId: ASSET_ID.toUpperCase() } }));
    for (const assetId of ['', 'nope', `${ASSET_ID}0`, ` ${ASSET_ID}`, `${ASSET_ID}\n`]) {
      rejects(simpleMap({ background: { assetId } }), 'background-invalid', 'background');
    }
  });
});

describe('the fog switch', () => {
  test('is on or off, nothing else', () => {
    accepts(simpleMap({ fog: true }));
    accepts(simpleMap({ fog: false }));
    for (const fog of [undefined, null, 0, 1, 'true']) {
      rejects(simpleMap({ fog: fog as unknown as boolean }), 'fog-invalid', 'fog');
    }
  });
});

test('reports the first problem in the order of the map', () => {
  rejects(
    simpleMap({ width: 4, cellFeet: 10, tokens: [token({ size: 9 })] }),
    'width-out-of-range',
    '4',
  );
});
