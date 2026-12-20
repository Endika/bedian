import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { HpMark } from '../../application/board/table/hitPointBars';
import { holdBars, NOTHING_HELD, releaseAt } from '../../application/effects/hitPointHold';

/** What the table tells the board of the fight, so that a bar drops with the blow: how many have landed on each creature. */
export type Blows = { landed: ReadonlyMap<string, number> };

/**
 * The bars of the hit points as the board draws them: those of creatures that were just hurt wait for the blow
 * that hurt them (see `holdBars`) and are let go by it, or by the clock.
 */
export function useHeldHitPoints(marks: readonly HpMark[], blows: Blows | undefined): HpMark[] {
  const state = useRef(NOTHING_HELD);
  const [turn, wake] = useState(0);
  const held = useMemo(() => {
    const now = Date.now();
    const result = holdBars(state.current, marks, {
      now,
      on: blows !== undefined,
      landed: blows?.landed ?? new Map(),
    });
    state.current = result.state;
    return result;
  }, [marks, blows, turn]);

  useEffect(() => {
    const at = releaseAt(held.state);
    if (at === null) return;
    const timer = setTimeout(() => wake((count) => count + 1), Math.max(0, at - Date.now()));
    return () => clearTimeout(timer);
  }, [held]);

  return held.marks;
}
