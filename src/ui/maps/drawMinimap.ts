import type { MinimapFrame, Rect } from '../../application/board/editor/minimap';
import { type FogShade, isClearCell } from '../../application/board/table/fogShade';
import type { Edge, GridMap, Material, Terrain } from '../../domain/board/GridMap';
import { lightCell } from '../../domain/board/lights';
import { SIDE_COLOURS, withAlpha, ZONE_COLOURS } from './drawEntities';
import { drawHardFog, hiddenRects, paintFog } from './drawFog';
import type { DrawContext, Palette } from './drawMap';
import { tonesOf } from './floorTextures';
import { isDark } from './palette';

const TERRAIN_COLOUR: Readonly<Record<Exclude<Terrain, 'normal'>, keyof Palette>> = {
  difficult: 'difficultDetail',
  water: 'waterDeep',
  impassable: 'impassable',
};

/**
 * The whole map, small: ground, terrain, materials and zones as flat colour, the walls as one line, tokens and
 * lights as dots, and the part on the screen, when there is one, as a gold frame. No textures or grid: at a few pixels a
 * cell they would only be noise. With a fog, what the party has not seen stays hidden here too, one
 * square a cell.
 */
export function drawMinimap(
  ctx: DrawContext,
  map: GridMap,
  frame: MinimapFrame,
  shown: Rect | null,
  palette: Palette,
  pixelRatio: number,
  fog: FogShade | null = null,
) {
  const { scale } = frame;
  ctx.save();
  ctx.scale(pixelRatio, pixelRatio);
  ctx.clearRect(0, 0, frame.width, frame.height);
  ctx.fillStyle = palette.ground;
  ctx.fillRect(0, 0, frame.width, frame.height);

  const cell = (index: number) => {
    const x = index % map.width;
    ctx.rect(x * scale, ((index - x) / map.width) * scale, scale, scale);
  };
  for (const terrain of Object.keys(TERRAIN_COLOUR) as (keyof typeof TERRAIN_COLOUR)[]) {
    ctx.beginPath();
    map.terrain.forEach((at, index) => {
      if (at === terrain) cell(index);
    });
    ctx.fillStyle = palette[TERRAIN_COLOUR[terrain]];
    ctx.fill();
  }
  const painted = new Map<Material, number[]>();
  map.floor.forEach((material, index) => {
    if (material === null) return;
    const cells = painted.get(material) ?? [];
    cells.push(index);
    painted.set(material, cells);
  });
  for (const [material, cells] of painted) {
    ctx.beginPath();
    cells.forEach(cell);
    ctx.fillStyle = tonesOf(material, isDark(palette.ground)).base;
    ctx.fill();
  }
  for (const zone of map.zones) {
    ctx.beginPath();
    zone.cells.forEach(cell);
    ctx.fillStyle = withAlpha(palette[ZONE_COLOURS[zone.kind]], 0.45);
    ctx.fill();
  }

  ctx.beginPath();
  const line = (edge: Edge, x1: number, y1: number, x2: number, y2: number) => {
    if (edge.kind === 'none') return;
    ctx.moveTo(x1 * scale, y1 * scale);
    ctx.lineTo(x2 * scale, y2 * scale);
  };
  map.edges.horizontal.forEach((edge, index) => {
    const x = index % map.width;
    const y = (index - x) / map.width;
    line(edge, x, y, x + 1, y);
  });
  map.edges.vertical.forEach((edge, index) => {
    const x = index % (map.width + 1);
    const y = (index - x) / (map.width + 1);
    line(edge, x, y, x, y + 1);
  });
  ctx.strokeStyle = palette.wall;
  ctx.lineWidth = Math.max(1, scale * 0.3);
  ctx.lineCap = 'round';
  ctx.stroke();

  if (fog) {
    paintFog(ctx, fog, palette, scale);
    drawHardFog(ctx, hiddenRects(fog), palette, scale);
  }

  for (const light of map.lights) {
    const at = lightCell(map, light);
    if (fog && !isClearCell(fog, at)) continue;
    ctx.beginPath();
    ctx.arc((at.x + 0.5) * scale, (at.y + 0.5) * scale, Math.max(1.5, scale * 0.3), 0, Math.PI * 2);
    ctx.fillStyle = light.color;
    ctx.fill();
  }
  for (const token of map.tokens) {
    const half = (token.size * scale) / 2;
    ctx.beginPath();
    ctx.arc(
      token.x * scale + half,
      token.y * scale + half,
      Math.max(2, half * 0.8),
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = palette[SIDE_COLOURS[token.side]];
    ctx.fill();
    ctx.strokeStyle = palette.tokenEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  if (shown) {
    ctx.strokeStyle = palette.wallCase;
    ctx.lineWidth = 3.5;
    ctx.strokeRect(shown.x, shown.y, shown.width, shown.height);
    ctx.strokeStyle = palette.gold;
    ctx.lineWidth = 1.75;
    ctx.strokeRect(shown.x, shown.y, shown.width, shown.height);
  }
  ctx.restore();
}
