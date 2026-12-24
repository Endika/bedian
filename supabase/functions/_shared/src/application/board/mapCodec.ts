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

/** The newest version of the stored data; see `schemaVersionOf` for the one a map is written with. */
export const MAP_SCHEMA_VERSION = 4;

/** The version without a floor: what a client from before the materials reads. */
const FLOORLESS_VERSION = 3;

/**
 * The map without what has a column of its own, as `data` keeps it: edges, terrain and floor packed
 * in base64. The floor is left out while no cell has a material, so that a map that does not use them
 * is exactly what a client from before the floor reads.
 */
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
  /** Written only as `false`: a map that shows its grid is exactly what a client from before this field reads. */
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

/** What version 3 stored: the map before it had a floor. */
type MapDataV3 = Omit<MapData, 'floor'>;

/** What version 2 stored: the map before it had an ambient light. */
type MapDataV2 = Omit<MapDataV3, 'ambientLight'>;

/** What version 1 stored: the map before it had ambience. */
type MapDataV1 = Omit<MapDataV2, 'ambience'>;

/** A row as the store keeps it, before anything is read from `data`. */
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

/** The value of each edge in its four bits: its position in this list. */
const EDGE_VALUES: readonly Edge[] = [
  { kind: 'none' },
  { kind: 'wall' },
  { kind: 'window' },
  ...DOOR_STATES.map((state): Edge => ({ kind: 'door', state })),
  ...DOOR_STATES.map((state): Edge => ({ kind: 'secretDoor', state })),
];

/** The value of each kind of terrain in its four bits: its position in this list. */
const TERRAIN_VALUES: readonly Terrain[] = ['normal', 'difficult', 'water', 'impassable'];

/** The value of each material in its four bits: its position in this list plus one, zero being no material. */
const FLOOR_VALUES: readonly (Material | null)[] = [null, ...MATERIALS];

/** The value of each diagonal in its four bits: its position in this list. */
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

/**
 * Two values per byte, the first in the high four bits. An odd last value has no partner: the
 * missing one reads as undefined, which a bitwise or takes as zero, so the low bits stay clear.
 */
function packNibbles(values: readonly number[]): string {
  return toBase64(
    Uint8Array.from(
      { length: Math.ceil(values.length / 2) },
      (_, byte) => ((values[2 * byte] as number) << 4) | (values[2 * byte + 1] as number),
    ),
  );
}

/**
 * The `count` values packed in the text, or null when it is not exactly what `packNibbles` writes
 * for that many. The count must already be small: it comes from a checked size, never from the data.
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
 * Data written before tokens had a side, a hidden flag or a monster, and before lights had an id: the
 * side comes from the kind (a player is of the party, anything else a foe), nothing is hidden, the
 * monster is none and the id of a light is its place in the list. What is there is left as it is.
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

const parseTrap = shape({
  abilityId: literal(...TRAP_ABILITIES),
  dc: integer,
  damage: nullable(string),
  damageTypeId: nullable(string),
  halfOnSuccess: boolean,
  conditionId: nullable(string),
  rearms: boolean,
});

/** A zone with the optional `clue` and `trap`, which a zone without them does not write and an older reader keeps as they are. */
const parseZone: Parser<Zone> = withOptional(parseZoneBase, {
  clue: parseClue,
  trap: parseTrap,
});

const parseZones = list(parseZone);

const parseLights = list(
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

/**
 * The stored data in the shape of the current map. The edges are the horizontal ones followed by the
 * vertical ones, in one run of four-bit values; the sizes are known from the map, so the text must
 * be exactly as long as they say. Null when the data does not unpack.
 */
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
  const floor: (Material | null | undefined)[] = floorCodes.map((code) => FLOOR_VALUES[code]);
  if (edges.includes(undefined) || terrain.includes(undefined) || floor.includes(undefined)) {
    return null;
  }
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
    floor: floor as (Material | null)[],
    zones: data.zones,
    lights: data.lights,
    tokens: data.tokens,
    ambience: data.ambience,
    ambientLight: data.ambientLight,
    fog: data.fog,
  };
}

/**
 * The stored data of a schema version, in the shape of the current one; null when it cannot be read.
 * A new version of the map adds its case here, upgrading what the older cases read. Maps from
 * before the ambient light read as dark, as they were played: the snapshot players are shown has no
 * carried lights, so no rule on whether a map has any could give the same answer for both copies.
 * Maps from before the floor have no material anywhere, which draws them as they always were.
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
 * The data without its optional fields, which any version may carry; null when the data is no record,
 * a flag is not a boolean, the diagonals are not text, the props are not a list of props or the ways to
 * other boards are not a list of them. `leftAt` is what 0.307.10 kept in place of those ways, and it is not read.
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

/** The diagonal of each of `count` cells from their text, none anywhere when there is no text; null when it does not unpack. */
function unpackDiagonals(text: string | undefined, count: number): Diagonal[] | null {
  if (text === undefined) return Array.from({ length: count }, () => 'none');
  const codes = unpackNibbles(text, count);
  const diagonals = codes?.map((code): Diagonal | undefined => DIAGONAL_VALUES[code]);
  return diagonals && !diagonals.includes(undefined) ? (diagonals as Diagonal[]) : null;
}

/**
 * The stored data of a schema version, in the shape of the current map; null when it cannot be read.
 * Data without `gridShown` or `wallsShown`, which is every map written before they could be hidden, shows them;
 * data without `diagonals` has none, and data without `props` or `passages` has none.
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

/** The data of the map as the column keeps it: its edges, terrain and floor packed, without the background. */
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
 * The version to write a map with: the one with the floor only when some cell has a material, so a
 * client from before it keeps reading every map that has none, and refuses the ones that do.
 */
export const schemaVersionOf = (map: GridMap): number =>
  map.floor.some((material) => material !== null) ? MAP_SCHEMA_VERSION : FLOORLESS_VERSION;

/** The map as a list of columns: the data, what version of the data it is, and the background, which has a column. */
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

/**
 * The columns to write for a map, or null when it is not a map the rules accept. The data is what
 * JSON will carry, read back with the strict parser: what would not read back is not stored.
 */
export function toValidColumns(map: GridMap): MapColumns | null {
  if (!isPlayable(map)) return null;
  const columns = toColumns(map);
  const data: unknown = JSON.parse(JSON.stringify(columns.data));
  return migrateMapData(data, columns.schemaVersion) ? { ...columns, data } : null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether the text can be the id of a map; anything else cannot exist, so it is never asked of the store. */
export const isMapId = (id: string): boolean => UUID.test(id);

/** Whether the name is acceptable: one to eighty characters (code points, as the database counts them), not only spaces, and clean text. */
export const isMapName = (name: string): boolean => {
  const { length } = [...name];
  return length <= MAP_NAME_MAX_LENGTH && name.trim() !== '' && isCleanText(name);
};

/** The map of its columns, or null when its data does not fit its schema version or breaks the rules of a map. */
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

/** The map of a record, or null when its data does not fit its schema version or breaks the rules of a map. */
export function fromRecord(record: MapRecord): StoredMap | null {
  const map = mapOfColumns(record);
  return map && { id: record.id, name: record.name, map, updatedAt: record.updatedAt };
}

export function summarize({ id, name, map, updatedAt }: StoredMap): MapSummary {
  return { id, name, width: map.width, height: map.height, updatedAt };
}
