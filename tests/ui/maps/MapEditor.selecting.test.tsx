import { fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { placeToken } from '../../../src/application/board/editor/commands/tokens';
import {
  button,
  canvasOf,
  cell,
  choose,
  chosen,
  drag,
  field,
  heard,
  inspector,
  isOff,
  mouse,
  onTheEditor,
  openEditor,
  point,
  property,
  stored,
  summary,
  tap,
} from './mapEditorHarness';

onTheEditor();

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
