import {
  cachePlan,
  exposedCells,
  type LayerKey,
  refreshOf,
  staticLayerKey,
} from '../../application/board/editor/layerCache';
import { isEdgeTool } from '../../application/board/editor/tools';
import { type Size, type View, visibleWindow } from '../../application/board/editor/viewport';
import { type FogShade, isClearCell } from '../../application/board/table/fogShade';
import type { GridMap, Light } from '../../domain/board/GridMap';
import { lightCell } from '../../domain/board/lights';
import { drawAmbience, drawAmbienceGuide } from './drawAmbience';
import type { BackgroundLayer, DrawContext, Frame, Palette, Textures } from './drawContext';
import { drawHardFog, drawSoftFog, hiddenRects, paintFog, SOFT_SCALE, softenFog } from './drawFog';
import { drawGlows, drawLightGlyphs, drawLightRings, GLOW_CAP } from './drawLights';
import { drawMemoryTrace, drawStill, isGridDrawn, isWallsDrawn } from './drawMap';
import { drawOverlay, type Overlay } from './drawOverlay';
import { drawTokens, type Portraits, portraitsFrom } from './drawTokens';
import { type CellRect, createGlowReach } from './glowReach';
import type { MakeSurface, Surface } from './textures';

/** Glows are smooth, so half size costs a quarter of the pixels. */
const GLOW_SCALE = 0.5;

export type RenderInput = {
  map: GridMap;
  view: View;
  screen: Size;
  pixelRatio: number;
  /** Bumped when the colours change, so the cache is redrawn. */
  theme: number;
  palette: Palette;
  textures: Textures;
  dark: boolean;
  /** Seconds since the editor opened, for flicker; null keeps lights still. */
  time: number | null;
  /** Seconds; repeating the same number leaves the ambience still. */
  ambienceTime: number;
  overlay: Overlay;
  background: BackgroundLayer | null;
  /** The softened fog is cached by this object: keep it the same while unchanged. */
  fog?: FogShade | null | undefined;
  portraits?: Portraits | undefined;
  /** Off for players, who are not shown the marks of the hidden lights. */
  whole: boolean;
};

/** A light's mark goes over the fog only on a clear cell, and a hidden one only for who sees the whole. */
function markedLights(map: GridMap, { fog, whole }: RenderInput): GridMap {
  const marked = (light: Light) =>
    (whole || !light.hidden) && (!fog || isClearCell(fog, lightCell(map, light)));
  return { ...map, lights: map.lights.filter(marked) };
}

/** For tests and benchmarks. */
export type RenderStats = { whole: number; part: number };

export type Renderer = {
  render(ctx: DrawContext, input: RenderInput): void;
  stats(): RenderStats;
};

type Sized = Surface & { width: number; height: number };

function sized(make: MakeSurface, current: Sized | null, width: number, height: number) {
  if (current?.width === width && current.height === height) return current;
  const surface = make(width, height);
  return surface && { ...surface, width, height };
}

/**
 * Still layers are cached (the whole map while small enough, else the window) and redrawn as `refreshOf` says.
 * Glows, tokens, light marks and overlay go over it every frame. The canvas is transparent around the map.
 */
export function createRenderer(make: MakeSurface): Renderer {
  let cache: Sized | null = null;
  let glow: Sized | null = null;
  let key: LayerKey | null = null;
  let fogLayer: { shade: FogShade; look: string; soft: Sized; hidden: CellRect[] } | null = null;
  const stats: RenderStats = { whole: 0, part: 0 };
  const glowReach = createGlowReach();

  function drawGlowLayer(ctx: DrawContext, input: RenderInput, frame: Frame) {
    const { map, view, screen, pixelRatio, dark, time } = input;
    const blend = dark ? 'screen' : 'multiply';
    const reach = (light: Light) => glowReach(map, light);
    const width = Math.ceil(screen.width * GLOW_SCALE);
    const height = Math.ceil(screen.height * GLOW_SCALE);
    glow = sized(make, glow, width, height);
    ctx.save();
    ctx.scale(pixelRatio, pixelRatio);
    if (!glow) {
      ctx.translate(view.x, view.y);
      drawGlows(ctx, map, frame, { time, dark, blend, gain: 1, reach });
      ctx.restore();
      return;
    }
    const small = glow.ctx;
    small.save();
    small.clearRect(0, 0, width, height);
    small.scale(GLOW_SCALE, GLOW_SCALE);
    small.translate(view.x, view.y);
    drawGlows(small, map, frame, { time, dark, blend: 'screen', gain: 1 / GLOW_CAP, reach });
    small.restore();
    ctx.globalCompositeOperation = blend;
    ctx.globalAlpha = GLOW_CAP;
    ctx.drawImage(glow.canvas, 0, 0, screen.width, screen.height);
    ctx.restore();
  }

  /** Redrawn only when the shade or its colour changes; null when no surface can be made. */
  function softFog(shade: FogShade, palette: Palette, dark: boolean) {
    const look = `${palette.fog}|${dark}`;
    if (fogLayer?.shade === shade && fogLayer.look === look) return fogLayer;
    const mask = make(shade.width, shade.height);
    const soft = make(shade.width * SOFT_SCALE, shade.height * SOFT_SCALE);
    if (!mask || !soft) return null;
    paintFog(mask.ctx, shade, palette, 1, dark);
    softenFog(soft.ctx, mask.canvas, shade);
    const kept = { ...soft, width: shade.width * SOFT_SCALE, height: shade.height * SOFT_SCALE };
    fogLayer = { shade, look, soft: kept, hidden: hiddenRects(shade) };
    return fogLayer;
  }

  function drawFogLayer(ctx: DrawContext, input: RenderInput, shade: FogShade, frame: Frame) {
    const { view, pixelRatio, palette, dark } = input;
    ctx.save();
    ctx.scale(pixelRatio, pixelRatio);
    ctx.translate(view.x, view.y);
    const layer = softFog(shade, palette, dark);
    if (layer) {
      drawSoftFog(ctx, layer.soft.canvas, shade, view.cellPx);
      drawHardFog(ctx, layer.hidden, palette, view.cellPx);
    } else paintFog(ctx, shade, palette, view.cellPx, dark);
    if (dark) {
      drawMemoryTrace(
        ctx,
        input.map,
        frame,
        palette,
        shade,
        isGridDrawn(input.map, input.background),
        isWallsDrawn(input.map, input.background),
      );
    }
    ctx.restore();
  }

  return {
    stats: () => ({ ...stats }),
    render(ctx, input) {
      const { map, view, screen, pixelRatio, palette, textures, background } = input;
      const plan = cachePlan(map, view.cellPx, pixelRatio);
      const whole = plan === 'map';
      const range = visibleWindow(view, map, screen);
      const frame: Frame = {
        cellPx: view.cellPx,
        pixelRatio,
        x: view.x,
        y: view.y,
        ...screen,
        range,
      };
      const still: Frame = whole
        ? {
            cellPx: view.cellPx,
            pixelRatio,
            x: 0,
            y: 0,
            width: map.width * view.cellPx,
            height: map.height * view.cellPx,
            range: { column0: 0, column1: map.width, row0: 0, row1: map.height },
          }
        : frame;
      const before = cache;
      cache = sized(
        make,
        cache,
        Math.ceil(still.width * pixelRatio),
        Math.ceil(still.height * pixelRatio),
      );
      const edgeFocus = isEdgeTool(input.overlay.tool) || input.overlay.tool === 'shape';
      const next = staticLayerKey({ ...input, edgeFocus }, plan);
      const refresh = cache === before ? refreshOf(key, next) : ({ kind: 'all' } as const);
      const far =
        refresh.kind === 'shift' &&
        (Math.abs(refresh.dx) >= screen.width || Math.abs(refresh.dy) >= screen.height);
      if (cache && refresh.kind === 'shift' && !far) {
        const surface = cache.ctx;
        surface.save();
        surface.globalCompositeOperation = 'copy';
        surface.drawImage(
          cache.canvas,
          refresh.dx * pixelRatio,
          refresh.dy * pixelRatio,
          cache.width,
          cache.height,
        );
        surface.restore();
        for (const cells of exposedCells(view, screen, map, refresh.dx, refresh.dy)) {
          drawStill(surface, map, still, palette, textures, { part: cells, edgeFocus, background });
        }
        stats.part++;
      } else if (cache && refresh.kind === 'part') {
        drawStill(cache.ctx, map, still, palette, textures, {
          part: refresh.cells,
          edgeFocus,
          background,
        });
        stats.part++;
      } else if (cache && refresh.kind !== 'none') {
        drawStill(cache.ctx, map, still, palette, textures, { edgeFocus, background });
        stats.whole++;
      }
      key = cache ? next : null;

      if (cache) {
        ctx.save();
        ctx.scale(pixelRatio, pixelRatio);
        ctx.clearRect(0, 0, screen.width, screen.height);
        ctx.drawImage(
          cache.canvas,
          whole ? view.x : 0,
          whole ? view.y : 0,
          still.width,
          still.height,
        );
        ctx.restore();
      } else {
        drawStill(ctx, map, frame, palette, textures, { edgeFocus, background });
        stats.whole++;
      }

      if (map.ambience.length > 0) {
        ctx.save();
        ctx.scale(pixelRatio, pixelRatio);
        ctx.translate(view.x, view.y);
        drawAmbience(ctx, map, frame, input.ambienceTime);
        ctx.restore();
      }
      if (input.overlay.tool === 'ambience') {
        ctx.save();
        ctx.scale(pixelRatio, pixelRatio);
        ctx.translate(view.x, view.y);
        drawAmbienceGuide(ctx, map, frame);
        ctx.restore();
      }

      if (map.lights.length > 0) drawGlowLayer(ctx, input, frame);

      if (input.fog) drawFogLayer(ctx, input, input.fog, frame);

      ctx.save();
      ctx.scale(pixelRatio, pixelRatio);
      ctx.translate(view.x, view.y);
      ctx.lineCap = 'round';
      drawLightRings(ctx, map, frame, palette, input.overlay.selection);
      drawLightGlyphs(ctx, markedLights(map, input), frame, palette, edgeFocus);
      drawTokens(
        ctx,
        map,
        frame,
        palette,
        edgeFocus,
        input.portraits && portraitsFrom(input.portraits),
      );
      drawOverlay(ctx, map, frame, palette, input.overlay);
      ctx.restore();
    },
  };
}
