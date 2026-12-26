import type { Window } from '../../application/board/editor/viewport';
import type { PropArt } from './drawProps';
import type { Floor } from './floorTextures';

export type Paint = string | CanvasPattern | CanvasGradient;

/** A fake stands in for it in tests. */
export type Gradient = { addColorStop(offset: number, color: string): void };

/** A fake that records the calls stands in for it in tests. */
export type DrawContext = {
  fillStyle: Paint;
  strokeStyle: Paint;
  lineWidth: number;
  lineCap: 'butt' | 'round' | 'square';
  lineJoin: 'bevel' | 'round' | 'miter';
  globalAlpha: number;
  imageSmoothingQuality: 'low' | 'medium' | 'high';
  globalCompositeOperation: GlobalCompositeOperation;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetY: number;
  font: string;
  textAlign: 'left' | 'center' | 'right';
  textBaseline: 'top' | 'middle' | 'alphabetic';
  clearRect(x: number, y: number, width: number, height: number): void;
  fillRect(x: number, y: number, width: number, height: number): void;
  rect(x: number, y: number, width: number, height: number): void;
  strokeRect(x: number, y: number, width: number, height: number): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  stroke(path?: Path2D): void;
  fill(path?: Path2D): void;
  closePath(): void;
  clip(): void;
  arc(x: number, y: number, radius: number, start: number, end: number): void;
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void;
  fillText(text: string, x: number, y: number, maxWidth?: number): void;
  strokeText(text: string, x: number, y: number, maxWidth?: number): void;
  measureText(text: string): { width: number };
  setLineDash(segments: number[]): void;
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  scale(x: number, y: number): void;
  rotate(angle: number): void;
  createPattern(image: CanvasImageSource, repetition: 'repeat'): CanvasPattern | null;
  createLinearGradient(x0: number, y0: number, x1: number, y1: number): Gradient;
  createRadialGradient(
    x0: number,
    y0: number,
    r0: number,
    x1: number,
    y1: number,
    r1: number,
  ): Gradient;
  drawImage(image: CanvasImageSource, x: number, y: number, width: number, height: number): void;
};

export type Palette = {
  ground: string;
  groundLight: string;
  groundDark: string;
  grid: string;
  ink: string;
  /** Halo that keeps walls and marks apart from any ground. */
  paper: string;
  wall: string;
  wallCase: string;
  door: string;
  glass: string;
  accent: string;
  gold: string;
  difficult: string;
  difficultDetail: string;
  water: string;
  waterDeep: string;
  waterDetail: string;
  impassable: string;
  impassableDetail: string;
  zoneTrap: string;
  zoneSecret: string;
  zoneTrigger: string;
  zoneArea: string;
  chip: string;
  sideParty: string;
  sideFoe: string;
  sideNeutral: string;
  sideAmbient: string;
  tokenBody: string;
  tokenText: string;
  tokenEdge: string;
  shadow: string;
  /** Near black, a little warm. */
  fog: string;
  /** By night, at least 3:1 off the black of the unexplored. */
  fogMemory: string;
  previewWall: string;
  previewDoor: string;
  previewWindow: string;
  previewSecret: string;
  previewEraser: string;
};

export type BackgroundLayer = { source: CanvasImageSource; width: number; height: number };

/** Textures when the browser can make them, plain colours otherwise. */
export type Textures = {
  ground: Paint;
  difficult: Paint;
  water: Paint;
  impassable: Paint;
  /** Made on first use. */
  floor: Floor;
  props: PropArt;
};

export type Frame = {
  cellPx: number;
  /** Device pixels per CSS pixel. */
  pixelRatio: number;
  x: number;
  y: number;
  /** In CSS pixels. */
  width: number;
  height: number;
  range: Window;
};

/** iOS WebKit shows nothing past about 16.7 million backing pixels. */
export const MAX_BACKING_PIXELS = 16_000_000;

export const backingRatio = (devicePixelRatio: number, width: number, height: number): number =>
  Math.min(devicePixelRatio, Math.sqrt(MAX_BACKING_PIXELS / (width * height)));

/** Textures are drawn at this size and scale with the zoom. */
export const TEXTURE_CELL_PX = 32;

/** Share of a cell, never thinner than `MIN_WALL`. */
const WALL_SHARE = 0.11;
const MIN_WALL = 3;

export type Segment = { x1: number; y1: number; x2: number; y2: number };

export const wallWidth = (cellPx: number): number => Math.max(MIN_WALL, cellPx * WALL_SHARE);

/** In pixels. */
export const doorBadge = (cellPx: number): number => Math.max(7, Math.min(cellPx * 0.2, 13));

export const BORDER_DASH = [5, 3];
export const FULL = Math.PI * 2;

/** How much tokens and lights step back while walls are edited. */
export const DIM_ALPHA = 0.55;

export function circle(ctx: DrawContext, x: number, y: number, radius: number) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, FULL);
}

export function withAlpha(hex: string, alpha: number): string {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgb(${value >> 16} ${(value >> 8) & 255} ${value & 255} / ${alpha.toFixed(3)})`;
}
