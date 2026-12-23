import { describe, expect, test } from 'vitest';
import { drawCalibrator, MIN_LINE_GAP } from '../../../src/ui/maps/calibrator/drawCalibrator';
import { type Call, PALETTE, recordingContext } from './fakeContext';

const source = { name: 'picture' } as unknown as CanvasImageSource;
const image = { source, width: 1000, height: 800 };

const scene = (over: Record<string, unknown> = {}) => ({
  image,
  view: { scale: 0.5, x: 20, y: 10 },
  screen: { width: 800, height: 600 },
  pixelRatio: 2,
  grid: { cellPx: 100, offsetX: 30, offsetY: 20 },
  map: { width: 4, height: 3 },
  box: null,
  ...over,
});

function draw(over: Record<string, unknown> = {}) {
  const ctx = recordingContext();
  drawCalibrator(ctx, scene(over) as never, PALETTE);
  return ctx.calls;
}

const named = (calls: Call[], name: string) => calls.filter((c) => c.name === name);

describe('drawCalibrator', () => {
  test('clears the screen to the ground colour and draws the picture where the view puts it', () => {
    const calls = draw();
    expect(calls[0]?.name).toBe('save');
    expect(calls[1]).toMatchObject({ name: 'scale', args: [2, 2] });
    expect(calls[2]).toMatchObject({
      name: 'fillRect',
      args: [0, 0, 800, 600],
      fillStyle: 'ground',
    });
    expect(calls[3]).toMatchObject({ name: 'drawImage', args: [source, 20, 10, 500, 400] });
    expect(calls.at(-1)?.name).toBe('restore');
  });

  test('dims the picture and draws it again at full strength over the cells of the map only', () => {
    const calls = draw();
    const dim = named(calls, 'fillRect')[1];
    expect(dim).toMatchObject({ args: [20, 10, 500, 400], fillStyle: 'paper', alpha: 0.45 });
    const images = named(calls, 'drawImage');
    expect(images).toHaveLength(2);
    expect(images[1]?.args).toEqual([source, 20, 10, 500, 400]);
    const clip = calls.lastIndexOf(named(calls, 'clip').at(-1) as Call);
    expect(calls[clip - 1]?.args).toEqual([35, 20, 200, 150]);
    expect(calls.indexOf(images[1] as Call)).toBe(clip + 1);
  });

  test('keeps everything but the ground inside the picture, so that nothing runs out to the edges', () => {
    const calls = draw({
      grid: { cellPx: 100, offsetX: 30, offsetY: 20 },
      map: { width: 40, height: 30 },
    });
    const clip = calls.findIndex((c) => c.name === 'clip');
    expect(calls[clip - 1]?.args).toEqual([19, 9, 502, 402]);
    expect(calls.findIndex((c) => c.name === 'drawImage')).toBeLessThan(clip);
    expect(calls.findIndex((c) => c.name === 'stroke')).toBeGreaterThan(clip);
  });

  test('draws a line for each column and row of the grid across the whole picture, on whole device pixels', () => {
    const calls = draw();
    const moves = named(calls, 'moveTo').map((c) => c.args);
    const lines = named(calls, 'lineTo').map((c) => c.args);
    expect(moves).toHaveLength(18);
    expect(moves.slice(0, 3)).toEqual([
      [35.25, 10],
      [85.25, 10],
      [135.25, 10],
    ]);
    expect(lines.slice(0, 3)).toEqual([
      [35.25, 410],
      [85.25, 410],
      [135.25, 410],
    ]);
    expect(moves[9]).toEqual([485.25, 10]);
    expect(moves[10]).toEqual([20, 20.25]);
    expect(lines[10]).toEqual([520, 20.25]);
    expect(moves.at(-1)).toEqual([20, 370.25]);
  });

  test('includes a line that falls exactly on the far edge of the picture', () => {
    const calls = draw({ grid: { cellPx: 100, offsetX: 0, offsetY: 0 } });
    expect(named(calls, 'moveTo')).toHaveLength(11 + 9);
  });

  test('strokes the lines twice, a light case under a thin gold line', () => {
    const strokes = named(draw(), 'stroke');
    expect(strokes[0]).toMatchObject({ strokeStyle: 'wallCase', lineWidth: 3, alpha: 0.55 });
    expect(strokes[1]).toMatchObject({ strokeStyle: 'gold', lineWidth: 1, alpha: 1 });
  });

  test('leaves the lines out while they would be closer than a few pixels', () => {
    expect(MIN_LINE_GAP).toBe(4);
    const crowded = draw({ view: { scale: 0.03, x: 20, y: 10 } });
    expect(named(crowded, 'moveTo')).toHaveLength(0);
    expect(named(crowded, 'stroke')).toHaveLength(0);
    const exactly = draw({ view: { scale: 0.04, x: 20, y: 10 } });
    expect(named(exactly, 'moveTo').length).toBeGreaterThan(0);
  });

  test('outlines the cells the map covers', () => {
    const border = named(draw(), 'strokeRect');
    expect(border).toHaveLength(1);
    expect(border[0]).toMatchObject({
      args: [35, 20, 200, 150],
      strokeStyle: 'accent',
      lineWidth: 2,
    });
  });

  test('shows the box being dragged with its thirds and a faint fill', () => {
    const calls = draw({ box: { x: 100, y: 100, width: 300, height: 300 } });
    const fill = named(calls, 'fillRect').at(-1);
    expect(fill).toMatchObject({ args: [70, 60, 150, 150], fillStyle: 'accent', alpha: 0.16 });
    const dash = named(calls, 'setLineDash')[0];
    expect(dash?.args).toEqual([[6, 4]]);
    const thirds = calls
      .slice(calls.indexOf(fill as Call))
      .filter((c) => c.name === 'moveTo' || c.name === 'lineTo');
    expect(thirds.map((c) => c.args)).toEqual([
      [120, 60],
      [120, 210],
      [70, 110],
      [220, 110],
      [170, 60],
      [170, 210],
      [70, 160],
      [220, 160],
    ]);
    const outline = named(calls, 'strokeRect').at(-1);
    expect(outline).toMatchObject({
      args: [70, 60, 150, 150],
      strokeStyle: 'accent',
      lineWidth: 1.5,
      alpha: 1,
    });
    expect(named(calls, 'stroke').at(-1)).toMatchObject({ strokeStyle: 'accent', alpha: 1 });
  });

  test('draws no box when there is none', () => {
    expect(named(draw(), 'setLineDash')).toHaveLength(0);
  });
});
