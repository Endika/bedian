import type { Point } from './snapToEdge';
import type { Size, View } from './viewport';

/** The whole map shrunk into a box: pixels per cell and the size it takes. */
export type MinimapFrame = { scale: number; width: number; height: number };

export type Rect = { x: number; y: number; width: number; height: number };

/** The biggest scale at which the whole map fits in `box`, keeping its shape. */
export function minimapFrame(map: Size, box: Size): MinimapFrame {
  const scale = Math.min(box.width / map.width, box.height / map.height);
  return { scale, width: map.width * scale, height: map.height * scale };
}

/** The part of the map on the screen, as a rectangle on the minimap, clipped to it. */
export function viewportOnMinimap(view: View, screen: Size, frame: MinimapFrame): Rect {
  const per = frame.scale / view.cellPx;
  const left = Math.max(0, -view.x * per);
  const top = Math.max(0, -view.y * per);
  const right = Math.min(frame.width, (screen.width - view.x) * per);
  const bottom = Math.min(frame.height, (screen.height - view.y) * per);
  return {
    x: left,
    y: top,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  };
}

/** The view that puts the map point under `at` (minimap pixels) in the middle of the screen, at the same zoom. */
export function jumpTo(view: View, screen: Size, frame: MinimapFrame, at: Point): View {
  const per = view.cellPx / frame.scale;
  return {
    cellPx: view.cellPx,
    x: screen.width / 2 - at.x * per,
    y: screen.height / 2 - at.y * per,
  };
}
