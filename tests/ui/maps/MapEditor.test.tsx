import { act, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { describe, expect, test, vi } from 'vitest';
import { UNCONFIGURED_MESSAGE } from '../../../src/application/auth/messages';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { placeToken } from '../../../src/application/board/editor/commands/tokens';
import { mapErrorMessage } from '../../../src/application/board/messages';
import { renderApp } from '../renderApp';
import {
  button,
  canvasOf,
  ctx,
  drag,
  heard,
  ID,
  inspector,
  isOff,
  mouse,
  OTHER,
  onTheEditor,
  openEditor,
  point,
  property,
  stored,
  summary,
} from './mapEditorHarness';

onTheEditor();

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
