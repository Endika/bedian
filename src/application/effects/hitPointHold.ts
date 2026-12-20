import { HP_STATES } from '../../domain/board/hitPoints';
import type { HpMark } from '../board/table/hitPointBars';

/** How long the bar of a creature that was hurt waits for the blow that hurt it, at most. */
export const HOLD_HP_MS = 2500;

/** A bar that waits at what it showed, from the moment it began, and how many blows had landed on its creature then. */
type Held = { shown: HpMark; since: number; landed: number };

/** What is known of one creature from one moment to the next. */
type Seen = {
  /** What its bar draws. */
  drawn: HpMark;
  held: Held | null;
  /** How many blows had landed on it. */
  landed: number;
  /** The blows that landed and have not yet been followed by a drop of its bar: the next drop is theirs. */
  unpaid: number;
};

export type HoldState = ReadonlyMap<string, Seen>;

export const NOTHING_HELD: HoldState = new Map();

export type HoldInput = {
  now: number;
  /** Whether bars wait at all: a fight is on and its blows are drawn on this screen. */
  on: boolean;
  /** How many blows have landed on each creature, by the scenes that were told. */
  landed: ReadonlyMap<string, number>;
};

const lost = (was: HpMark, now: HpMark): boolean =>
  HP_STATES.indexOf(now.state) > HP_STATES.indexOf(was.state) ||
  (was.numbers !== null && now.numbers !== null && now.numbers.current < was.numbers.current);

/** What the creature shows, where it is now. */
const placed = (shown: HpMark, now: HpMark): HpMark => ({
  ...shown,
  x: now.x,
  y: now.y,
  size: now.size,
});

function lookAt(
  before: Seen | undefined,
  mark: HpMark,
  { now, on }: HoldInput,
  blows: number,
): Seen {
  const plain = { drawn: mark, held: null, landed: blows, unpaid: 0 };
  if (!on || before === undefined) return plain;
  const fresh = blows - before.landed;
  const { held } = before;
  if (held !== null) {
    const lower = lost(held.shown, mark);
    if (lower && fresh === 0 && now - held.since < HOLD_HP_MS) {
      return { ...before, drawn: placed(held.shown, mark), landed: blows };
    }
    return { ...plain, unpaid: before.unpaid + fresh - (lower && fresh > 0 ? 1 : 0) };
  }
  const unpaid = before.unpaid + fresh;
  if (!lost(before.drawn, mark)) return { ...plain, unpaid };
  if (unpaid > 0) return { ...plain, unpaid: unpaid - 1 };
  return {
    ...plain,
    drawn: placed(before.drawn, mark),
    held: { shown: before.drawn, since: now, landed: blows },
  };
}

/**
 * What to draw of the hit points of the creatures, given what they are: the bar of a creature that has just lost
 * some waits at what it showed until a blow lands on it, or `HOLD_HP_MS`, so that it drops with the blow and not
 * before. A blow that landed before the bar changed is the one that explains the drop, and nothing waits then. Only
 * a loss waits; whatever else changes, and the place of the bar, is drawn as it comes.
 */
export function holdBars(
  state: HoldState,
  marks: readonly HpMark[],
  input: HoldInput,
): { state: HoldState; marks: HpMark[] } {
  const seen = new Map<string, Seen>();
  const drawn = marks.map((mark) => {
    const one = lookAt(state.get(mark.id), mark, input, input.landed.get(mark.id) ?? 0);
    seen.set(mark.id, one);
    return one.drawn;
  });
  return { state: seen, marks: drawn };
}

/** When the first bar that waits has waited long enough, or null when none waits. */
export function releaseAt(state: HoldState): number | null {
  const times = [...state.values()].flatMap(({ held }) =>
    held === null ? [] : [held.since + HOLD_HP_MS],
  );
  return times.length === 0 ? null : Math.min(...times);
}
