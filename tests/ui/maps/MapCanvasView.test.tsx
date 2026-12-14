import { cleanup, fireEvent, render } from '@testing-library/preact';
import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { NO_INSET } from '../../../src/application/board/editor/viewport';
import { fogShadeOf } from '../../../src/application/board/table/fogShade';
import { MapCanvas, type MapCanvasProps } from '../../../src/ui/maps/MapCanvas';
import { recordingContext } from './fakeContext';

let frames: Map<number, FrameRequestCallback>;
let nextFrame: number;
let ctx: ReturnType<typeof recordingContext>;

const flush = () => {
  const due = [...frames.values()];
  frames.clear();
  for (const run of due) run(0);
};

const props = (over: Partial<MapCanvasProps> = {}): MapCanvasProps => ({
  viewOnly: true,
  map: blankMap(10, 8),
  background: null,
  view: { cellPx: 32, x: 10, y: 10 },
  onView: vi.fn(),
  onScreen: vi.fn(),
  fitInset: () => NO_INSET,
  label: 'Tablero',
  describedBy: 'summary',
  ...over,
});

const canvas = (view: ReturnType<typeof render>) =>
  view.getByRole('application') as HTMLCanvasElement;
const frame = (view: ReturnType<typeof render>) =>
  canvas(view).closest('.map-frame') as HTMLElement;
const lastView = (p: MapCanvasProps) => (p.onView as ReturnType<typeof vi.fn>).mock.lastCall?.[0];
const touch = (pointerId: number) => ({ pointerType: 'touch', button: 0, pointerId });
const mouse = { pointerType: 'mouse', button: 0, pointerId: 1 };

beforeEach(() => {
  frames = new Map();
  nextFrame = 0;
  ctx = recordingContext();
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
    nextFrame += 1;
    frames.set(nextFrame, run);
    return nextFrame;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
  vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
});

afterAll(() => new Promise((resolve) => setTimeout(resolve, 150)));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('a canvas that is only looked at', () => {
  test('offers the hand from the start', () => {
    expect(frame(render(<MapCanvas {...props()} />)).dataset.grab).toBe('grab');
  });

  test('is dragged with one finger or the mouse, keeping the map in reach, and draws nothing', () => {
    const p = props();
    const view = render(<MapCanvas {...p} />);
    const target = canvas(view);
    fireEvent.pointerDown(target, { ...mouse, clientX: 100, clientY: 100 });
    expect(frame(view).dataset.grab).toBe('grabbing');
    fireEvent.pointerMove(target, { ...mouse, clientX: 130, clientY: 80 });
    expect(lastView(p)).toEqual({ cellPx: 32, x: 40, y: -10 });
    fireEvent.pointerMove(target, { ...mouse, clientX: 140, clientY: 80 });
    expect(lastView(p)).toEqual({ cellPx: 32, x: 20, y: 10 });
    fireEvent.pointerUp(target, { ...mouse, clientX: 140, clientY: 80 });
    expect(frame(view).dataset.grab).toBe('grab');
  });

  test('losing the capture ends the drag', () => {
    const p = props();
    const view = render(<MapCanvas {...p} />);
    fireEvent.pointerDown(canvas(view), { ...mouse, clientX: 100, clientY: 100 });
    fireEvent.lostPointerCapture(canvas(view), { pointerId: 1 });
    expect(frame(view).dataset.grab).toBe('grab');
    fireEvent.pointerMove(canvas(view), { ...mouse, clientX: 150, clientY: 100 });
    expect(p.onView).not.toHaveBeenCalled();
  });

  test('a mouse that only moves over it changes nothing', () => {
    const p = props();
    const view = render(<MapCanvas {...p} />);
    flush();
    ctx.calls.length = 0;
    fireEvent.pointerMove(canvas(view), { ...mouse, clientX: 48, clientY: 33 });
    flush();
    expect(ctx.calls).toHaveLength(0);
    expect(p.onView).not.toHaveBeenCalled();
  });

  test('a second finger ends the drag and the two pinch', () => {
    const p = props({ view: { cellPx: 32, x: 0, y: 0 } });
    const view = render(<MapCanvas {...p} />);
    const target = canvas(view);
    fireEvent.pointerDown(target, { ...touch(1), clientX: 100, clientY: 100 });
    expect(frame(view).dataset.grab).toBe('grabbing');
    fireEvent.pointerDown(target, { ...touch(2), clientX: 200, clientY: 100 });
    expect(frame(view).dataset.grab).toBe('grab');
    fireEvent.pointerMove(target, { ...touch(2), clientX: 300, clientY: 100 });
    expect(lastView(p)).toEqual({ cellPx: 64, x: -150 + 50, y: -100 });
    fireEvent.pointerUp(target, { ...touch(2) });
    fireEvent.pointerUp(target, { ...touch(1) });
  });

  test('the arrows pan it, and nothing else is asked of the keys', () => {
    const p = props({ view: { cellPx: 32, x: 10, y: 10 } });
    const view = render(<MapCanvas {...p} />);
    const press = (key: string) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      canvas(view).dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(press('ArrowLeft')).toBe(true);
    expect(lastView(p)).toEqual({ cellPx: 32, x: 74, y: 10 });
    expect(press('ArrowDown')).toBe(true);
    expect(lastView(p)).toEqual({ cellPx: 32, x: 10, y: -54 });
    expect(press('a')).toBe(false);
    expect(press(' ')).toBe(false);
    fireEvent.keyUp(canvas(view), { key: ' ' });
    expect(p.onView).toHaveBeenCalledTimes(2);
  });

  test('the zoom keys still work', () => {
    const p = props();
    const view = render(<MapCanvas {...p} />);
    fireEvent.keyDown(canvas(view), { key: '+' });
    expect(lastView(p).cellPx).toBe(40);
  });

  test('can be focused and left without anyone listening', () => {
    const view = render(<MapCanvas {...props()} />);
    fireEvent.focus(canvas(view));
    expect(() => fireEvent.blur(canvas(view))).not.toThrow();
  });
});

describe('the fog over a canvas', () => {
  test('is drawn from the shade it is given, and again when it is a new one', () => {
    const shade = fogShadeOf(
      Array.from({ length: 80 }, () => 'unexplored' as const),
      10,
      8,
    );
    const squares = () =>
      ctx.calls.filter((c) => c.name === 'fillRect' && c.args[2] === 1 && c.args[3] === 1).length;
    const bare = render(<MapCanvas {...props({ fog: null })} />);
    flush();
    const without = squares();
    bare.unmount();
    ctx.calls.length = 0;
    const view = render(<MapCanvas {...props({ fog: shade })} />);
    flush();
    expect(squares()).toBe(without + 80);
    ctx.calls.length = 0;
    view.rerender(<MapCanvas {...props({ fog: null })} />);
    flush();
    expect(ctx.calls.some((c) => c.name === 'drawImage')).toBe(true);
    expect(squares()).toBe(0);
  });
});
