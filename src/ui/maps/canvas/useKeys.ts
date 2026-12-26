import { useRef, useState } from 'preact/hooks';
import {
  fitView,
  keepInReach,
  panBy,
  type Size,
  stepZoom,
  zoomKey,
} from '../../../application/board/editor/viewport';
import { arrowPan } from '../../../application/board/table/arrowPan';
import type { MapCanvasProps } from '../MapCanvas';

/** The keys of the canvas: Space held to pan, those that zoom, and the arrows where the map is only looked at. */
export function useKeys(props: MapCanvasProps, screen: Size) {
  const { map, view, viewOnly } = props;
  const space = useRef({ held: false, panned: false });
  const [spaceDown, setSpaceDown] = useState(false);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === ' ' && !viewOnly) {
      event.preventDefault();
      if (!space.current.held) space.current = { held: true, panned: false };
      setSpaceDown(true);
      return;
    }
    const zoom = event.ctrlKey || event.metaKey || event.altKey ? null : zoomKey(event.key);
    if (zoom) {
      event.preventDefault();
      props.onView(
        zoom === 'fit'
          ? fitView(map, screen, props.fitInset())
          : keepInReach(stepZoom(view, zoom === 'in' ? 1 : -1, screen), map, screen),
      );
      return;
    }
    const step = viewOnly && !props.takesArrows ? arrowPan(event.key) : null;
    if (step) {
      event.preventDefault();
      props.onView(panBy(view, step.dx, step.dy, map, screen));
      return;
    }
    props.onKeyDown?.(event);
  };

  /** Space pans while it is held with a drag; let go without dragging, it is the key that uses the tool. */
  const onKeyUp = (event: KeyboardEvent) => {
    if (event.key !== ' ' || !space.current.held) return;
    const { panned } = space.current;
    space.current = { held: false, panned: false };
    setSpaceDown(false);
    if (!panned) props.onKeyDown?.(event);
  };

  const letGo = () => {
    space.current = { held: false, panned: false };
    setSpaceDown(false);
  };

  return { space, spaceDown, onKeyDown, onKeyUp, letGo };
}
