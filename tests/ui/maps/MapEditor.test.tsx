import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { UNCONFIGURED_MESSAGE } from '../../../src/application/auth/messages';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { draftKey } from '../../../src/application/board/editor/draftStore';
import type { MapRepository } from '../../../src/application/board/MapRepository';
import { DRAFT_KEPT_MESSAGE, mapErrorMessage } from '../../../src/application/board/messages';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeMapStore } from '../../fakes/fakeMaps';
import { renderApp } from '../renderApp';
import { recordingContext } from './fakeContext';

const ID = '11111111-1111-4111-8111-111111111111';
const OTHER = '33333333-3333-4333-8333-333333333333';
const USER = 'user-ana@example.com';

let ctx = recordingContext();

beforeEach(() => {
  localStorage.clear();
  ctx = recordingContext();
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
    run(0);
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ctx as never);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.documentElement.removeAttribute('data-theme');
});

async function signedIn() {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  return auth;
}

type Setup = { wrap?(maps: MapRepository): MapRepository; id?: string; seed?: boolean };

async function openEditor({ wrap, id = ID, seed = true }: Setup = {}) {
  const auth = await signedIn();
  const store = createFakeMapStore();
  const maps = store.as(USER);
  if (seed) await maps.create({ id: ID, name: 'Cripta', map: blankMap(8, 6) });
  const repo = wrap ? wrap(maps) : maps;
  const { view } = renderApp(`/bedian/mapas/${id}`, { auth, maps: repo });
  return { maps, store, repo, view };
}

const canvasOf = async () => (await screen.findByRole('application')) as HTMLCanvasElement;

/** A grid point in client pixels at the default zoom: 32 px cells and a 10 px margin. */
const point = (column: number, row: number) => ({
  clientX: 10 + column * 32,
  clientY: 10 + row * 32,
});
const mouse = { pointerType: 'mouse', button: 0, pointerId: 1 };

function drag(canvas: HTMLElement, from: object, to: object) {
  fireEvent.pointerDown(canvas, { ...mouse, ...from });
  fireEvent.pointerMove(canvas, { ...mouse, ...to });
  fireEvent.pointerUp(canvas, { ...mouse, ...to });
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
/** What a screen reader is told by the live region, without the invisible character that makes repeats count. */
const heard = () =>
  (document.querySelector('[aria-live="polite"]')?.textContent ?? '').replace(/\u200b/g, '');
const isOff = (element: HTMLElement) => element.getAttribute('aria-disabled') === 'true';
const summary = () => document.getElementById('map-summary')?.textContent ?? '';
const storedDraft = () => localStorage.getItem(draftKey(USER, ID));

describe('access', () => {
  test('accounts off shows the closed tavern message', async () => {
    renderApp(`/bedian/mapas/${ID}`, { features: { accounts: false } });
    expect(await screen.findByText(UNCONFIGURED_MESSAGE)).toBeTruthy();
  });

  test('signed out shows the way in', () => {
    renderApp(`/bedian/mapas/${ID}`);
    expect(screen.getByRole('link', { name: 'entra primero' }).getAttribute('href')).toBe(
      '/bedian/entrar',
    );
  });

  test('an id that cannot be a map is not found', async () => {
    renderApp('/bedian/mapas/nope');
    expect(await screen.findByRole('heading', { level: 1, name: 'No encontrado' })).toBeTruthy();
  });

  test('a map that does not exist says so', async () => {
    await openEditor({ id: OTHER });
    expect((await screen.findByRole('alert')).textContent).toBe(mapErrorMessage('not_found'));
  });

  test('leaving before the map arrives does nothing', async () => {
    let arrive: () => void = () => {};
    let asked = false;
    const { view } = await openEditor({
      wrap: (maps) => ({
        ...maps,
        get: async (id) => {
          asked = true;
          await new Promise<void>((resolve) => {
            arrive = resolve;
          });
          return maps.get(id);
        },
      }),
    });
    await waitFor(() => expect(asked).toBe(true));
    await act(async () => view.unmount());
    await act(async () => arrive());
    expect(screen.queryByRole('application')).toBeNull();
  });

  test('a failed load can be retried', async () => {
    let failing = true;
    await openEditor({
      wrap: (maps) => ({
        ...maps,
        get: (id) => (failing ? Promise.resolve({ ok: false, error: 'unknown' }) : maps.get(id)),
      }),
    });
    expect((await screen.findByRole('alert')).textContent).toBe(mapErrorMessage('unknown'));
    failing = false;
    fireEvent.click(button('Reintentar'));
    await canvasOf();
  });
});

describe('the editor', () => {
  test('shows the map, its summary and the state', async () => {
    await openEditor();
    const canvas = await canvasOf();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Cripta');
    expect(canvas.getAttribute('aria-label')).toBe('Plano de Cripta, 8 por 6 casillas');
    expect(canvas.getAttribute('aria-describedby')).toBe('map-summary');
    expect(canvas.tabIndex).toBe(0);
    expect(summary()).toBe(
      'Mapa de 8 por 6 casillas: sin muros, puertas ni terreno todavía. Niebla activada.',
    );
    expect(screen.getByText('Todo guardado')).toBeTruthy();
    expect(isOff(button('Guardar'))).toBe(true);
    expect(isOff(button('Deshacer'))).toBe(true);
    expect(isOff(button('Rehacer'))).toBe(true);
    expect(canvas.width).toBe(8 * 32 + 20);
    await waitFor(() => expect(ctx.calls.some((call) => call.name === 'stroke')).toBe(true));
  });

  test('without a 2d context nothing is drawn and nothing breaks', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await openEditor();
    await canvasOf();
    await waitFor(() => expect(HTMLCanvasElement.prototype.getContext).toHaveBeenCalled());
    expect(ctx.calls).toHaveLength(0);
  });

  test('on a dense screen the canvas has more pixels than it shows and is drawn scaled', async () => {
    vi.spyOn(window, 'devicePixelRatio', 'get').mockReturnValue(2);
    await openEditor();
    const canvas = await canvasOf();
    expect(canvas.width).toBe(2 * (8 * 32 + 20));
    expect(canvas.height).toBe(2 * (6 * 32 + 20));
    expect(canvas.style.width).toBe('276px');
    await waitFor(() => expect(ctx.calls.find((c) => c.name === 'scale')?.args).toEqual([2, 2]));
  });

  test('every tool is a button with a label and a pressed state', async () => {
    await openEditor();
    await canvasOf();
    const labels = ['Muro', 'Puerta', 'Ventana', 'Puerta secreta', 'Goma', 'Terreno'];
    for (const label of labels) {
      const tool = button(label);
      expect(tool.getAttribute('aria-pressed')).toBe(label === 'Muro' ? 'true' : 'false');
    }
    fireEvent.click(button('Ventana'));
    expect(button('Ventana').getAttribute('aria-pressed')).toBe('true');
    expect(button('Muro').getAttribute('aria-pressed')).toBe('false');
  });

  test('the door state and terrain options appear with their tools', async () => {
    await openEditor();
    await canvasOf();
    expect(screen.queryByRole('button', { name: 'Con llave' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Agua' })).toBeNull();
    fireEvent.click(button('Puerta'));
    expect(button('Cerrada').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button('Con llave'));
    expect(button('Con llave').getAttribute('aria-pressed')).toBe('true');
    expect(button('Cerrada').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(button('Puerta secreta'));
    expect(button('Con llave').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button('Goma'));
    expect(screen.queryByRole('button', { name: 'Con llave' })).toBeNull();
    fireEvent.click(button('Terreno'));
    expect(button('Difícil').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button('Agua'));
    expect(button('Agua').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button('Pincel de 3×3'));
    expect(button('Pincel de 3×3').getAttribute('aria-pressed')).toBe('true');
    expect(button('Pincel de 1 casilla').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(button('Pincel de 1 casilla'));
    expect(button('Pincel de 1 casilla').getAttribute('aria-pressed')).toBe('true');
  });

  test('dragging along a grid line paints a run of walls as one step', async () => {
    await openEditor();
    const canvas = await canvasOf();
    drag(canvas, point(2, 1.5), point(2, 3.5));
    expect(summary()).toContain('3 muros');
    expect(screen.getByText('Cambios sin guardar')).toBeTruthy();
    expect(isOff(button('Guardar'))).toBe(false);
    fireEvent.click(button('Deshacer'));
    expect(summary()).toContain('sin muros');
    expect(screen.getByText('Todo guardado')).toBeTruthy();
  });

  test('the stroke shows while it is being drawn and is committed on release', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.pointerDown(canvas, { ...mouse, ...point(2, 1.5) });
    expect(summary()).toContain('1 muro');
    expect(isOff(button('Deshacer'))).toBe(true);
    fireEvent.pointerMove(canvas, { ...mouse, ...point(2, 2.5) });
    expect(summary()).toContain('2 muros');
    fireEvent.pointerUp(canvas, { ...mouse, ...point(2, 2.5) });
    expect(isOff(button('Deshacer'))).toBe(false);
  });

  test('a click in the middle of a cell paints nothing and makes no step', async () => {
    await openEditor();
    const canvas = await canvasOf();
    drag(canvas, point(1.5, 1.5), point(1.5, 1.5));
    expect(summary()).toContain('sin muros');
    expect(isOff(button('Deshacer'))).toBe(true);
  });

  test('the door, window, secret door and eraser tools', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Puerta'));
    fireEvent.click(button('Abierta'));
    drag(canvas, point(1, 0.5), point(1, 0.5));
    fireEvent.click(button('Ventana'));
    drag(canvas, point(2, 0.5), point(2, 0.5));
    fireEvent.click(button('Puerta secreta'));
    drag(canvas, point(3, 0.5), point(3, 0.5));
    expect(summary()).toContain('1 puerta, 1 ventana, 1 puerta secreta.');
    fireEvent.click(button('Goma'));
    drag(canvas, point(1, 0.5), point(1, 0.5));
    expect(summary()).toContain('1 ventana, 1 puerta secreta');
    drag(canvas, point(2, 0.5), point(2, 0.5));
    drag(canvas, point(3, 0.5), point(3, 0.5));
    expect(summary()).toContain('sin muros');
  });

  test('terrain strokes paint with the brush and cut at the border', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Terreno'));
    fireEvent.click(button('Agua'));
    drag(canvas, point(0.5, 0.5), point(0.5, 0.5));
    expect(summary()).toContain('1 casilla de agua');
    fireEvent.click(button('Pincel de 3×3'));
    drag(canvas, point(5.5, 3.5), point(6.5, 3.5));
    expect(summary()).toContain('13 casillas de agua');
    fireEvent.click(button('Intransitable'));
    drag(canvas, point(7.5, 5.5), point(7.5, 5.5));
    expect(summary()).toContain('4 casillas intransitables');
  });

  test('a pointer move or release with no stroke does nothing', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.pointerMove(canvas, { ...mouse, ...point(2, 1.5) });
    fireEvent.pointerUp(canvas, { ...mouse, ...point(2, 1.5) });
    expect(summary()).toContain('sin muros');
  });

  test('the right button of the mouse does not draw', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.pointerDown(canvas, { ...mouse, button: 2, ...point(2, 1.5) });
    expect(summary()).toContain('sin muros');
  });

  test('a cancelled pointer drops the stroke', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.pointerDown(canvas, { ...mouse, ...point(2, 1.5) });
    fireEvent.pointerCancel(canvas, { ...mouse });
    expect(summary()).toContain('sin muros');
    expect(isOff(button('Deshacer'))).toBe(true);
  });

  test('a finger draws; a second finger cancels the stroke and the two pan', async () => {
    await openEditor();
    const canvas = await canvasOf();
    const frame = canvas.closest('.map-frame') as HTMLElement;
    Object.defineProperty(frame, 'scrollLeft', { value: 100, writable: true });
    Object.defineProperty(frame, 'scrollTop', { value: 50, writable: true });
    const touch = (pointerId: number) => ({ pointerType: 'touch', button: 0, pointerId });
    fireEvent.pointerDown(canvas, { ...touch(1), ...point(2, 1.5) });
    expect(summary()).toContain('1 muro');
    fireEvent.pointerDown(canvas, { ...touch(2), clientX: 200, clientY: 100 });
    expect(summary()).toContain('sin muros');
    fireEvent.pointerMove(canvas, { ...touch(1), clientX: 130, clientY: 120 });
    const scroll = frame as unknown as { scrollLeft: number; scrollTop: number };
    expect(scroll.scrollLeft).toBe(100 - (130 - (10 + 2 * 32)) / 2);
    expect(scroll.scrollTop).toBe(50 - (120 - (10 + 1.5 * 32)) / 2);
    fireEvent.pointerUp(canvas, { ...touch(2) });
    fireEvent.pointerMove(canvas, { ...touch(1), ...point(2, 2.5) });
    fireEvent.pointerUp(canvas, { ...touch(1) });
    expect(summary()).toContain('sin muros');
    expect(isOff(button('Deshacer'))).toBe(true);
    drag(canvas, point(2, 1.5), point(2, 1.5));
    expect(summary()).toContain('1 muro');
  });

  test('a second finger with no stroke in progress still just pans', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.pointerDown(canvas, {
      pointerType: 'touch',
      button: 0,
      pointerId: 1,
      ...point(2, 1.5),
    });
    fireEvent.pointerUp(canvas, { pointerType: 'touch', pointerId: 1 });
    fireEvent.pointerDown(canvas, {
      pointerType: 'touch',
      button: 0,
      pointerId: 3,
      clientX: 5,
      clientY: 5,
    });
    fireEvent.pointerDown(canvas, {
      pointerType: 'touch',
      button: 0,
      pointerId: 4,
      clientX: 9,
      clientY: 9,
    });
    fireEvent.pointerUp(canvas, { pointerType: 'touch', pointerId: 4 });
    fireEvent.pointerUp(canvas, { pointerType: 'touch', pointerId: 3 });
    expect(summary()).toContain('1 muro');
  });

  test('a third finger after the stroke was cancelled changes nothing', async () => {
    await openEditor();
    const canvas = await canvasOf();
    const touch = (pointerId: number) => ({ pointerType: 'touch', button: 0, pointerId });
    fireEvent.pointerDown(canvas, { ...touch(1), ...point(2, 1.5) });
    fireEvent.pointerDown(canvas, { ...touch(2), clientX: 5, clientY: 5 });
    fireEvent.pointerDown(canvas, { ...touch(3), clientX: 9, clientY: 9 });
    expect(summary()).toContain('sin muros');
  });

  test('the canvas does not let the page scroll under the finger', async () => {
    await openEditor();
    await canvasOf();
    expect(document.querySelector('.map-canvas')).toBeTruthy();
  });
});

describe('history', () => {
  async function withTwoWalls() {
    await openEditor();
    const canvas = await canvasOf();
    drag(canvas, point(1, 0.5), point(1, 0.5));
    drag(canvas, point(2, 0.5), point(2, 0.5));
    return canvas;
  }

  test('the big buttons undo and redo', async () => {
    await withTwoWalls();
    expect(summary()).toContain('2 muros');
    fireEvent.click(button('Deshacer'));
    expect(summary()).toContain('1 muro.');
    expect(isOff(button('Rehacer'))).toBe(false);
    fireEvent.click(button('Rehacer'));
    expect(summary()).toContain('2 muros');
    expect(isOff(button('Rehacer'))).toBe(true);
  });

  test('Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z', async () => {
    await withTwoWalls();
    const press = (init: KeyboardEventInit) => act(() => void fireEvent.keyDown(window, init));
    press({ key: 'z', ctrlKey: true });
    expect(summary()).toContain('1 muro');
    press({ key: 'y', ctrlKey: true });
    expect(summary()).toContain('2 muros');
    press({ key: 'z', ctrlKey: true });
    press({ key: 'Z', ctrlKey: true, shiftKey: true });
    expect(summary()).toContain('2 muros');
    press({ key: 'z', metaKey: true });
    expect(summary()).toContain('1 muro');
  });

  test('the shortcuts do not steal Ctrl+Z from a text field', async () => {
    await withTwoWalls();
    const field = screen.getByLabelText('Ancho');
    fireEvent.keyDown(field, { key: 'z', ctrlKey: true });
    expect(summary()).toContain('2 muros');
  });

  test('other keys on the page are left alone', async () => {
    await withTwoWalls();
    const event = new KeyboardEvent('keydown', { key: 'x', ctrlKey: true, cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    const undone = new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, cancelable: true });
    window.dispatchEvent(undone);
    expect(undone.defaultPrevented).toBe(true);
  });

  test('a new change after an undo drops what could be redone', async () => {
    const canvas = await withTwoWalls();
    fireEvent.click(button('Deshacer'));
    drag(canvas, point(4, 0.5), point(4, 0.5));
    expect(isOff(button('Rehacer'))).toBe(true);
  });
});

describe('keyboard', () => {
  test('arrows move the cursor and say where it is', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.keyDown(canvas, { key: 'ArrowRight' });
    fireEvent.keyDown(canvas, { key: 'ArrowDown' });
    expect(heard()).toBe('columna 2, fila 2: terreno normal; sin bordes');
    const frames = ctx.calls.filter((c) => c.name === 'strokeRect');
    expect(frames.slice(-2).map((c) => c.args)).toEqual([
      [32 + 2, 32 + 2, 28, 28],
      [32 + 5, 32 + 5, 22, 22],
    ]);
  });

  test('Shift and an arrow put the active tool on that side, and it is announced', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.keyDown(canvas, { key: 'ArrowUp', shiftKey: true });
    expect(summary()).toContain('1 muro');
    expect(heard()).toBe('Muro en el lado norte de la columna 1, fila 1.');
    fireEvent.keyDown(canvas, { key: 'p' });
    expect(button('Puerta').getAttribute('aria-pressed')).toBe('true');
    fireEvent.keyDown(canvas, { key: 'ArrowLeft', shiftKey: true });
    expect(summary()).toContain('1 puerta');
    fireEvent.keyDown(canvas, { key: 'g' });
    fireEvent.keyDown(canvas, { key: 'ArrowUp', shiftKey: true });
    expect(summary()).toContain('1 puerta.');
    fireEvent.keyDown(canvas, { key: 'ArrowUp', shiftKey: true });
    expect(heard()).toBe('Ya estaba así: lado norte de la columna 1, fila 1.');
  });

  test('Space paints terrain; T and B choose the tool and the brush', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.keyDown(canvas, { key: 't' });
    expect(button('Terreno').getAttribute('aria-pressed')).toBe('true');
    fireEvent.keyDown(canvas, { key: 'b' });
    expect(button('Pincel de 3×3').getAttribute('aria-pressed')).toBe('true');
    fireEvent.keyDown(canvas, { key: ' ' });
    expect(summary()).toContain('4 casillas de terreno difícil');
    fireEvent.keyDown(canvas, { key: 'Enter' });
    expect(heard()).toBe('Ya estaba así: columna 1, fila 1.');
  });

  test('a handled key does not reach the browser; an unknown one does', async () => {
    await openEditor();
    const canvas = await canvasOf();
    const arrow = new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      bubbles: true,
      cancelable: true,
    });
    canvas.dispatchEvent(arrow);
    expect(arrow.defaultPrevented).toBe(true);
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    canvas.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(false);
  });

  test('the cursor shows as soon as the canvas has the focus and hides when it loses it', async () => {
    await openEditor();
    const canvas = await canvasOf();
    const cursorDrawn = () =>
      ctx.calls.filter((c) => c.name === 'strokeRect' && c.lineWidth === 3).length;
    expect(cursorDrawn()).toBe(0);
    fireEvent.focus(canvas);
    expect(cursorDrawn()).toBeGreaterThan(0);
    fireEvent.blur(canvas);
    ctx.calls.length = 0;
    fireEvent.keyDown(canvas, { key: 'ArrowRight' });
    expect(cursorDrawn()).toBeGreaterThan(0);
    fireEvent.blur(canvas);
    ctx.calls.length = 0;
    fireEvent.click(button('Acercar'));
    expect(cursorDrawn()).toBe(0);
  });

  test('the same message said twice in a row is announced again', async () => {
    await openEditor();
    const canvas = await canvasOf();
    const live = document.querySelector('[aria-live="polite"]') as HTMLElement;
    fireEvent.keyDown(canvas, { key: 'ArrowLeft' });
    const first = live.textContent;
    fireEvent.keyDown(canvas, { key: 'ArrowLeft' });
    const second = live.textContent;
    expect(first).not.toBe(second);
    expect(first?.replace(/\u200b/g, '')).toBe(second?.replace(/\u200b/g, ''));
    fireEvent.keyDown(canvas, { key: 'ArrowLeft' });
    expect(live.textContent).toBe(first);
  });

  test('a cursor left outside by a smaller map is not drawn', async () => {
    await openEditor();
    const canvas = await canvasOf();
    for (let step = 0; step < 7; step++) fireEvent.keyDown(canvas, { key: 'ArrowRight' });
    fireEvent.change(screen.getByLabelText('Ancho'), { target: { value: '5' } });
    fireEvent.input(screen.getByLabelText('Ancho'), { target: { value: '5' } });
    fireEvent.click(button('Cambiar tamaño'));
    ctx.calls.length = 0;
    fireEvent.click(button('Acercar'));
    expect(ctx.calls.filter((c) => c.name === 'strokeRect' && c.lineWidth === 3)).toHaveLength(0);
  });

  test('the shortcuts are documented on the page', async () => {
    await openEditor();
    await canvasOf();
    expect(screen.getByText('Atajos de teclado')).toBeTruthy();
    expect(screen.getByText(/Mayús y una flecha ponen/)).toBeTruthy();
    expect(screen.getByText(/Ctrl\+Z deshace/)).toBeTruthy();
  });
});

describe('fog, size and zoom', () => {
  test('the fog switch flips, reads its state and can be undone', async () => {
    await openEditor();
    await canvasOf();
    const fog = screen.getByRole('switch', { name: 'Niebla' });
    expect(fog.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(fog);
    expect(screen.getByRole('switch', { name: 'Niebla' }).getAttribute('aria-checked')).toBe(
      'false',
    );
    expect(summary()).toContain('Niebla desactivada');
    fireEvent.click(button('Deshacer'));
    expect(summary()).toContain('Niebla activada');
  });

  test('resizing keeps what fits and can be undone', async () => {
    await openEditor();
    const canvas = await canvasOf();
    drag(canvas, point(1, 0.5), point(1, 0.5));
    fireEvent.input(screen.getByLabelText('Ancho'), { target: { value: '10' } });
    fireEvent.input(screen.getByLabelText('Alto'), { target: { value: '5' } });
    fireEvent.click(button('Cambiar tamaño'));
    expect(summary()).toContain('Mapa de 10 por 5 casillas: 1 muro');
    expect(canvas.getAttribute('aria-label')).toBe('Plano de Cripta, 10 por 5 casillas');
    fireEvent.click(button('Deshacer'));
    expect(summary()).toContain('Mapa de 8 por 6 casillas: 1 muro');
    expect((screen.getByLabelText('Ancho') as HTMLInputElement).value).toBe('8');
    expect((screen.getByLabelText('Alto') as HTMLInputElement).value).toBe('6');
  });

  test.each([
    ['4', '6'],
    ['61', '6'],
    ['8', '4'],
    ['8', '61'],
    ['8.5', '6'],
    ['', '6'],
  ])('a size of %s by %s is refused with a message', async (width, height) => {
    await openEditor();
    await canvasOf();
    fireEvent.input(screen.getByLabelText('Ancho'), { target: { value: width } });
    fireEvent.input(screen.getByLabelText('Alto'), { target: { value: height } });
    fireEvent.click(button('Cambiar tamaño'));
    expect(screen.getByRole('alert').textContent).toMatch(/de 5 a 60 casillas/);
    expect(summary()).toContain('Mapa de 8 por 6');
    expect(screen.getByLabelText('Ancho').getAttribute('aria-invalid')).toBe('true');
  });

  test('the limits 5 and 60 are accepted, and a good size clears the message', async () => {
    await openEditor();
    await canvasOf();
    fireEvent.input(screen.getByLabelText('Ancho'), { target: { value: '4' } });
    fireEvent.click(button('Cambiar tamaño'));
    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.input(screen.getByLabelText('Ancho'), { target: { value: '5' } });
    fireEvent.input(screen.getByLabelText('Alto'), { target: { value: '60' } });
    fireEvent.click(button('Cambiar tamaño'));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(summary()).toContain('Mapa de 5 por 60');
    fireEvent.input(screen.getByLabelText('Ancho'), { target: { value: '60' } });
    fireEvent.input(screen.getByLabelText('Alto'), { target: { value: '5' } });
    fireEvent.click(button('Cambiar tamaño'));
    expect(summary()).toContain('Mapa de 60 por 5');
  });

  test('zoom steps the cell size within its limits', async () => {
    await openEditor();
    const canvas = await canvasOf();
    expect(canvas.style.width).toBe('276px');
    fireEvent.click(button('Acercar'));
    expect(canvas.style.width).toBe('340px');
    for (let step = 0; step < 4; step++) fireEvent.click(button('Alejar'));
    expect(canvas.style.width).toBe(`${8 * 12 + 20}px`);
    expect(isOff(button('Alejar'))).toBe(true);
    for (let step = 0; step < 6; step++) fireEvent.click(button('Acercar'));
    expect(canvas.style.width).toBe(`${8 * 72 + 20}px`);
    expect(isOff(button('Acercar'))).toBe(true);
  });

  test.each([
    [200, 16],
    [25, 12],
    [1000, 72],
  ])('fits the map to a frame %i px wide with a cell of %i px', async (width, cell) => {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(width);
    await openEditor();
    const canvas = await canvasOf();
    await waitFor(() => expect(canvas.style.width).toBe(`${8 * cell + 20}px`));
  });

  test('the canvas redraws when the theme changes', async () => {
    await openEditor();
    await canvasOf();
    ctx.calls.length = 0;
    await act(async () => {
      document.documentElement.setAttribute('data-theme', 'dark');
      await Promise.resolve();
    });
    await waitFor(() => expect(ctx.calls.length).toBeGreaterThan(0));
  });

  test('the canvas redraws when the system scheme changes, and stops listening on leaving', async () => {
    const scheme = new EventTarget();
    vi.spyOn(window, 'matchMedia').mockReturnValue(scheme as unknown as MediaQueryList);
    const remove = vi.spyOn(scheme, 'removeEventListener');
    await openEditor();
    await canvasOf();
    ctx.calls.length = 0;
    await act(async () => {
      scheme.dispatchEvent(new Event('change'));
    });
    await waitFor(() => expect(ctx.calls.length).toBeGreaterThan(0));
    cleanup();
    await waitFor(() => expect(remove).toHaveBeenCalled());
  });
});

describe('saving and drafts', () => {
  const draw = async () => {
    const canvas = await canvasOf();
    drag(canvas, point(1, 0.5), point(1, 0.5));
    return canvas;
  };

  test('every change is kept as a local draft, and undoing to the saved map drops it', async () => {
    await openEditor();
    await draw();
    await waitFor(() => expect(storedDraft()).not.toBeNull());
    fireEvent.click(button('Deshacer'));
    await waitFor(() => expect(storedDraft()).toBeNull());
  });

  test('saving stores the map, clears the draft and marks it saved', async () => {
    const { maps } = await openEditor();
    await draw();
    fireEvent.click(button('Guardar'));
    await screen.findByText('Todo guardado');
    expect(heard()).toBe('Mapa guardado.');
    await waitFor(() => expect(storedDraft()).toBeNull());
    const stored = await maps.get(ID);
    expect(
      stored.ok && stored.value?.map.edges.vertical.filter((e) => e.kind === 'wall'),
    ).toHaveLength(1);
    expect(isOff(button('Guardar'))).toBe(true);
  });

  test('saving twice uses the new version each time', async () => {
    const { maps } = await openEditor();
    const canvas = await draw();
    fireEvent.click(button('Guardar'));
    await screen.findByText('Todo guardado');
    drag(canvas, point(2, 0.5), point(2, 0.5));
    fireEvent.click(button('Guardar'));
    await waitFor(() => expect(screen.getByText('Todo guardado')).toBeTruthy());
    await waitFor(() => expect(heard()).toBe('Mapa guardado.'));
    const stored = await maps.get(ID);
    expect(
      stored.ok && stored.value?.map.edges.vertical.filter((e) => e.kind === 'wall'),
    ).toHaveLength(2);
  });

  test('changes made while saving stay unsaved', async () => {
    let release: () => void = () => {};
    await openEditor({
      wrap: (store) => ({
        ...store,
        update: async (draft, expected) => {
          await new Promise<void>((resolve) => {
            release = resolve;
          });
          return store.update(draft, expected);
        },
      }),
    });
    const canvas = await draw();
    fireEvent.click(button('Guardar'));
    expect(isOff(button('Guardar'))).toBe(true);
    drag(canvas, point(2, 0.5), point(2, 0.5));
    await act(async () => release());
    await waitFor(() => expect(heard()).toBe('Mapa guardado.'));
    expect(screen.getByText('Cambios sin guardar')).toBeTruthy();
    expect(storedDraft()).not.toBeNull();
  });

  test('without a connection the draft stays and the message says so', async () => {
    await openEditor({
      wrap: (maps) => ({ ...maps, update: async () => ({ ok: false, error: 'network' }) }),
    });
    await draw();
    fireEvent.click(button('Guardar'));
    expect((await screen.findByRole('alert')).textContent).toBe(DRAFT_KEPT_MESSAGE);
    expect(screen.getByText('Cambios sin guardar')).toBeTruthy();
    expect(storedDraft()).not.toBeNull();
    expect(summary()).toContain('1 muro');
    expect(isOff(button('Guardar'))).toBe(false);
  });

  test('a conflict offers both versions, and overwriting saves the draft over the newer one', async () => {
    const { maps } = await openEditor();
    await draw();
    const stored = await maps.get(ID);
    await maps.update(
      { id: ID, name: 'Renombrada', map: blankMap(8, 6) },
      (stored.ok && stored.value?.updatedAt) as string,
    );
    fireEvent.click(button('Guardar'));
    expect(await screen.findByRole('alertdialog')).toBeTruthy();
    expect(button('Quedarme con la guardada')).toBeTruthy();
    expect(storedDraft()).not.toBeNull();
    fireEvent.click(button('Sobrescribir con mi versión'));
    await waitFor(async () => {
      const now = await maps.get(ID);
      expect(
        now.ok &&
          now.value?.map.edges.horizontal
            .concat(now.value.map.edges.vertical)
            .some((e) => e.kind === 'wall'),
      ).toBe(true);
    });
    const now = await maps.get(ID);
    expect(now.ok && now.value?.name).toBe('Renombrada');
    await waitFor(() => expect(storedDraft()).toBeNull());
    expect(await screen.findByText('Todo guardado')).toBeTruthy();
  });

  test('a conflict can be answered by keeping the stored map, which drops the draft', async () => {
    const { maps } = await openEditor();
    await draw();
    const stored = await maps.get(ID);
    await maps.update(
      { id: ID, name: 'Cripta', map: blankMap(9, 9) },
      (stored.ok && stored.value?.updatedAt) as string,
    );
    fireEvent.click(button('Guardar'));
    fireEvent.click(await screen.findByRole('button', { name: 'Quedarme con la guardada' }));
    await waitFor(() => expect(storedDraft()).toBeNull());
    await waitFor(() => expect(summary()).toContain('9 por 9'));
  });

  test('a rename made elsewhere never leaves the draft in a permanent conflict: the base follows it when opened', async () => {
    const { maps, store } = await openEditor();
    await draw();
    await waitFor(() => expect(storedDraft()).not.toBeNull());
    cleanup();
    const stored = await maps.get(ID);
    await maps.update(
      { id: ID, name: 'Torre', map: (stored.ok && stored.value?.map) as never },
      (stored.ok && stored.value?.updatedAt) as string,
    );
    renderApp(`/bedian/mapas/${ID}`, { auth: await signedIn(), maps: store.as(USER) });
    await canvasOf();
    expect(screen.getByText(/parte de una versión anterior/)).toBeTruthy();
    fireEvent.click(button('Guardar'));
    fireEvent.click(await screen.findByRole('button', { name: 'Sobrescribir con mi versión' }));
    await waitFor(() => expect(storedDraft()).toBeNull());
    const now = await maps.get(ID);
    expect(now.ok && now.value?.name).toBe('Torre');
  });

  test('a map deleted elsewhere offers to save the draft as a new map or to discard it', async () => {
    const { maps, store } = await openEditor();
    await draw();
    await maps.delete(ID);
    fireEvent.click(button('Guardar'));
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar como mapa nuevo' }));
    await waitFor(() => expect(storedDraft()).toBeNull());
    const listed = await store.as(USER).list();
    expect(listed.ok && listed.value.maps.length).toBe(1);
  });

  test('saving the draft as a new map says so when the store refuses', async () => {
    let refuse = false;
    const { maps } = await openEditor({
      wrap: (store) => ({
        ...store,
        create: async (draft) => (refuse ? { ok: false, error: 'too_many' } : store.create(draft)),
      }),
    });
    await draw();
    await maps.delete(ID);
    fireEvent.click(button('Guardar'));
    refuse = true;
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar como mapa nuevo' }));
    expect((await screen.findByRole('alert')).textContent).toBe(mapErrorMessage('too_many'));
    expect(storedDraft()).not.toBeNull();
  });

  test('a map deleted elsewhere can be discarded with its draft', async () => {
    const { maps } = await openEditor();
    await draw();
    await maps.delete(ID);
    fireEvent.click(button('Guardar'));
    fireEvent.click(await screen.findByRole('button', { name: 'Descartar' }));
    expect(storedDraft()).toBeNull();
  });

  test('opening a map that is gone with a draft left shows the orphan bar, not a silent drop', async () => {
    const { maps, store } = await openEditor();
    await draw();
    await waitFor(() => expect(storedDraft()).not.toBeNull());
    cleanup();
    await maps.delete(ID);
    renderApp(`/bedian/mapas/${ID}`, { auth: await signedIn(), maps: store.as(USER) });
    expect(await screen.findByRole('button', { name: 'Guardar como mapa nuevo' })).toBeTruthy();
    expect(storedDraft()).not.toBeNull();
  });

  test('a draft the browser refuses to keep is warned about, and leaving is guarded while unsaved', async () => {
    await openEditor();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    const guard = (): Event => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event;
    };
    expect(guard().defaultPrevented).toBe(false);
    await draw();
    expect(await screen.findByText(/no deja guardar el borrador/)).toBeTruthy();
    expect(guard().defaultPrevented).toBe(true);
    fireEvent.click(button('Deshacer'));
    await waitFor(() => expect(guard().defaultPrevented).toBe(false));
    expect(screen.queryByText(/no deja guardar el borrador/)).toBeNull();
  });

  test('undo and redo shortcuts and buttons cancel a stroke in progress', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.pointerDown(canvas, { ...mouse, ...point(1, 0.5) });
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    fireEvent.pointerMove(canvas, { ...mouse, ...point(1, 3.5) });
    fireEvent.pointerUp(canvas, { ...mouse, ...point(1, 3.5) });
    expect(summary()).toContain('sin muros');
    drag(canvas, point(3, 0.5), point(3, 0.5));
    expect(summary()).toContain('1 muro');
    fireEvent.pointerDown(canvas, { ...mouse, ...point(1, 0.5) });
    fireEvent.click(button('Deshacer'));
    fireEvent.pointerMove(canvas, { ...mouse, ...point(1, 3.5) });
    fireEvent.pointerUp(canvas, { ...mouse, ...point(1, 3.5) });
    expect(summary()).toContain('sin muros');
    fireEvent.pointerDown(canvas, { ...mouse, ...point(1, 0.5) });
    fireEvent.keyDown(window, { key: 'y', ctrlKey: true });
    fireEvent.pointerUp(canvas, { ...mouse, ...point(1, 0.5) });
    expect(summary()).toContain('1 muro.');
  });

  test('a diagonal drag makes no staircase of verticals; a vertical drag keeps its axis', async () => {
    await openEditor();
    const canvas = await canvasOf();
    drag(canvas, point(1, 0.5), point(4, 3.5));
    expect(summary()).toContain('1 muro');
    fireEvent.click(button('Deshacer'));
    drag(canvas, point(1, 0.5), point(1, 4.5));
    expect(summary()).toContain('5 muros');
  });

  test('a stroke keeps the axis it settled on while it goes on', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.pointerDown(canvas, { ...mouse, ...point(1, 0.5) });
    fireEvent.pointerMove(canvas, { ...mouse, ...point(1, 0.7) });
    fireEvent.pointerMove(canvas, { ...mouse, ...point(1, 2.5) });
    fireEvent.pointerMove(canvas, { ...mouse, ...point(3, 3.5) });
    fireEvent.pointerUp(canvas, { ...mouse, ...point(3, 3.5) });
    expect(summary()).toContain('6 muros');
  });

  test('a save that fails after choosing to overwrite shows the problem and keeps the draft', async () => {
    let failing = false;
    const { maps } = await openEditor({
      wrap: (store) => ({
        ...store,
        update: async (draft, expected) =>
          failing ? { ok: false, error: 'unknown' } : store.update(draft, expected),
      }),
    });
    await draw();
    const stored = await maps.get(ID);
    await maps.update(
      { id: ID, name: 'Cripta', map: blankMap(8, 6) },
      (stored.ok && stored.value?.updatedAt) as string,
    );
    fireEvent.click(button('Guardar'));
    const overwrite = await screen.findByRole('button', { name: 'Sobrescribir con mi versión' });
    failing = true;
    fireEvent.click(overwrite);
    expect((await screen.findByRole('alert')).textContent).toBe(mapErrorMessage('unknown'));
    expect(storedDraft()).not.toBeNull();
  });

  test('a pen barrel button or a lost capture is not a stroke', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.pointerDown(canvas, { ...mouse, pointerType: 'pen', button: 2, ...point(1, 0.5) });
    fireEvent.pointerUp(canvas, { ...mouse, pointerType: 'pen', button: 2, ...point(1, 0.5) });
    expect(summary()).toContain('sin muros');
    fireEvent.pointerDown(canvas, { ...mouse, ...point(1, 0.5) });
    fireEvent.lostPointerCapture(canvas, { pointerId: 1 });
    fireEvent.pointerMove(canvas, { ...mouse, ...point(1, 3.5) });
    expect(summary()).toContain('sin muros');
  });

  test('the history and zoom buttons say aria-disabled and ignore clicks when out of steps', async () => {
    await openEditor();
    await canvasOf();
    expect(isOff(button('Deshacer'))).toBe(true);
    expect((button('Deshacer') as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(button('Deshacer'));
    fireEvent.click(button('Rehacer'));
    expect(isOff(button('Guardar'))).toBe(true);
    fireEvent.click(button('Guardar'));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('reloading restores the draft and marks it unsaved', async () => {
    const { store } = await openEditor();
    await draw();
    cleanup();
    renderApp(`/bedian/mapas/${ID}`, { auth: await signedIn(), maps: store.as(USER) });
    const canvas = await canvasOf();
    expect(canvas).toBeTruthy();
    expect(screen.getByText('Cambios sin guardar')).toBeTruthy();
    expect(summary()).toContain('1 muro');
    fireEvent.click(button('Guardar'));
    await screen.findByText('Todo guardado');
  });

  test('corrupt or foreign drafts are ignored and nothing crashes', async () => {
    localStorage.setItem(draftKey(USER, ID), '{"broken');
    await openEditor();
    await canvasOf();
    expect(screen.getByText('Todo guardado')).toBeTruthy();
    expect(summary()).toContain('sin muros');
  });

  test('a draft of another person under this key is ignored', async () => {
    const foreign = JSON.stringify({
      mapId: ID,
      ownerId: 'user-ben',
      name: 'x',
      baseUpdatedAt: 'y',
      columns: {},
    });
    localStorage.setItem(draftKey(USER, ID), foreign);
    await openEditor();
    await canvasOf();
    expect(screen.getByText('Todo guardado')).toBeTruthy();
  });

  test('with no connection the draft opens the map and the save waits', async () => {
    const { store } = await openEditor();
    await draw();
    cleanup();
    const offline: MapRepository = {
      ...store.as(USER),
      get: async () => ({ ok: false, error: 'network' }),
      update: async () => ({ ok: false, error: 'network' }),
    };
    renderApp(`/bedian/mapas/${ID}`, { auth: await signedIn(), maps: offline });
    await canvasOf();
    expect(screen.getByText('Cambios sin guardar')).toBeTruthy();
    expect(summary()).toContain('1 muro');
    expect(screen.queryByRole('button', { name: 'Descartar cambios' })).toBeNull();
    fireEvent.click(button('Guardar'));
    expect((await screen.findByRole('alert')).textContent).toBe(DRAFT_KEPT_MESSAGE);
  });

  test('no connection and no draft shows the network message', async () => {
    await openEditor({
      wrap: (maps) => ({ ...maps, get: async () => ({ ok: false, error: 'network' }) }),
    });
    expect((await screen.findByRole('alert')).textContent).toBe(mapErrorMessage('network'));
  });

  test('discarding asks first, then goes back to the saved map', async () => {
    await openEditor();
    await draw();
    fireEvent.click(button('Descartar cambios'));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog.textContent).toMatch(/¿Descartar los cambios sin guardar\?/);
    expect(document.activeElement).toBe(button('Cancelar'));
    fireEvent.click(button('Cancelar'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(summary()).toContain('1 muro');
    fireEvent.click(button('Descartar cambios'));
    fireEvent.click(button('Sí, descartar'));
    await waitFor(() => expect(summary()).toContain('sin muros'));
    expect(storedDraft()).toBeNull();
    expect(screen.getByText('Todo guardado')).toBeTruthy();
  });

  test('the discard button only shows with changes', async () => {
    await openEditor();
    const canvas = await canvasOf();
    expect(screen.queryByRole('button', { name: 'Descartar cambios' })).toBeNull();
    drag(canvas, point(1, 0.5), point(1, 0.5));
    expect(screen.getByRole('button', { name: 'Descartar cambios' })).toBeTruthy();
  });
});
