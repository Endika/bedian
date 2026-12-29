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
export const SECRET_DOOR_DC = 15;
export const SECRET_DOOR_NAME = 'Puerta secreta';
export const DEFAULT_CLUE_FEET = 10;
export const MIN_INTENSITY = 1;
export const MAX_INTENSITY = 3;
export const MAX_PROPS = 200;

export type DoorState = 'closed' | 'open' | 'locked';

export type Edge =
  | { kind: 'none' }
  | { kind: 'wall' }
  | { kind: 'window' }
  | { kind: 'door'; state: DoorState }
  | { kind: 'secretDoor'; state: DoorState };

/**
 * Horizontal edges are the tops and bottoms of cells, vertical edges their sides; indexing in
 * `edges.ts`.
 */
export type MapEdges = { horizontal: readonly Edge[]; vertical: readonly Edge[] };

export const DIAGONALS = ['none', 'backslash', 'slash'] as const;
export type Diagonal = (typeof DIAGONALS)[number];

export const PROP_ROTATIONS = [0, 90, 180, 270] as const;
export type PropRotation = (typeof PROP_ROTATIONS)[number];

/**
 * (`x`, `y`) is the top left cell once turned; width and height swap when `rotation` is 90 or 270.
 */
export type PlacedProp = {
  id: string;
  propId: string;
  x: number;
  y: number;
  rotation: PropRotation;
};

export type Terrain = 'normal' | 'difficult' | 'water' | 'impassable';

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
  'chasm',
] as const;
export type Material = (typeof MATERIALS)[number];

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
  chasm: 'impassable',
};

export type ZoneKind = 'trap' | 'secret' | 'trigger' | 'area';

export const CLUE_SENSES = ['sight', 'sound', 'smell'] as const;
export type ClueSense = (typeof CLUE_SENSES)[number];

export const CLUE_ZONE_KINDS: readonly ZoneKind[] = ['trap', 'secret'];

export type Clue = { text: string; sense: ClueSense; feet: number };

export const TRAP_ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;
export type TrapAbility = (typeof TRAP_ABILITIES)[number];

export const TRAP_ZONE_KINDS: readonly ZoneKind[] = ['trap'];

/**
 * A failed save against `dc` takes all the `damage` (plain dice) and the condition; a success takes
 * half damage if `halfOnSuccess`, else nothing. `rearms`: armed again once it goes off. The DC to
 * notice it is the zone's.
 */
export type Trap = {
  abilityId: TrapAbility;
  dc: number;
  damage: string | null;
  damageTypeId: string | null;
  halfOnSuccess: boolean;
  conditionId: string | null;
  rearms: boolean;
  /**
   * How far it bursts from the middle of its zone, in feet, onto whoever no wall shelters. Omitted
   * when only whoever goes onto it is caught.
   */
  burstFeet?: number;
};

/** Indices `y * width + x`, without repeats. */
export type Zone = {
  id: string;
  kind: ZoneKind;
  name: string;
  dc: number | null;
  skillId: string | null;
  cells: readonly number[];
  /** Omitted when absent, so a map without clues is exactly what an older client reads. */
  clue?: Clue;
  /** Omitted when absent, as `clue` is. */
  trap?: Trap;
};

export const AMBIENCE_KINDS = ['water', 'mist', 'rain', 'dust'] as const;
export type AmbienceKind = (typeof AMBIENCE_KINDS)[number];

/** `cells` are indices `y * width + x`, without repeats. */
export type AmbienceLayer = {
  id: string;
  kind: AmbienceKind;
  intensity: number;
  cells: readonly number[];
};

export const AMBIENT_LIGHTS = ['dark', 'dim', 'bright'] as const;
export type AmbientLight = (typeof AMBIENT_LIGHTS)[number];

export type FlickerKind = 'none' | 'torch' | 'magic';

/** Radii in feet; `dimFeet` is the ring beyond the bright one. */
export type Light = {
  id: string;
  x: number;
  y: number;
  brightFeet: number;
  dimFeet: number;
  color: string;
  flicker: FlickerKind;
  tokenId: string | null;
  /** It lights the same, but the players do not see where from. */
  hidden?: boolean;
};

export const SIZE_CATEGORIES = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'] as const;
export type SizeCategory = (typeof SIZE_CATEGORIES)[number];

export const FOOTPRINT_OF: Readonly<Record<SizeCategory, number>> = {
  tiny: 1,
  small: 1,
  medium: 1,
  large: 2,
  huge: 3,
  gargantuan: 4,
};

export type TokenKind = 'player' | 'npc' | 'monster';

export const TOKEN_SIDES = ['party', 'foe', 'neutral', 'ambient'] as const;
export type TokenSide = (typeof TOKEN_SIDES)[number];

/**
 * (`x`, `y`) is the top left cell of a square of `size` cells a side; `category` must agree with
 * `size` (`FOOTPRINT_OF`). `ownerId` is null when the game master moves it. Players do not see a
 * hidden token until the game master reveals it.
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
  monsterId: string | null;
  ownerId: string | null;
  /** `#rrggbb`; absent means the colour of its side. Only a token at a table has one. */
  borderColor?: string | null;
  /** Worn in place of its initial. Only a token at a table has one. */
  portraitAssetId?: string | null;
  defaultPortrait?: string | null;
};

export type MapBackground = { assetId: string };

/** The cell by which the party leaves for, or arrives from, the board `to`. */
export type Passage = { to: string; x: number; y: number };

export type GridMap = {
  width: number;
  height: number;
  cellFeet: number;
  /** Size of a cell and offset of the first one, in background pixels. */
  grid: { cellPx: number; offsetX: number; offsetY: number };
  gridShown: boolean;
  /** Only hides them over the picture: doors are always drawn and no rule changes. */
  wallsShown: boolean;
  edges: MapEdges;
  /** One per cell, by `y * width + x`. */
  terrain: readonly Terrain[];
  /** One per cell, by `y * width + x`. */
  diagonals: readonly Diagonal[];
  /** One per cell, by `y * width + x`; null is the plain ground the terrain draws. */
  floor: readonly (Material | null)[];
  zones: readonly Zone[];
  lights: readonly Light[];
  tokens: readonly MapToken[];
  /** Optional, so stored maps without it still read. */
  props?: readonly PlacedProp[];
  /** A cell has at most one layer of each kind. */
  ambience: readonly AmbienceLayer[];
  background: MapBackground | null;
  ambientLight: AmbientLight;
  fog: boolean;
  /** Where the map joins each board the party has gone to or come from. Never shown to players. */
  passages?: readonly Passage[];
};
