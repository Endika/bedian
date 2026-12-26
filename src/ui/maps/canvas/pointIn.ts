import type { RefObject } from 'preact';
import type { Point } from '../../../application/board/editor/snapToEdge';

/** In screen pixels from the canvas's top left corner. */
export function pointIn(canvas: RefObject<HTMLCanvasElement | null>, event: MouseEvent): Point {
  const rect = (canvas.current as HTMLCanvasElement).getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}
