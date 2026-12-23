import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { UNCONFIGURED_MESSAGE } from '../../../src/application/auth/messages';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { placeToken } from '../../../src/application/board/editor/commands/tokens';
import {
  createDraftStore,
  draftKey,
  NEVER_SAVED,
} from '../../../src/application/board/editor/draftStore';
import type { MapRepository } from '../../../src/application/board/MapRepository';
import { DRAFT_KEPT_MESSAGE, mapErrorMessage } from '../../../src/application/board/messages';
import type { GridMap } from '../../../src/domain/board/GridMap';
import { createFakeAuth } from '../../fakes/fakeAuth';
import type { FakeCompendium } from '../../fakes/fakeCompendium';
import { createFakeMapStore } from '../../fakes/fakeMaps';
import { renderApp } from '../renderApp';
import { recordingContext } from './fakeContext';

const ID = '11111111-1111-4111-8111-111111111111';
const OTHER = '33333333-3333-4333-8333-333333333333';
const USER = 'user-ana@example.com';

let ctx = recordingContext();
const realMatchMedia = window.matchMedia.bind(window);

beforeEach(() => {
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) =>
    query.includes('reduced-motion')
      ? ({
          matches: false,
          addEventListener: () => {},
          removeEventListener: () => {},
        } as unknown as MediaQueryList)
      : realMatchMedia(query),
  );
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

type Setup = {
  wrap?(maps: MapRepository): MapRepository;
  id?: string;
  seed?: boolean;
  compendium?: FakeCompendium;
  map?: GridMap;
  query?: string;
};

async function openEditor({
  wrap,
  id = ID,
  seed = true,
  compendium: given,
  map = blankMap(8, 6),
  query = '',
}: Setup = {}) {
  const auth = await signedIn();
  const store = createFakeMapStore();
  const maps = store.as(USER);
  if (seed) await maps.create({ id: ID, name: 'Cripta', map });
  const repo = wrap ? wrap(maps) : maps;
  const { view, compendium } = renderApp(`/bedian/mapas/${id}${query}`, {
    auth,
    maps: repo,
    ...(given ? { compendium: given } : {}),
  });
  return { maps, store, repo, view, compendium };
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
const search = () => screen.findByRole('combobox', { name: 'Buscar monstruo' });
const monsters = () =>
  within(screen.getByRole('listbox', { name: 'Buscar monstruo' })).getAllByRole('option');
const option = (name: RegExp) =>
  within(screen.getByRole('listbox', { name: 'Buscar monstruo' })).getByRole('option', { name });
const heard = () =>
  (document.querySelector('[aria-live="polite"]')?.textContent ?? '').replace(/\u200b/g, '');
const isOff = (element: HTMLElement) => element.getAttribute('aria-disabled') === 'true';
const summary = () => document.getElementById('map-summary')?.textContent ?? '';
/** A field of the map's properties, opening their panel first if it is closed. */
const property = (name: string) => {
  if (!document.getElementById('map-properties')) {
    fireEvent.click(screen.getByRole('button', { name: 'Propiedades del mapa' }));
  }
  return name === 'Niebla'
    ? screen.getByRole('switch', { name })
    : (screen.getByLabelText(name) as HTMLInputElement);
};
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

  test('a map that does not exist says so', async () => {
    await openEditor({ id: OTHER });
    expect((await screen.findByRole('alert')).textContent).toBe(mapErrorMessage('not_found'));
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

describe('the way back', () => {
  const back = () => document.querySelector('.map-back') as HTMLAnchorElement;
  const CAMPAIGN = '00000000-0000-4000-8000-000000000001';

  test('goes back to the dossier that opened the map', async () => {
    await openEditor({ query: `?dosier=${CAMPAIGN}&lugar=pozo` });
    await canvasOf();
    expect(back().getAttribute('href')).toBe(`/bedian/campanas/${CAMPAIGN}/dosier?lugar=pozo`);
    expect(back().textContent).toBe('Dosier');
  });

  test('ignores a way back that is not a campaign', async () => {
    await openEditor({ query: '?dosier=https://example.com' });
    await canvasOf();
    expect(back().getAttribute('href')).toBe('/bedian/mapas');
    expect(back().textContent).toBe('Mapas');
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
    expect(canvas.width).toBe(1280);
    await waitFor(() => expect(ctx.calls.some((call) => call.name === 'stroke')).toBe(true));
  });

  test('on a dense screen the canvas has more pixels than it shows and is drawn scaled', async () => {
    vi.spyOn(window, 'devicePixelRatio', 'get').mockReturnValue(2);
    await openEditor();
    const canvas = await canvasOf();
    expect(canvas.width).toBe(2560);
    expect(canvas.height).toBe(1600);
    expect(canvas.style.width).toBe('1280px');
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

  test('Que se pueda encontrar puts a secret zone of difficulty 15 beside each secret door that has none', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Puerta secreta'));
    expect((button('Que se pueda encontrar') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/ya una zona que la deja encontrar/)).toBeTruthy();
    drag(canvas, point(3, 0.5), point(3, 0.5));
    drag(canvas, point(6, 3.5), point(6, 3.5));
    expect((button('Que se pueda encontrar') as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByText(/2 puertas secretas aún no se pueden encontrar/)).toBeTruthy();
    fireEvent.click(button('Que se pueda encontrar'));
    expect(
      stored().zones.map((z: { name: string; kind: string; dc: number; cells: number[] }) => [
        z.name,
        z.kind,
        z.dc,
        z.cells,
      ]),
    ).toEqual([
      ['Puerta secreta 1', 'secret', 15, [2, 3]],
      ['Puerta secreta 2', 'secret', 15, [29, 30]],
    ]);
    expect(heard()).toBe('Se han creado 2 zonas para encontrar las puertas secretas.');
    expect((button('Que se pueda encontrar') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(button('Deshacer'));
    expect(summary()).not.toContain('zona');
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

  test('the floor tool lays a material with its swatch, fills a room, and undoes as one step', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Suelo'));
    const palette = within(screen.getByRole('group', { name: 'Material del suelo' }));
    expect(palette.getAllByRole('button')).toHaveLength(15);
    expect(button('Piedra').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button('Barro'));
    drag(canvas, point(0.5, 0.5), point(0.5, 0.5));
    expect(summary()).toContain('1 casilla con suelo pintado');
    expect(summary()).toContain('1 casilla de terreno difícil');
    fireEvent.click(button('Pincel de 3×3'));
    drag(canvas, point(5.5, 3.5), point(6.5, 3.5));
    expect(summary()).toContain('13 casillas con suelo pintado');
    fireEvent.click(button('Rellenar zona'));
    expect(button('Pincel de 3×3').getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(button('Pincel de 1 casilla'));
    expect(button('Pincel de 3×3').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button('Hierba'));
    drag(canvas, point(2.5, 2.5), point(4.5, 4.5));
    expect(summary()).toContain('48 casillas con suelo pintado');
    fireEvent.click(button('Deshacer'));
    expect(summary()).toContain('13 casillas con suelo pintado');
    fireEvent.click(button('Sin material'));
    fireEvent.click(button('Pincel'));
    fireEvent.click(button('Pincel de 1 casilla'));
    drag(canvas, point(0.5, 0.5), point(0.5, 0.5));
    expect(summary()).toContain('12 casillas con suelo pintado');
  });

  test('the ambience tool paints cells with a kind and strength, erases only the kind in hand, and undoes as one step', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      () =>
        ({
          matches: true,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList,
    );
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Ambiente'));
    expect(button('Agua que brilla').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button('Lluvia'));
    fireEvent.click(button('Intensa'));
    expect(button('Intensa').getAttribute('aria-pressed')).toBe('true');
    drag(canvas, point(1.5, 1.5), point(3.5, 1.5));
    expect(screen.getByText('Cambios sin guardar')).toBeTruthy();
    fireEvent.click(button('Niebla que deriva'));
    fireEvent.click(button('Pincel de 3×3'));
    drag(canvas, point(2.5, 1.5), point(2.5, 1.5));
    fireEvent.click(button('Quitar casillas'));
    expect(button('Intensa').getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(button('Suave'));
    expect(button('Intensa').getAttribute('aria-pressed')).toBe('true');
    drag(canvas, point(2.5, 1.5), point(2.5, 1.5));
    fireEvent.click(button('Pintar casillas'));
    fireEvent.click(button('Media'));
    expect(button('Media').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button('Pincel de 1 casilla'));
    fireEvent.click(button('Deshacer'));
    fireEvent.click(button('Deshacer'));
    fireEvent.click(button('Deshacer'));
    expect(screen.getByText('Todo guardado')).toBeTruthy();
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
    const touch = (pointerId: number) => ({ pointerType: 'touch', button: 0, pointerId });
    fireEvent.pointerDown(canvas, { ...touch(1), ...point(2, 1.5) });
    expect(summary()).toContain('1 muro');
    fireEvent.pointerDown(canvas, { ...touch(2), clientX: 200, clientY: 100 });
    expect(summary()).toContain('sin muros');
    ctx.calls.length = 0;
    fireEvent.pointerMove(canvas, { ...touch(1), clientX: 104, clientY: 78 });
    await waitFor(() => expect(ctx.calls.some((c) => c.name === 'drawImage')).toBe(true));
    const moved = ctx.calls
      .filter((c) => c.name === 'drawImage')
      .at(-1)
      ?.args.slice(1, 3);
    expect(moved).not.toEqual([10, 10]);
    fireEvent.pointerUp(canvas, { ...touch(2) });
    fireEvent.pointerMove(canvas, { ...touch(1), ...point(2, 2.5) });
    fireEvent.pointerUp(canvas, { ...touch(1) });
    expect(summary()).toContain('sin muros');
    expect(isOff(button('Deshacer'))).toBe(true);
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
    const field = property('Ancho');
    fireEvent.keyDown(field, { key: 'z', ctrlKey: true });
    expect(summary()).toContain('2 muros');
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
    expect(summary()).not.toContain('terreno difícil');
    fireEvent.keyUp(canvas, { key: ' ' });
    expect(summary()).toContain('4 casillas de terreno difícil');
    fireEvent.keyDown(canvas, { key: 'Enter' });
    expect(heard()).toBe('Ya estaba así: columna 1, fila 1.');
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

  test('the shortcuts are in a panel opened from the bar or with ?, which gives the focus back on closing', async () => {
    await openEditor();
    const canvas = await canvasOf();
    const help = button('Atajos de teclado');
    expect(help.getAttribute('aria-expanded')).toBe('false');
    expect(help.getAttribute('aria-controls')).toBeNull();
    fireEvent.click(help);
    const panel = screen.getByRole('dialog', { name: 'Atajos de teclado' });
    expect(help.getAttribute('aria-expanded')).toBe('true');
    expect(help.getAttribute('aria-controls')).toBe(panel.id);
    expect(document.activeElement).toBe(within(panel).getByRole('heading'));
    const table = (caption: string) => within(panel).getByRole('table', { name: caption });
    expect(
      within(table('Muros, puertas, ventanas y formas')).getByText(/Pone la herramienta/),
    ).toBeTruthy();
    const undoRow = within(table('Historial')).getByRole('row', { name: /Deshace/ });
    expect(undoRow.querySelectorAll('kbd')).toHaveLength(2);
    expect(within(table('El plano')).getByText('arrastrar')).toBeTruthy();
    expect(within(panel).getAllByRole('table')).toHaveLength(6);
    fireEvent.click(help);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(help);

    fireEvent.keyDown(canvas, { key: '?' });
    const again = screen.getByRole('dialog', { name: 'Atajos de teclado' });
    fireEvent.keyDown(within(again).getByRole('heading'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(help);
  });
});

describe('fog, size and zoom', () => {
  test('the fog switch flips, reads its state and can be undone', async () => {
    await openEditor();
    await canvasOf();
    const fog = property('Niebla');
    expect(fog.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(fog);
    expect(property('Niebla').getAttribute('aria-checked')).toBe('false');
    expect(summary()).toContain('Niebla desactivada');
    fireEvent.click(button('Deshacer'));
    expect(summary()).toContain('Niebla activada');
  });

  test('offers the three ambient lights, each with what it means for sight', async () => {
    await openEditor();
    await canvasOf();
    property('Niebla');
    const offered = () =>
      screen
        .getAllByRole('button')
        .filter((candidate) => candidate.closest('.ambient-light'))
        .map((candidate) => [candidate.textContent, candidate.getAttribute('aria-pressed')]);
    expect(offered()).toStrictEqual([
      ['Oscuridad solo se ve con luces', 'false'],
      ['Penumbra se ve lo que hay a la vista', 'true'],
      ['Luz plena todo iluminado', 'false'],
    ]);
    fireEvent.click(button(/^Oscuridad/));
    expect(offered().map(([, pressed]) => pressed)).toStrictEqual(['true', 'false', 'false']);
  });

  test('resizing keeps what fits and can be undone', async () => {
    await openEditor();
    const canvas = await canvasOf();
    drag(canvas, point(1, 0.5), point(1, 0.5));
    fireEvent.input(property('Ancho'), { target: { value: '10' } });
    fireEvent.input(property('Alto'), { target: { value: '5' } });
    fireEvent.click(button('Cambiar tamaño'));
    expect(summary()).toContain('Mapa de 10 por 5 casillas: 1 muro');
    expect(canvas.getAttribute('aria-label')).toBe('Plano de Cripta, 10 por 5 casillas');
    fireEvent.click(button('Deshacer'));
    expect(summary()).toContain('Mapa de 8 por 6 casillas: 1 muro');
    expect((property('Ancho') as HTMLInputElement).value).toBe('8');
    expect((property('Alto') as HTMLInputElement).value).toBe('6');
  });

  test.each([
    ['4', '6'],
    ['61', '6'],
  ])('a size of %s by %s is refused with a message', async (width, height) => {
    await openEditor();
    await canvasOf();
    fireEvent.input(property('Ancho'), { target: { value: width } });
    fireEvent.input(property('Alto'), { target: { value: height } });
    fireEvent.click(button('Cambiar tamaño'));
    expect(screen.getByRole('alert').textContent).toMatch(/de 5 a 60 casillas/);
    expect(summary()).toContain('Mapa de 8 por 6');
    expect(property('Ancho').getAttribute('aria-invalid')).toBe('true');
  });

  test('zoom steps the cell size within its limits and shows it as a percentage', async () => {
    await openEditor();
    await canvasOf();
    const readout = () => screen.getByRole('status', { name: 'Zoom' }).textContent;
    expect(readout()).toBe('100 %');
    fireEvent.click(button('Acercar'));
    expect(readout()).toBe('125 %');
    for (let step = 0; step < 6; step++) fireEvent.click(button('Alejar'));
    expect(readout()).toBe('38 %');
    expect(isOff(button('Alejar'))).toBe(true);
    fireEvent.click(button('Alejar'));
    expect(readout()).toBe('38 %');
    for (let step = 0; step < 9; step++) fireEvent.click(button('Acercar'));
    expect(readout()).toBe('225 %');
    expect(isOff(button('Acercar'))).toBe(true);
    fireEvent.click(button('Acercar'));
    expect(readout()).toBe('225 %');
    fireEvent.click(button('Alejar'));
    fireEvent.click(button('Ajustar'));
    expect(readout()).toBe('225 %');
  });

  test.each([
    [200, 59],
    [1000, 225],
  ])('fits the map to a frame %i px wide: %i %', async (width, percent) => {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(width);
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
    await openEditor();
    await canvasOf();
    await waitFor(() =>
      expect(screen.getByRole('status', { name: 'Zoom' }).textContent).toBe(`${percent} %`),
    );
  });

  test.each([
    ['down the left', { right: 80, top: 100, width: 60, height: 180 }, '78 %'],
    ['along the bottom', { right: 300, top: 250, width: 300, height: 50 }, '53 %'],
  ])('fitting leaves clear the top bar and the rail %s', async (_, rail, percent) => {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(400);
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(300);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      if (this.classList.contains('map-topbar')) return { bottom: 100 } as DOMRect;
      if (this.classList.contains('map-rail')) return rail as DOMRect;
      return { top: 0, left: 0, bottom: 300, right: 400 } as DOMRect;
    });
    await openEditor();
    await canvasOf();
    await waitFor(() =>
      expect(screen.getByRole('status', { name: 'Zoom' }).textContent).toBe(percent),
    );
    fireEvent.click(button('Acercar'));
    fireEvent.click(button('Ajustar'));
    expect(screen.getByRole('status', { name: 'Zoom' }).textContent).toBe(percent);
  });

  test('only the tools with options fly them out; the status line says what the tool does', async () => {
    await openEditor();
    await canvasOf();
    const options = () => document.querySelector('.map-options') as HTMLElement | null;
    const status = () => document.getElementById('map-tool-hint') as HTMLElement;
    for (const name of ['Elegir', 'Muro', 'Ventana', 'Goma']) {
      fireEvent.click(button(name));
      expect(options(), name).toBeNull();
      expect(status().textContent).toMatch(new RegExp(`^${name} `));
    }
    for (const name of ['Puerta', 'Terreno', 'Suelo', 'Zona', 'Luz', 'Ficha', 'Ambiente']) {
      fireEvent.click(button(name));
      expect(options()?.getAttribute('aria-label')).toBe(`Opciones de ${name.toLowerCase()}`);
    }
    fireEvent.click(button('Ficha'));
    const pressed = button('Ficha');
    expect(pressed.getAttribute('aria-describedby')).toBe('map-tool-hint');
    expect(pressed.getAttribute('data-hint')).toBe('Toca una casilla para poner la ficha.');
    expect(button('Muro').getAttribute('aria-describedby')).toBeNull();
  });

  test('Guardar is a quiet word while everything is saved, and the button once there are changes', async () => {
    await openEditor();
    const canvas = await canvasOf();
    expect(button('Guardar').className).toBe('tool tool-quiet');
    drag(canvas, point(1, 0.5), point(1, 0.5));
    expect(button('Guardar').className).toBe('tool tool-primary');
  });

  test('below a tablet the zoom folds into a menu, which Escape or a press outside close', async () => {
    await openEditor();
    await canvasOf();
    const toggle = button('Zoom');
    const menu = screen.getByRole('group', { name: 'Zoom' });
    expect(toggle.getAttribute('aria-controls')).toBe(menu.id);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.keyDown(button('Acercar'), { key: 'Escape' });
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(menu.getAttribute('data-open')).toBe('true');
    fireEvent.keyDown(button('Acercar'), { key: 'Enter' });
    fireEvent.pointerDown(button('Acercar'));
    expect(menu.getAttribute('data-open')).toBe('true');
    fireEvent.keyDown(button('Acercar'), { key: 'Escape' });
    expect(menu.getAttribute('data-open')).toBeNull();
    expect(document.activeElement).toBe(toggle);
    fireEvent.click(toggle);
    fireEvent.pointerDown(document.body);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  describe('the inspector and the fit', () => {
    const roomy = (inspector: Partial<DOMRect>, status: Partial<DOMRect> = { height: 0 }) => {
      vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(1000);
      vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: Element,
      ) {
        const is = (name: string) => this.classList.contains(name);
        if (is('map-topbar')) return { bottom: 60 } as DOMRect;
        if (is('map-rail')) return { right: 60, top: 70, width: 50, height: 400 } as DOMRect;
        if (is('map-status')) return status as DOMRect;
        if (is('inspector')) {
          return (this.hasAttribute('data-empty') ? { width: 0 } : inspector) as DOMRect;
        }
        return { top: 0, left: 0, bottom: 600, right: 1000, width: 1000, height: 600 } as DOMRect;
      });
    };
    const withToken = placeToken(blankMap(30, 20), {
      id: 't',
      x: 0,
      y: 0,
      category: 'medium',
      label: 'Orco',
      kind: 'monster',
      side: 'foe',
      hidden: false,
      monsterId: null,
    });
    const zoom = () => screen.getByRole('status', { name: 'Zoom' }).textContent;
    const pick = (canvas: HTMLElement) => {
      fireEvent.keyDown(canvas, { key: 'e' });
      fireEvent.keyDown(canvas, { key: 'Enter' });
    };

    test.each([
      ['docked on the right', { left: 700, top: 70, width: 300 }, '75 %', '59 %'],
      ['as a sheet along the bottom', { left: 0, top: 400, width: 1000 }, '75 %', '44 %'],
    ])(
      'a fitted plan is fitted again when the inspector opens %s, and back when it closes',
      async (_, rect, wide, narrow) => {
        roomy(rect);
        await openEditor({ map: withToken });
        const canvas = await canvasOf();
        await waitFor(() => expect(zoom()).toBe(wide));
        pick(canvas);
        expect(inspector().getAttribute('data-empty')).toBeNull();
        expect(zoom()).toBe(narrow);
        fireEvent.keyDown(canvas, { key: 'Escape' });
        expect(zoom()).toBe(wide);
      },
    );

    test('a plan that has been zoomed into stays as it is', async () => {
      roomy({ left: 700, top: 70, width: 300 });
      await openEditor({ map: withToken });
      const canvas = await canvasOf();
      await waitFor(() => expect(zoom()).toBe('75 %'));
      fireEvent.click(button('Acercar'));
      const zoomed = zoom();
      pick(canvas);
      expect(zoom()).toBe(zoomed);
    });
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
});

/** The middle of a cell at the default zoom. */
const cell = (column: number, row: number) => point(column + 0.5, row + 0.5);
const tap = (canvas: HTMLElement, column: number, row: number) =>
  drag(canvas, cell(column, row), cell(column, row));
const field = (name: string | RegExp) => screen.getByLabelText(name) as HTMLInputElement;
const inspector = () => screen.getByRole('complementary', { name: 'Inspector' });
const choices = (name: string) => within(inspector()).getByRole('group', { name });
const choose = (group: string, name: string | RegExp) =>
  fireEvent.click(within(choices(group)).getByRole('button', { name }));
const chosen = (group: string) =>
  within(choices(group)).getByRole('button', { pressed: true }).textContent;
const stored = () => JSON.parse(storedDraft() as string).columns.data;

describe('zones', () => {
  test('dragging with the zone tool paints one zone and opens it in the inspector', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Zona'));
    drag(canvas, cell(1, 1), cell(3, 1));
    expect(summary()).toContain('1 zona');
    expect(stored().zones).toStrictEqual([
      {
        id: expect.any(String),
        kind: 'trap',
        name: 'Trampa 1',
        dc: null,
        skillId: null,
        cells: [9, 10, 11],
      },
    ]);
    expect(heard()).toBe('Zona nueva: escribe su nombre.');
    expect(screen.getByRole('heading', { level: 2, name: 'Zona' })).toBeTruthy();
    expect(field('Nombre').value).toBe('Trampa 1');
    expect(document.activeElement).toBe(field('Nombre'));
    expect(field('Nombre').selectionStart).toBe(0);
    expect(field('Nombre').selectionEnd).toBe('Trampa 1'.length);
    expect(button('Zona').getAttribute('aria-pressed')).toBe('true');
    expect(inspector().getAttribute('data-empty')).toBeNull();
  });

  test('a second stroke adds to the selected zone; Zona nueva starts another', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Zona'));
    expect(screen.getByText(/Arrastra para pintar casillas/)).toBeTruthy();
    drag(canvas, cell(0, 0), cell(1, 0));
    expect(screen.getByText(/Se pinta sobre «Trampa 1»/)).toBeTruthy();
    (document.activeElement as HTMLElement).blur();
    drag(canvas, cell(0, 2), cell(1, 2));
    expect(heard()).toBe('Casilla añadida a «Trampa 1».');
    expect(document.activeElement).not.toBe(field('Nombre'));
    expect(stored().zones).toHaveLength(1);
    expect(stored().zones[0].cells).toEqual([0, 1, 16, 17]);
    fireEvent.click(button('Secreto'.length ? /Secreto/ : 'x'));
    fireEvent.click(button('Zona nueva'));
    expect(screen.getByText(/Arrastra para pintar casillas/)).toBeTruthy();
    drag(canvas, cell(5, 5), cell(5, 5));
    expect(heard()).toBe('Zona nueva: escribe su nombre.');
    expect(document.activeElement).toBe(field('Nombre'));
    expect(stored().zones.map((z: { name: string; kind: string }) => [z.name, z.kind])).toEqual([
      ['Trampa 1', 'trap'],
      ['Secreto 1', 'secret'],
    ]);
  });

  test('Quitar casillas takes cells from the selected zone and the last one deletes it', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Zona'));
    drag(canvas, cell(0, 0), cell(1, 0));
    fireEvent.click(button('Quitar casillas'));
    expect(button('Quitar casillas').getAttribute('aria-pressed')).toBe('true');
    tap(canvas, 1, 0);
    expect(stored().zones[0].cells).toEqual([0]);
    tap(canvas, 0, 0);
    expect(summary()).not.toContain('zona');
    expect(heard()).toBe('Se ha borrado la zona «Trampa 1»: se quedó sin casillas.');
    expect(inspector().getAttribute('data-empty')).toBe('true');
  });

  test('the inspector edits the kind, name, check and passive skill of the zone from the profile', async () => {
    const { compendium } = await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Zona'));
    tap(canvas, 2, 2);
    await waitFor(() => expect(compendium.calls).toContain('skills'));
    fireEvent.change(field('Tipo'), { target: { value: 'secret' } });
    fireEvent.change(field('Nombre'), { target: { value: 'Puerta falsa' } });
    fireEvent.change(field(/^CD/), { target: { value: '15' } });
    await waitFor(() => expect(screen.getByRole('option', { name: 'Percepción' })).toBeTruthy());
    fireEvent.change(field('Habilidad pasiva'), { target: { value: 'perception' } });
    expect(stored().zones[0]).toMatchObject({
      kind: 'secret',
      name: 'Puerta falsa',
      dc: 15,
      skillId: 'perception',
    });
    fireEvent.change(field('Habilidad pasiva'), { target: { value: '' } });
    fireEvent.change(field(/^CD/), { target: { value: '' } });
    expect(stored().zones[0]).toMatchObject({ dc: null, skillId: null });
  });

  describe('the clue of a zone', () => {
    const select = async (kind: string) => {
      const { compendium } = await openEditor();
      const canvas = await canvasOf();
      fireEvent.click(button('Zona'));
      tap(canvas, 2, 2);
      await waitFor(() => expect(compendium.calls).toContain('skills'));
      fireEvent.change(field('Tipo'), { target: { value: kind } });
    };
    const say = (words: string) =>
      fireEvent.change(field(/^Palabras/), { target: { value: words } });

    test('is written with the words, and the sense and distance the person chose, beside the difficulty', async () => {
      await select('secret');
      expect(stored().zones[0]).not.toHaveProperty('clue');
      expect(screen.getByText(/Hay que ver el sitio/)).toBeTruthy();
      expect(screen.getByText(/hasta 2 casillas de la zona, en línea recta \(3 m\)/)).toBeTruthy();
      say('  Un olor a humo  ');
      expect(stored().zones[0].clue).toStrictEqual({
        text: 'Un olor a humo',
        sense: 'sight',
        feet: 10,
      });
      fireEvent.click(button('Olfato'));
      fireEvent.change(field('Distancia (metros)'), { target: { value: '9' } });
      expect(stored().zones[0].clue).toStrictEqual({
        text: 'Un olor a humo',
        sense: 'smell',
        feet: 30,
      });
      expect(screen.getByText(/Se huele con luz o sin ella/)).toBeTruthy();
      expect(screen.getByText(/hasta 6 casillas/)).toBeTruthy();
      fireEvent.click(button('Oído'));
      expect(stored().zones[0].clue.sense).toBe('sound');
    });

    test('is for a trap and a secret, and goes with the zone when it becomes a trigger or an area', async () => {
      await select('secret');
      say('Un arañazo');
      fireEvent.change(field('Tipo'), { target: { value: 'trigger' } });
      expect(screen.queryByText('Pista al notarlo')).toBeNull();
      expect(stored().zones[0]).not.toHaveProperty('clue');
      fireEvent.change(field('Tipo'), { target: { value: 'trap' } });
      expect(field(/^Palabras/).value).toBe('');
    });
  });

  describe('the trap of a zone', () => {
    const select = async (kind = 'trap') => {
      const { compendium } = await openEditor();
      const canvas = await canvasOf();
      fireEvent.click(button('Zona'));
      tap(canvas, 2, 2);
      await waitFor(() => expect(compendium.calls).toContain('skills'));
      fireEvent.change(field('Tipo'), { target: { value: kind } });
    };

    test('is for a trap only, and goes with the zone when it becomes something else', async () => {
      await select('secret');
      expect(screen.queryByText('Al pisarla')).toBeNull();
      fireEvent.change(field('Tipo'), { target: { value: 'trap' } });
      fireEvent.change(field('Qué pasa'), { target: { value: 'custom' } });
      fireEvent.change(field('Tipo'), { target: { value: 'area' } });
      expect(stored().zones[0]).not.toHaveProperty('trap');
      expect(screen.queryByText('Al pisarla')).toBeNull();
    });

    test('is one of the SRD with a pick, which fills in the name, the check and what it does', async () => {
      await select();
      fireEvent.change(field('Qué pasa'), { target: { value: 'collapsing-roof' } });
      expect(stored().zones[0]).toMatchObject({
        name: 'Techo que se derrumba',
        dc: 11,
        skillId: 'perception',
        trap: {
          abilityId: 'dex',
          dc: 13,
          damage: '2d10',
          damageTypeId: 'bludgeoning',
          halfOnSuccess: true,
          conditionId: null,
          rearms: false,
        },
      });
      expect(field('Qué pasa').value).toBe('collapsing-roof');
      expect(field('Salvación').value).toBe('dex');
      expect(field('CD de la salvación').value).toBe('13');
      expect(field(/^Daño/).value).toBe('2d10');
      fireEvent.change(field('Qué pasa'), { target: { value: 'falling-net' } });
      expect(stored().zones[0].trap).toMatchObject({
        dc: 10,
        damage: null,
        conditionId: 'restrained',
      });
      expect(screen.queryByLabelText('Tipo de daño')).toBeNull();
    });

    test('is made by hand from a Dexterity save and 1d6, and every field changes what it does', async () => {
      await select();
      fireEvent.change(field('Qué pasa'), { target: { value: 'custom' } });
      expect(stored().zones[0].trap).toStrictEqual({
        abilityId: 'dex',
        dc: 12,
        damage: '1d6',
        damageTypeId: 'bludgeoning',
        halfOnSuccess: true,
        conditionId: null,
        rearms: false,
      });
      fireEvent.change(field('Salvación'), { target: { value: 'con' } });
      fireEvent.change(field('CD de la salvación'), { target: { value: '18' } });
      fireEvent.change(field(/^Daño/), { target: { value: ' 3d8 ' } });
      fireEvent.change(field('Tipo de daño'), { target: { value: 'acid' } });
      fireEvent.click(screen.getByLabelText('La mitad del daño si la supera'));
      fireEvent.change(field('Condición si falla'), { target: { value: 'poisoned' } });
      fireEvent.click(screen.getByLabelText('Se rearma sola'));
      expect(stored().zones[0].trap).toStrictEqual({
        abilityId: 'con',
        dc: 18,
        damage: '3d8',
        damageTypeId: 'acid',
        halfOnSuccess: false,
        conditionId: 'poisoned',
        rearms: true,
      });
      fireEvent.change(field('Condición si falla'), { target: { value: '' } });
      expect(stored().zones[0].trap.conditionId).toBeNull();
    });

    test('says so when the map would not take the damage, and keeps what it had', async () => {
      await select();
      fireEvent.change(field('Qué pasa'), { target: { value: 'custom' } });
      fireEvent.change(field(/^Daño/), { target: { value: 'mucho' } });
      expect(screen.getByRole('alert').textContent).toBe(
        'La zona no acepta eso y sigue como estaba.',
      );
      expect(stored().zones[0].trap.damage).toBe('1d6');
      fireEvent.change(field(/^Daño/), { target: { value: '2d6' } });
      expect(screen.queryByRole('alert')).toBeNull();
    });
  });
});

describe('lights', () => {
  test('a tap places the chosen preset, picks it and shows it in the inspector', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Luz'));
    expect(button('Antorcha 6/6 m').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText(/Brillante y tenue, en metros\./)).toBeTruthy();
    fireEvent.click(button('Linterna 9/9 m'));
    tap(canvas, 3, 2);
    expect(summary()).toContain('1 luz');
    expect(stored().lights).toStrictEqual([
      {
        id: expect.any(String),
        x: 3,
        y: 2,
        brightFeet: 30,
        dimFeet: 30,
        color: '#ffd27a',
        flicker: 'none',
        tokenId: null,
      },
    ]);
    expect(screen.getByRole('heading', { level: 2, name: 'Luz' })).toBeTruthy();
    expect(field('Luz brillante (metros)').value).toBe('9');
    expect(heard()).toBe('Se ha puesto «Linterna» en la casilla.');
  });

  test('a second tap on the same cell picks the light instead of stacking another', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Luz'));
    tap(canvas, 3, 2);
    fireEvent.click(button('Cerrar'));
    expect(inspector().getAttribute('data-empty')).toBe('true');
    tap(canvas, 3, 2);
    expect(stored().lights).toHaveLength(1);
    expect(heard()).toBe('Luz elegida.');
    expect(inspector().getAttribute('data-empty')).toBeNull();
  });

  test('radius, colour, flicker and the SRD values are edited in the inspector', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Luz'));
    tap(canvas, 1, 1);
    fireEvent.change(field('Luz brillante (metros)'), { target: { value: '0' } });
    fireEvent.change(field('Luz tenue (metros)'), { target: { value: '13.5' } });
    fireEvent.change(field('Color'), { target: { value: '#00ff00' } });
    fireEvent.change(field('Parpadeo'), { target: { value: 'magic' } });
    expect(stored().lights[0]).toMatchObject({
      brightFeet: 0,
      dimFeet: 45,
      color: '#00ff00',
      flicker: 'magic',
    });
    fireEvent.click(within(inspector()).getByRole('button', { name: 'Vela 1,5/1,5 m' }));
    expect(stored().lights[0]).toMatchObject({ brightFeet: 5, dimFeet: 5, flicker: 'torch' });
    fireEvent.change(field('Luz brillante (metros)'), { target: { value: '-1.5' } });
    expect(screen.getByText('Un múltiplo de 1,5 m de 0 a 300 m.')).toBeTruthy();
    fireEvent.change(field('Luz brillante (metros)'), { target: { value: '2' } });
    expect(screen.getByText('Un múltiplo de 1,5 m de 0 a 300 m.')).toBeTruthy();
    fireEvent.change(field('Luz brillante (metros)'), { target: { value: '301.5' } });
    expect(screen.getByText('Un múltiplo de 1,5 m de 0 a 300 m.')).toBeTruthy();
    expect(stored().lights[0].brightFeet).toBe(5);
    expect(field('Luz brillante (metros)').getAttribute('aria-invalid')).toBe('true');
  });
});

describe('tokens', () => {
  const generic = (name: string) => {
    fireEvent.click(button('Ficha'));
    fireEvent.input(field('Nombre de la ficha'), { target: { value: name } });
  };

  test('a generic token takes the name, size and side chosen and is picked once placed', async () => {
    await openEditor();
    const canvas = await canvasOf();
    generic('Guardia');
    expect(
      screen.getByText('Se pondrá «Guardia», mediano, en la casilla que toques.'),
    ).toBeTruthy();
    fireEvent.change(field('Tamaño de la ficha nueva'), { target: { value: 'large' } });
    fireEvent.change(field('Bando de la ficha nueva'), { target: { value: 'neutral' } });
    fireEvent.click(screen.getByLabelText('Ficha nueva oculta para el grupo'));
    tap(canvas, 2, 2);
    expect(summary()).toContain('1 ficha');
    expect(stored().tokens).toStrictEqual([
      {
        id: expect.any(String),
        x: 2,
        y: 2,
        size: 2,
        category: 'large',
        label: 'Guardia',
        kind: 'npc',
        side: 'neutral',
        hidden: true,
        monsterId: null,
        ownerId: null,
      },
    ]);
    expect(heard()).toBe('Se ha puesto «Guardia», grande, en la casilla.');
    expect(screen.getByRole('heading', { level: 2, name: 'Ficha' })).toBeTruthy();
  });

  test('a token that does not fit says why, off the map and on another token', async () => {
    await openEditor();
    const canvas = await canvasOf();
    generic('Ogro');
    fireEvent.change(field('Tamaño de la ficha nueva'), { target: { value: 'large' } });
    tap(canvas, 7, 5);
    expect(heard()).toBe('Ahí no cabe: se sale del plano.');
    expect(summary()).not.toContain('ficha');
    tap(canvas, 6, 4);
    expect(summary()).toContain('1 ficha');
    tap(canvas, 5, 3);
    expect(heard()).toBe('Ahí no cabe: ya hay otra ficha.');
    expect(stored().tokens).toHaveLength(1);
  });

  test('picking a monster takes its name and size; the list is searchable', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Ficha'));
    fireEvent.click(button('Del bestiario'));
    const box = await search();
    fireEvent.focus(box);
    expect(monsters()).toHaveLength(5);
    fireEvent.input(box, { target: { value: 'DRAGON' } });
    expect(monsters().map((o) => o.textContent)).toHaveLength(1);
    fireEvent.click(option(/Dragón rojo adulto/));
    expect((box as HTMLInputElement).value).toBe('Dragón rojo adulto');
    fireEvent.keyDown(box, { key: 'ArrowDown' });
    expect(option(/Dragón rojo adulto/).getAttribute('aria-selected')).toBe('true');
    expect(field('Tamaño de la ficha nueva').value).toBe('huge');
    tap(canvas, 1, 1);
    expect(stored().tokens[0]).toMatchObject({
      label: 'Dragón rojo adulto',
      size: 3,
      kind: 'monster',
      side: 'foe',
    });
  });

  test('a monster is picked from the keyboard', async () => {
    await openEditor();
    await canvasOf();
    fireEvent.click(button('Ficha'));
    fireEvent.click(button('Del bestiario'));
    const box = await search();
    fireEvent.input(box, { target: { value: 'gob' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(field('Tamaño de la ficha nueva').value).toBe('small');
    expect(screen.getByText(/Se pondrá «Goblin»/)).toBeTruthy();
  });

  test('a bestiary that does not load can be tried again', async () => {
    const { compendium } = await openEditor();
    await canvasOf();
    compendium.failNext('monsters');
    fireEvent.click(button('Ficha'));
    fireEvent.click(button('Del bestiario'));
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /Los cuervos mensajeros no llegan/,
    );
    fireEvent.click(button('Reintentar'));
    await search();
  });

  test('the inspector renames, changes side and size, and hides', async () => {
    await openEditor();
    const canvas = await canvasOf();
    generic('Guardia');
    tap(canvas, 7, 5);
    fireEvent.change(field('Nombre'), { target: { value: 'Capitán' } });
    choose('Bando', 'Escenario');
    fireEvent.click(within(inspector()).getByLabelText('Oculta para el grupo'));
    expect(stored().tokens[0]).toMatchObject({ label: 'Capitán', side: 'ambient', hidden: true });
    expect(within(choices('Bando')).queryByRole('button', { name: 'Del grupo' })).toBeNull();
    choose('Tamaño', /^Grande/);
    expect(screen.getByText('Ahí no cabe: se sale del plano.')).toBeTruthy();
    expect(stored().tokens[0].size).toBe(1);
    choose('Bando', 'Hostil');
    expect(screen.queryByText('Ahí no cabe: se sale del plano.')).toBeNull();
    fireEvent.change(field('Nombre'), { target: { value: '' } });
    expect(screen.getByText('No puede quedarse vacío.')).toBeTruthy();
    expect(stored().tokens[0].label).toBe('Capitán');
  });
});

describe('selecting and moving', () => {
  const place = async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Ficha'));
    fireEvent.input(field('Nombre de la ficha'), { target: { value: 'Ogro' } });
    fireEvent.change(field('Tamaño de la ficha nueva'), { target: { value: 'large' } });
    tap(canvas, 1, 1);
    fireEvent.click(button('Luz'));
    tap(canvas, 6, 1);
    fireEvent.click(button('Zona'));
    tap(canvas, 4, 4);
    fireEvent.click(button('Elegir'));
    fireEvent.click(button('Cerrar'));
    return canvas;
  };

  test('clicking a token, a light or a zone with Elegir selects it and opens its panel', async () => {
    const canvas = await place();
    expect(inspector().getAttribute('data-empty')).toBe('true');
    tap(canvas, 2, 2);
    expect(screen.getByRole('heading', { level: 2, name: 'Ficha' })).toBeTruthy();
    tap(canvas, 6, 1);
    expect(screen.getByRole('heading', { level: 2, name: 'Luz' })).toBeTruthy();
    tap(canvas, 4, 4);
    expect(screen.getByRole('heading', { level: 2, name: 'Zona' })).toBeTruthy();
    tap(canvas, 0, 5);
    expect(heard()).toBe('No hay nada en esa casilla.');
    expect(inspector().getAttribute('data-empty')).toBe('true');
  });

  test('dragging a token moves it keeping the grip, as one step', async () => {
    const canvas = await place();
    drag(canvas, cell(2, 2), cell(4, 3));
    expect(stored().tokens[0]).toMatchObject({ x: 3, y: 2 });
    expect(heard()).toBe('«Ogro» movido.');
    fireEvent.click(button('Deshacer'));
    expect(stored().tokens[0]).toMatchObject({ x: 1, y: 1 });
  });

  test('dragging a light moves it', async () => {
    const canvas = await place();
    drag(canvas, cell(6, 1), cell(7, 3));
    expect(stored().lights[0]).toMatchObject({ x: 7, y: 3 });
  });

  test('a drag that cannot land says why and leaves everything where it was', async () => {
    const canvas = await place();
    drag(canvas, cell(1, 1), cell(7, 5));
    expect(stored().tokens[0]).toMatchObject({ x: 1, y: 1 });
    expect(heard()).toBe('Ahí no cabe: se sale del plano.');
    fireEvent.click(button('Luz'));
    tap(canvas, 7, 0);
    fireEvent.click(button('Elegir'));
    drag(canvas, cell(6, 1), cell(7, 0));
    expect(heard()).toBe('Ahí ya hay otra luz.');
  });

  test('a pick whose thing is gone from the map closes the panel', async () => {
    const canvas = await place();
    tap(canvas, 2, 2);
    fireEvent.click(button('Borrar'));
    fireEvent.click(button('Sí, borrar'));
    expect(summary()).not.toContain('ficha');
    expect(inspector().getAttribute('data-empty')).toBe('true');
  });
});

describe('deleting', () => {
  test('asks before deleting and can be cancelled', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Luz'));
    tap(canvas, 1, 1);
    fireEvent.click(button('Borrar'));
    expect(screen.getByRole('alertdialog').textContent).toMatch(
      /¿Borrar esta luz\? Se puede deshacer\./,
    );
    expect(document.activeElement).toBe(button('Cancelar'));
    fireEvent.click(button('Cancelar'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(summary()).toContain('1 luz');
    fireEvent.click(button('Borrar'));
    fireEvent.click(button('Sí, borrar'));
    expect(summary()).not.toContain('luz');
    fireEvent.click(button('Deshacer'));
    expect(summary()).toContain('1 luz');
  });
});

describe('the keyboard with things', () => {
  test('Enter places with the tool, announces the cell and Delete removes the selection', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.keyDown(canvas, { key: 'l' });
    expect(button('Luz').getAttribute('aria-pressed')).toBe('true');
    fireEvent.keyDown(canvas, { key: 'Enter' });
    expect(summary()).toContain('1 luz');
    fireEvent.keyDown(canvas, { key: 'ArrowRight' });
    fireEvent.keyDown(canvas, { key: 'ArrowLeft' });
    expect(heard()).toBe(
      'columna 1, fila 1: terreno normal; sin bordes; luz de 6 m brillante y 6 m tenue',
    );
    fireEvent.keyDown(canvas, { key: 'Delete' });
    expect(summary()).not.toContain('luz');
    expect(heard()).toBe('Se ha borrado «Luz»; Ctrl+Z lo devuelve.');
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(summary()).toContain('1 luz');
  });

  test('zones from the keyboard, then Escape drops the selection', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.keyDown(canvas, { key: 'z' });
    fireEvent.keyDown(canvas, { key: ' ' });
    fireEvent.keyUp(canvas, { key: ' ' });
    fireEvent.keyDown(canvas, { key: 'ArrowRight' });
    fireEvent.keyDown(canvas, { key: ' ' });
    fireEvent.keyUp(canvas, { key: ' ' });
    expect(stored().zones[0].cells).toEqual([0, 1]);
    expect(inspector().getAttribute('data-empty')).toBeNull();
    fireEvent.keyDown(canvas, { key: 'Escape' });
    expect(inspector().getAttribute('data-empty')).toBe('true');
    expect(heard()).toBe('Nada elegido.');
  });

  test('Shift and an arrow move the chosen token and the help lists the new keys', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Ficha'));
    fireEvent.input(field('Nombre de la ficha'), { target: { value: 'Rata' } });
    fireEvent.keyDown(canvas, { key: 'Enter' });
    fireEvent.keyDown(canvas, { key: 'ArrowRight', shiftKey: true });
    expect(stored().tokens[0]).toMatchObject({ x: 1, y: 0 });
    expect(heard()).toBe('«Rata» en la columna 2, fila 1.');
    fireEvent.click(button('Atajos de teclado'));
    const tools = screen.getByRole('table', { name: 'Herramientas' });
    expect(within(tools).getByRole('row', { name: 'E Elegir' })).toBeTruthy();
    expect(within(tools).getByRole('row', { name: 'F Ficha' })).toBeTruthy();
  });
});

describe('saving a map with things', () => {
  test('comes back identical when reopened', async () => {
    const { maps } = await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Zona'));
    drag(canvas, cell(0, 0), cell(2, 0));
    fireEvent.change(field(/^CD/), { target: { value: '13' } });
    fireEvent.click(button('Luz'));
    tap(canvas, 4, 3);
    fireEvent.click(button('Ficha'));
    fireEvent.input(field('Nombre de la ficha'), { target: { value: 'Trasgo' } });
    fireEvent.click(screen.getByLabelText('Ficha nueva oculta para el grupo'));
    tap(canvas, 6, 2);
    const before = JSON.parse(storedDraft() as string).columns.data;
    fireEvent.click(button('Guardar'));
    await waitFor(() => expect(heard()).toBe('Mapa guardado.'));
    const stored = await maps.get(ID);
    expect(stored.ok && stored.value?.map.zones[0]).toMatchObject({ dc: 13, cells: [0, 1, 2] });
    expect(stored.ok && stored.value?.map.lights).toHaveLength(1);
    expect(stored.ok && stored.value?.map.tokens[0]).toMatchObject({
      label: 'Trasgo',
      hidden: true,
      monsterId: null,
      side: 'foe',
    });
    expect(before.tokens).toHaveLength(1);
  });
});

describe('the shape tool', () => {
  const smoothToggle = () => screen.getByLabelText('Suavizar con diagonales') as HTMLInputElement;

  const pickShape = async (name: string) => {
    const canvas = await canvasOf();
    fireEvent.click(button('Formas'));
    if (name !== 'Línea') fireEvent.click(button(name));
    return canvas;
  };

  test('a line is drawn with diagonal walls at its steps while dragging and is one step to undo', async () => {
    await openEditor();
    const canvas = await pickShape('Línea');
    expect(smoothToggle().checked).toBe(true);
    fireEvent.pointerDown(canvas, { ...mouse, ...point(1, 1) });
    fireEvent.pointerMove(canvas, { ...mouse, ...point(4, 3) });
    expect(summary()).toContain('1 muro, 2 muros en diagonal');
    fireEvent.pointerUp(canvas, { ...mouse, ...point(4, 3) });
    expect(heard()).toBe('Línea: 1 tramo y 2 diagonales.');
    expect(isOff(button('Deshacer'))).toBe(false);
    fireEvent.click(button('Deshacer'));
    expect(summary()).toContain('sin muros');
    expect(summary()).not.toContain('diagonal');
    expect(isOff(button('Deshacer'))).toBe(true);
  });

  test('a line is drawn as a staircase of walls with the smoothing off, and is one step to undo', async () => {
    await openEditor();
    const canvas = await pickShape('Línea');
    fireEvent.click(smoothToggle());
    expect(smoothToggle().checked).toBe(false);
    fireEvent.pointerDown(canvas, { ...mouse, ...point(1, 1) });
    fireEvent.pointerMove(canvas, { ...mouse, ...point(4, 3) });
    expect(summary()).toContain('5 muros');
    expect(isOff(button('Deshacer'))).toBe(true);
    fireEvent.pointerUp(canvas, { ...mouse, ...point(4, 3) });
    expect(summary()).toContain('5 muros');
    expect(heard()).toBe('Línea: 5 tramos de muro.');
    expect(isOff(button('Deshacer'))).toBe(false);
    fireEvent.click(button('Deshacer'));
    expect(summary()).toContain('sin muros');
  });

  test('a window line lays windows', async () => {
    await openEditor();
    const canvas = await pickShape('Línea');
    fireEvent.click(button('Ventanas'));
    drag(canvas, point(1, 1), point(4, 1));
    expect(summary()).toContain('3 ventanas');
  });

  test('a circle rings the cells around the press, as far as the drag reaches', async () => {
    await openEditor();
    const canvas = await pickShape('Círculo');
    drag(canvas, point(4, 3), point(6, 3));
    expect(heard()).toBe('Círculo de radio 2: 8 diagonales.');
    fireEvent.click(button('Deshacer'));
    fireEvent.click(smoothToggle());
    drag(canvas, point(4, 3), point(6, 3));
    expect(heard()).toBe('Círculo de radio 2: 16 tramos de muro.');
    fireEvent.click(button('Deshacer'));
    expect(summary()).toContain('sin muros');
  });

  test('a drag crosses a run of cells, the other wall can be chosen, and none takes them away', async () => {
    await openEditor();
    const canvas = await pickShape('Diagonal');
    fireEvent.click(button('Muro ╱'));
    expect(button('Muro ╱').getAttribute('aria-pressed')).toBe('true');
    drag(canvas, point(1.5, 3.5), point(3.5, 1.5));
    expect(heard()).toBe('Muro en diagonal: 3 casillas.');
    fireEvent.click(button('Quitar'));
    drag(canvas, point(2.5, 2.5), point(2.5, 2.5));
    expect(heard()).toBe('Diagonales quitadas: 1 casilla.');
    expect(summary()).toContain('2 muros en diagonal');
  });
});

describe('what the panels do not reach by pointer', () => {
  test('the text and number fields keep what is typed until the change is committed', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Zona'));
    tap(canvas, 2, 2);
    fireEvent.input(field('Nombre'), { target: { value: 'Borrador' } });
    expect(field('Nombre').value).toBe('Borrador');
    expect(stored().zones[0].name).toBe('Trampa 1');
    fireEvent.change(field('Nombre'), { target: { value: 'Borrador' } });
    expect(stored().zones[0].name).toBe('Borrador');
    fireEvent.input(field(/^CD/), { target: { value: '99' } });
    expect(field(/^CD/).value).toBe('99');
    fireEvent.change(field(/^CD/), { target: { value: '99' } });
    expect(screen.getByText('Un número entero de 1 a 30.')).toBeTruthy();
    expect(field(/^CD/).getAttribute('aria-describedby')).toBe(
      screen.getByText('Un número entero de 1 a 30.').id,
    );
    fireEvent.change(field(/^CD/), { target: { value: '12.5' } });
    expect(stored().zones[0].dc).toBeNull();
    fireEvent.change(field(/^CD/), { target: { value: '20' } });
    expect(screen.queryByText('Un número entero de 1 a 30.')).toBeNull();
    expect(stored().zones[0].dc).toBe(20);
  });

  test('a skill list that does not load can be asked for again', async () => {
    const { compendium } = await openEditor();
    const canvas = await canvasOf();
    compendium.failNext('skills');
    fireEvent.click(button('Zona'));
    tap(canvas, 0, 0);
    expect((await screen.findByRole('alert')).textContent).toMatch(/Los cuervos mensajeros/);
    fireEvent.click(button('Reintentar'));
    await waitFor(() => expect(screen.getByRole('option', { name: 'Percepción' })).toBeTruthy());
  });

  test('a token resized from the panel takes its new space when there is room', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Ficha'));
    fireEvent.input(field('Nombre de la ficha'), { target: { value: 'Orco' } });
    tap(canvas, 2, 2);
    choose('Tamaño', /^Enorme/);
    expect(stored().tokens[0]).toMatchObject({ size: 3, category: 'huge' });
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('a token of the party that came with the map', () => {
  test('can be selected and edited, and keeps the party as a side to choose', async () => {
    await openEditor({
      map: {
        ...blankMap(8, 6),
        tokens: [
          {
            id: 'p1',
            x: 0,
            y: 0,
            size: 1,
            category: 'medium',
            label: 'Aldara',
            kind: 'player',
            side: 'party',
            hidden: false,
            monsterId: null,
            ownerId: null,
          },
        ],
      },
    });
    const canvas = await canvasOf();
    fireEvent.click(button('Elegir'));
    tap(canvas, 0, 0);
    expect(chosen('Bando')).toBe('Del grupo');
    choose('Bando', 'Neutral');
    expect(stored().tokens[0].side).toBe('neutral');
    expect(within(choices('Bando')).queryByRole('button', { name: 'Del grupo' })).toBeNull();
    choose('Bando', 'Neutral');
    expect(stored().tokens[0].side).toBe('neutral');
  });
});

describe('the panel and what is selected', () => {
  const twoLights = async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Luz'));
    tap(canvas, 1, 1);
    tap(canvas, 5, 4);
    fireEvent.click(button('Elegir'));
    return canvas;
  };

  test('deleting the first of two lights closes the panel and the question, and leaves the other alone', async () => {
    const canvas = await twoLights();
    tap(canvas, 1, 1);
    fireEvent.click(button('Borrar'));
    fireEvent.click(button('Sí, borrar'));
    expect(inspector().getAttribute('data-empty')).toBe('true');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(stored().lights).toHaveLength(1);
    expect(stored().lights[0]).toMatchObject({ x: 5, y: 4 });
    expect(document.activeElement).toBe(canvas);
  });

  test('Cerrar and Escape inside the panel close it and give the focus back to the plan', async () => {
    const canvas = await twoLights();
    tap(canvas, 1, 1);
    fireEvent.click(button('Cerrar'));
    expect(inspector().getAttribute('data-empty')).toBe('true');
    expect(document.activeElement).toBe(canvas);
    tap(canvas, 1, 1);
    fireEvent.keyDown(field('Luz brillante (metros)'), { key: 'Escape' });
    expect(inspector().getAttribute('data-empty')).toBe('true');
    expect(document.activeElement).toBe(canvas);
  });

  test('picking with the pointer moves the focus to the heading of the panel, and says what was picked', async () => {
    const canvas = await twoLights();
    tap(canvas, 1, 1);
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2, name: 'Luz' }));
    expect(heard()).toBe('Se ha elegido la luz.');
    canvas.focus();
    tap(canvas, 1, 1);
    expect(document.activeElement).toBe(canvas);
    tap(canvas, 5, 4);
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2, name: 'Luz' }));
  });

  test('shrinking the map closes the panel of what fell outside, and keeps the one that did not', async () => {
    const canvas = await twoLights();
    tap(canvas, 5, 4);
    fireEvent.input(property('Ancho'), { target: { value: '5' } });
    fireEvent.click(button('Cambiar tamaño'));
    expect(inspector().getAttribute('data-empty')).toBe('true');
    tap(canvas, 1, 1);
    fireEvent.input(property('Alto'), { target: { value: '5' } });
    fireEvent.click(button('Cambiar tamaño'));
    expect(inspector().getAttribute('data-empty')).toBeNull();
  });

  test('dragging the piece that is already picked in a stack drags it and does not cycle', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Zona'));
    drag(canvas, cell(1, 1), cell(1, 1));
    fireEvent.click(button('Ficha'));
    fireEvent.input(field('Nombre de la ficha'), { target: { value: 'Orco' } });
    tap(canvas, 1, 1);
    fireEvent.click(button('Elegir'));
    drag(canvas, cell(1, 1), cell(4, 3));
    expect(stored().tokens[0]).toMatchObject({ x: 4, y: 3 });
    expect(screen.getByRole('heading', { level: 2, name: 'Ficha' })).toBeTruthy();
  });

  test('a field shows the value the map has when the map refuses the one typed', async () => {
    const canvas = await twoLights();
    tap(canvas, 1, 1);
    fireEvent.change(field('Luz tenue (metros)'), { target: { value: '0' } });
    expect(field('Luz tenue (metros)').value).toBe('0');
    fireEvent.change(field('Luz brillante (metros)'), { target: { value: '0' } });
    expect(within(inspector()).getByRole('alert').textContent).toBe(
      'Así la luz no alumbraría: deja al menos un radio.',
    );
    expect(field('Luz brillante (metros)').value).toBe('6');
    fireEvent.change(field('Luz brillante (metros)'), { target: { value: '7.5' } });
    expect(within(inspector()).queryByRole('alert')).toBeNull();
  });

  test('a token that does not fit when resized says so in the panel and keeps its size', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Ficha'));
    fireEvent.input(field('Nombre de la ficha'), { target: { value: 'Orco' } });
    tap(canvas, 7, 5);
    choose('Tamaño', /^Grande/);
    expect(within(inspector()).getByRole('alert').textContent).toBe(
      'Ahí no cabe: se sale del plano.',
    );
    expect(chosen('Tamaño')).toMatch(/^Mediano/);
  });

  const carrying = () => ({
    ...placeToken(blankMap(8, 6), {
      id: 't',
      x: 2,
      y: 2,
      category: 'medium',
      label: 'Orco',
      kind: 'monster',
      side: 'foe',
      hidden: false,
      monsterId: null,
    }),
    lights: [
      {
        id: 'l',
        x: 2,
        y: 2,
        brightFeet: 20,
        dimFeet: 20,
        color: '#ffb347',
        flicker: 'torch' as const,
        tokenId: 't',
      },
    ],
  });

  test('a light a token carries says so, cannot be dragged on its own and follows the token', async () => {
    await openEditor({ map: carrying() });
    const canvas = await canvasOf();
    fireEvent.click(button('Elegir'));
    tap(canvas, 2, 2);
    expect(screen.getByRole('heading', { level: 2, name: 'Luz' })).toBeTruthy();
    expect(within(inspector()).getByText(/con su ficha/)).toBeTruthy();
    drag(canvas, cell(2, 2), cell(5, 4));
    expect(heard()).toBe('Esa luz va con su ficha: mueve la ficha.');
    tap(canvas, 2, 2);
    expect(screen.getByRole('heading', { level: 2, name: 'Ficha' })).toBeTruthy();
    drag(canvas, cell(2, 2), cell(5, 4));
    expect(stored().tokens[0]).toMatchObject({ x: 5, y: 4 });
    expect(stored().lights[0]).toMatchObject({ x: 5, y: 4, tokenId: 't' });
  });
});

describe('a map the AI drew, which was never stored', () => {
  async function openGenerated() {
    const auth = await signedIn();
    const store = createFakeMapStore();
    const maps = store.as(USER);
    const drafts = createDraftStore(localStorage, USER);
    drafts.save(ID, { name: 'Cripta generada', map: blankMap(9, 7), baseUpdatedAt: NEVER_SAVED });
    renderApp(`/bedian/mapas/${ID}`, { auth, maps });
    await canvasOf();
    return { maps };
  }

  test('opens as it was drawn, unsaved, and says so', async () => {
    const { maps } = await openGenerated();
    expect(screen.getByText(/Este mapa aún no está guardado/)).toBeTruthy();
    expect(summary()).toContain('9 por 7');
    expect(isOff(button('Guardar'))).toBe(false);
    expect(screen.queryByRole('button', { name: 'Descartar cambios' })).toBeNull();
    const stored = await maps.get(ID);
    expect(stored.ok && stored.value).toBeNull();
  });

  test('saving creates the map in the library with the name it was given, and the note goes away', async () => {
    const { maps } = await openGenerated();
    fireEvent.click(button('Guardar'));
    await waitFor(() => expect(storedDraft()).toBeNull());
    const stored = await maps.get(ID);
    expect(stored.ok && stored.value?.name).toBe('Cripta generada');
    expect(screen.queryByText(/Este mapa aún no está guardado/)).toBeNull();
    expect(isOff(button('Guardar'))).toBe(true);
  });

  test('keeps the draft when the library cannot be reached, with the note still there', async () => {
    const auth = await signedIn();
    const offline = createFakeMapStore({ failWith: 'network' }).as(USER);
    createDraftStore(localStorage, USER).save(ID, {
      name: 'Cripta generada',
      map: blankMap(9, 7),
      baseUpdatedAt: NEVER_SAVED,
    });
    renderApp(`/bedian/mapas/${ID}`, { auth, maps: offline });
    await canvasOf();
    fireEvent.click(button('Guardar'));
    expect(await screen.findByText(DRAFT_KEPT_MESSAGE)).toBeTruthy();
    expect(storedDraft()).not.toBeNull();
    expect(screen.getByText(/Este mapa aún no está guardado/)).toBeTruthy();
  });
});
