import { cleanup, fireEvent, render } from '@testing-library/preact';
import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { NO_INSET } from '../../../src/application/board/editor/viewport';
import { MapCanvas, type MapCanvasProps, type PieceHandlers } from '../../../src/ui/maps/MapCanvas';
import { recordingContext } from './fakeContext';

const handlers = (grab: boolean): PieceHandlers => ({
  grab: vi.fn(() => grab),
  drag: vi.fn(),
  drop: vi.fn(),
  cancel: vi.fn(),
  tap: vi.fn(),
});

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
const touch = (pointerId: number) => ({ pointerType: 'touch', button: 0, pointerId });
const mouse = { pointerType: 'mouse', button: 0, pointerId: 1 };

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(recordingContext() as never);
  vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
});

afterAll(() => new Promise((resolve) => setTimeout(resolve, 150)));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('a canvas whose pieces can be picked up', () => {
  test('a piece taken is dragged and dropped in map pixels, and the map stays where it is', () => {
    const pieces = handlers(true);
    const p = props({ pieces });
    const view = render(<MapCanvas {...p} />);
    fireEvent.pointerDown(canvas(view), { ...mouse, clientX: 110, clientY: 60 });
    expect(pieces.grab).toHaveBeenCalledWith({ x: 100, y: 50 }, 'mouse', false);
    expect(frame(view).dataset.grab).toBe('grab');
    fireEvent.pointerMove(canvas(view), { ...mouse, clientX: 150, clientY: 90 });
    expect(pieces.drag).toHaveBeenCalledWith({ x: 140, y: 80 });
    fireEvent.pointerUp(canvas(view), { ...mouse, clientX: 170, clientY: 100 });
    expect(pieces.drop).toHaveBeenCalledWith({ x: 160, y: 90 });
    expect(p.onView).not.toHaveBeenCalled();
    expect(pieces.tap).not.toHaveBeenCalled();
    expect(pieces.cancel).not.toHaveBeenCalled();
  });

  test('tells the kind of pointer that took the piece', () => {
    const pieces = handlers(true);
    const view = render(<MapCanvas {...props({ pieces })} />);
    fireEvent.pointerDown(canvas(view), {
      pointerType: 'touch',
      button: 0,
      pointerId: 1,
      clientX: 110,
      clientY: 60,
    });
    expect(pieces.grab).toHaveBeenCalledWith({ x: 100, y: 50 }, 'touch', false);
  });

  test('tells whether Shift was held when the piece was taken', () => {
    const pieces = handlers(true);
    const view = render(<MapCanvas {...props({ pieces })} />);
    fireEvent.pointerDown(canvas(view), { ...mouse, shiftKey: true, clientX: 110, clientY: 60 });
    expect(pieces.grab).toHaveBeenCalledWith({ x: 100, y: 50 }, 'mouse', true);
  });

  test('where no piece is taken the drag pans the map as before', () => {
    const pieces = handlers(false);
    const p = props({ pieces });
    const view = render(<MapCanvas {...p} />);
    fireEvent.pointerDown(canvas(view), { ...mouse, clientX: 100, clientY: 100 });
    expect(frame(view).dataset.grab).toBe('grabbing');
    fireEvent.pointerMove(canvas(view), { ...mouse, clientX: 130, clientY: 80 });
    expect(p.onView).toHaveBeenCalledTimes(1);
    expect(pieces.drag).not.toHaveBeenCalled();
    fireEvent.pointerUp(canvas(view), { ...mouse, clientX: 130, clientY: 80 });
    expect(pieces.drop).not.toHaveBeenCalled();
    expect(pieces.tap).not.toHaveBeenCalled();
  });

  test('a piece is let go of when the pointer is cancelled', () => {
    const pieces = handlers(true);
    const view = render(<MapCanvas {...props({ pieces })} />);
    fireEvent.pointerDown(canvas(view), { ...mouse, clientX: 100, clientY: 100 });
    fireEvent.pointerCancel(canvas(view), { ...mouse, clientX: 100, clientY: 100 });
    expect(pieces.cancel).toHaveBeenCalledTimes(1);
    expect(pieces.drop).not.toHaveBeenCalled();
    fireEvent.pointerMove(canvas(view), { ...mouse, clientX: 150, clientY: 100 });
    expect(pieces.drag).not.toHaveBeenCalled();
  });

  test('a second finger takes the piece back and starts a pinch', () => {
    const pieces = handlers(true);
    const p = props({ pieces, view: { cellPx: 32, x: 0, y: 0 } });
    const view = render(<MapCanvas {...p} />);
    fireEvent.pointerDown(canvas(view), { ...touch(1), clientX: 100, clientY: 100 });
    fireEvent.pointerDown(canvas(view), { ...touch(2), clientX: 200, clientY: 100 });
    expect(pieces.cancel).toHaveBeenCalledTimes(1);
    fireEvent.pointerMove(canvas(view), { ...touch(2), clientX: 300, clientY: 100 });
    expect(pieces.drag).not.toHaveBeenCalled();
    fireEvent.pointerUp(canvas(view), { ...touch(2) });
    fireEvent.pointerUp(canvas(view), { ...touch(1) });
    expect(pieces.drop).not.toHaveBeenCalled();
  });

  test('a second finger with no piece taken cancels nothing', () => {
    const pieces = handlers(false);
    const view = render(<MapCanvas {...props({ pieces })} />);
    fireEvent.pointerDown(canvas(view), { ...touch(1), clientX: 100, clientY: 100 });
    fireEvent.pointerDown(canvas(view), { ...touch(2), clientX: 200, clientY: 100 });
    expect(pieces.cancel).not.toHaveBeenCalled();
  });
});

describe('a touch on the map', () => {
  const tapWith = (moves: [number, number][]) => {
    cleanup();
    const pieces = handlers(false);
    const view = render(<MapCanvas {...props({ pieces })} />);
    fireEvent.pointerDown(canvas(view), { ...mouse, clientX: 100, clientY: 100 });
    let at = { x: 100, y: 100 };
    for (const [dx, dy] of moves) {
      at = { x: at.x + dx, y: at.y + dy };
      fireEvent.pointerMove(canvas(view), { ...mouse, clientX: at.x, clientY: at.y });
    }
    fireEvent.pointerUp(canvas(view), { ...mouse, clientX: at.x, clientY: at.y });
    return pieces;
  };

  test('that goes nowhere is a tap, at the point where it ends', () => {
    expect(tapWith([]).tap).toHaveBeenCalledWith({ x: 90, y: 90 });
    expect(tapWith([[3, 4]]).tap).toHaveBeenCalledWith({ x: 93, y: 94 });
  });

  test('that travels six pixels is still a tap, and seven is a drag', () => {
    expect(tapWith([[6, 0]]).tap).toHaveBeenCalledTimes(1);
    expect(tapWith([[0, 6]]).tap).toHaveBeenCalledTimes(1);
    expect(tapWith([[7, 0]]).tap).not.toHaveBeenCalled();
    expect(tapWith([[0, 7]]).tap).not.toHaveBeenCalled();
  });

  test('adds up everything it travels, there and back', () => {
    expect(
      tapWith([
        [4, 0],
        [-4, 0],
      ]).tap,
    ).not.toHaveBeenCalled();
    expect(
      tapWith([
        [4, 0],
        [4, 0],
      ]).tap,
    ).not.toHaveBeenCalled();
  });

  test('that is cancelled or lost is no tap', () => {
    const pieces = handlers(false);
    const view = render(<MapCanvas {...props({ pieces })} />);
    fireEvent.pointerDown(canvas(view), { ...mouse, clientX: 100, clientY: 100 });
    fireEvent.pointerCancel(canvas(view), { ...mouse, clientX: 100, clientY: 100 });
    expect(pieces.tap).not.toHaveBeenCalled();
  });

  test('on a canvas with no pieces is nothing', () => {
    const view = render(<MapCanvas {...props()} />);
    fireEvent.pointerDown(canvas(view), { ...mouse, clientX: 100, clientY: 100 });
    fireEvent.pointerUp(canvas(view), { ...mouse, clientX: 100, clientY: 100 });
    expect(frame(view).dataset.grab).toBe('grab');
  });
});

describe('the arrows', () => {
  const press = (view: ReturnType<typeof render>, key: string) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    canvas(view).dispatchEvent(event);
    return event.defaultPrevented;
  };

  test('are the owner of the canvas when it takes them, and pan nothing', () => {
    const onKeyDown = vi.fn();
    const p = props({ takesArrows: true, onKeyDown });
    const view = render(<MapCanvas {...p} />);
    expect(press(view, 'ArrowLeft')).toBe(false);
    expect(onKeyDown).toHaveBeenCalledTimes(1);
    expect(p.onView).not.toHaveBeenCalled();
  });

  test('pan the map when it does not take them', () => {
    const onKeyDown = vi.fn();
    const p = props({ takesArrows: false, onKeyDown });
    const view = render(<MapCanvas {...p} />);
    expect(press(view, 'ArrowLeft')).toBe(true);
    expect(onKeyDown).not.toHaveBeenCalled();
    expect(p.onView).toHaveBeenCalledTimes(1);
  });

  test('the zoom keys are still the canvas own', () => {
    const onKeyDown = vi.fn();
    const p = props({ takesArrows: true, onKeyDown });
    const view = render(<MapCanvas {...p} />);
    press(view, '+');
    expect(onKeyDown).not.toHaveBeenCalled();
    expect(p.onView).toHaveBeenCalledTimes(1);
  });
});
