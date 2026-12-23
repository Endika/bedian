import { useRef, useState } from 'preact/hooks';
import type { Selection } from '../../../application/board/editor/entities';
import type { Point } from '../../../application/board/editor/snapToEdge';
import {
  endStroke,
  type Hand,
  moveStroke,
  type Stroke,
  type StrokeEnd,
  startStroke,
} from '../../../application/board/editor/stroke';
import { isEntityTool } from '../../../application/board/editor/tools';
import type { GridMap } from '../../../domain/board/GridMap';

type Options = {
  onPick(selection: Selection | null): void;
  onEnd(end: StrokeEnd): void;
};

/** The stroke of the pointer over the plan, which is on the map only when it ends. */
export function useStroke({ onPick, onEnd }: Options) {
  const [shown, setShown] = useState<Stroke | null>(null);
  /** The same stroke, for the events that come before the next render. */
  const live = useRef<Stroke | null>(null);

  const put = (stroke: Stroke | null) => {
    live.current = stroke;
    setShown(stroke);
  };
  const follow = (stroke: Stroke, { settings }: Hand) => {
    put(stroke);
    if (isEntityTool(settings.tool)) onPick(stroke.selection);
  };

  return {
    stroke: shown,
    start(map: GridMap, selection: Selection | null, point: Point, hand: Hand) {
      const stroke = startStroke(map, selection, point, hand);
      if (stroke) follow(stroke, hand);
    },
    move(point: Point, hand: Hand) {
      if (live.current) follow(moveStroke(live.current, point, hand), hand);
    },
    end(hand: Hand) {
      const stroke = live.current;
      put(null);
      if (stroke) onEnd(endStroke(stroke, hand));
    },
    cancel: () => put(null),
  };
}
