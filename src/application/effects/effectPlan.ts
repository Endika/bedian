import { cellOfCode } from '../../domain/board/areaCells';
import type { Cell } from '../../domain/board/edges';
import { gridLine } from '../../domain/board/gridLine';
import { type FogShade, isClearCell } from '../board/table/fogShade';
import type { Who } from '../gamelog/combatEvents';
import { VERDICT_WORDS } from '../gamelog/combatLabels';
import { damageName, SAVED_WORD } from './effectWords';
import type {
  AreaScene,
  AttackScene,
  FallScene,
  HealScene,
  Scene,
  ShieldScene,
  Verdict,
} from './scenes';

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

const MELEE_MS = 200;
const BASE_FLIGHT_MS = 180;
const CELL_FLIGHT_MS = 25;
const MAX_FLIGHT_MS = 450;
const SHORT_FLIGHT_MS = 140;
const IMPACT_MS = 300;
const READ_MS = 800;
const SHORT_IMPACT_MS = 220;
const SHORT_READ_MS = 500;
const CALM_MS = 900;
const SHORT_CALM_MS = 500;
const AFTER_IMPACT_MS = 250;
/** Closer than this, the bursts would flash more than three times a second. */
const MIN_GAP_MS = 340;
const CALM_GAP_MS = 600;
const MISS_RUN = 1.2;
/** The blast of an area reaches this far past the creature that is farthest from its middle, and never less than the minimum. */
const BLAST_MARGIN = 0.75;
const MIN_BLAST = 1.5;

const centre = ({ x, y, size }: Placed): Point => ({ x: x + size / 2, y: y + size / 2 });

const cellOf = ({ x, y, size }: Placed): Cell => {
  const reach = Math.floor((size - 1) / 2);
  return { x: x + reach, y: y + reach };
};

const found = (frame: Frame, who: Who): Placed | null =>
  who === null ? null : (frame.tokens.find((token) => token.id === who.tokenId) ?? null);

/**
 * Whether the fog covers the cell for this viewer. Beyond the map nothing is seen: a cell above or
 * below it is read as covered by `isClearCell`, so only the sides have to be asked.
 */
function covered(frame: Frame, cell: Cell): boolean {
  const { fog } = frame;
  if (frame.whole || fog === null) return false;
  return cell.x < 0 || cell.x >= fog.width || !isClearCell(fog, cell);
}

/** The types of damage that have a colour and a name of their own; the weapons are told apart by their shape. */
const ELEMENTS: ReadonlySet<string | undefined> = new Set([
  'acid',
  'cold',
  'fire',
  'force',
  'lightning',
  'necrotic',
  'poison',
  'psychic',
  'radiant',
  'thunder',
]);

function kindOf(damageTypeId: string | undefined): Kind {
  if (!ELEMENTS.has(damageTypeId)) return { tint: null, typeName: null };
  const id = damageTypeId as string;
  return { tint: id, typeName: damageName(id) };
}

function weaponOf(range: AttackScene['range'], damageTypeId: string | undefined): Weapon {
  if (range === 'ranged') {
    if (damageTypeId === undefined || damageTypeId === 'piercing') return 'arrow';
    return damageTypeId === 'slashing' || damageTypeId === 'bludgeoning' ? 'thrown' : 'bolt';
  }
  if (damageTypeId === 'piercing') return 'thrust';
  return damageTypeId === 'bludgeoning' ? 'bash' : 'slash';
}

/**
 * How far from its target, and to which side (a negative distance), a miss goes by: the same in
 * every screen, from the last digit of the roll.
 */
function missOf(rollId: string): number {
  const digit = Number.parseInt(/[0-9a-f]$/i.exec(rollId)?.[0] ?? '0', 16);
  const away = 0.45 + Math.floor(digit / 2) * 0.03;
  return digit % 2 === 0 ? away : -away;
}

const degrees = (from: Point, to: Point): number =>
  (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;

const distance = (from: Point, to: Point): number => Math.hypot(to.x - from.x, to.y - from.y);

function travelMs(range: AttackScene['range'], cells: number, short: boolean): number {
  if (short) return SHORT_FLIGHT_MS;
  if (range === 'melee') return MELEE_MS;
  return Math.min(MAX_FLIGHT_MS, Math.round(BASE_FLIGHT_MS + CELL_FLIGHT_MS * cells));
}

/** Whether nothing between the two cells is covered: the ends are not asked, as each is seen. */
const clearBetween = (frame: Frame, a: Placed, b: Placed): boolean =>
  gridLine(cellOf(a), cellOf(b))
    .slice(1, -1)
    .every((cell) => !covered(frame, cell));

function flightOf(
  scene: AttackScene,
  frame: Frame,
  { calm, short }: Options,
  [a, b]: readonly [Placed, Placed],
): { flight: Flight | null; travel: number } {
  const from = centre(a);
  const to = centre(b);
  const cells = distance(from, to);
  const travel = travelMs(scene.range, cells, short);
  if (cells === 0 || !clearBetween(frame, a, b)) return { flight: null, travel };
  if (calm || scene.verdict !== 'miss') {
    const ms = calm ? 0 : travel;
    return {
      flight: { from, to, ms, angle: degrees(from, to), length: cells, exits: false },
      travel,
    };
  }
  const ux = (to.x - from.x) / cells;
  const uy = (to.y - from.y) / cells;
  const aside = missOf(scene.id);
  const aim = { x: to.x - uy * aside, y: to.y + ux * aside };
  const behind = { x: Math.round(cellOf(b).x + ux), y: Math.round(cellOf(b).y + uy) };
  const exits = scene.range === 'ranged' && !covered(frame, behind);
  const end = exits ? { x: aim.x + ux * MISS_RUN, y: aim.y + uy * MISS_RUN } : aim;
  const run = distance(from, end);
  const flight = {
    from,
    to: end,
    ms: Math.round((travel * run) / cells),
    angle: degrees(from, end),
    length: run,
    exits,
  };
  return { flight, travel };
}

/** A hit is told by its number; a hit with no number, a crit and a miss are told in words. */
function wordsOf(verdict: Verdict | null, amount: number | null): string | null {
  if (verdict === null || (verdict === 'hit' && amount !== null)) return null;
  return VERDICT_WORDS[verdict];
}

const impactMsOf = ({ calm, short }: Options): number => {
  if (calm) return short ? SHORT_CALM_MS : CALM_MS;
  return short ? SHORT_IMPACT_MS : IMPACT_MS;
};

const readMsOf = (options: Options, impactMs: number): number => {
  if (options.calm) return impactMs;
  return options.short ? SHORT_READ_MS : READ_MS;
};

const gapOf = ({ calm, short }: Options, impactAt: number): number => {
  if (short) return MIN_GAP_MS;
  return calm ? CALM_GAP_MS : Math.max(MIN_GAP_MS, impactAt + AFTER_IMPACT_MS);
};

function timingOf(options: Options, travel: number): Timing {
  const impactAt = options.calm ? 0 : travel;
  const impactMs = impactMsOf(options);
  const readMs = readMsOf(options, impactMs);
  return {
    calm: options.calm,
    impactAt,
    impactMs,
    readMs,
    length: impactAt + readMs,
    gap: gapOf(options, impactAt),
  };
}

function planAttack(scene: AttackScene, frame: Frame, options: Options): AttackPlan | null {
  const attacker = found(frame, scene.by);
  const struck = found(frame, scene.target);
  if (attacker === null && struck === null) return null;
  const { flight, travel } =
    attacker !== null && struck !== null
      ? flightOf(scene, frame, options, [attacker, struck])
      : { flight: null, travel: 0 };
  const verdict = struck === null ? null : scene.verdict;
  const amount = verdict === 'hit' || verdict === 'crit' ? scene.amount : null;
  return {
    ...timingOf(options, travel),
    ...kindOf(scene.damageTypeId),
    kind: 'attack',
    weapon: weaponOf(scene.range, scene.damageTypeId),
    origin: attacker === null ? null : centre(attacker),
    flight,
    target: struck === null ? null : centre(struck),
    verdict,
    amount,
    words: wordsOf(verdict, amount),
  };
}

const middleOf = (points: readonly Point[]): Point => ({
  x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
  y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
});

/** The cell a point is in: a token of one cell has its middle half a cell in. */
const cellAt = ({ x, y }: Point): Cell => ({ x: Math.floor(x), y: Math.floor(y) });

/**
 * The shot of an area goes to the middle of what it covers and is stopped by fog on the way, up to and including
 * that middle. The middle is made of the cells that were told, or else of the creatures in view, and nothing else.
 */
function areaFlight(
  frame: Frame,
  { calm, short }: Options,
  caster: Placed,
  to: Point,
): { flight: Flight | null; travel: number } {
  const from = centre(caster);
  const cells = distance(from, to);
  const travel = travelMs('ranged', cells, short);
  const open = gridLine(cellOf(caster), cellAt(to))
    .slice(1)
    .every((cell) => !covered(frame, cell));
  if (cells === 0 || !open) return { flight: null, travel };
  const ms = calm ? 0 : travel;
  return {
    flight: { from, to, ms, angle: degrees(from, to), length: cells, exits: false },
    travel,
  };
}

type Ground = { top: number; bottom: number; left: number; right: number };

function groundOf(blast: Blast): Ground {
  if (blast.kind === 'disc') {
    const { centre: middle, radius } = blast;
    return {
      top: middle.y - radius,
      bottom: middle.y + radius,
      left: middle.x - radius,
      right: middle.x + radius,
    };
  }
  const xs = blast.cells.map(({ x }) => x);
  const ys = blast.cells.map(({ y }) => y);
  return {
    top: Math.min(...ys),
    bottom: Math.max(...ys) + 1,
    left: Math.min(...xs),
    right: Math.max(...xs) + 1,
  };
}

/** The numbers of a creature hit are written above it, as far as a few cells; the type of damage goes beyond them. */
const TAG_ROOM = 2;
const BELOW_TOKEN = 0.75;

/**
 * Where to write the type of damage so that it covers no number: under the area and the lowest creature hit, or,
 * when the map ends too near below and there is more room above, above the highest one, whose number is the highest of them.
 */
function tagOf(frame: Frame, ground: Ground, struck: readonly Point[]): Tag {
  const lowest = Math.max(ground.bottom, ...struck.map(({ y }) => y + BELOW_TOKEN));
  const highest = Math.min(ground.top, ...struck.map(({ y }) => y));
  const across = (ground.left + ground.right) / 2;
  const roomBelow = frame.bounds.height - lowest;
  const below = roomBelow >= TAG_ROOM || roomBelow >= highest;
  return {
    at: { x: across, y: below ? lowest : highest },
    above: !below,
    within: frame.bounds.width,
  };
}

function planArea(scene: AreaScene, frame: Frame, options: Options): AreaPlan | null {
  const caster = found(frame, scene.by);
  const struck = scene.hits.flatMap(({ who, amount }) => {
    const token = found(frame, who);
    return token === null ? [] : [{ at: centre(token), amount }];
  });
  const told = scene.cells === null ? null : scene.cells.map(cellOfCode);
  if (told === null && struck.length === 0) return null;
  const middle =
    told === null
      ? middleOf(struck.map(({ at }) => at))
      : middleOf(told.map(({ x, y }) => ({ x: x + 0.5, y: y + 0.5 })));
  const { flight, travel } =
    caster === null ? { flight: null, travel: 0 } : areaFlight(frame, options, caster, middle);
  const blast: Blast =
    told === null
      ? {
          kind: 'disc',
          centre: middle,
          radius: Math.max(
            MIN_BLAST,
            BLAST_MARGIN + Math.max(...struck.map(({ at }) => distance(middle, at))),
          ),
        }
      : { kind: 'cells', cells: told };
  return {
    ...timingOf(options, travel),
    ...kindOf(scene.damageTypeId),
    kind: 'area',
    origin: caster === null ? null : centre(caster),
    flight,
    blast,
    tag: tagOf(
      frame,
      groundOf(blast),
      struck.map(({ at }) => at),
    ),
    landings: struck.map(({ at, amount }) => ({
      at,
      verdict: 'hit',
      amount,
      words: wordsOf('hit', amount),
    })),
  };
}

function planAt(
  scene: HealScene | ShieldScene | FallScene,
  frame: Frame,
  options: Options,
): Plan | null {
  const placed = found(frame, scene.who);
  if (placed === null) return null;
  const timing = timingOf(options, 0);
  const at = centre(placed);
  switch (scene.kind) {
    case 'heal':
      return { ...timing, kind: 'heal', at, amount: scene.amount };
    case 'shield':
      return { ...timing, kind: 'shield', at, words: SAVED_WORD };
    case 'fall':
      return { ...timing, kind: 'fall', at, size: placed.size };
  }
}

/**
 * What to draw of a scene given what the person has in view now: a creature that is not among the
 * tokens drawn does not count as seen, and no flight is drawn across fog. Null when nobody of the
 * scene is in view, and when the scene was told from the other place (the game master's lines to the
 * group, or the group's to the game master) than the one the board is looking from.
 */
export function planScene(scene: Scene, frame: Frame, options: Options): Plan | null {
  if (scene.truth !== frame.whole) return null;
  switch (scene.kind) {
    case 'attack':
      return planAttack(scene, frame, options);
    case 'area':
      return planArea(scene, frame, options);
    default:
      return planAt(scene, frame, options);
  }
}
