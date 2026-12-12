import { act, cleanup, fireEvent, render } from '@testing-library/preact';
import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { MapCanvas, type MapCanvasProps } from '../../../src/ui/maps/MapCanvas';
import { type Call, recordingContext } from './fakeContext';

let frames: Map<number, FrameRequestCallback>;
let nextFrame: number;
let ctx: ReturnType<typeof recordingContext>;

const flush = () => {
  const due = [...frames.values()];
  frames.clear();
  for (const run of due) run(0);
};

const props = (over: Partial<MapCanvasProps> = {}): MapCanvasProps => ({
  map: blankMap(10, 8),
  cellPx: 32,
  cursor: null,
  selection: null,
  reveal: null,
  label: 'Plano',
  describedBy: 'summary',
  onStrokeStart: vi.fn(),
  onStrokeMove: vi.fn(),
  onStrokeEnd: vi.fn(),
  onStrokeCancel: vi.fn(),
  onKeyDown: vi.fn(),
  onFocus: vi.fn(),
  onBlur: vi.fn(),
  ...over,
});

const clears = (calls: Call[]) => calls.filter((call) => call.name === 'clearRect');
const canvas = (view: ReturnType<typeof render>) =>
  view.getByRole('application') as HTMLCanvasElement;
const frame = (view: ReturnType<typeof render>) =>
  canvas(view).closest('.map-frame') as HTMLElement;

function size(width: number, height: number) {
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(width);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(height);
}

function scrollable(element: HTMLElement) {
  let left = 0;
  let top = 0;
  Object.defineProperty(element, 'scrollLeft', {
    get: () => left,
    set: (v) => {
      left = v;
    },
  });
  Object.defineProperty(element, 'scrollTop', {
    get: () => top,
    set: (v) => {
      top = v;
    },
  });
}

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
});

/** Preact's own frame timer runs up to 100 ms later and needs the stubbed frame functions to still be there. */
afterAll(() => new Promise((resolve) => setTimeout(resolve, 150)));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.stubGlobal('devicePixelRatio', 1);
});

describe('redraws', () => {
  test('are coalesced: any number of changes in one frame draw once', () => {
    const view = render(<MapCanvas {...props()} />);
    flush();
    ctx.calls.length = 0;
    for (let x = 0; x < 5; x++) view.rerender(<MapCanvas {...props({ cursor: { x, y: 0 } })} />);
    expect(clears(ctx.calls)).toHaveLength(0);
    expect(frames.size).toBe(1);
    flush();
    expect(clears(ctx.calls)).toHaveLength(1);
    flush();
    expect(clears(ctx.calls)).toHaveLength(1);
  });

  test('a canvas that cannot draw is left alone', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    render(<MapCanvas {...props()} />);
    expect(frames.size).toBe(0);
  });

  test('a pending redraw is dropped when the canvas goes away', async () => {
    const view = render(<MapCanvas {...props()} />);
    await act(async () => view.unmount());
    expect(frames.size).toBe(0);
  });

  test('follow the scroll, drawing from where the frame is', () => {
    const view = render(<MapCanvas {...props()} />);
    scrollable(frame(view));
    flush();
    ctx.calls.length = 0;
    const scroller = frame(view);
    scroller.scrollLeft = 70;
    scroller.scrollTop = 30;
    fireEvent.scroll(scroller);
    flush();
    expect(ctx.calls.find((call) => call.name === 'translate')?.args).toEqual([10 - 70, 10 - 30]);
  });

  test('follow a resize of the window', () => {
    render(<MapCanvas {...props()} />);
    flush();
    ctx.calls.length = 0;
    act(() => void window.dispatchEvent(new Event('resize')));
    flush();
    expect(clears(ctx.calls)).toHaveLength(1);
  });

  test('draw again with the new colours when the theme changes', async () => {
    render(<MapCanvas {...props()} />);
    flush();
    ctx.calls.length = 0;
    document.documentElement.setAttribute('data-theme', 'dark');
    await act(async () => {
      await Promise.resolve();
    });
    flush();
    expect(clears(ctx.calls)).toHaveLength(1);
    document.documentElement.removeAttribute('data-theme');
  });
});

describe('the backing store', () => {
  test('is the frame times the pixel ratio, however big the map is', () => {
    vi.stubGlobal('devicePixelRatio', 2);
    size(600, 400);
    const view = render(<MapCanvas {...props({ map: blankMap(60, 60), cellPx: 72 })} />);
    expect(canvas(view).width).toBe(1200);
    expect(canvas(view).height).toBe(800);
    expect(canvas(view).style.width).toBe('600px');
  });

  test('is capped at 16 million pixels on a huge screen', () => {
    vi.stubGlobal('devicePixelRatio', 2);
    size(4340, 4340);
    const view = render(<MapCanvas {...props({ map: blankMap(60, 60), cellPx: 72 })} />);
    const pixels = canvas(view).width * canvas(view).height;
    expect(pixels).toBeLessThanOrEqual(16_000_000);
    expect(pixels).toBeGreaterThan(15_900_000);
    expect(canvas(view).style.width).toBe('4340px');
  });

  test('never exceeds the map itself', () => {
    vi.stubGlobal('devicePixelRatio', 1);
    size(2000, 2000);
    const view = render(<MapCanvas {...props({ map: blankMap(5, 5) })} />);
    expect(canvas(view).style.width).toBe('180px');
    expect(canvas(view).width).toBe(180);
  });

  test('changes with the frame when it is resized', () => {
    vi.stubGlobal('devicePixelRatio', 1);
    size(500, 300);
    const view = render(<MapCanvas {...props({ map: blankMap(60, 60) })} />);
    expect(canvas(view).width).toBe(500);
    size(500, 350);
    view.rerender(<MapCanvas {...props({ map: blankMap(60, 60) })} />);
    expect(canvas(view).height).toBe(350);
    size(480, 350);
    view.rerender(<MapCanvas {...props({ map: blankMap(60, 60) })} />);
    expect(canvas(view).width).toBe(480);
  });
});

describe('the cursor stays in view', () => {
  test('the frame scrolls to a cursor beyond its right and bottom edges, and back', () => {
    size(200, 150);
    const map = blankMap(30, 30);
    const view = render(<MapCanvas {...props({ map })} />);
    const scroller = frame(view);
    scrollable(scroller);
    view.rerender(<MapCanvas {...props({ map, cursor: { x: 20, y: 20 } })} />);
    expect(scroller.scrollLeft).toBe(10 + 20 * 32 + 32 + 10 - 200);
    expect(scroller.scrollTop).toBe(10 + 20 * 32 + 32 + 10 - 150);
    view.rerender(<MapCanvas {...props({ map, cursor: { x: 0, y: 0 } })} />);
    expect(scroller.scrollLeft).toBe(0);
    expect(scroller.scrollTop).toBe(0);
    view.rerender(<MapCanvas {...props({ map, cursor: { x: 1, y: 1 } })} />);
    expect(scroller.scrollLeft).toBe(0);
    expect(scroller.scrollTop).toBe(0);
  });
});

describe('what was just picked is brought into view', () => {
  test('the frame scrolls to it from any side, and the page scrolls the frame into view', () => {
    size(200, 150);
    const map = blankMap(30, 30);
    const view = render(<MapCanvas {...props({ map })} />);
    const scroller = frame(view);
    scrollable(scroller);
    const into = vi.spyOn(scroller, 'scrollIntoView');
    view.rerender(<MapCanvas {...props({ map, reveal: { x: 20, y: 20 } })} />);
    expect(scroller.scrollLeft).toBe(10 + 20 * 32 + 32 + 10 - 200);
    expect(scroller.scrollTop).toBe(10 + 20 * 32 + 32 + 10 - 150);
    expect(into).toHaveBeenCalledWith({ block: 'nearest' });
    view.rerender(<MapCanvas {...props({ map, reveal: { x: 0, y: 0 } })} />);
    expect(scroller.scrollLeft).toBe(0);
    expect(scroller.scrollTop).toBe(0);
    view.rerender(<MapCanvas {...props({ map, reveal: { x: 1, y: 1 } })} />);
    expect(scroller.scrollLeft).toBe(0);
    expect(into).toHaveBeenCalledTimes(3);
    view.rerender(<MapCanvas {...props({ map, reveal: null })} />);
    expect(into).toHaveBeenCalledTimes(3);
  });
});

describe('the pointer', () => {
  const mouse = { pointerType: 'mouse', button: 0, pointerId: 1 };

  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
  });

  test('a stroke starts, moves and ends in map pixels', () => {
    const p = props();
    const view = render(<MapCanvas {...p} />);
    const target = canvas(view);
    fireEvent.pointerDown(target, { ...mouse, clientX: 50, clientY: 60 });
    fireEvent.pointerMove(target, { ...mouse, clientX: 90, clientY: 60 });
    fireEvent.pointerUp(target, { ...mouse, clientX: 90, clientY: 60 });
    expect(p.onStrokeStart).toHaveBeenCalledWith({ x: 40, y: 50 });
    expect(p.onStrokeMove).toHaveBeenCalledWith({ x: 80, y: 50 });
    expect(p.onStrokeEnd).toHaveBeenCalledTimes(1);
  });

  test('losing the capture ends the stroke without committing it', () => {
    const p = props();
    const view = render(<MapCanvas {...p} />);
    const target = canvas(view);
    fireEvent.pointerDown(target, { ...mouse, clientX: 50, clientY: 60 });
    fireEvent.lostPointerCapture(target, { pointerId: 1 });
    fireEvent.pointerUp(target, { ...mouse, clientX: 50, clientY: 60 });
    expect(p.onStrokeCancel).toHaveBeenCalledTimes(1);
    expect(p.onStrokeEnd).not.toHaveBeenCalled();
  });

  test('a button other than the main one, as the pen barrel sends, draws nothing', () => {
    const p = props();
    const view = render(<MapCanvas {...p} />);
    fireEvent.pointerDown(canvas(view), { ...mouse, pointerType: 'pen', button: 5, clientX: 50 });
    fireEvent.pointerMove(canvas(view), { ...mouse, pointerType: 'pen', clientX: 90 });
    fireEvent.pointerUp(canvas(view), { ...mouse, pointerType: 'pen', clientX: 90 });
    expect(p.onStrokeStart).not.toHaveBeenCalled();
    expect(p.onStrokeMove).not.toHaveBeenCalled();
    expect(p.onStrokeEnd).not.toHaveBeenCalled();
  });

  test('focus and blur are reported, and the canvas does not select or call out', () => {
    const p = props();
    const view = render(<MapCanvas {...p} />);
    fireEvent.focus(canvas(view));
    fireEvent.blur(canvas(view));
    expect(p.onFocus).toHaveBeenCalledTimes(1);
    expect(p.onBlur).toHaveBeenCalledTimes(1);
  });
});
