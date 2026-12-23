import { useEffect, useRef, useState } from 'preact/hooks';
import { jumpTo, minimapFrame, viewportOnMinimap } from '../../application/board/editor/minimap';
import type { Point } from '../../application/board/editor/snapToEdge';
import { keepInReach, type Size, type View } from '../../application/board/editor/viewport';
import type { FogShade } from '../../application/board/table/fogShade';
import type { GridMap } from '../../domain/board/GridMap';
import type { DrawContext, Palette } from './drawContext';
import { drawMinimap } from './drawMinimap';
import { EditorIcon } from './icons';
import { readPalette } from './palette';
import { useThemeVersion } from './useThemeVersion';

/** The box the minimap fits the map into, in CSS pixels. */
export const MINIMAP_BOX: Size = { width: 192, height: 136 };

type Props = {
  map: GridMap;
  view: View;
  screen: Size;
  onView(view: View): void;
  /** What the party has not seen, kept off the minimap. */
  fog?: FogShade | null;
};

/**
 * The whole map in a corner, with the part on the screen framed in gold: a click or a drag on it brings
 * that part into the middle of the screen. It is a shortcut for the pointer, so it is hidden from screen
 * readers; the arrows already move the cursor, and the view follows it. It can be folded away.
 */
export function Minimap({ map, view, screen, onView, fog }: Props) {
  const [open, setOpen] = useState(true);
  const canvas = useRef<HTMLCanvasElement>(null);
  const colours = useRef<{ theme: number; palette: Palette } | null>(null);
  const dragging = useRef<number | null>(null);
  const theme = useThemeVersion();
  const frame = minimapFrame(map, MINIMAP_BOX);
  const ratio = Math.min(Math.max(window.devicePixelRatio || 1, 1), 3);

  useEffect(() => {
    if (!open) return;
    const element = canvas.current as HTMLCanvasElement;
    const ctx = element.getContext('2d') as DrawContext | null;
    if (!ctx) return;
    const request = requestAnimationFrame(() => {
      if (colours.current?.theme !== theme) {
        colours.current = { theme, palette: readPalette(element.parentElement as HTMLElement) };
      }
      const shown = viewportOnMinimap(view, screen, frame);
      drawMinimap(ctx, map, frame, shown, colours.current.palette, ratio, fog);
    });
    return () => cancelAnimationFrame(request);
  }, [open, map, fog, view, screen.width, screen.height, theme, ratio]);

  const go = (event: PointerEvent) => {
    const rect = (canvas.current as HTMLCanvasElement).getBoundingClientRect();
    const at: Point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    onView(keepInReach(jumpTo(view, screen, frame, at), map, screen));
  };

  return (
    <div class="minimap" data-open={open ? 'true' : undefined}>
      <button
        type="button"
        class="icon-button minimap-toggle"
        aria-label={open ? 'Ocultar el minimapa' : 'Mostrar el minimapa'}
        aria-expanded={open}
        data-tip={open ? 'Ocultar minimapa' : 'Minimapa'}
        onClick={() => setOpen(!open)}
      >
        <EditorIcon name={open ? 'close' : 'minimap'} size={open ? 16 : 22} />
      </button>
      {open ? (
        <div class="minimap-view" aria-hidden="true">
          <canvas
            ref={canvas}
            class="minimap-canvas"
            width={Math.round(frame.width * ratio)}
            height={Math.round(frame.height * ratio)}
            style={{ width: `${frame.width}px`, height: `${frame.height}px` }}
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              dragging.current = event.pointerId;
              (event.currentTarget as HTMLCanvasElement).setPointerCapture(event.pointerId);
              go(event);
            }}
            onPointerMove={(event) => dragging.current === event.pointerId && go(event)}
            onPointerUp={() => {
              dragging.current = null;
            }}
            onPointerCancel={() => {
              dragging.current = null;
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
