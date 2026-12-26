import type { Cell } from '../../../domain/board/edges';
import type { FogShade } from '../../board/table/fogShade';
import type { Verdict } from '../scenes';

export type Point = { x: number; y: number };

/** In cells. */
export type Placed = { id: string; x: number; y: number; size: number };

/** `whole` is the game master view, whose fog hides nothing. */
export type Frame = {
  tokens: readonly Placed[];
  fog: FogShade | null;
  whole: boolean;
  /** In cells. */
  bounds: { width: number; height: number };
};

export type Weapon = 'arrow' | 'thrown' | 'bolt' | 'slash' | 'thrust' | 'bash';

/** In cells and degrees. */
export type Flight = {
  from: Point;
  to: Point;
  /** In ms; nothing travels in the calm version. */
  ms: number;
  angle: number;
  /** In cells. */
  length: number;
  /** A miss goes on past its target. */
  exits: boolean;
};

/** In ms from the start of the scene. */
export type Timing = {
  calm: boolean;
  impactAt: number;
  /** In ms. */
  impactMs: number;
  /** Longer than the burst, as reading takes longer. */
  readMs: number;
  /** When the scene is over. */
  length: number;
  /** Before the next scene may start. */
  gap: number;
};

export type Told = {
  verdict: Verdict | null;
  amount: number | null;
  words: string | null;
};

export type Kind = {
  /** Null without a colour of its own. */
  tint: string | null;
  typeName: string | null;
};

/** Only what the person may be told; times in ms. */
export type AttackPlan = Timing &
  Told &
  Kind & {
    kind: 'attack';
    weapon: Weapon;
    /** Null when out of view. */
    origin: Point | null;
    /** Null when what lies between is unseen or an end is out of view. */
    flight: Flight | null;
    /** Null when out of view. */
    target: Point | null;
  };

export type Landing = Told & { at: Point };

/** The told cells, else a disc round the creatures in view. */
export type Blast =
  | { kind: 'cells'; cells: readonly Cell[] }
  | {
      kind: 'disc';
      /** Of creatures in view only. */
      centre: Point;
      /** In cells. */
      radius: number;
    };

/** Past the area's middle and the hit numbers: below if the map has room, else above. */
export type Tag = {
  at: Point;
  above: boolean;
  /** Map width in cells; the word stays inside. */
  within: number;
};

/** A shot to its middle and a blow on each creature in view at once. */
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
