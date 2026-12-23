import type { Cell } from '../../../domain/board/edges';
import type { FogShade } from '../../board/table/fogShade';
import type { Verdict } from '../scenes';

export type Point = { x: number; y: number };

/** A token as the screen shows it now: where it stands, in cells, and how big it is. */
export type Placed = { id: string; x: number; y: number; size: number };

/**
 * What the person has in view at this moment: the tokens drawn, and the fog over them. `whole` is the
 * game master's own view, whose fog is only a veil and hides nothing.
 */
export type Frame = {
  tokens: readonly Placed[];
  fog: FogShade | null;
  whole: boolean;
  /** The size of the map, in cells. */
  bounds: { width: number; height: number };
};

export type Weapon = 'arrow' | 'thrown' | 'bolt' | 'slash' | 'thrust' | 'bash';

/** The way of a shot or a blow from one creature to another, in cells and degrees. */
export type Flight = {
  from: Point;
  to: Point;
  /** How long it takes; nothing travels in the calm version. */
  ms: number;
  angle: number;
  /** Cells between `from` and `to`. */
  length: number;
  /** Whether a miss goes on past its target. */
  exits: boolean;
};

/** When each part of a scene happens, in milliseconds from its start. */
export type Timing = {
  calm: boolean;
  impactAt: number;
  /** How long the burst of the impact lasts. */
  impactMs: number;
  /** How long what is written of the result stays, which takes longer to read than the burst to see. */
  readMs: number;
  /** When the scene is over. */
  length: number;
  /** How long after it starts the next scene may start. */
  gap: number;
};

/** What is written of a blow on the creature it lands on. */
export type Told = {
  verdict: Verdict | null;
  amount: number | null;
  /** What is written of the result besides the number. */
  words: string | null;
};

/** The type of damage as a colour and as a word, for the types that have them: the weapons are told by their shape. */
export type Kind = {
  /** The type, when it has a colour of its own. */
  tint: string | null;
  /** The type in words, for whoever does not tell colours. */
  typeName: string | null;
};

/** What to draw of an attack: only what the person may tell, with the time of each part in milliseconds. */
export type AttackPlan = Timing &
  Told &
  Kind & {
    kind: 'attack';
    weapon: Weapon;
    /** Where the attacker is, when it is in view. */
    origin: Point | null;
    /** Null when nobody sees what lies between the two, or when one of them is not in view. */
    flight: Flight | null;
    /** Where the blow lands, when the target is in view. */
    target: Point | null;
  };

/** A creature of an area that is in view, and what it lost. */
export type Landing = Told & { at: Point };

/** The ground an area covers: the cells that a line told, or a disc round the creatures in view when none did. */
export type Blast =
  | { kind: 'cells'; cells: readonly Cell[] }
  | {
      kind: 'disc';
      /** The middle of the creatures in view: never of one that is not. */
      centre: Point;
      /** How far the blast reaches from the centre, in cells. */
      radius: number;
    };

/**
 * Where the type of damage is written: at `at`, which is on the middle of the area but beyond its end and beyond
 * the numbers of the creatures hit, under it when there is room on the map and above it when there is not.
 */
export type Tag = {
  at: Point;
  above: boolean;
  /** The width of the map in cells, which the word is kept within. */
  within: number;
};

/** What to draw of an area: a shot to the middle of what it covers, and a blow on each creature in view at once. */
export type AreaPlan = Timing &
  Kind & {
    kind: 'area';
    origin: Point | null;
    flight: Flight | null;
    blast: Blast;
    tag: Tag;
    landings: readonly Landing[];
  };

export type HealPlan = Timing & { kind: 'heal'; at: Point; amount: number | null };

export type ShieldPlan = Timing & { kind: 'shield'; at: Point; words: string };

export type FallPlan = Timing & { kind: 'fall'; at: Point; size: number };

export type Plan = AttackPlan | AreaPlan | HealPlan | ShieldPlan | FallPlan;

export type Options = { calm: boolean; short: boolean };
