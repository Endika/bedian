import { useEffect, useRef } from 'preact/hooks';
import type { Point } from '../../application/board/editor/snapToEdge';
import { HOLD_MS, movedBeyondSlop } from '../../application/board/table/hold';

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
    /** Moving too far ends the hold. */
    moved(to: Point) {
      if (held.current && movedBeyondSlop(held.current.from, to)) stop();
    },
    stop,
  };
}
