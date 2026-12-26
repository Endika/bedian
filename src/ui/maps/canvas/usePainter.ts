import type { RefObject } from 'preact';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import type { Selection } from '../../../application/board/editor/entities';
import { ghostOf, type HeldProp } from '../../../application/board/editor/propPicker';
import type { ToolId } from '../../../application/board/editor/tools';
import type { View } from '../../../application/board/editor/viewport';
import type { FogShade } from '../../../application/board/table/fogShade';
import type { Cell, EdgeAddress } from '../../../domain/board/edges';
import type { DrawContext, Palette, Textures } from '../drawContext';
import type { MapCanvasProps } from '../MapCanvas';
import { isDark, readPalette } from '../palette';
import { createRenderer } from '../renderer';
import { browserSurface, makeTextures } from '../textures';
import { useMotionBudget, usePageVisible } from '../useMotionBudget';
import { useThemeVersion } from '../useThemeVersion';
import type { Hover } from './useHover';
import type { useScreen } from './useScreen';

/** Flickering lights are redrawn at most this often: 30 frames a second. */
const FLICKER_FRAME_MS = 1000 / 30;

/** Whether the lights may flicker: only when the person has not asked for less motion. */
const motionAllowed = (): boolean =>
  window.matchMedia('(prefers-reduced-motion: no-preference)').matches;

/** A view on whole device pixels, so that the cached layers are copied without blur. */
const snapped = (view: View, ratio: number): View => ({
  cellPx: view.cellPx,
  x: Math.round(view.x * ratio) / ratio,
  y: Math.round(view.y * ratio) / ratio,
});

type Drawn = Pick<MapCanvasProps, 'map' | 'background' | 'portraits' | 'view'> & {
  fog: FogShade | null | undefined;
  tool: ToolId;
  held: HeldProp | null;
  run: readonly EdgeAddress[];
  cursor: Cell | null;
  selection: Selection | null;
  hover: Hover;
};

/** Draws the map when something of it changes, and frame after frame while something on it moves. */
export function usePainter(
  canvas: RefObject<HTMLCanvasElement | null>,
  { screen, pixelRatio, resized }: ReturnType<typeof useScreen>,
  { map, background, portraits, view, fog, tool, held, run, cursor, selection, hover }: Drawn,
): void {
  const paints = useRef<{ theme: number; palette: Palette; textures: Textures } | null>(null);
  const renderer = useMemo(() => createRenderer(browserSurface), []);
  const started = useRef(performance.now());
  const ambienceTime = useRef(0);
  const theme = useThemeVersion();
  const ghost = useMemo(
    () => (held && hover.cell ? ghostOf(map, held, hover.cell) : null),
    [map, held?.propId, held?.rotation, hover.cell?.x, hover.cell?.y],
  );
  const budget = useMotionBudget();
  const visible = usePageVisible();
  const animate =
    visible && motionAllowed() && map.lights.some((light) => light.flicker !== 'none');
  const moving = visible && budget.decision === 'animated' && map.ambience.length > 0;

  useEffect(() => {
    if (visible) budget.restartMeasure();
  }, [visible]);

  useEffect(() => {
    const element = canvas.current as HTMLCanvasElement;
    const ctx = element.getContext('2d') as DrawContext | null;
    if (!ctx) return;
    let request = 0;
    let last = Number.NEGATIVE_INFINITY;
    const paint = (now: number) => {
      if (paints.current?.theme !== theme) {
        const palette = readPalette(element.parentElement as HTMLElement);
        paints.current = { theme, palette, textures: makeTextures(ctx, browserSurface, palette) };
      }
      const { palette, textures } = paints.current;
      last = now;
      if (moving) ambienceTime.current = (now - started.current) / 1000;
      renderer.render(ctx, {
        map,
        view: snapped(view, pixelRatio),
        screen,
        pixelRatio,
        theme,
        palette,
        textures,
        dark: isDark(palette.ground),
        time: animate ? (now - started.current) / 1000 : null,
        ambienceTime: ambienceTime.current,
        overlay: { selection, cursor, tool, hover: hover.edge, run, zone: hover.zone, ghost },
        background,
        portraits,
        fog,
      });
      if (animate || moving) request = requestAnimationFrame(next);
    };
    const next = (now: number) => {
      if (moving) budget.frame(now);
      if (now - last >= FLICKER_FRAME_MS) paint(now);
      else request = requestAnimationFrame(next);
    };
    request = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(request);
  }, [
    map,
    background,
    portraits,
    fog,
    view,
    cursor,
    selection,
    tool,
    hover.edge,
    hover.zone,
    ghost,
    run,
    pixelRatio,
    theme,
    resized,
    screen.width,
    screen.height,
    animate,
    moving,
  ]);
}
