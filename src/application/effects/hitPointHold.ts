import { HP_STATES } from '../../domain/board/hitPoints';
import type { HpMark } from '../board/table/hitPointBars';

/** The most a hurt bar waits for its blow. */
export const HOLD_HP_MS = 2500;

type Held = { shown: HpMark; since: number; landed: number };

type Seen = {
  drawn: HpMark;
  held: Held | null;
  landed: number;
  /** Blows not yet followed by a drop of the bar: the next drop is theirs. */
  unpaid: number;
};

export type HoldState = ReadonlyMap<string, Seen>;

export const NOTHING_HELD: HoldState = new Map();

export type HoldInput = {
  now: number;
  on: boolean;
  landed: ReadonlyMap<string, number>;
};

const lost = (was: HpMark, now: HpMark): boolean =>
  HP_STATES.indexOf(now.state) > HP_STATES.indexOf(was.state) ||
  (was.numbers !== null && now.numbers !== null && now.numbers.current < was.numbers.current);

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
 * A bar that lost waits for its blow, or `HOLD_HP_MS`, so it drops with it. A blow that already
 * landed explains the drop. Only a loss waits.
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

/** Null when none waits. */
export function releaseAt(state: HoldState): number | null {
  const times = [...state.values()].flatMap(({ held }) =>
    held === null ? [] : [held.since + HOLD_HP_MS],
  );
  return times.length === 0 ? null : Math.min(...times);
}
