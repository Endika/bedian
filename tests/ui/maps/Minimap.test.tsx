import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { jumpTo, minimapFrame } from '../../../src/application/board/editor/minimap';
import { keepInReach } from '../../../src/application/board/editor/viewport';
import { fogShadeOf } from '../../../src/application/board/table/fogShade';
import { MINIMAP_BOX, Minimap } from '../../../src/ui/maps/Minimap';
import { recordingContext } from './fakeContext';

let frames: FrameRequestCallback[];
let ctx: ReturnType<typeof recordingContext>;
const flush = () => {
  const due = frames.splice(0);
  for (const run of due) run(0);
};

const map = blankMap(30, 20);
const view = { cellPx: 32, x: 0, y: 0 };
const screenSize = { width: 800, height: 600 };
const frameOf = minimapFrame(map, MINIMAP_BOX);

function show(onView = vi.fn()) {
  const result = render(<Minimap map={map} view={view} screen={screenSize} onView={onView} />);
  return { ...result, onView };
}

const canvas = () => document.querySelector('.minimap-canvas') as HTMLCanvasElement;

beforeEach(() => {
  frames = [];
  ctx = recordingContext();
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => frames.push(run));
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
  vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({
    left: 100,
    top: 50,
  } as DOMRect);
});

/** Preact's own frame timer runs up to 100 ms later and needs the stubbed frame functions to still be there. */
afterAll(() => new Promise((resolve) => setTimeout(resolve, 150)));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.stubGlobal('devicePixelRatio', 1);
  document.documentElement.removeAttribute('data-theme');
});

describe('the minimap', () => {
  test('keeps what the party has not seen off the map, and draws again when the fog changes', () => {
    const covered = (shade: ReturnType<typeof fogShadeOf>) => {
      ctx.calls.length = 0;
      render(<Minimap map={map} view={view} screen={screenSize} onView={vi.fn()} fog={shade} />);
      flush();
      return ctx.calls.filter((c) => c.name === 'fillRect' && c.args[2] === frameOf.scale).length;
    };
    const cells = (state: 'unexplored' | 'visible') =>
      fogShadeOf(
        Array.from({ length: 600 }, (_, i) => (i < 5 ? 'unexplored' : state)),
        30,
        20,
      );
    expect(covered(cells('visible'))).toBe(5);
    cleanup();
    expect(covered(cells('unexplored'))).toBe(600);
  });

  test('draws the map fitted in its box, at the pixel ratio, with the part on the screen framed', () => {
    vi.stubGlobal('devicePixelRatio', 2);
    show();
    expect(canvas().parentElement?.getAttribute('aria-hidden')).toBe('true');
    expect(canvas().style.width).toBe(`${frameOf.width}px`);
    expect(canvas().width).toBe(Math.round(frameOf.width * 2));
    flush();
    expect(ctx.calls.find((c) => c.name === 'scale')?.args).toEqual([2, 2]);
    const frame = ctx.calls.filter((c) => c.name === 'strokeRect').at(-1);
    expect(frame?.args).toEqual([0, 0, 800 * (frameOf.scale / 32), 600 * (frameOf.scale / 32)]);
  });

  test('the pixel ratio is kept between 1 and 3', () => {
    vi.stubGlobal('devicePixelRatio', 0);
    show();
    expect(canvas().width).toBe(Math.round(frameOf.width));
    cleanup();
    vi.stubGlobal('devicePixelRatio', 5);
    show();
    expect(canvas().width).toBe(Math.round(frameOf.width * 3));
  });

  test('reads the colours once per theme', async () => {
    const { rerender } = show();
    flush();
    const reads = vi.spyOn(window, 'getComputedStyle');
    rerender(<Minimap map={map} view={{ ...view, x: -40 }} screen={screenSize} onView={vi.fn()} />);
    flush();
    expect(reads).not.toHaveBeenCalled();
    await act(async () => {
      document.documentElement.setAttribute('data-theme', 'dark');
      await Promise.resolve();
    });
    flush();
    expect(reads).toHaveBeenCalled();
  });

  test('a canvas that cannot draw is left alone', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    show();
    expect(frames).toHaveLength(0);
  });

  test('a click brings that part of the map to the middle of the screen; a drag keeps it there', () => {
    const { onView } = show();
    fireEvent.pointerDown(canvas(), { button: 0, pointerId: 3, clientX: 140, clientY: 80 });
    expect(onView).toHaveBeenLastCalledWith(
      keepInReach(jumpTo(view, screenSize, frameOf, { x: 40, y: 30 }), map, screenSize),
    );
    fireEvent.pointerMove(canvas(), { pointerId: 3, clientX: 150, clientY: 90 });
    expect(onView).toHaveBeenLastCalledWith(
      keepInReach(jumpTo(view, screenSize, frameOf, { x: 50, y: 40 }), map, screenSize),
    );
    fireEvent.pointerMove(canvas(), { pointerId: 4, clientX: 10, clientY: 10 });
    fireEvent.pointerUp(canvas(), { pointerId: 3 });
    fireEvent.pointerMove(canvas(), { pointerId: 3, clientX: 10, clientY: 10 });
    fireEvent.pointerDown(canvas(), { button: 0, pointerId: 5, clientX: 140, clientY: 80 });
    fireEvent.pointerCancel(canvas(), { pointerId: 5 });
    fireEvent.pointerMove(canvas(), { pointerId: 5, clientX: 10, clientY: 10 });
    expect(onView).toHaveBeenCalledTimes(3);
  });

  test('only the main button jumps', () => {
    const { onView } = show();
    fireEvent.pointerDown(canvas(), { button: 2, pointerId: 3, clientX: 140, clientY: 80 });
    fireEvent.pointerMove(canvas(), { pointerId: 3, clientX: 150, clientY: 90 });
    expect(onView).not.toHaveBeenCalled();
  });

  test('can be folded away and back', () => {
    show();
    const hide = screen.getByRole('button', { name: 'Ocultar el minimapa' });
    expect(hide.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(hide);
    expect(canvas()).toBeNull();
    const again = screen.getByRole('button', { name: 'Mostrar el minimapa' });
    expect(again.getAttribute('aria-expanded')).toBe('false');
    expect(again.dataset.tip).toBe('Minimapa');
    frames.length = 0;
    fireEvent.click(again);
    expect(canvas()).not.toBeNull();
    expect(frames).toHaveLength(1);
  });
});
