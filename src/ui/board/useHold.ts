import { useEffect, useRef } from 'preact/hooks';
import type { Point } from '../../application/board/editor/snapToEdge';
import { HOLD_MS, movedBeyondSlop } from '../../application/board/table/hold';

/** A finger that stays on the same place for a while. */
export function useHold() {
  const held = useRef<{ timer: ReturnType<typeof setTimeout>; from: Point } | null>(null);

  function stop() {
    if (held.current) clearTimeout(held.current.timer);
    held.current = null;
  }
  useEffect(() => stop, []);

  return {
    start(from: Point, onHeld: () => void) {
      const timer = setTimeout(() => {
        held.current = null;
        onHeld();
      }, HOLD_MS);
      held.current = { from, timer };
    },
    /** It is no longer held once it goes too far. */
    moved(to: Point) {
      if (held.current && movedBeyondSlop(held.current.from, to)) stop();
    },
    stop,
  };
}
