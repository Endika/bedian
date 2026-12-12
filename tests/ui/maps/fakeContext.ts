import type { DrawContext } from '../../../src/ui/maps/drawMap';

export type Call = {
  name: string;
  args: unknown[];
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  alpha: number;
  font: string;
  dash: number[];
};

/** A drawing context that records what is painted and with which style. */
export function recordingContext(): DrawContext & { calls: Call[] } {
  const calls: Call[] = [];
  let dash: number[] = [];
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt' as 'butt' | 'round' | 'square',
    globalAlpha: 1,
    font: '',
    textAlign: 'left' as 'left' | 'center' | 'right',
    textBaseline: 'alphabetic' as 'top' | 'middle' | 'alphabetic',
    calls,
    setLineDash(segments: number[]) {
      dash = segments;
      calls.push(record('setLineDash', [segments]));
    },
  };
  const record = (name: string, args: unknown[]): Call => ({
    name,
    args,
    fillStyle: ctx.fillStyle,
    strokeStyle: ctx.strokeStyle,
    lineWidth: ctx.lineWidth,
    alpha: ctx.globalAlpha,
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
    'save',
    'restore',
    'translate',
    'scale',
  ] as const) {
    (ctx as Record<string, unknown>)[name] = (...args: unknown[]) => calls.push(record(name, args));
  }
  return ctx as unknown as DrawContext & { calls: Call[] };
}
