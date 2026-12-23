import { act, cleanup, fireEvent, render } from '@testing-library/preact';
import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { createZone, placeLight } from '../../../src/application/board/editor/EditorCommand';
import { fitView, NO_INSET } from '../../../src/application/board/editor/viewport';
import type { GridMap } from '../../../src/domain/board/GridMap';
import { FIRST_VIEW, MapCanvas, type MapCanvasProps } from '../../../src/ui/maps/MapCanvas';
import { type Call, recordingContext } from './fakeContext';

let frames: Map<number, FrameRequestCallback>;
let nextFrame: number;
let ctx: ReturnType<typeof recordingContext>;

const flush = (now = 0) => {
  const due = [...frames.values()];
  frames.clear();
  for (const run of due) run(now);
};

const props = (over: Partial<MapCanvasProps> = {}): MapCanvasProps => ({
  map: blankMap(10, 8),
  background: null,
  view: FIRST_VIEW,
  onView: vi.fn(),
  onScreen: vi.fn(),
  fitInset: () => NO_INSET,
  tool: 'select',
  run: [],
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

/** The copy of the cached layers: one per frame drawn. */
const copies = (calls: Call[]) =>
  calls.filter((call) => call.name === 'drawImage' && call.composite === 'source-over');
const canvas = (view: ReturnType<typeof render>) =>
  view.getByRole('application') as HTMLCanvasElement;
const frame = (view: ReturnType<typeof render>) =>
  canvas(view).closest('.map-frame') as HTMLElement;
const lastView = (p: MapCanvasProps) => (p.onView as ReturnType<typeof vi.fn>).mock.lastCall?.[0];

function size(width: number, height: number) {
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(width);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(height);
}

const realMatchMedia = window.matchMedia.bind(window);

function motion(allowed: boolean) {
  const real = realMatchMedia;
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) =>
    query.includes('reduced-motion')
      ? ({
          matches: query.includes('no-preference') ? allowed : !allowed,
          addEventListener: () => {},
          removeEventListener: () => {},
        } as unknown as MediaQueryList)
      : real(query),
  );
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
  vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
});

/** Preact's own frame timer runs up to 100 ms later and needs the stubbed frame functions to still be there. */
afterAll(() => new Promise((resolve) => setTimeout(resolve, 150)));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.stubGlobal('devicePixelRatio', 1);
  Reflect.deleteProperty(document, 'fonts');
});

describe('redraws', () => {
  test('are coalesced: any number of changes in one frame draw once', () => {
    const view = render(<MapCanvas {...props()} />);
    flush();
    ctx.calls.length = 0;
    for (let x = 0; x < 5; x++) view.rerender(<MapCanvas {...props({ cursor: { x, y: 0 } })} />);
    expect(copies(ctx.calls)).toHaveLength(0);
    expect(frames.size).toBe(1);
    flush();
    expect(copies(ctx.calls)).toHaveLength(1);
    flush();
    expect(copies(ctx.calls)).toHaveLength(1);
  });

  test('draw the map where the view puts it', () => {
    render(<MapCanvas {...props({ view: { cellPx: 20, x: 33, y: 44 } })} />);
    flush();
    expect(copies(ctx.calls)[0]?.args.slice(1)).toEqual([33, 44, 200, 160]);
  });

  test('put the map on whole device pixels, so the copy is sharp', () => {
    vi.stubGlobal('devicePixelRatio', 2);
    render(<MapCanvas {...props({ view: { cellPx: 20, x: 33.3, y: 44.8 } })} />);
    flush();
    expect(copies(ctx.calls)[0]?.args.slice(1, 3)).toEqual([33.5, 45]);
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

  test('follow a resize of the window', () => {
    render(<MapCanvas {...props()} />);
    flush();
    ctx.calls.length = 0;
    act(() => void window.dispatchEvent(new Event('resize')));
    flush();
    expect(copies(ctx.calls)).toHaveLength(1);
  });

  test('draw again with the new colours when the theme changes, and make the textures again', async () => {
    render(<MapCanvas {...props()} />);
    flush();
    const patterns = ctx.calls.filter((c) => c.name === 'createPattern').length;
    expect(patterns).toBe(4);
    ctx.calls.length = 0;
    document.documentElement.setAttribute('data-theme', 'dark');
    await act(async () => {
      await Promise.resolve();
    });
    flush();
    expect(copies(ctx.calls)).toHaveLength(1);
    expect(ctx.calls.filter((c) => c.name === 'createPattern')).toHaveLength(4);
    document.documentElement.removeAttribute('data-theme');
  });

  test('draw again once the fonts have loaded, unless the canvas is gone', async () => {
    let loaded: () => void = () => {};
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { ready: new Promise<void>((resolve) => (loaded = resolve)) },
    });
    render(<MapCanvas {...props()} />);
    flush();
    ctx.calls.length = 0;
    await act(async () => loaded());
    flush();
    expect(copies(ctx.calls)).toHaveLength(1);

    let late: () => void = () => {};
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { ready: new Promise<void>((resolve) => (late = resolve)) },
    });
    cleanup();
    const gone = render(<MapCanvas {...props()} />);
    await act(async () => gone.unmount());
    ctx.calls.length = 0;
    await act(async () => late());
    flush();
    expect(copies(ctx.calls)).toHaveLength(0);
  });
});

describe('flickering lights', () => {
  const torch = placeLight(blankMap(10, 8), {
    id: 'l',
    x: 2,
    y: 2,
    brightFeet: 10,
    dimFeet: 10,
    color: '#ffcc66',
    flicker: 'torch',
  });

  test('keep drawing at most 30 times a second while motion is allowed', () => {
    motion(true);
    render(<MapCanvas {...props({ map: torch })} />);
    flush(1000);
    expect(copies(ctx.calls)).toHaveLength(1);
    expect(frames.size).toBe(1);
    flush(1010);
    expect(copies(ctx.calls)).toHaveLength(1);
    expect(frames.size).toBe(1);
    flush(1034);
    expect(copies(ctx.calls)).toHaveLength(2);
    expect(frames.size).toBe(1);
  });

  test('stay still when less motion is asked for, or when no light flickers', () => {
    motion(false);
    render(<MapCanvas {...props({ map: torch })} />);
    flush(1000);
    expect(frames.size).toBe(0);
    cleanup();
    motion(true);
    render(<MapCanvas {...props()} />);
    flush(1000);
    expect(frames.size).toBe(0);
  });
});

describe('the ambience of the map', () => {
  const rainy = {
    ...blankMap(10, 8),
    ambience: [{ id: 'rain-2', kind: 'rain', intensity: 2, cells: [11, 12, 13, 21, 22] }],
  } as GridMap;
  const strokes = (calls: Call[]) =>
    calls.filter((call) => call.name === 'stroke' && call.strokeStyle === '#bcd4f2');
  const lines = (calls: Call[]) =>
    calls.filter(({ name }) => name === 'moveTo' || name === 'lineTo').map(({ args }) => args);
  const hidden = (value: boolean) => vi.spyOn(document, 'hidden', 'get').mockReturnValue(value);
  const battery = (level: number, charging: boolean) => {
    const target = new EventTarget();
    const manager = Object.assign(target, { level, charging });
    (navigator as unknown as Record<string, unknown>).getBattery = () => Promise.resolve(manager);
    return manager;
  };

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'getBattery');
    Reflect.deleteProperty(navigator, 'connection');
  });

  test('is drawn over the picture and keeps drawing at most 30 times a second', () => {
    motion(true);
    render(<MapCanvas {...props({ map: rainy })} />);
    flush(1000);
    expect(strokes(ctx.calls)).toHaveLength(1);
    expect(frames.size).toBe(1);
    flush(1010);
    expect(strokes(ctx.calls)).toHaveLength(1);
    flush(1034);
    expect(strokes(ctx.calls)).toHaveLength(2);
    expect(frames.size).toBe(1);
  });

  test('is drawn once and stays still when less motion is asked for', () => {
    motion(false);
    render(<MapCanvas {...props({ map: rainy })} />);
    flush(1000);
    expect(strokes(ctx.calls)).toHaveLength(1);
    expect(frames.size).toBe(0);
  });

  test('is drawn once and stays still when the browser asks to save data', () => {
    motion(true);
    Object.assign(navigator, { connection: { saveData: true } });
    render(<MapCanvas {...props({ map: rainy })} />);
    flush(1000);
    expect(strokes(ctx.calls)).toHaveLength(1);
    expect(frames.size).toBe(0);
  });

  test('is still on a low battery, and moves on a charging one', async () => {
    motion(true);
    battery(0.1, false);
    const low = render(<MapCanvas {...props({ map: rainy })} />);
    await act(async () => {});
    ctx.calls.length = 0;
    flush(1000);
    flush(1100);
    expect(strokes(ctx.calls)).toHaveLength(1);
    expect(frames.size).toBe(0);
    await act(async () => low.unmount());
    battery(0.1, true);
    render(<MapCanvas {...props({ map: rainy })} />);
    await act(async () => {});
    flush(1000);
    expect(frames.size).toBe(1);
  });

  test('follows the battery: it stops when it drops and is back when it charges', async () => {
    motion(true);
    const manager = battery(0.9, false);
    render(<MapCanvas {...props({ map: rainy })} />);
    await act(async () => {});
    flush(1000);
    expect(frames.size).toBe(1);
    Object.assign(manager, { level: 0.1 });
    await act(async () => {
      manager.dispatchEvent(new Event('levelchange'));
    });
    flush(1100);
    expect(frames.size).toBe(0);
    Object.assign(manager, { charging: true });
    await act(async () => {
      manager.dispatchEvent(new Event('chargingchange'));
    });
    expect(frames.size).toBe(1);
  });

  test('a battery that cannot be read counts as unknown', async () => {
    motion(true);
    (navigator as unknown as Record<string, unknown>).getBattery = () =>
      Promise.reject(new Error('no'));
    render(<MapCanvas {...props({ map: rainy })} />);
    await act(async () => {});
    flush(1000);
    expect(strokes(ctx.calls).length).toBeGreaterThan(0);
  });

  test('a battery answered after the map is gone is ignored', async () => {
    motion(true);
    let answer: (value: unknown) => void = () => {};
    (navigator as unknown as Record<string, unknown>).getBattery = () =>
      new Promise((resolve) => {
        answer = resolve;
      });
    const view = render(<MapCanvas {...props({ map: rainy })} />);
    await act(async () => view.unmount());
    const manager = Object.assign(new EventTarget(), { level: 0.1, charging: false });
    const added = vi.spyOn(manager, 'addEventListener');
    await act(async () => answer(manager));
    expect(added).not.toHaveBeenCalled();
  });

  test('stops listening to the battery when the map goes away', async () => {
    motion(true);
    const manager = battery(0.9, false);
    const removed = vi.spyOn(manager, 'removeEventListener');
    const view = render(<MapCanvas {...props({ map: rainy })} />);
    await act(async () => {});
    await act(async () => view.unmount());
    expect(removed).toHaveBeenCalledTimes(2);
  });

  test('stays where it was, for good, when the first two seconds run under 24 frames a second', () => {
    motion(true);
    render(<MapCanvas {...props({ map: rainy })} />);
    flush(1000);
    act(() => {
      for (let now = 1100; now <= 3300; now += 100) flush(now);
    });
    const before = lines(ctx.calls);
    ctx.calls.length = 0;
    flush(3400);
    expect(frames.size).toBe(0);
    const after = lines(ctx.calls);
    expect(strokes(ctx.calls)).toHaveLength(1);
    expect(after).toEqual(before.slice(-after.length));
  });

  test('keeps moving when the first two seconds run at 60 frames a second', () => {
    motion(true);
    render(<MapCanvas {...props({ map: rainy })} />);
    for (let now = 1000; now <= 3200; now += 1000 / 60) flush(now);
    expect(frames.size).toBe(1);
  });

  test('stops with the tab hidden and starts measuring again when it is back', () => {
    motion(true);
    const spy = hidden(false);
    render(<MapCanvas {...props({ map: rainy })} />);
    flush(1000);
    expect(frames.size).toBe(1);
    spy.mockReturnValue(true);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    flush(1100);
    expect(frames.size).toBe(0);
    spy.mockReturnValue(false);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(frames.size).toBe(1);
    for (let now = 60_000; now <= 62_100; now += 1000 / 60) flush(now);
    expect(frames.size).toBe(1);
  });

  test('a map with no ambience schedules nothing', () => {
    motion(true);
    render(<MapCanvas {...props()} />);
    flush(1000);
    expect(frames.size).toBe(0);
  });
});

describe('the canvas size', () => {
  test('is the frame times the pixel ratio, however big the map is', () => {
    vi.stubGlobal('devicePixelRatio', 2);
    size(600, 400);
    const view = render(<MapCanvas {...props({ map: blankMap(60, 60) })} />);
    expect(canvas(view).width).toBe(1200);
    expect(canvas(view).height).toBe(800);
    expect(canvas(view).style.width).toBe('600px');
  });

  test('is capped at 16 million pixels on a huge screen', () => {
    vi.stubGlobal('devicePixelRatio', 2);
    size(4340, 4340);
    const view = render(<MapCanvas {...props({ map: blankMap(60, 60) })} />);
    const pixels = canvas(view).width * canvas(view).height;
    expect(pixels).toBeLessThanOrEqual(16_000_000);
    expect(pixels).toBeGreaterThan(15_900_000);
  });

  test('before the frame is measured it is 1280 by 800', () => {
    const view = render(<MapCanvas {...props()} />);
    expect(canvas(view).style.width).toBe('1280px');
    expect(canvas(view).style.height).toBe('800px');
  });

  test('the first measure is reported and fits the map; a later one keeps the map in reach', () => {
    size(500, 300);
    const map = blankMap(60, 60);
    const p = props({ map, view: { cellPx: 40, x: -5000, y: 0 } });
    const view = render(<MapCanvas {...p} />);
    expect(p.onScreen).toHaveBeenCalledWith({ width: 500, height: 300 });
    expect(lastView(p)).toEqual(fitView(map, { width: 500, height: 300 }));
    size(480, 350);
    view.rerender(<MapCanvas {...p} />);
    expect(canvas(view).height).toBe(350);
    expect(p.onScreen).toHaveBeenLastCalledWith({ width: 480, height: 350 });
    expect(lastView(p)).toEqual({ cellPx: 40, x: 48 - 2400, y: 0 });
    const calls = (p.onScreen as ReturnType<typeof vi.fn>).mock.calls.length;
    view.rerender(<MapCanvas {...p} />);
    expect((p.onScreen as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(calls);
  });
});

describe('the cursor and what was picked stay in view', () => {
  test('a cursor out of view moves the view to it; one in view leaves it', () => {
    size(200, 150);
    const map = blankMap(30, 30);
    const p = props({ map, view: { cellPx: 32, x: 0, y: 0 } });
    const view = render(<MapCanvas {...p} />);
    (p.onView as ReturnType<typeof vi.fn>).mockClear();
    view.rerender(<MapCanvas {...p} cursor={{ x: 20, y: 20 }} />);
    expect(lastView(p)).toEqual({ cellPx: 32, x: 200 - 16 - 21 * 32, y: 150 - 16 - 21 * 32 });
    (p.onView as ReturnType<typeof vi.fn>).mockClear();
    view.rerender(<MapCanvas {...p} cursor={{ x: 1, y: 1 }} />);
    expect(p.onView).not.toHaveBeenCalled();
  });

  test('before the frame is measured nothing moves', () => {
    const p = props({ map: blankMap(60, 60) });
    const view = render(<MapCanvas {...p} />);
    view.rerender(<MapCanvas {...p} cursor={{ x: 50, y: 50 }} reveal={{ x: 50, y: 50 }} />);
    expect(p.onView).not.toHaveBeenCalled();
  });

  test('what was picked is brought into view, and the page scrolls the frame into view', () => {
    size(200, 150);
    const map = blankMap(30, 30);
    const p = props({ map, view: { cellPx: 32, x: 0, y: 0 } });
    const view = render(<MapCanvas {...p} />);
    const into = vi.spyOn(frame(view), 'scrollIntoView');
    (p.onView as ReturnType<typeof vi.fn>).mockClear();
    view.rerender(<MapCanvas {...p} reveal={{ x: 20, y: 20 }} />);
    expect(lastView(p)).toEqual({ cellPx: 32, x: 200 - 16 - 21 * 32, y: 150 - 16 - 21 * 32 });
    expect(into).toHaveBeenCalledWith({ block: 'nearest' });
    view.rerender(<MapCanvas {...p} reveal={null} />);
    expect(into).toHaveBeenCalledTimes(1);
  });
});

describe('the pointer', () => {
  const mouse = { pointerType: 'mouse', button: 0, pointerId: 1 };

  test('a stroke starts, moves and ends in map pixels', () => {
    const p = props({ view: { cellPx: 32, x: 10, y: 10 } });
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

  test('a button other than the main and middle ones, as the pen barrel sends, does nothing', () => {
    const p = props();
    const view = render(<MapCanvas {...p} />);
    fireEvent.pointerDown(canvas(view), { ...mouse, pointerType: 'pen', button: 5, clientX: 50 });
    fireEvent.pointerUp(canvas(view), { ...mouse, pointerType: 'pen', clientX: 90 });
    expect(p.onStrokeStart).not.toHaveBeenCalled();
    expect(p.onStrokeEnd).not.toHaveBeenCalled();
    expect(p.onView).not.toHaveBeenCalled();
  });

  test('the middle button pans, keeping the map in reach, and draws nothing', () => {
    const p = props({ view: { cellPx: 32, x: 10, y: 10 } });
    const view = render(<MapCanvas {...p} />);
    const target = canvas(view);
    fireEvent.pointerDown(target, { ...mouse, button: 1, clientX: 100, clientY: 100 });
    expect(frame(view).dataset.grab).toBe('grabbing');
    fireEvent.pointerMove(target, { ...mouse, clientX: 130, clientY: 80 });
    expect(lastView(p)).toEqual({ cellPx: 32, x: 40, y: -10 });
    fireEvent.pointerUp(target, { ...mouse, clientX: 130, clientY: 80 });
    expect(frame(view).dataset.grab).toBeUndefined();
    expect(p.onStrokeStart).not.toHaveBeenCalled();
    expect(p.onStrokeEnd).not.toHaveBeenCalled();
  });

  test('Space held with a drag pans; let go without a drag, it reaches the editor as a key', () => {
    const p = props({ view: { cellPx: 32, x: 10, y: 10 } });
    const view = render(<MapCanvas {...p} />);
    const target = canvas(view);
    fireEvent.keyDown(target, { key: ' ' });
    fireEvent.keyDown(target, { key: ' ', repeat: true });
    expect(frame(view).dataset.grab).toBe('grab');
    fireEvent.pointerDown(target, { ...mouse, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(target, { ...mouse, clientX: 90, clientY: 100 });
    expect(lastView(p)).toEqual({ cellPx: 32, x: 0, y: 10 });
    fireEvent.pointerUp(target, { ...mouse });
    fireEvent.keyUp(target, { key: ' ' });
    expect(p.onKeyDown).not.toHaveBeenCalled();
    expect(p.onStrokeStart).not.toHaveBeenCalled();
    expect(frame(view).dataset.grab).toBeUndefined();

    fireEvent.keyDown(target, { key: ' ' });
    fireEvent.keyUp(target, { key: ' ' });
    expect(p.onKeyDown).toHaveBeenCalledTimes(1);
    expect((p.onKeyDown as ReturnType<typeof vi.fn>).mock.calls[0]?.[0].key).toBe(' ');
    fireEvent.keyUp(target, { key: ' ' });
    fireEvent.keyUp(target, { key: 'a' });
    expect(p.onKeyDown).toHaveBeenCalledTimes(1);
  });

  test('losing the focus lets go of Space', () => {
    const p = props();
    const view = render(<MapCanvas {...p} />);
    const target = canvas(view);
    fireEvent.keyDown(target, { key: ' ' });
    fireEvent.blur(target);
    expect(frame(view).dataset.grab).toBeUndefined();
    fireEvent.keyUp(target, { key: ' ' });
    expect(p.onKeyDown).not.toHaveBeenCalled();
    fireEvent.pointerDown(target, { ...mouse, clientX: 50, clientY: 60 });
    expect(p.onStrokeStart).toHaveBeenCalled();
  });

  test('the wheel zooms around the pointer and keeps the page from scrolling', () => {
    const p = props({ view: { cellPx: 32, x: 0, y: 0 } });
    const view = render(<MapCanvas {...p} />);
    const wheel = new WheelEvent('wheel', {
      deltaY: -350,
      clientX: 100,
      clientY: 50,
      cancelable: true,
    });
    canvas(view).dispatchEvent(wheel);
    expect(wheel.defaultPrevented).toBe(true);
    expect(lastView(p)).toEqual({ cellPx: 64, x: -100, y: -50 });
    view.unmount();
    const after = new WheelEvent('wheel', { deltaY: -350, cancelable: true });
    canvas(render(<MapCanvas {...props()} />)).dispatchEvent(after);
    expect(after.defaultPrevented).toBe(true);
  });

  test('a finger draws; a second one cancels the stroke and the two pinch and pan', () => {
    const p = props({ view: { cellPx: 32, x: 0, y: 0 } });
    const view = render(<MapCanvas {...p} />);
    const target = canvas(view);
    const touch = (pointerId: number) => ({ pointerType: 'touch', button: 0, pointerId });
    fireEvent.pointerDown(target, { ...touch(1), clientX: 100, clientY: 100 });
    expect(p.onStrokeStart).toHaveBeenCalledTimes(1);
    fireEvent.pointerDown(target, { ...touch(2), clientX: 200, clientY: 100 });
    expect(p.onStrokeCancel).toHaveBeenCalledTimes(1);
    fireEvent.pointerMove(target, { ...touch(2), clientX: 300, clientY: 100 });
    expect(lastView(p)).toEqual({ cellPx: 64, x: -150 + 50, y: -100 });
    fireEvent.pointerUp(target, { ...touch(2) });
    fireEvent.pointerMove(target, { ...touch(1), clientX: 120, clientY: 100 });
    fireEvent.pointerUp(target, { ...touch(1) });
    expect(p.onStrokeMove).not.toHaveBeenCalled();
    expect(p.onStrokeEnd).not.toHaveBeenCalled();
  });

  test('a third finger stops the pinch until the fingers are two again', () => {
    const p = props();
    const view = render(<MapCanvas {...p} />);
    const target = canvas(view);
    const touch = (pointerId: number) => ({ pointerType: 'touch', button: 0, pointerId });
    fireEvent.pointerDown(target, { ...touch(1), clientX: 0, clientY: 0 });
    fireEvent.pointerDown(target, { ...touch(2), clientX: 10, clientY: 0 });
    fireEvent.pointerDown(target, { ...touch(3), clientX: 20, clientY: 0 });
    (p.onView as ReturnType<typeof vi.fn>).mockClear();
    fireEvent.pointerMove(target, { ...touch(3), clientX: 40, clientY: 0 });
    expect(p.onView).not.toHaveBeenCalled();
    fireEvent.pointerUp(target, { ...touch(3) });
    fireEvent.pointerMove(target, { ...touch(2), clientX: 40, clientY: 0 });
    expect(p.onView).not.toHaveBeenCalled();
    expect(p.onStrokeCancel).toHaveBeenCalledTimes(1);
  });

  test('with a wall tool, the mouse over a grid line asks for the hover edge to be drawn', () => {
    const p = props({ tool: 'wall', view: { cellPx: 32, x: 0, y: 0 } });
    const view = render(<MapCanvas {...p} />);
    flush();
    ctx.calls.length = 0;
    fireEvent.pointerMove(canvas(view), { ...mouse, clientX: 48, clientY: 33 });
    flush();
    const band = ctx.calls.find((c) => c.name === 'stroke' && c.alpha === 0.45);
    expect(band).toBeDefined();
    ctx.calls.length = 0;
    fireEvent.pointerLeave(canvas(view));
    flush();
    expect(ctx.calls.find((c) => c.name === 'stroke' && c.alpha === 0.45)).toBeUndefined();
  });

  test('the mouse over a zone shows its whole name, until it leaves the zone or the map', () => {
    const map = createZone(blankMap(10, 8), {
      id: 'z',
      kind: 'trap',
      name: 'Trampa de dardos envenenados',
      cells: [11, 12, 21],
    });
    const p = props({ map, view: { cellPx: 32, x: 0, y: 0 } });
    const view = render(<MapCanvas {...p} />);
    flush();
    const named = () =>
      ctx.calls.some((c) => c.name === 'fillText' && c.args[0] === 'Trampa de dardos envenenados');
    for (const [x, y, shown] of [
      [40, 40, true],
      [5, 5, false],
      [48, 72, true],
      [-5, 40, false],
      [40, -5, false],
      [400, 40, false],
      [40, 300, false],
    ] as const) {
      ctx.calls.length = 0;
      fireEvent.pointerMove(canvas(view), { ...mouse, clientX: x, clientY: y });
      flush();
      expect(named(), `${x},${y}`).toBe(shown);
    }
    fireEvent.pointerMove(canvas(view), { ...mouse, clientX: 40, clientY: 40 });
    flush();
    ctx.calls.length = 0;
    fireEvent.pointerLeave(canvas(view));
    flush();
    expect(named()).toBe(false);
  });

  test('a finger shows no hover edge', () => {
    const p = props({ tool: 'wall', view: { cellPx: 32, x: 0, y: 0 } });
    const view = render(<MapCanvas {...p} />);
    flush();
    ctx.calls.length = 0;
    fireEvent.pointerMove(canvas(view), {
      pointerType: 'touch',
      pointerId: 4,
      clientX: 48,
      clientY: 33,
    });
    flush();
    expect(ctx.calls).toHaveLength(0);
  });

  test('focus and blur are reported', () => {
    const p = props();
    const view = render(<MapCanvas {...p} />);
    fireEvent.focus(canvas(view));
    fireEvent.blur(canvas(view));
    expect(p.onFocus).toHaveBeenCalledTimes(1);
    expect(p.onBlur).toHaveBeenCalledTimes(1);
  });
});

describe('the zoom keys', () => {
  test('+ and - step around the middle of the screen, 0 fits the map', () => {
    size(800, 600);
    const map = blankMap(20, 10);
    const p = props({ map, view: { cellPx: 32, x: 0, y: 0 } });
    const view = render(<MapCanvas {...p} />);
    fireEvent.keyDown(canvas(view), { key: '+' });
    expect(lastView(p)).toEqual({ cellPx: 40, x: -100, y: -75 });
    fireEvent.keyDown(canvas(view), { key: '-' });
    expect(lastView(p)).toEqual({ cellPx: 25.6, x: 80, y: 60 });
    fireEvent.keyDown(canvas(view), { key: '0' });
    expect(lastView(p)).toEqual(fitView(map, { width: 800, height: 600 }));
    expect(p.onKeyDown).not.toHaveBeenCalled();
  });

  test('with Ctrl, Cmd or Alt they are left to the browser', () => {
    const p = props();
    const view = render(<MapCanvas {...p} />);
    for (const modifier of ['ctrlKey', 'metaKey', 'altKey']) {
      fireEvent.keyDown(canvas(view), { key: '+', [modifier]: true });
    }
    expect(p.onView).not.toHaveBeenCalled();
    expect(p.onKeyDown).toHaveBeenCalledTimes(3);
  });

  test('other keys go to the editor', () => {
    const p = props();
    const view = render(<MapCanvas {...p} />);
    fireEvent.keyDown(canvas(view), { key: 'ArrowUp' });
    expect(p.onKeyDown).toHaveBeenCalledTimes(1);
  });
});
