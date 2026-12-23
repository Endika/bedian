import type { DrawContext } from '../../../src/ui/maps/drawContext';

export type Call = {
  name: string;
  args: unknown[];
  fillStyle: unknown;
  strokeStyle: unknown;
  lineWidth: number;
  alpha: number;
  smoothing: string;
  composite: string;
  shadow: string;
  font: string;
  dash: number[];
};

/** What `save` keeps and `restore` brings back, as on a real canvas. */
const STATE = [
  'fillStyle',
  'strokeStyle',
  'lineWidth',
  'lineCap',
  'lineJoin',
  'globalAlpha',
  'imageSmoothingQuality',
  'globalCompositeOperation',
  'shadowColor',
  'shadowBlur',
  'shadowOffsetY',
  'font',
  'textAlign',
  'textBaseline',
];

/** A gradient that remembers its stops. */
export type FakeGradient = { kind: 'gradient'; args: number[]; stops: [number, string][] };

/** A drawing context that records what is painted and with which style. Patterns are `{ pattern: image }`, and `measureText` counts 6 px a letter. */
export function recordingContext(
  options: { patterns?: boolean } = {},
): DrawContext & { calls: Call[] } {
  const calls: Call[] = [];
  const stack: unknown[][] = [];
  let dash: number[] = [];
  const ctx = {
    fillStyle: '' as unknown,
    strokeStyle: '' as unknown,
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    imageSmoothingQuality: 'low',
    globalCompositeOperation: 'source-over',
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    calls,
    setLineDash(segments: number[]) {
      dash = segments;
      calls.push(record('setLineDash', [segments]));
    },
    measureText: (text: string) => ({ width: [...text].length * 6 }),
    save() {
      stack.push(STATE.map((key) => (ctx as Record<string, unknown>)[key]));
      calls.push(record('save', []));
    },
    restore() {
      const saved = stack.pop() ?? [];
      STATE.forEach((key, at) => {
        (ctx as Record<string, unknown>)[key] = saved[at];
      });
      calls.push(record('restore', []));
    },
    createPattern(image: unknown) {
      calls.push(record('createPattern', [image]));
      return options.patterns === false ? null : { pattern: image };
    },
    createLinearGradient(...args: number[]) {
      const gradient: FakeGradient = {
        kind: 'gradient',
        args,
        stops: [],
        addColorStop(offset: number, color: string) {
          gradient.stops.push([offset, color]);
        },
      } as FakeGradient;
      calls.push(record('createLinearGradient', args));
      return gradient as never;
    },
    createRadialGradient(...args: number[]) {
      const gradient: FakeGradient = {
        kind: 'gradient',
        args,
        stops: [],
        addColorStop(offset: number, color: string) {
          gradient.stops.push([offset, color]);
        },
      } as FakeGradient;
      calls.push(record('createRadialGradient', args));
      return gradient as never;
    },
  };
  const record = (name: string, args: unknown[]): Call => ({
    name,
    args,
    fillStyle: ctx.fillStyle,
    strokeStyle: ctx.strokeStyle,
    lineWidth: ctx.lineWidth,
    alpha: ctx.globalAlpha,
    smoothing: ctx.imageSmoothingQuality,
    composite: ctx.globalCompositeOperation,
    shadow: ctx.shadowColor,
    font: ctx.font,
    dash,
  });
  for (const name of [
    'clearRect',
    'fillRect',
    'rect',
    'strokeRect',
    'beginPath',
    'moveTo',
    'lineTo',
    'stroke',
    'fill',
    'closePath',
    'arc',
    'quadraticCurveTo',
    'fillText',
    'strokeText',
    'translate',
    'scale',
    'rotate',
    'drawImage',
    'clip',
  ] as const) {
    (ctx as Record<string, unknown>)[name] = (...args: unknown[]) => calls.push(record(name, args));
  }
  return ctx as unknown as DrawContext & { calls: Call[] };
}

/** A palette whose colours are their own names, `#` colours for the ones parsed as such. */
export const PALETTE = {
  ground: 'ground',
  groundLight: 'groundLight',
  groundDark: 'groundDark',
  grid: 'grid',
  ink: 'ink',
  paper: 'paper',
  wall: 'wall',
  wallCase: 'wallCase',
  door: 'door',
  glass: 'glass',
  accent: 'accent',
  gold: 'gold',
  difficult: 'difficult',
  difficultDetail: 'difficultDetail',
  water: 'water',
  waterDeep: 'waterDeep',
  waterDetail: 'waterDetail',
  impassable: 'impassable',
  impassableDetail: 'impassableDetail',
  zoneTrap: 'zoneTrap',
  zoneSecret: 'zoneSecret',
  zoneTrigger: 'zoneTrigger',
  zoneArea: 'zoneArea',
  chip: 'chip',
  sideParty: 'sideParty',
  sideFoe: 'sideFoe',
  sideNeutral: 'sideNeutral',
  sideAmbient: 'sideAmbient',
  tokenBody: 'tokenBody',
  tokenText: 'tokenText',
  tokenEdge: 'tokenEdge',
  shadow: 'shadow',
  fog: 'fog',
  fogMemory: 'fogMemory',
  previewWall: 'previewWall',
  previewDoor: 'previewDoor',
  previewWindow: 'previewWindow',
  previewSecret: 'previewSecret',
  previewEraser: 'previewEraser',
};

export const TEXTURES = {
  ground: 'tex-ground',
  difficult: 'tex-difficult',
  water: 'tex-water',
  impassable: 'tex-impassable',
  props: () => null,
  floor: {
    paint: (material: string) => `floor-${material}`,
    tint: (material: string) => `tint-${material}`,
  },
};
