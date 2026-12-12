import type { Paint } from '../../src/ui/dice/three/paintAtlas';

/** A 2D context that only records what is drawn. */
export function recordingPaint() {
  const calls: unknown[][] = [];
  const paint = {
    fillStyle: '',
    font: '',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    save: () => void calls.push(['save']),
    restore: () => void calls.push(['restore']),
    translate: (x: number, y: number) => void calls.push(['translate', x, y]),
    rotate: (a: number) => void calls.push(['rotate', a]),
    fillText: (t: string, x: number, y: number) => void calls.push(['fillText', t, x, y]),
    fillRect: (x: number, y: number, w: number, h: number) =>
      void calls.push(['fillRect', x, y, w, h, paint.fillStyle]),
  } as unknown as Paint & { fillStyle: string; font: string };
  return { paint, calls };
}
