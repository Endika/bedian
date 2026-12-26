import { useEffect } from 'preact/hooks';
import type { Size, View } from '../../../application/board/editor/viewport';
import { bringIntoView } from '../../../application/board/table/centerView';
import type { GridMap } from '../../../domain/board/GridMap';
import type { useBoardMarks } from './useBoardMarks';

/** Brings into view whoever acts. Only a new turn or a step of theirs moves the map, never the person looking around. */
export function useFollowTurn(
  acting: ReturnType<typeof useBoardMarks>['inTurn'][number] | undefined,
  map: GridMap,
  screen: Size,
  setSeen: (next: (now: View) => View) => void,
): void {
  const actingAt = acting && `${acting.id}:${acting.x}:${acting.y}`;
  const onScreen = screen.width > 0;
  useEffect(() => {
    if (acting) setSeen((now) => bringIntoView(now, acting, map, screen) ?? now);
  }, [actingAt, onScreen]);
}
