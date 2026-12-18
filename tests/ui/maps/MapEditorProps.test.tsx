import { cleanup, fireEvent, screen, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { draftKey } from '../../../src/application/board/editor/draftStore';
import { placeProp } from '../../../src/application/board/editor/EditorCommand';
import type { GridMap } from '../../../src/domain/board/GridMap';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeMapStore } from '../../fakes/fakeMaps';
import { renderApp } from '../renderApp';
import { recordingContext } from './fakeContext';

const ID = '11111111-1111-4111-8111-111111111111';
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
  vi.stubGlobal('Path2D', class {});
  vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ctx as never);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function openEditor({ map = blankMap(8, 6) }: { map?: GridMap } = {}) {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  const maps = createFakeMapStore().as(USER);
  await maps.create({ id: ID, name: 'Cripta', map });
  renderApp(`/bedian/mapas/${ID}`, { auth, maps });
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
const heard = () =>
  (document.querySelector('[aria-live="polite"]')?.textContent ?? '').replace(/\u200b/g, '');
const summary = () => document.getElementById('map-summary')?.textContent ?? '';
const storedDraft = () => localStorage.getItem(draftKey(USER, ID));

const cell = (column: number, row: number) => point(column + 0.5, row + 0.5);
const tap = (canvas: HTMLElement, column: number, row: number) =>
  drag(canvas, cell(column, row), cell(column, row));
const inspector = () => screen.getByRole('complementary', { name: 'Inspector' });
const stored = () => JSON.parse(storedDraft() as string).columns.data;
const options = () => screen.getByRole('region', { name: 'Opciones de objetos' });
const listed = () => within(options()).queryAllByRole('listitem').length;
const inList = (name: string | RegExp) => within(options()).getByRole('button', { name });
const furnished = (...props: Parameters<typeof placeProp>[1][]) =>
  props.reduce(
    (map, propId, n) => placeProp(map, propId, { x: 1 + 2 * n, y: 1 }, 0, () => `p${n}`),
    blankMap(8, 6),
  );

describe('the catalogue', () => {
  test('lists every prop with its size, and opens with the tool', async () => {
    await openEditor();
    await canvasOf();
    expect(screen.queryByRole('region', { name: 'Opciones de objetos' })).toBeNull();
    fireEvent.click(button('Objetos'));
    expect(listed()).toBe(25);
    expect(inList(/^Sarcófago/).textContent).toBe('Sarcófago1×2 casillas');
    expect(inList(/^Pozo/).textContent).toBe('Pozo1 casilla');
    expect(button('Objetos').getAttribute('aria-pressed')).toBe('true');
  });

  test('filters by place and by name, and says when nothing is left', async () => {
    await openEditor();
    await canvasOf();
    fireEvent.click(button('Objetos'));
    expect(
      within(options()).getByRole('button', { name: 'Todos' }).getAttribute('aria-pressed'),
    ).toBe('true');
    fireEvent.click(within(options()).getByRole('button', { name: 'Taberna' }));
    expect(listed()).toBe(7);
    expect(
      within(options()).getByRole('button', { name: 'Taberna' }).getAttribute('aria-pressed'),
    ).toBe('true');
    fireEvent.input(within(options()).getByRole('searchbox'), { target: { value: 'MESA' } });
    expect(listed()).toBe(1);
    fireEvent.input(within(options()).getByRole('searchbox'), { target: { value: 'dragón' } });
    expect(listed()).toBe(0);
    expect(within(options()).getByText('Ningún objeto se llama así.')).toBeTruthy();
    fireEvent.click(within(options()).getByRole('button', { name: 'Todos' }));
    expect(within(options()).getByText('Ningún objeto se llama así.')).toBeTruthy();
  });

  test('a prop is in hand until it is picked again, and can be turned only then', async () => {
    await openEditor();
    await canvasOf();
    fireEvent.click(button('Objetos'));
    const turn = within(options()).getByRole('button', { name: /^Girar/ }) as HTMLButtonElement;
    expect(turn.disabled).toBe(true);
    expect(within(options()).getByText('Nada en la mano')).toBeTruthy();
    fireEvent.click(inList(/^Mesa/));
    expect(inList(/^Mesa/).getAttribute('aria-pressed')).toBe('true');
    expect(turn.disabled).toBe(false);
    expect(within(options()).getByText('Mesa, girado 0°')).toBeTruthy();
    fireEvent.click(turn);
    expect(within(options()).getByText('Mesa, girado 90°')).toBeTruthy();
    fireEvent.click(inList(/^Silla/));
    expect(inList(/^Mesa/).getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(inList(/^Silla/));
    expect(within(options()).getByText('Nada en la mano')).toBeTruthy();
  });
});

describe('placing', () => {
  test('a touch puts the prop in hand with its corner on the cell and opens it in the inspector', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Objetos'));
    fireEvent.click(inList(/^Sarcófago/));
    tap(canvas, 2, 1);
    expect(stored().props).toStrictEqual([
      { id: expect.any(String), propId: 'sarcophagus', x: 2, y: 1, rotation: 0 },
    ]);
    expect(summary()).toContain('1 objeto');
    expect(heard()).toBe('Se ha puesto «Sarcófago» en la casilla.');
    expect(screen.getByRole('heading', { level: 2, name: 'Objeto' })).toBeTruthy();
    expect(within(inspector()).getByText(/Sarcófago/)).toBeTruthy();
  });

  test('turned in hand, it lies turned', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Objetos'));
    fireEvent.click(inList(/^Sarcófago/));
    fireEvent.click(within(options()).getByRole('button', { name: /^Girar/ }));
    tap(canvas, 2, 1);
    expect(stored().props[0]).toMatchObject({ x: 2, y: 1, rotation: 90 });
  });

  test('does not put it where it does not fit, and says why', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Objetos'));
    fireEvent.click(inList(/^Sarcófago/));
    tap(canvas, 2, 5);
    expect(summary()).not.toContain('objeto');
    expect(heard()).toBe('Ahí no cabe: se sale del plano.');
  });

  test('a touch with the hand empty asks for a prop', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Objetos'));
    tap(canvas, 2, 2);
    expect(heard()).toBe('Elige un objeto del catálogo o toca uno ya puesto.');
  });

  test('can be undone', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Objetos'));
    fireEvent.click(inList(/^Cofre/));
    tap(canvas, 2, 2);
    expect(summary()).toContain('1 objeto');
    fireEvent.click(button('Deshacer'));
    expect(summary()).not.toContain('objeto');
  });
});

describe('the prop in hand follows the pointer', () => {
  const strokes = () => ctx.calls.filter((call) => call.name === 'strokeRect').length;

  test('shows where it would lie while the pointer moves, and not once it leaves', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Objetos'));
    fireEvent.click(inList(/^Cofre/));
    ctx.calls.length = 0;
    fireEvent.pointerMove(canvas, { ...mouse, ...cell(2, 2) });
    const shown = strokes();
    expect(shown).toBeGreaterThan(0);
    ctx.calls.length = 0;
    fireEvent.pointerLeave(canvas);
    expect(strokes()).toBeLessThan(shown);
  });

  test('shows nothing outside the map or for a touch', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Objetos'));
    fireEvent.click(inList(/^Cofre/));
    ctx.calls.length = 0;
    fireEvent.pointerMove(canvas, { ...mouse, clientX: 5000, clientY: 5000 });
    fireEvent.pointerMove(canvas, { ...mouse, pointerType: 'touch', ...cell(2, 2) });
    expect(strokes()).toBe(0);
  });

  test('is gone once it is put down, until the pointer moves again', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Objetos'));
    fireEvent.click(inList(/^Cofre/));
    fireEvent.pointerMove(canvas, { ...mouse, ...cell(2, 2) });
    ctx.calls.length = 0;
    fireEvent.pointerDown(canvas, { ...mouse, ...cell(2, 2) });
    fireEvent.pointerUp(canvas, { ...mouse, ...cell(2, 2) });
    const framed = ctx.calls.filter(
      (call) => call.name === 'strokeRect' && call.dash.length === 0 && call.lineWidth === 3,
    );
    expect(framed).toHaveLength(0);
  });
});

describe('choosing, moving, turning and removing', () => {
  const crypt = () => ({ map: furnished('sarcophagus', 'chest') });

  test('a touch on a prop with an empty hand picks it and a drag moves it', async () => {
    await openEditor(crypt());
    const canvas = await canvasOf();
    fireEvent.click(button('Objetos'));
    drag(canvas, cell(1, 1), cell(1, 3));
    expect(stored().props[0]).toMatchObject({ propId: 'sarcophagus', x: 1, y: 3 });
    expect(heard()).toBe('«Sarcófago» movido.');
  });

  test('a drag onto what does not fit leaves it where it was', async () => {
    await openEditor(crypt());
    const canvas = await canvasOf();
    fireEvent.click(button('Objetos'));
    drag(canvas, cell(1, 1), cell(1, 5));
    expect(summary()).toContain('2 objetos');
    expect(heard()).toBe('Ahí no cabe: se sale del plano.');
  });

  test('with a prop in hand, a touch on another picks it but does not move it', async () => {
    await openEditor(crypt());
    const canvas = await canvasOf();
    fireEvent.click(button('Objetos'));
    fireEvent.click(inList(/^Mesa/));
    drag(canvas, cell(3, 1), cell(3, 3));
    expect(heard()).toBe('Objeto elegido.');
    expect(screen.getByRole('heading', { level: 2, name: 'Objeto' })).toBeTruthy();
  });

  test('the select tool picks a prop too', async () => {
    await openEditor(crypt());
    const canvas = await canvasOf();
    fireEvent.click(button('Elegir'));
    tap(canvas, 1, 2);
    expect(within(inspector()).getByText(/Sarcófago/)).toBeTruthy();
    expect(within(inspector()).getByText(/1×2 casillas, girado 0°/)).toBeTruthy();
    expect(within(inspector()).getByText('Cobertura media (+2); bloquea el paso.')).toBeTruthy();
  });

  test('the inspector turns the prop, and says when it would not fit', async () => {
    await openEditor({
      map: placeProp(blankMap(8, 6), 'sarcophagus', { x: 7, y: 0 }, 0, () => 'a'),
    });
    const canvas = await canvasOf();
    fireEvent.click(button('Elegir'));
    tap(canvas, 7, 0);
    fireEvent.click(within(inspector()).getByRole('button', { name: 'Girar' }));
    expect(within(inspector()).getByRole('alert').textContent).toBe(
      'Girado no cabe: se saldría del plano o pisaría otro objeto.',
    );
  });

  test('the inspector turns a prop that fits and clears the warning', async () => {
    await openEditor(crypt());
    const canvas = await canvasOf();
    fireEvent.click(button('Elegir'));
    tap(canvas, 1, 1);
    fireEvent.click(within(inspector()).getByRole('button', { name: 'Girar' }));
    expect(stored().props[0]).toMatchObject({ rotation: 90 });
    expect(within(inspector()).getByText(/2×1 casillas, girado 90°/)).toBeTruthy();
    expect(within(inspector()).queryByRole('alert')).toBeNull();
  });

  test('the warning goes when another prop is picked', async () => {
    await openEditor({
      map: placeProp(
        placeProp(blankMap(8, 6), 'sarcophagus', { x: 7, y: 0 }, 0, () => 'a'),
        'chest',
        { x: 1, y: 1 },
        0,
        () => 'b',
      ),
    });
    const canvas = await canvasOf();
    fireEvent.click(button('Elegir'));
    tap(canvas, 7, 0);
    fireEvent.click(within(inspector()).getByRole('button', { name: 'Girar' }));
    expect(within(inspector()).queryByRole('alert')).not.toBeNull();
    tap(canvas, 1, 1);
    expect(within(inspector()).queryByRole('alert')).toBeNull();
  });

  test('deleting asks first, and Ctrl+Z brings it back', async () => {
    await openEditor(crypt());
    const canvas = await canvasOf();
    fireEvent.click(button('Elegir'));
    tap(canvas, 1, 1);
    fireEvent.click(within(inspector()).getByRole('button', { name: 'Borrar' }));
    expect(within(inspector()).getByText('¿Borrar este objeto? Se puede deshacer.')).toBeTruthy();
    fireEvent.click(within(inspector()).getByRole('button', { name: 'Sí, borrar' }));
    expect(summary()).toContain('1 objeto.');
    fireEvent.click(button('Deshacer'));
    expect(summary()).toContain('2 objetos');
  });

  test('R turns the prop in hand and then the prop picked; Supr removes it', async () => {
    await openEditor(crypt());
    const canvas = await canvasOf();
    fireEvent.click(button('Objetos'));
    fireEvent.click(inList(/^Mesa/));
    fireEvent.keyDown(canvas, { key: 'r' });
    expect(within(options()).getByText('Mesa, girado 90°')).toBeTruthy();
    fireEvent.click(button('Elegir'));
    tap(canvas, 1, 1);
    fireEvent.keyDown(canvas, { key: 'r' });
    expect(stored().props[0]).toMatchObject({ rotation: 90 });
    expect(heard()).toBe('«Sarcófago» girado a 90°.');
    fireEvent.keyDown(canvas, { key: 'Delete' });
    expect(summary()).toContain('1 objeto.');
  });

  test('Shift and an arrow nudge the prop picked and bring it into view', async () => {
    await openEditor(crypt());
    const canvas = await canvasOf();
    fireEvent.click(button('Elegir'));
    tap(canvas, 1, 1);
    fireEvent.keyDown(canvas, { key: 'ArrowDown', shiftKey: true });
    expect(stored().props[0]).toMatchObject({ x: 1, y: 2 });
  });
});
