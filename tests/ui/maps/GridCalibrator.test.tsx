import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { CALIBRATION_MESSAGES } from '../../../src/application/board/editor/calibration';
import type { BackgroundLayer } from '../../../src/ui/maps/drawMap';
import {
  GridCalibrator,
  OFFSET_WHOLE_MESSAGE,
  SIZE_RANGE_MESSAGE,
} from '../../../src/ui/maps/GridCalibrator';
import { type Call, recordingContext } from './fakeContext';

const source = { name: 'picture' } as unknown as CanvasImageSource;
const image: BackgroundLayer = { source, width: 1000, height: 800 };
const GRID = { cellPx: 64, offsetX: 0, offsetY: 0 };

let ctx: ReturnType<typeof recordingContext>;

beforeEach(() => {
  ctx = recordingContext();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
  vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.documentElement.removeAttribute('data-theme');
});

function open(over: Partial<Parameters<typeof GridCalibrator>[0]> = {}) {
  const onApply = vi.fn();
  const onCancel = vi.fn();
  const view = render(
    <GridCalibrator
      image={image}
      map={{ width: 10, height: 8 }}
      grid={GRID}
      onApply={onApply}
      onCancel={onCancel}
      {...over}
    />,
  );
  return { view, onApply, onCancel };
}

const canvas = () => screen.getByRole('application') as HTMLCanvasElement;
const pictures = () =>
  ctx.calls.filter((c: Call) => c.name === 'drawImage' && c.args[0] === source);
/** Where the picture's corner and width are on the screen in the last frame. */
const lastPicture = () => pictures().at(-1)?.args as [unknown, number, number, number, number];
const sizeField = () =>
  screen.getByLabelText('Píxeles de la imagen por casilla') as HTMLInputElement;
const horizontal = () => screen.getByLabelText('Horizontal') as HTMLInputElement;
const vertical = () => screen.getByLabelText('Vertical') as HTMLInputElement;
const mouse = { pointerType: 'mouse', button: 0, pointerId: 1 };
const touch = (pointerId: number) => ({ pointerType: 'touch', button: 0, pointerId });

/** The picture is fitted to the 800 × 600 frame with 16 px around it: 0.71 screen pixels per picture pixel, corner at (45, 16). */
const at = (x: number, y: number) => ({ clientX: 45 + x * 0.71, clientY: 16 + y * 0.71 });

function drag(from: [number, number], to: [number, number], over = mouse) {
  fireEvent.pointerDown(canvas(), { ...over, ...at(...from) });
  fireEvent.pointerMove(canvas(), { ...over, ...at(...to) });
  fireEvent.pointerUp(canvas(), { ...over, ...at(...to) });
}

describe('the dialog', () => {
  test('is a modal dialog with its title focused, and says what to do', () => {
    open();
    const dialog = screen.getByRole('dialog', { name: 'Calibrar la rejilla' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement?.textContent).toBe('Calibrar la rejilla');
    expect(canvas().getAttribute('aria-describedby')).toBe('calibrator-help');
    expect(document.getElementById('calibrator-help')?.textContent).toContain('3×3 casillas');
    expect(canvas().getAttribute('aria-label')).toBe('Imagen de fondo con la rejilla encima');
  });

  test('draws the picture fitted to the frame, with the map over it', () => {
    open();
    expect(lastPicture()[1]).toBeCloseTo(45, 6);
    expect(lastPicture()[2]).toBeCloseTo(16, 6);
    expect(lastPicture()[3]).toBeCloseTo(710, 6);
    expect(lastPicture()[4]).toBeCloseTo(568, 6);
    expect(canvas().style.width).toBe('800px');
  });

  test('shows the grid it was given in its fields and in words', () => {
    open({ grid: { cellPx: 70, offsetX: 12, offsetY: 5 } });
    expect(sizeField().value).toBe('70');
    expect(horizontal().value).toBe('12');
    expect(vertical().value).toBe('5');
    expect(horizontal().max).toBe('69');
    expect(screen.getByRole('status').textContent).toBe(
      'Casillas de 70 píxeles; la primera línea está a 12 píxeles del borde izquierdo y a 5 del superior.',
    );
  });

  test('the buttons hand the grid on, or give up', () => {
    const { onApply, onCancel } = open({ grid: { cellPx: 70, offsetX: 12, offsetY: 5 } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar rejilla' }));
    expect(onApply).toHaveBeenCalledWith({ cellPx: 70, offsetX: 12, offsetY: 5 });
    fireEvent.click(screen.getAllByRole('button', { name: 'Cancelar' })[1] as HTMLElement);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  test('has a close button as well as Cancelar', () => {
    const { onCancel } = open();
    const buttons = screen.getAllByRole('button', { name: 'Cancelar' });
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[0] as HTMLElement);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  test('Escape gives up and does not reach the editor underneath', () => {
    const { onCancel } = open();
    const outside = vi.fn();
    window.addEventListener('keydown', outside);
    fireEvent.keyDown(canvas(), { key: 'Escape' });
    fireEvent.keyDown(canvas(), { key: 'z', ctrlKey: true });
    window.removeEventListener('keydown', outside);
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(outside).not.toHaveBeenCalled();
  });

  test('keeps Tab inside: from the last control to the first, and back', () => {
    open();
    const close = screen.getAllByRole('button', { name: 'Cancelar' })[0] as HTMLElement;
    const last = screen.getAllByRole('button', { name: 'Cancelar' })[1] as HTMLElement;
    last.focus();
    const forward = fireEvent.keyDown(last, { key: 'Tab' });
    expect(forward).toBe(false);
    expect(document.activeElement).toBe(close);
    const backward = fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(backward).toBe(false);
    expect(document.activeElement).toBe(last);
    const title = screen.getByRole('heading', { name: 'Calibrar la rejilla' });
    title.focus();
    expect(fireEvent.keyDown(title, { key: 'Tab', shiftKey: true })).toBe(false);
    expect(document.activeElement).toBe(last);
  });

  test('lets Tab go on in the middle of the dialog', () => {
    open();
    const middle = screen.getByRole('button', { name: 'Restablecer' });
    expect(fireEvent.keyDown(middle, { key: 'Tab' })).toBe(true);
    expect(fireEvent.keyDown(middle, { key: 'Tab', shiftKey: true })).toBe(true);
    expect(fireEvent.keyDown(middle, { key: 'a' })).toBe(true);
  });
});

describe('dragging a box over 3×3 cells', () => {
  test('sets the grid from the box and shows it in the fields', () => {
    open();
    drag([100, 100], [310, 310]);
    expect(sizeField().value).toBe('70');
    expect(horizontal().value).toBe('30');
    expect(vertical().value).toBe('30');
    expect(screen.queryByRole('alert')).toBeNull();
    const box = ctx.calls.filter(
      (c: Call) => c.name === 'setLineDash' && (c.args[0] as number[]).length === 2,
    );
    expect(box.length).toBeGreaterThan(0);
  });

  test('works from any corner', () => {
    open();
    drag([310, 310], [100, 100]);
    expect(sizeField().value).toBe('70');
    expect(horizontal().value).toBe('30');
  });

  test('says what is wrong with a box that is not square and leaves the grid alone', () => {
    open();
    drag([100, 100], [400, 200]);
    expect(screen.getByRole('alert').textContent).toBe(CALIBRATION_MESSAGES.not_square);
    expect(sizeField().value).toBe('64');
  });

  test('says what is wrong with a box that is too small, and clears it on the next try', () => {
    open();
    drag([100, 100], [120, 120]);
    expect(screen.getByRole('alert').textContent).toBe(CALIBRATION_MESSAGES.too_small);
    drag([100, 100], [310, 310]);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('ignores a touch that did not move', () => {
    open();
    drag([100, 100], [102, 101]);
    expect(sizeField().value).toBe('64');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('is dropped when the pointer is cancelled', () => {
    open();
    fireEvent.pointerDown(canvas(), { ...mouse, ...at(100, 100) });
    fireEvent.pointerMove(canvas(), { ...mouse, ...at(310, 310) });
    fireEvent.pointerCancel(canvas(), { ...mouse });
    expect(sizeField().value).toBe('64');
    fireEvent.pointerUp(canvas(), { ...mouse, ...at(310, 310) });
    expect(sizeField().value).toBe('64');
  });

  test('is dropped when the browser takes the pointer away', () => {
    open();
    fireEvent.pointerDown(canvas(), { ...mouse, ...at(100, 100) });
    fireEvent.pointerMove(canvas(), { ...mouse, ...at(310, 310) });
    fireEvent.lostPointerCapture(canvas(), { pointerId: 1 });
    fireEvent.pointerUp(canvas(), { ...mouse, ...at(310, 310) });
    expect(sizeField().value).toBe('64');
  });

  test('is cut at the picture', () => {
    open();
    drag([-200, -200], [210, 210]);
    expect(sizeField().value).toBe('70');
    expect(horizontal().value).toBe('0');
  });

  test('ignores other buttons, and moves of pointers that did not start on the canvas', () => {
    open();
    fireEvent.pointerDown(canvas(), { ...mouse, button: 2, ...at(100, 100) });
    fireEvent.pointerMove(canvas(), { ...mouse, ...at(310, 310) });
    fireEvent.pointerUp(canvas(), { ...mouse, ...at(310, 310) });
    expect(sizeField().value).toBe('64');
  });

  test('ignores the moves of another pointer while one draws', () => {
    open();
    fireEvent.pointerDown(canvas(), { ...mouse, ...at(100, 100) });
    fireEvent.pointerMove(canvas(), { ...mouse, ...at(310, 310) });
    fireEvent.pointerMove(canvas(), { ...mouse, pointerId: 7, ...at(900, 700) });
    fireEvent.pointerUp(canvas(), { ...mouse, ...at(310, 310) });
    expect(sizeField().value).toBe('70');
  });

  test('moves with no gesture in progress do nothing', () => {
    open();
    fireEvent.pointerDown(canvas(), { ...touch(1), ...at(100, 100) });
    fireEvent.pointerDown(canvas(), { ...touch(2), ...at(200, 100) });
    fireEvent.pointerUp(canvas(), { ...touch(2) });
    fireEvent.pointerMove(canvas(), { ...touch(1), ...at(300, 300) });
    fireEvent.pointerUp(canvas(), { ...touch(1) });
    expect(sizeField().value).toBe('64');
  });
});

describe('moving and zooming the view', () => {
  test('with Mover vista a drag pans the picture', () => {
    open();
    const button = screen.getByRole('button', { name: 'Mover vista' });
    fireEvent.click(button);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Recuadro' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
    fireEvent.pointerDown(canvas(), { ...mouse, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(canvas(), { ...mouse, clientX: 130, clientY: 90 });
    fireEvent.pointerUp(canvas(), { ...mouse, clientX: 130, clientY: 90 });
    expect(lastPicture()[1]).toBeCloseTo(75, 6);
    expect(lastPicture()[2]).toBeCloseTo(6, 6);
    expect(sizeField().value).toBe('64');
    fireEvent.click(screen.getByRole('button', { name: 'Recuadro' }));
    expect(screen.getByRole('button', { name: 'Recuadro' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  test('the middle button pans even with the box in hand, and stops with the button', () => {
    open();
    const middle = { ...mouse, button: 1 };
    fireEvent.pointerDown(canvas(), { ...middle, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(canvas(), { ...middle, clientX: 110, clientY: 100 });
    fireEvent.pointerUp(canvas(), { ...middle, clientX: 110, clientY: 100 });
    fireEvent.pointerMove(canvas(), { ...middle, clientX: 200, clientY: 100 });
    expect(lastPicture()[1]).toBeCloseTo(55, 6);
  });

  test('the wheel zooms around the pointer', () => {
    open();
    fireEvent.wheel(canvas(), { deltaY: -350, clientX: 45, clientY: 16 });
    expect(lastPicture()[3]).toBeCloseTo(1420, 6);
    expect(lastPicture()[1]).toBeCloseTo(45, 6);
  });

  test('two fingers pinch and pan, and a third is left out', () => {
    open();
    fireEvent.pointerDown(canvas(), { ...touch(1), clientX: 100, clientY: 100 });
    fireEvent.pointerDown(canvas(), { ...touch(2), clientX: 200, clientY: 100 });
    fireEvent.pointerDown(canvas(), { ...touch(3), clientX: 300, clientY: 100 });
    fireEvent.pointerMove(canvas(), { ...touch(2), clientX: 300, clientY: 100 });
    expect(lastPicture()[3]).toBeCloseTo(1420, 6);
    fireEvent.pointerUp(canvas(), { ...touch(3) });
    fireEvent.pointerUp(canvas(), { ...touch(2) });
    fireEvent.pointerMove(canvas(), { ...touch(1), clientX: 150, clientY: 100 });
    fireEvent.pointerUp(canvas(), { ...touch(1) });
    expect(lastPicture()[3]).toBeCloseTo(1420, 6);
  });

  test('a second finger drops the box that the first had begun', () => {
    open();
    fireEvent.pointerDown(canvas(), { ...touch(1), ...at(100, 100) });
    fireEvent.pointerMove(canvas(), { ...touch(1), ...at(310, 310) });
    fireEvent.pointerDown(canvas(), { ...touch(2), ...at(500, 500) });
    fireEvent.pointerUp(canvas(), { ...touch(2) });
    fireEvent.pointerUp(canvas(), { ...touch(1) });
    expect(sizeField().value).toBe('64');
  });

  test('the zoom buttons magnify around the middle of the frame, and Ver toda la imagen fits it again', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Acercar la imagen' }));
    expect(lastPicture()[3]).toBeCloseTo(710 * 1.25, 6);
    fireEvent.click(screen.getByRole('button', { name: 'Alejar la imagen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Alejar la imagen' }));
    expect(lastPicture()[3]).toBeCloseTo(710 / 1.25, 6);
    fireEvent.click(screen.getByRole('button', { name: 'Ver toda la imagen' }));
    expect(lastPicture()[3]).toBeCloseTo(710, 6);
    expect(lastPicture()[1]).toBeCloseTo(45, 6);
  });
});

describe('the size of the cell', () => {
  test('the buttons change it by the step', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Casilla más grande' }));
    expect(sizeField().value).toBe('65');
    fireEvent.click(screen.getByRole('button', { name: 'Casilla más pequeña' }));
    fireEvent.click(screen.getByRole('button', { name: 'Casilla más pequeña' }));
    expect(sizeField().value).toBe('63');
    fireEvent.click(screen.getByRole('button', { name: '10 px' }));
    fireEvent.click(screen.getByRole('button', { name: 'Casilla más grande' }));
    expect(sizeField().value).toBe('73');
  });

  test('stop at the limits of a map', () => {
    open({ grid: { cellPx: 8, offsetX: 0, offsetY: 0 } });
    fireEvent.click(screen.getByRole('button', { name: 'Casilla más pequeña' }));
    expect(sizeField().value).toBe('8');
    cleanup();
    open({ grid: { cellPx: 512, offsetX: 0, offsetY: 0 } });
    fireEvent.click(screen.getByRole('button', { name: 'Casilla más grande' }));
    expect(sizeField().value).toBe('512');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('keep the line in the middle of the frame where it is', () => {
    open({ grid: { cellPx: 100, offsetX: 50, offsetY: 50 } });
    fireEvent.click(screen.getByRole('button', { name: '10 px' }));
    fireEvent.click(screen.getByRole('button', { name: 'Casilla más grande' }));
    // the middle of the frame is the picture point (500, 400): the nearest vertical line is at 550 (4.5 cells
    // from the first, which rounds up) and stays there, 550 = 5 × 110 + 0; the horizontal one is at 450 = 4 × 110 + 10
    expect(sizeField().value).toBe('110');
    expect(horizontal().value).toBe('0');
    expect(vertical().value).toBe('10');
  });

  test('the field takes a whole size within the limits', () => {
    open();
    fireEvent.change(sizeField(), { target: { value: '80' } });
    expect(sizeField().value).toBe('80');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('the field refuses what is out of range or not whole, saying so', () => {
    open();
    for (const value of ['7', '513', '70.5', 'abc']) {
      fireEvent.change(sizeField(), { target: { value } });
      expect(screen.getByRole('alert').textContent).toBe(SIZE_RANGE_MESSAGE);
    }
    expect(sizeField().value).toBe('64');
    fireEvent.change(sizeField(), { target: { value: '8' } });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.change(sizeField(), { target: { value: '512' } });
    expect(sizeField().value).toBe('512');
  });
});

describe('the offset', () => {
  test('the fields take whole numbers and wrap around the cell', () => {
    open({ grid: { cellPx: 70, offsetX: 0, offsetY: 0 } });
    fireEvent.change(horizontal(), { target: { value: '12' } });
    fireEvent.change(vertical(), { target: { value: '75' } });
    expect(horizontal().value).toBe('12');
    expect(vertical().value).toBe('5');
  });

  test('the fields refuse a number that is not whole, saying so', () => {
    open({ grid: { cellPx: 70, offsetX: 3, offsetY: 4 } });
    fireEvent.change(horizontal(), { target: { value: '1.5' } });
    expect(screen.getByRole('alert').textContent).toBe(OFFSET_WHOLE_MESSAGE);
    fireEvent.change(horizontal(), { target: { value: '3' } });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.change(vertical(), { target: { value: '2.5' } });
    expect(screen.getByRole('alert').textContent).toBe(OFFSET_WHOLE_MESSAGE);
    expect(horizontal().value).toBe('3');
    expect(vertical().value).toBe('4');
  });

  test('the arrow buttons move the grid by the step, wrapping around the cell', () => {
    open({ grid: { cellPx: 70, offsetX: 0, offsetY: 0 } });
    fireEvent.click(screen.getByRole('button', { name: 'Mover la rejilla a la izquierda' }));
    expect([horizontal().value, vertical().value]).toEqual(['69', '0']);
    fireEvent.click(screen.getByRole('button', { name: 'Mover la rejilla a la derecha' }));
    expect([horizontal().value, vertical().value]).toEqual(['0', '0']);
    fireEvent.click(screen.getByRole('button', { name: 'Mover la rejilla hacia arriba' }));
    expect([horizontal().value, vertical().value]).toEqual(['0', '69']);
    fireEvent.click(screen.getByRole('button', { name: 'Mover la rejilla hacia abajo' }));
    expect([horizontal().value, vertical().value]).toEqual(['0', '0']);
    fireEvent.click(screen.getByRole('button', { name: '10 px' }));
    expect(screen.getByRole('button', { name: '10 px' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Mover la rejilla a la derecha' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mover la rejilla hacia abajo' }));
    expect([horizontal().value, vertical().value]).toEqual(['10', '10']);
    fireEvent.click(screen.getByRole('button', { name: '1 px' }));
    expect(screen.getByRole('button', { name: '1 px' }).getAttribute('aria-pressed')).toBe('true');
  });
});

describe('the keyboard on the picture', () => {
  const grid = { cellPx: 70, offsetX: 20, offsetY: 20 };

  test('the arrows move the grid a pixel, with Mayús ten', () => {
    open({ grid });
    for (const [key, expected] of [
      ['ArrowRight', ['21', '20']],
      ['ArrowDown', ['21', '21']],
      ['ArrowLeft', ['20', '21']],
      ['ArrowUp', ['20', '20']],
    ] as const) {
      expect(fireEvent.keyDown(canvas(), { key })).toBe(false);
      expect([horizontal().value, vertical().value]).toEqual(expected);
    }
    fireEvent.keyDown(canvas(), { key: 'ArrowRight', shiftKey: true });
    fireEvent.keyDown(canvas(), { key: 'ArrowUp', shiftKey: true });
    expect([horizontal().value, vertical().value]).toEqual(['30', '10']);
    fireEvent.keyDown(canvas(), { key: 'ArrowLeft', shiftKey: true });
    fireEvent.keyDown(canvas(), { key: 'ArrowLeft', shiftKey: true });
    expect(horizontal().value).toBe('10');
  });

  test('+ and − change the size of the cell by one, with Mayús by ten', () => {
    open({ grid });
    for (const [key, shiftKey, expected] of [
      ['+', false, '71'],
      ['=', false, '72'],
      ['-', false, '71'],
      ['_', false, '70'],
      ['+', true, '80'],
      ['-', true, '70'],
    ] as const) {
      expect(fireEvent.keyDown(canvas(), { key, shiftKey })).toBe(false);
      expect(sizeField().value).toBe(expected);
    }
  });

  test('0 fits the picture to the frame again', () => {
    open({ grid });
    fireEvent.click(screen.getByRole('button', { name: 'Acercar la imagen' }));
    expect(fireEvent.keyDown(canvas(), { key: '0' })).toBe(false);
    expect(lastPicture()[3]).toBeCloseTo(710, 6);
  });

  test('other keys are left alone', () => {
    open({ grid });
    expect(fireEvent.keyDown(canvas(), { key: 'a' })).toBe(true);
    expect(sizeField().value).toBe('70');
  });
});

describe('the result', () => {
  test('warns when the map goes past the picture', () => {
    open({ map: { width: 20, height: 20 }, grid: { cellPx: 64, offsetX: 0, offsetY: 0 } });
    expect(screen.getByText(/le faltan 5 columnas y 8 filas de dibujo/)).toBeTruthy();
  });

  test('says nothing when the picture covers the map', () => {
    open();
    expect(screen.queryByText(/le faltan/)).toBeNull();
  });

  test('Restablecer brings back the grid it was given and the whole picture', () => {
    open({ grid: { cellPx: 70, offsetX: 12, offsetY: 5 } });
    fireEvent.keyDown(canvas(), { key: 'ArrowRight' });
    fireEvent.click(screen.getByRole('button', { name: 'Acercar la imagen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer' }));
    expect([sizeField().value, horizontal().value, vertical().value]).toEqual(['70', '12', '5']);
    expect(lastPicture()[3]).toBeCloseTo(710, 6);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('a change clears the box and the problem before it', () => {
    open();
    drag([100, 100], [400, 200]);
    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.keyDown(canvas(), { key: 'ArrowRight' });
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('the canvas', () => {
  const resizeTo = (width: number, height: number) => {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(width);
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(height);
    act(() => void window.dispatchEvent(new Event('resize')));
  };

  test('is measured again when the window changes size, and the picture is fitted to the new frame', () => {
    open();
    resizeTo(400, 300);
    expect(canvas().style.width).toBe('400px');
    expect(canvas().style.height).toBe('300px');
    expect(lastPicture()[3]).toBeCloseTo(335, 6);
  });

  test('keeps the view of a person who has zoomed, with the same point at the centre', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Acercar la imagen' }));
    const [, x, y, width] = lastPicture();
    resizeTo(400, 300);
    const [, nextX, nextY, nextWidth] = lastPicture();
    expect(nextWidth).toBeCloseTo(width, 6);
    expect(nextX - x).toBeCloseTo(-200, 6);
    expect(nextY - y).toBeCloseTo(-150, 6);
  });

  test('fits the picture again on a resize after Ver toda la imagen', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Acercar la imagen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ver toda la imagen' }));
    resizeTo(400, 300);
    expect(lastPicture()[3]).toBeCloseTo(335, 6);
  });

  test('is not measured before the frame has a size', () => {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(0);
    open();
    expect(canvas().style.width).toBe('800px');
  });

  test('draws again with the new colours when the theme changes', async () => {
    open();
    const before = pictures().length;
    await act(async () => {
      document.documentElement.setAttribute('data-theme', 'dark');
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(pictures().length).toBeGreaterThan(before);
  });

  test('is left alone when the browser cannot draw', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    open();
    expect(canvas()).toBeTruthy();
  });
});
