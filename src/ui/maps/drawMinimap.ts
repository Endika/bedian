import type { MinimapFrame, Rect } from '../../application/board/editor/minimap';
import { type FogShade, isClearCell } from '../../application/board/table/fogShade';
import type { Edge, GridMap, Material, Terrain } from '../../domain/board/GridMap';
import { lightCell } from '../../domain/board/lights';
import type { DrawContext, Palette } from './drawContext';
import { withAlpha } from './drawContext';
import { drawHardFog, hiddenRects, paintFog } from './drawFog';
import { SIDE_COLOURS } from './drawTokens';
import { ZONE_COLOURS } from './drawZones';
import { tonesOf } from './floorTextures';
import { isDark } from './palette';

const TERRAIN_COLOUR: Readonly<Record<Exclude<Terrain, 'normal'>, keyof Palette>> = {
  difficult: 'difficultDetail',
  water: 'waterDeep',
  impassable: 'impassable',
};

type Run = readonly [x1: number, y1: number, x2: number, y2: number];

/** The share of a door's edge kept as wall at each end, as the board draws it; the rest is the doorway. */
const DOOR_STUB = 0.25;

function strokeRuns(ctx: DrawContext, runs: readonly Run[], scale: number) {
  for (const [x1, y1, x2, y2] of runs) {
    ctx.moveTo(x1 * scale, y1 * scale);
    ctx.lineTo(x2 * scale, y2 * scale);
  }
}

/**
 * The whole map, small: ground, terrain, materials and zones as flat colour, the walls as one line, a door as two stubs of wall with a gap between them that a closed one bridges in the colour of doors, tokens and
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

  const walls: Run[] = [];
  const doorways: Run[] = [];
  const shut: Run[] = [];
  const line = (edge: Edge, x1: number, y1: number, x2: number, y2: number) => {
    if (edge.kind === 'none') return;
    if (edge.kind !== 'door' && edge.kind !== 'secretDoor') {
      walls.push([x1, y1, x2, y2]);
      return;
    }
    const along = (t: number): [number, number] => [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t];
    doorways.push([...along(0), ...along(DOOR_STUB)], [...along(1 - DOOR_STUB), ...along(1)]);
    if (edge.state !== 'open') shut.push([...along(DOOR_STUB), ...along(1 - DOOR_STUB)]);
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
  map.diagonals.forEach((diagonal, index) => {
    if (diagonal === 'none') return;
    const x = index % map.width;
    const y = (index - x) / map.width;
    walls.push(diagonal === 'backslash' ? [x, y, x + 1, y + 1] : [x, y + 1, x + 1, y]);
  });
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1, scale * 0.3);
  ctx.beginPath();
  strokeRuns(ctx, walls, scale);
  ctx.strokeStyle = palette.wall;
  ctx.stroke();
  if (doorways.length > 0) {
    ctx.beginPath();
    strokeRuns(ctx, doorways, scale);
    ctx.stroke();
  }
  if (shut.length > 0) {
    ctx.beginPath();
    strokeRuns(ctx, shut, scale);
    ctx.strokeStyle = palette.door;
    ctx.stroke();
  }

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
