import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { HpMark } from '../../application/board/table/hitPointBars';
import { holdBars, NOTHING_HELD, releaseAt } from '../../application/effects/hitPointHold';

/** Blows landed on each creature, so a bar drops with its blow. */
export type Blows = { landed: ReadonlyMap<string, number> };

/** A hurt creature's bar waits for the blow that hurt it, or for the clock. */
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
