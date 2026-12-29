// Generated from src/application/board/mapCodec.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { assertGridMap } from '../../domain/board/assertGridMap.ts';
import { isCleanText } from '../../domain/board/cleanText.ts';
import { horizontalCount, verticalCount } from '../../domain/board/edges.ts';
import {
  AMBIENCE_KINDS,
  AMBIENT_LIGHTS,
  type AmbienceLayer,
  type AmbientLight,
  CLUE_SENSES,
  DIAGONALS,
  type Diagonal,
  type DoorState,
  type Edge,
  type GridMap,
  type Light,
  MATERIALS,
  MAX_SIDE,
  type MapToken,
  type Material,
  type Passage,
  type PlacedProp,
  PROP_ROTATIONS,
  SIZE_CATEGORIES,
  type Terrain,
  TOKEN_SIDES,
  TRAP_ABILITIES,
  type Trap,
  type Zone,
} from '../../domain/board/GridMap.ts';
import { GridMapError } from '../../domain/board/GridMapError.ts';
import {
  boolean,
  integer,
  isObject,
  list,
  literal,
  nullable,
  type Parser,
  readOrNull,
  shape,
  string,
  withOptional,
} from '../../domain/shared/schema.ts';
import { MAP_NAME_MAX_LENGTH, type MapSummary, type StoredMap } from './MapRepository.ts';

export const MAP_SCHEMA_VERSION = 4;

const FLOORLESS_VERSION = 3;

/** Packed in base64. No floor while no cell has a material, so older clients read such maps. */
export type MapData = {
  width: number;
  height: number;
  cellFeet: number;
  grid: GridMap['grid'];
  edges: string;
  terrain: string;
  floor?: string;
  zones: Zone[];
  lights: Light[];
  tokens: MapToken[];
  ambience: AmbienceLayer[];
  ambientLight: AmbientLight;
  fog: boolean;
  /** Written only as `false`, so older clients read a map that shows its grid. */
  gridShown?: false;
  /** Written only as `false`, for the same reason as `gridShown`. */
  wallsShown?: false;
  /** Written only while some cell has a diagonal wall, for the same reason as `gridShown`. */
  diagonals?: string;
  /** Written only while the map has props, for the same reason as `gridShown`. */
  props?: PlacedProp[];
  /** Written only once the party has left the map, for the same reason as `gridShown`. */
  passages?: Passage[];
};

type MapDataV3 = Omit<MapData, 'floor'>;

type MapDataV2 = Omit<MapDataV3, 'ambientLight'>;

type MapDataV1 = Omit<MapDataV2, 'ambience'>;

export type MapRecord = {
  id: string;
  name: string;
  schemaVersion: number;
  data: unknown;
  backgroundAssetId: string | null;
  updatedAt: string;
};

export type MapColumns = Pick<MapRecord, 'schemaVersion' | 'data' | 'backgroundAssetId'>;

const DOOR_STATES: readonly DoorState[] = ['closed', 'open', 'locked'];

const EDGE_VALUES: readonly Edge[] = [
  { kind: 'none' },
  { kind: 'wall' },
  { kind: 'window' },
  ...DOOR_STATES.map((state): Edge => ({ kind: 'door', state })),
  ...DOOR_STATES.map((state): Edge => ({ kind: 'secretDoor', state })),
];

const TERRAIN_VALUES: readonly Terrain[] = ['normal', 'difficult', 'water', 'impassable'];

/** Four bits hold sixteen, and there are sixteen: one more needs another version of the data. */
const FLOOR_VALUES: readonly (Material | null)[] = [null, ...MATERIALS];

const DIAGONAL_VALUES: readonly Diagonal[] = DIAGONALS;

const edgeKey = (edge: Edge): string =>
  'state' in edge ? `${edge.kind}:${edge.state}` : edge.kind;

const EDGE_CODES = new Map(EDGE_VALUES.map((edge, code) => [edgeKey(edge), code]));
const TERRAIN_CODES = new Map(TERRAIN_VALUES.map((terrain, code) => [terrain, code]));
const FLOOR_CODES = new Map(FLOOR_VALUES.map((material, code) => [material, code]));
const DIAGONAL_CODES = new Map(DIAGONAL_VALUES.map((diagonal, code) => [diagonal, code]));

function toBase64(bytes: Uint8Array): string {
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
}

/** First value in the high four bits; a missing last partner counts as zero. */
function packNibbles(values: readonly number[]): string {
  return toBase64(
    Uint8Array.from(
      { length: Math.ceil(values.length / 2) },
      (_, byte) => ((values[2 * byte] as number) << 4) | (values[2 * byte + 1] as number),
    ),
  );
}

/**
 * Null unless exactly what `packNibbles` writes. `count` must come from a checked size, never from
 * the data.
 */
function unpackNibbles(text: string, count: number): number[] | null {
  let binary: string;
  try {
    binary = atob(text);
  } catch {
    return null;
  }
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  const values = Array.from({ length: count }, (_, index) => {
    const byte = bytes[index >> 1] as number;
    return index % 2 === 0 ? byte >> 4 : byte & 15;
  });
  return packNibbles(values) === text ? values : null;
}

const withDefaults = (
  items: unknown,
  fill: (item: Record<string, unknown>, index: number) => object,
) =>
  Array.isArray(items)
    ? items.map((item, index) => (isObject(item) ? fill(item, index) : item))
    : items;

/**
 * Older data: the side comes from the kind (player is party, else foe), nothing is hidden, no
 * monster, a light's id is its index. What is there is left as is.
 */
function fillOlderFields(raw: Record<string, unknown>): Record<string, unknown> {
  return {
    ...raw,
    tokens: withDefaults(raw.tokens, (token) => ({
      side: token.kind === 'player' ? 'party' : 'foe',
      hidden: false,
      monsterId: null,
      ...token,
    })),
    lights: withDefaults(raw.lights, (light, index) => ({ id: `l${index}`, ...light })),
  };
}

const parseZoneBase = shape({
  id: string,
  kind: literal('trap', 'secret', 'trigger', 'area'),
  name: string,
  dc: nullable(integer),
  skillId: nullable(string),
  cells: list(integer),
});

const parseClue = shape({ text: string, sense: literal(...CLUE_SENSES), feet: integer });

const parseTrapBase = shape({
  abilityId: literal(...TRAP_ABILITIES),
  dc: integer,
  damage: nullable(string),
  damageTypeId: nullable(string),
  halfOnSuccess: boolean,
  conditionId: nullable(string),
  rearms: boolean,
});

const parseTrap: Parser<Trap> = withOptional(parseTrapBase, { burstFeet: integer });

/** Zones without them do not write them, and an older reader keeps them as they are. */
const parseZone: Parser<Zone> = withOptional(parseZoneBase, {
  clue: parseClue,
  trap: parseTrap,
});

const parseZones = list(parseZone);

const parseLights = list(
  withOptional(
    shape({
      id: string,
      x: integer,
      y: integer,
      brightFeet: integer,
      dimFeet: integer,
      color: string,
      flicker: literal('none', 'torch', 'magic'),
      tokenId: nullable(string),
    }),
    { hidden: boolean },
  ),
);

const parseTokens = list(
  shape({
    id: string,
    x: integer,
    y: integer,
    size: integer,
    category: literal(...SIZE_CATEGORIES),
    label: string,
    kind: literal('player', 'npc', 'monster'),
    side: literal(...TOKEN_SIDES),
    hidden: boolean,
    monsterId: nullable(string),
    ownerId: nullable(string),
  }),
);

const parseProps = list(
  shape({
    id: string,
    propId: string,
    x: integer,
    y: integer,
    rotation: literal(...PROP_ROTATIONS),
  }),
);

const parseGeometry = {
  width: integer,
  height: integer,
  cellFeet: integer,
  grid: shape({ cellPx: integer, offsetX: integer, offsetY: integer }),
  edges: string,
  terrain: string,
  zones: parseZones,
  lights: parseLights,
  tokens: parseTokens,
};

const parseAmbience = list(
  shape({
    id: string,
    kind: literal(...AMBIENCE_KINDS),
    intensity: integer,
    cells: list(integer),
  }),
);

const parseMapDataV1: Parser<MapDataV1> = shape({ ...parseGeometry, fog: boolean });

const parseMapDataV2: Parser<MapDataV2> = shape({
  ...parseGeometry,
  ambience: parseAmbience,
  fog: boolean,
});

const parseMapDataV3: Parser<MapDataV3> = shape({
  ...parseGeometry,
  ambience: parseAmbience,
  ambientLight: literal(...AMBIENT_LIGHTS),
  fog: boolean,
});

const parseMapDataV4: Parser<MapData> = (raw) => {
  if (!isObject(raw) || !Object.hasOwn(raw, 'floor')) return parseMapDataV3(raw);
  const { floor, ...rest } = raw;
  return { ...parseMapDataV3(rest), floor: string(floor) };
};

type MapBody = Omit<GridMap, 'background'>;
type Flags = Pick<GridMap, 'gridShown' | 'wallsShown'>;
type VersionedBody = Omit<MapBody, keyof Flags | 'diagonals' | 'props'>;

/** Horizontal edges then vertical ones, four bits each. Null when the data does not unpack. */
function unpack(data: MapData): VersionedBody | null {
  const { width, height } = data;
  // Only the upper bound guards the allocation below; a side too small is refused by the rules of a map.
  if (!(width <= MAX_SIDE && height <= MAX_SIDE)) return null;
  const horizontalLength = horizontalCount(width, height);
  const edgeCodes = unpackNibbles(data.edges, horizontalLength + verticalCount(width, height));
  const terrainCodes = unpackNibbles(data.terrain, width * height);
  const floorCodes =
    data.floor === undefined
      ? Array.from({ length: width * height }, () => 0)
      : unpackNibbles(data.floor, width * height);
  if (!edgeCodes || !terrainCodes || !floorCodes) return null;
  const edges: (Edge | undefined)[] = edgeCodes.map((code) => EDGE_VALUES[code]);
  const terrain: (Terrain | undefined)[] = terrainCodes.map((code) => TERRAIN_VALUES[code]);
  const floor = floorCodes.map((code) => FLOOR_VALUES[code] as Material | null);
  if (edges.includes(undefined) || terrain.includes(undefined)) return null;
  return {
    width,
    height,
    cellFeet: data.cellFeet,
    grid: data.grid,
    edges: {
      horizontal: edges.slice(0, horizontalLength) as Edge[],
      vertical: edges.slice(horizontalLength) as Edge[],
    },
    terrain: terrain as Terrain[],
    floor,
    zones: data.zones,
    lights: data.lights,
    tokens: data.tokens,
    ambience: data.ambience,
    ambientLight: data.ambientLight,
    fog: data.fog,
  };
}

/**
 * Null when unreadable. A new version adds its case here, upgrading what older cases read. Maps
 * from before the ambient light read as dark, as they were played: players get no carried lights,
 * so no rule on a map's lights could give both copies the same answer.
 */
function migrateVersioned(
  raw: Record<string, unknown>,
  schemaVersion: number,
): VersionedBody | null {
  switch (schemaVersion) {
    case 1: {
      const data = readOrNull(parseMapDataV1, fillOlderFields(raw));
      return data && unpack({ ...data, ambience: [], ambientLight: 'dark' });
    }
    case 2: {
      const data = readOrNull(parseMapDataV2, fillOlderFields(raw));
      return data && unpack({ ...data, ambientLight: 'dark' });
    }
    case 3: {
      const data = readOrNull(parseMapDataV3, fillOlderFields(raw));
      return data && unpack(data);
    }
    case 4: {
      const data = readOrNull(parseMapDataV4, fillOlderFields(raw));
      return data && unpack(data);
    }
    default:
      return null;
  }
}

type Optionals = {
  rest: Record<string, unknown>;
  flags: Flags;
  diagonals: string | undefined;
  props: PlacedProp[] | undefined;
  passages: Passage[] | undefined;
};

const parsePassages = list(shape({ to: string, x: integer, y: integer }));

/**
 * Null when the data or one of these fields is malformed. `leftAt` is what 0.307.10 wrote in place
 * of the passages, and it is not read.
 */
function splitFlags(raw: unknown): Optionals | null {
  if (!isObject(raw)) return null;
  const {
    gridShown = true,
    wallsShown = true,
    diagonals,
    props,
    passages,
    leftAt: _,
    ...rest
  } = raw;
  const grid = readOrNull(boolean, gridShown);
  const walls = readOrNull(boolean, wallsShown);
  const crossing = diagonals === undefined ? undefined : readOrNull(string, diagonals);
  const furniture = props === undefined ? undefined : readOrNull(parseProps, props);
  const ways = passages === undefined ? undefined : readOrNull(parsePassages, passages);
  if (grid === null || walls === null || furniture === null || ways === null) return null;
  // Stryker disable next-line ConditionalExpression: equivalent, what is no text does not unpack to the cells either
  if (crossing === null) return null;
  return {
    rest,
    flags: { gridShown: grid, wallsShown: walls },
    diagonals: crossing,
    props: furniture,
    passages: ways,
  };
}

/** No text means no diagonal anywhere; null when it does not unpack. */
function unpackDiagonals(text: string | undefined, count: number): Diagonal[] | null {
  if (text === undefined) return Array.from({ length: count }, () => 'none');
  const codes = unpackNibbles(text, count);
  const diagonals = codes?.map((code): Diagonal | undefined => DIAGONAL_VALUES[code]);
  return diagonals && !diagonals.includes(undefined) ? (diagonals as Diagonal[]) : null;
}

/**
 * Maps written before these fields show grid and walls and have no diagonals, props or passages.
 */
export function migrateMapData(raw: unknown, schemaVersion: number): MapBody | null {
  const split = splitFlags(raw);
  if (split === null) return null;
  const body = migrateVersioned(split.rest, schemaVersion);
  if (body === null) return null;
  const diagonals = unpackDiagonals(split.diagonals, body.width * body.height);
  return (
    diagonals && {
      ...body,
      ...split.flags,
      diagonals,
      ...(split.props && { props: split.props }),
      ...(split.passages && { passages: split.passages }),
    }
  );
}

export function packMap(map: GridMap): MapData {
  const painted = map.floor.some((material) => material !== null);
  const crossed = map.diagonals.some((diagonal) => diagonal !== 'none');
  const props = map.props ?? [];
  return {
    width: map.width,
    height: map.height,
    cellFeet: map.cellFeet,
    grid: map.grid,
    edges: packNibbles(
      [...map.edges.horizontal, ...map.edges.vertical].map(
        (edge) => EDGE_CODES.get(edgeKey(edge)) as number,
      ),
    ),
    terrain: packNibbles(map.terrain.map((terrain) => TERRAIN_CODES.get(terrain) as number)),
    ...(painted && {
      floor: packNibbles(map.floor.map((material) => FLOOR_CODES.get(material) as number)),
    }),
    zones: [...map.zones],
    lights: [...map.lights],
    tokens: [...map.tokens],
    ambience: [...map.ambience],
    ambientLight: map.ambientLight,
    fog: map.fog,
    ...(crossed && {
      diagonals: packNibbles(
        map.diagonals.map((diagonal) => DIAGONAL_CODES.get(diagonal) as number),
      ),
    }),
    ...(props.length > 0 && { props: [...props] }),
    ...(map.passages && { passages: [...map.passages] }),
    ...(!map.gridShown && { gridShown: false as const }),
    ...(!map.wallsShown && { wallsShown: false as const }),
  };
}

/**
 * Version with floor only when a cell has a material: older clients read every map without one and
 * refuse the others.
 */
export const schemaVersionOf = (map: GridMap): number =>
  map.floor.some((material) => material !== null) ? MAP_SCHEMA_VERSION : FLOORLESS_VERSION;

export function toColumns(map: GridMap): MapColumns {
  return {
    schemaVersion: schemaVersionOf(map),
    data: packMap(map),
    backgroundAssetId: map.background?.assetId ?? null,
  };
}

function isPlayable(map: GridMap): boolean {
  try {
    assertGridMap(map);
    return true;
  } catch (error) {
    if (error instanceof GridMapError) return false;
    throw error;
  }
}

/** Read back from JSON with the strict parser: what would not read back is not stored. */
export function toValidColumns(map: GridMap): MapColumns | null {
  if (!isPlayable(map)) return null;
  const columns = toColumns(map);
  const data: unknown = JSON.parse(JSON.stringify(columns.data));
  return migrateMapData(data, columns.schemaVersion) ? { ...columns, data } : null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isMapId = (id: string): boolean => UUID.test(id);

/** 1 to 80 code points, as the database counts them. */
export const isMapName = (name: string): boolean => {
  const { length } = [...name];
  return length <= MAP_NAME_MAX_LENGTH && name.trim() !== '' && isCleanText(name);
};

export function mapOfColumns(columns: MapColumns): GridMap | null {
  const body = migrateMapData(columns.data, columns.schemaVersion);
  // Stryker disable next-line ConditionalExpression: without it a null body spreads into a map with no grid, which the rules refuse just the same
  if (body === null) return null;
  const map: GridMap = {
    ...body,
    background: columns.backgroundAssetId === null ? null : { assetId: columns.backgroundAssetId },
  };
  return isPlayable(map) ? map : null;
}

export function fromRecord(record: MapRecord): StoredMap | null {
  const map = mapOfColumns(record);
  return map && { id: record.id, name: record.name, map, updatedAt: record.updatedAt };
}

export function summarize({ id, name, map, updatedAt }: StoredMap): MapSummary {
  return { id, name, width: map.width, height: map.height, updatedAt };
}
