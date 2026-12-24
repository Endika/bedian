// Generated from src/domain/board/GridMap.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export const MIN_SIDE = 5;
export const MAX_SIDE = 60;
export const CELL_FEET = 5;
export const MIN_CELL_PX = 8;
export const MAX_CELL_PX = 512;
export const MAX_TOKEN_SIZE = 4;
export const MAX_LIGHT_FEET = 1000;
export const MAX_ID_LENGTH = 64;
export const MAX_LABEL_LENGTH = 40;
export const MAX_ZONE_NAME_LENGTH = 80;
export const MAX_CLUE_LENGTH = 160;
export const MIN_CLUE_FEET = 5;
export const MAX_CLUE_FEET = 300;
export const MIN_DC = 1;
export const MAX_DC = 30;
/** The difficulty of a secret zone that a secret door gets, the one a table starts from. */
export const SECRET_DOOR_DC = 15;
/** What that zone is called, before its number. */
export const SECRET_DOOR_NAME = 'Puerta secreta';
/** How far a clue reaches until somebody says otherwise. */
export const DEFAULT_CLUE_FEET = 10;
export const MIN_INTENSITY = 1;
export const MAX_INTENSITY = 3;
export const MAX_PROPS = 200;

export type DoorState = 'closed' | 'open' | 'locked';

/** What lies on the border between two cells (or between a cell and the outside of the map). */
export type Edge =
  | { kind: 'none' }
  | { kind: 'wall' }
  | { kind: 'window' }
  | { kind: 'door'; state: DoorState }
  | { kind: 'secretDoor'; state: DoorState };

/**
 * The borders of the map, in two flat arrays (see `edges.ts` for the indexing). Horizontal edges are
 * the tops and bottoms of cells, vertical edges their left and right sides.
 */
export type MapEdges = { horizontal: readonly Edge[]; vertical: readonly Edge[] };

/** A wall across a cell from corner to corner: `backslash` runs from the top left to the bottom right, `slash` from the bottom left to the top right. */
export const DIAGONALS = ['none', 'backslash', 'slash'] as const;
export type Diagonal = (typeof DIAGONALS)[number];

/** The quarter turns a prop may be placed at; at 90 and 270 its width and height swap. */
export const PROP_ROTATIONS = [0, 90, 180, 270] as const;
export type PropRotation = (typeof PROP_ROTATIONS)[number];

/**
 * A piece of furniture or decoration from the catalogue (`propById`), placed with its top left cell at
 * (`x`, `y`) once turned: the cells it covers are those of its footprint, with width and height swapped
 * when `rotation` is 90 or 270.
 */
export type PlacedProp = {
  /** Stable among the props of the map, so that a selection survives edits to the list. */
  id: string;
  propId: string;
  x: number;
  y: number;
  rotation: PropRotation;
};

export type Terrain = 'normal' | 'difficult' | 'water' | 'impassable';

/** What a cell looks like underfoot, apart from the rule of its terrain; the rule each one brings when painted is in `RULE_OF_MATERIAL`. */
export const MATERIALS = [
  'stone',
  'cobble',
  'dirt',
  'grass',
  'sand',
  'wood',
  'carpet',
  'cave',
  'mud',
  'ice',
  'snow',
  'shallow',
  'deep',
  'lava',
] as const;
export type Material = (typeof MATERIALS)[number];

/** The rule a material sets on the cell it is painted on; the game master may change it afterwards. */
export const RULE_OF_MATERIAL: Readonly<Record<Material, Terrain>> = {
  stone: 'normal',
  cobble: 'normal',
  dirt: 'normal',
  grass: 'normal',
  sand: 'normal',
  wood: 'normal',
  carpet: 'normal',
  cave: 'normal',
  mud: 'difficult',
  ice: 'difficult',
  snow: 'difficult',
  shallow: 'difficult',
  deep: 'water',
  lava: 'impassable',
};

export type ZoneKind = 'trap' | 'secret' | 'trigger' | 'area';

/** What a clue is made out by: what it takes to notice it is each sense's own, see `PerceptionPolicy`. */
export const CLUE_SENSES = ['sight', 'sound', 'smell'] as const;
export type ClueSense = (typeof CLUE_SENSES)[number];

/** The kinds of zone that hide something, so the only ones that may carry a clue. */
export const CLUE_ZONE_KINDS: readonly ZoneKind[] = ['trap', 'secret'];

/** What the characters that find the zone are told, and how: the words, the sense that catches them and how far from the zone it reaches, in feet. */
export type Clue = { text: string; sense: ClueSense; feet: number };

/** The abilities whose saving throw a trap may ask for. */
export const TRAP_ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;
export type TrapAbility = (typeof TRAP_ABILITIES)[number];

/** The kinds of zone that go off when a creature goes into them, so the only ones that may carry a trap. */
export const TRAP_ZONE_KINDS: readonly ZoneKind[] = ['trap'];

/**
 * What a trap does to the creature that walks into it: it saves against `dc` with `abilityId`; a failure takes the whole
 * of `damage` (plain dice, with its type) and gains the condition, a success takes half of the damage when `halfOnSuccess`
 * says so and nothing else. `rearms` is a trap that is armed again as soon as it has gone off. The difficulty to notice it
 * is the one of the zone, and is not this one.
 */
export type Trap = {
  abilityId: TrapAbility;
  dc: number;
  damage: string | null;
  damageTypeId: string | null;
  halfOnSuccess: boolean;
  conditionId: string | null;
  rearms: boolean;
};

/** A set of cells, as indices `y * width + x` without repeats, with what the game needs when someone crosses it. */
export type Zone = {
  id: string;
  kind: ZoneKind;
  name: string;
  /** The difficulty class of the check the zone asks for, if any. */
  dc: number | null;
  /** The skill of the passive check the zone asks for, if any. */
  skillId: string | null;
  cells: readonly number[];
  /** Written only when the zone has one, as `gridShown` is: a map that uses none is exactly what an older client reads. */
  clue?: Clue;
  /** Written only when the zone has one, as `clue` is. */
  trap?: Trap;
};

/** The moods a stretch of the map can have: glints on water, drifting mist, rain, dust floating in the light. */
export const AMBIENCE_KINDS = ['water', 'mist', 'rain', 'dust'] as const;
export type AmbienceKind = (typeof AMBIENCE_KINDS)[number];

/** Cells of one kind of ambience at one strength (`MIN_INTENSITY` to `MAX_INTENSITY`), as indices `y * width + x` without repeats. */
export type AmbienceLayer = {
  id: string;
  kind: AmbienceKind;
  intensity: number;
  cells: readonly number[];
};

/** The light a map has before any lamp: none, a glimmer in which everything is made out, or daylight. */
export const AMBIENT_LIGHTS = ['dark', 'dim', 'bright'] as const;
export type AmbientLight = (typeof AMBIENT_LIGHTS)[number];

export type FlickerKind = 'none' | 'torch' | 'magic';

/** A light on a cell. Both radii are in feet and `dimFeet` is the ring after the bright one. */
export type Light = {
  /** Stable among the lights of the map, so that a selection survives edits to the list. */
  id: string;
  x: number;
  y: number;
  brightFeet: number;
  dimFeet: number;
  /** `#rrggbb`. */
  color: string;
  flicker: FlickerKind;
  /** The token that carries the light, or null when it is fixed. */
  tokenId: string | null;
};

/** The SRD size categories, from the smallest to the largest. */
export const SIZE_CATEGORIES = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'] as const;
export type SizeCategory = (typeof SIZE_CATEGORIES)[number];

/** The side of the square of cells that a creature of each category covers. */
export const FOOTPRINT_OF: Readonly<Record<SizeCategory, number>> = {
  tiny: 1,
  small: 1,
  medium: 1,
  large: 2,
  huge: 3,
  gargantuan: 4,
};

export type TokenKind = 'player' | 'npc' | 'monster';

/** Whose side a token is on; the party is placed when the game starts, the rest by whoever draws the map. */
export const TOKEN_SIDES = ['party', 'foe', 'neutral', 'ambient'] as const;
export type TokenSide = (typeof TOKEN_SIDES)[number];

/**
 * A piece on the map, a square of `size` by `size` cells whose top left cell is (`x`, `y`);
 * `category` is the size of the creature, which must agree with `size` (see `FOOTPRINT_OF`).
 * `ownerId` is the person who moves it, or null when the game master does. A hidden token is one the
 * players do not see until the game master reveals it.
 */
export type MapToken = {
  id: string;
  x: number;
  y: number;
  size: number;
  category: SizeCategory;
  label: string;
  kind: TokenKind;
  side: TokenSide;
  hidden: boolean;
  /** The compendium monster it was made from, or null for a generic token. */
  monsterId: string | null;
  ownerId: string | null;
  /** The colour of its border as `#rrggbb`, or none for the colour of its side. Only a token at a table has one. */
  borderColor?: string | null;
  /** The stored file of the portrait it wears in place of its initial. Only a token at a table has one. */
  portraitAssetId?: string | null;
  /** The file name of the stock portrait it wears when it has none of its own. */
  defaultPortrait?: string | null;
};

/** The picture under the grid, by the id of the stored file. */
export type MapBackground = { assetId: string };

/** The cell a board is left and entered by when the party goes to or comes from the board `to`. */
export type Passage = { to: string; x: number; y: number };

export type GridMap = {
  width: number;
  height: number;
  cellFeet: number;
  /** Where the grid sits on the background: the size of a cell in pixels and the offset of the first one. */
  grid: { cellPx: number; offsetX: number; offsetY: number };
  /** Whether the table draws the grid of the map over its picture; a map with no picture always shows it. */
  gridShown: boolean;
  /** Whether the table draws the walls and windows of the map over its picture; doors are always drawn, and nothing in the rules changes. */
  wallsShown: boolean;
  edges: MapEdges;
  /** One per cell, by `y * width + x`. */
  terrain: readonly Terrain[];
  /** One per cell, by `y * width + x`: the wall that crosses it, if any. */
  diagonals: readonly Diagonal[];
  /** One per cell, by `y * width + x`: the material painted there, or null for the plain ground that the terrain of the cell draws. */
  floor: readonly (Material | null)[];
  zones: readonly Zone[];
  lights: readonly Light[];
  tokens: readonly MapToken[];
  /** Furniture and decoration; a map with none may leave it out, as every map from before props did. */
  props?: readonly PlacedProp[];
  /** Motion painted over the still picture; a cell has at most one layer of each kind. */
  ambience: readonly AmbienceLayer[];
  background: MapBackground | null;
  /** The light every cell has on top of the lights of the map. */
  ambientLight: AmbientLight;
  /** Whether sight is computed and the unseen is hidden; without fog the whole map shows from the start. */
  fog: boolean;
  /** Where the map joins each board the party has gone to or come from; a map it has never left has none. Never shown to players. */
  passages?: readonly Passage[];
};
