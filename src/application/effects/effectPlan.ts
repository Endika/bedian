import type { Cell } from '../../domain/board/edges';
import { gridLine } from '../../domain/board/gridLine';
import { type FogShade, isClearCell } from '../board/table/fogShade';
import type { Who } from '../gamelog/combatEvents';
import { VERDICT_WORDS } from '../gamelog/combatLabels';
import type { Scene, Verdict } from './scenes';

export type Point = { x: number; y: number };

/** A token as the screen shows it now: where it stands, in cells, and how big it is. */
export type Placed = { id: string; x: number; y: number; size: number };

/**
 * What the person has in view at this moment: the tokens drawn, and the fog over them. `whole` is the
 * game master's own view, whose fog is only a veil and hides nothing.
 */
export type Frame = { tokens: readonly Placed[]; fog: FogShade | null; whole: boolean };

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

/** What to draw of a scene: only what the person may tell, with the time of each part in milliseconds. */
export type Plan = {
  calm: boolean;
  weapon: Weapon;
  /** Where the attacker is, when it is in view. */
  origin: Point | null;
  /** Null when nobody sees what lies between the two, or when one of them is not in view. */
  flight: Flight | null;
  /** Where the blow lands, when the target is in view. */
  target: Point | null;
  verdict: Verdict | null;
  amount: number | null;
  /** What is written of the result besides the number. */
  words: string | null;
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

function weaponOf(range: Scene['range'], damageTypeId: string | undefined): Weapon {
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

function travelMs(scene: Scene, cells: number, short: boolean): number {
  if (short) return SHORT_FLIGHT_MS;
  if (scene.range === 'melee') return MELEE_MS;
  return Math.min(MAX_FLIGHT_MS, Math.round(BASE_FLIGHT_MS + CELL_FLIGHT_MS * cells));
}

/** Whether nothing between the two cells is covered: the ends are not asked, as each is seen. */
const clearBetween = (frame: Frame, a: Placed, b: Placed): boolean =>
  gridLine(cellOf(a), cellOf(b))
    .slice(1, -1)
    .every((cell) => !covered(frame, cell));

function flightOf(
  scene: Scene,
  frame: Frame,
  { calm, short }: Options,
  [a, b]: readonly [Placed, Placed],
): { flight: Flight | null; travel: number } {
  const from = centre(a);
  const to = centre(b);
  const cells = distance(from, to);
  const travel = travelMs(scene, cells, short);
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

/**
 * What to draw of a scene given what the person has in view now: an end that is not among the
 * tokens drawn does not count as seen, and no flight is drawn across fog. Null when neither end is in
 * view, and when the scene was told from the other place (the game master's lines to the group, or the
 * group's to the game master) than the one the board is looking from.
 */
export function planScene(scene: Scene, frame: Frame, options: Options): Plan | null {
  if (scene.truth !== frame.whole) return null;
  const attacker = found(frame, scene.by);
  const struck = found(frame, scene.target);
  if (attacker === null && struck === null) return null;
  const { flight, travel } =
    attacker !== null && struck !== null
      ? flightOf(scene, frame, options, [attacker, struck])
      : { flight: null, travel: 0 };
  const impactAt = options.calm ? 0 : travel;
  const impactMs = impactMsOf(options);
  const readMs = readMsOf(options, impactMs);
  const verdict = struck === null ? null : scene.verdict;
  const amount = verdict === 'hit' || verdict === 'crit' ? scene.amount : null;
  return {
    calm: options.calm,
    weapon: weaponOf(scene.range, scene.damageTypeId),
    origin: attacker === null ? null : centre(attacker),
    flight,
    target: struck === null ? null : centre(struck),
    verdict,
    amount,
    words: wordsOf(verdict, amount),
    impactAt,
    impactMs,
    readMs,
    length: impactAt + readMs,
    gap: gapOf(options, impactAt),
  };
}
