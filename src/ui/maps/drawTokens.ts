import { faceKey } from '../../application/assets/portraitFace';
import type { GridMap, MapToken, TokenSide } from '../../domain/board/GridMap';
import {
  BORDER_DASH,
  circle,
  DIM_ALPHA,
  type DrawContext,
  type Frame,
  FULL,
  type Palette,
} from './drawContext';

/** A hidden token's body lets the ground through, no more than this much: its letter stays 3:1 on it. */
const HIDDEN_FILL_ALPHA = 0.75;
const TOKEN_INSET = 3;

/** The display serif of the page, for the initials on the tokens. */
export const TOKEN_FONT = "Cinzel, 'Trajan Pro', serif";

export const SIDE_COLOURS: Readonly<Record<TokenSide, keyof Palette>> = {
  party: 'sideParty',
  foe: 'sideFoe',
  neutral: 'sideNeutral',
  ambient: 'sideAmbient',
};

/** The marker of a side, by shape: a triangle for foes, a square for the neutral, a diamond for ambient, a disc for the party. */
function sideMarker(ctx: DrawContext, side: TokenSide, cx: number, cy: number, r: number) {
  ctx.beginPath();
  if (side === 'party') {
    ctx.arc(cx, cy, r, 0, FULL);
  } else if (side === 'foe') {
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy + r);
    ctx.lineTo(cx - r, cy + r);
    ctx.closePath();
  } else if (side === 'neutral') {
    ctx.moveTo(cx - r, cy - r);
    ctx.lineTo(cx + r, cy - r);
    ctx.lineTo(cx + r, cy + r);
    ctx.lineTo(cx - r, cy + r);
    ctx.closePath();
  } else {
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
}

/** A crossed-out eye: the almond, its pupil and a slash over both, in ink. */
function slashedEye(ctx: DrawContext, cx: number, cy: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(cx - r, cy);
  ctx.quadraticCurveTo(cx, cy - r * 0.95, cx + r, cy);
  ctx.quadraticCurveTo(cx, cy + r * 0.95, cx - r, cy);
  ctx.moveTo(cx + r * 0.3, cy);
  ctx.arc(cx, cy, r * 0.3, 0, FULL);
  ctx.moveTo(cx - r, cy + r * 0.8);
  ctx.lineTo(cx + r, cy - r * 0.8);
  ctx.stroke();
}

/** The ring of the side, the same width at every size: it is a rim, not a target. */
const RING = 3;

/** The edge outside the ring, light by night, that keeps the token 3:1 off the ground. */
const RIM = 1.5;

/** Below this cell the edges shrink with it, so that a big map seen whole keeps a face inside the ring. */
const FULL_EDGES_CELL = 24;

/** The initial is never bigger than this share of a cell: about 28 px at 100 %. */
const INITIAL_MAX = 0.875;

/** Creatures of two cells or more stand on a disc this share of their space, inside gold corners that mark the rest. */
const BIG_SHARE = 0.72;

/** Where a badge sits on the ring: at `angle` from the middle, `radius` out. */
const onRing = (cx: number, cy: number, radius: number, angle: number) => ({
  x: cx + Math.cos(angle) * radius,
  y: cy + Math.sin(angle) * radius,
});

/** The four corners of a big creature's space, as short gold brackets just inside it. */
function footprintCorners(
  ctx: DrawContext,
  left: number,
  top: number,
  span: number,
  palette: Palette,
) {
  const inset = 2;
  const arm = Math.min(span * 0.2, 14);
  const near = inset;
  const far = span - inset;
  ctx.beginPath();
  for (const [x, y, dx, dy] of [
    [near, near, 1, 1],
    [far, near, -1, 1],
    [far, far, -1, -1],
    [near, far, 1, -1],
  ] as const) {
    ctx.moveTo(left + x + dx * arm, top + y);
    ctx.lineTo(left + x, top + y);
    ctx.lineTo(left + x, top + y + dy * arm);
  }
  ctx.strokeStyle = palette.wallCase;
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.strokeStyle = palette.gold;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

/** Draws a portrait for a token, when there is one (C15); without, the token shows its initial. */
export type PortraitOf = (token: MapToken) => CanvasImageSource | null;

const NO_PORTRAITS: PortraitOf = () => null;

/** The portraits that have loaded, by the `faceKey` of the token that wears them. */
export type Portraits = ReadonlyMap<string, CanvasImageSource>;

/** The portrait each token wears among those that have loaded; a token whose portrait has not loaded shows its initial. */
export const portraitsFrom =
  (portraits: Portraits): PortraitOf =>
  (token) =>
    portraits.get(faceKey(token) ?? '') ?? null;

function drawToken(
  ctx: DrawContext,
  token: MapToken,
  cellPx: number,
  palette: Palette,
  portrait: CanvasImageSource | null,
) {
  const span = token.size * cellPx;
  const left = token.x * cellPx;
  const top = token.y * cellPx;
  const cx = left + span / 2;
  const cy = top + span / 2;
  const big = token.size > 1;
  const shrink = Math.min(1, cellPx / FULL_EDGES_CELL);
  const ring = RING * shrink;
  const rim = RIM * shrink;
  const radius = big ? (span / 2) * BIG_SHARE : span / 2 - TOKEN_INSET * shrink;
  const badge = Math.max(4, Math.min(cellPx * 0.17, 8));
  const side = palette[SIDE_COLOURS[token.side]];

  if (big) footprintCorners(ctx, left, top, span, palette);

  ctx.save();
  ctx.shadowColor = palette.shadow;
  ctx.shadowBlur = Math.max(3, radius * 0.35);
  ctx.shadowOffsetY = Math.max(1.5, radius * 0.12);
  circle(ctx, cx, cy, radius);
  ctx.fillStyle = palette.tokenBody;
  if (token.hidden) ctx.globalAlpha *= HIDDEN_FILL_ALPHA;
  ctx.fill();
  ctx.restore();

  const face = radius - rim - ring;
  if (portrait) {
    ctx.save();
    circle(ctx, cx, cy, face);
    ctx.clip();
    ctx.drawImage(portrait, cx - face, cy - face, face * 2, face * 2);
    ctx.restore();
  } else {
    ctx.fillStyle = palette.tokenText;
    ctx.font = `600 ${Math.round(Math.min(face * 1.25, cellPx * INITIAL_MAX))}px ${TOKEN_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(([...token.label][0] as string).toUpperCase(), cx, cy + face * 0.08);
  }

  ctx.setLineDash(token.side === 'ambient' ? BORDER_DASH : []);
  circle(ctx, cx, cy, radius - rim - ring / 2);
  ctx.strokeStyle = token.borderColor ?? side;
  ctx.lineWidth = ring;
  ctx.stroke();
  ctx.setLineDash([]);
  circle(ctx, cx, cy, radius - rim / 2);
  ctx.strokeStyle = palette.tokenEdge;
  ctx.lineWidth = rim;
  ctx.stroke();

  const marker = onRing(cx, cy, radius, -Math.PI / 4);
  ctx.fillStyle = side;
  ctx.strokeStyle = palette.tokenEdge;
  ctx.lineWidth = 1.5;
  sideMarker(ctx, token.side, marker.x, marker.y, badge);

  if (token.hidden) {
    const eye = onRing(cx, cy, radius, Math.PI / 4);
    circle(ctx, eye.x, eye.y, badge + 2);
    ctx.fillStyle = palette.chip;
    ctx.fill();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.lineWidth = 1.5;
    slashedEye(ctx, eye.x, eye.y, badge * 0.75);
  }
}

/**
 * The tokens in view: discs with a drop shadow, the initial (or, from C15, a portrait), a ring of their
 * side, or of the border colour they carry, inside a rim, and badges on the ring: the side by shape at the top right, a crossed-out eye at
 * the bottom right when hidden. Big creatures stand on a smaller disc inside gold corners that mark
 * their whole space. With `dim`, while the walls are being drawn, they step back.
 */
export function drawTokens(
  ctx: DrawContext,
  map: GridMap,
  frame: Frame,
  palette: Palette,
  dim = false,
  portraitOf: PortraitOf = NO_PORTRAITS,
) {
  const { range, cellPx } = frame;
  ctx.save();
  ctx.globalAlpha = dim ? DIM_ALPHA : 1;
  for (const token of map.tokens) {
    const outside =
      token.x >= range.column1 ||
      token.x + token.size <= range.column0 ||
      token.y >= range.row1 ||
      token.y + token.size <= range.row0;
    if (!outside) drawToken(ctx, token, cellPx, palette, portraitOf(token));
  }
  ctx.restore();
}
