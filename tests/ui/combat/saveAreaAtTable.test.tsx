import { cleanup, createEvent, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fitView, NO_INSET } from '../../../src/application/board/editor/viewport';
import type { Resources } from '../../../src/application/combat/CombatGateway';
import { openMap } from '../../domain/board/moveFixtures';
import { monster } from '../../fakes/compendiumData';
import {
  combatView,
  createFakeCombat,
  entry,
  type FakeCombat,
} from '../../fakes/fakeCombatGateway';
import { createFakeCompendium } from '../../fakes/fakeCompendium';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';
import { boardToken } from '../../server/board/boardFixtures';
import { type TableWorld, tableWorld, USER } from '../board/tableWorld';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';

const A = 'b0000000-0000-4000-8000-00000000000a';
const ALDARA = 'a0000000-0000-4000-8000-0000000000a1';
const ORC = 'a0000000-0000-4000-8000-0000000000f1';
const GOBLIN = 'a0000000-0000-4000-8000-0000000000f2';
const OGRE = 'a0000000-0000-4000-8000-0000000000f3';

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => recordingContext() as never,
  );
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const fit = fitView({ width: 8, height: 8 }, { width: 800, height: 600 }, NO_INSET);
const cell = (x: number, y: number) => ({
  clientX: fit.x + (x + 0.5) * fit.cellPx,
  clientY: fit.y + (y + 0.5) * fit.cellPx,
});
const mouse = { pointerType: 'mouse', button: 0, pointerId: 1 };
const canvas = () => screen.getByRole('application');
const stageBox = () => document.querySelector('.table-board-stage') as HTMLElement;
const status = () => document.querySelector('.table-board-status')?.textContent;
const key = (name: string) => fireEvent.keyDown(canvas(), { key: name });
const tap = (x: number, y: number) => {
  fireEvent.pointerDown(canvas(), { ...mouse, ...cell(x, y) });
  fireEvent.pointerUp(canvas(), { ...mouse, ...cell(x, y) });
};
const bar = () => document.querySelector('.table-route-bar') as HTMLElement | null;
const menuBox = () => document.querySelector('.token-menu') as HTMLElement;
const panel = () => document.querySelector('.token-menu-acts') as HTMLElement;
const button = (name: string | RegExp) => within(panel()).getByRole('button', { name });
const barText = () => bar()?.querySelector('output')?.textContent;
const barButton = (name: string) => within(bar() as HTMLElement).getByRole('button', { name });
const alert = () => within(panel()).queryByRole('alert')?.textContent;
const cells = () => document.querySelectorAll('.piece-area-cell').length;
const cursor = () => document.querySelector('.piece-area .piece-route-cursor');
const cursorAt = (x: number, y: number) => {
  expect(cursor()?.getAttribute('x')).toBe(String(fit.x + x * fit.cellPx));
  expect(cursor()?.getAttribute('y')).toBe(String(fit.y + y * fit.cellPx));
};

const resources: Resources = {
  movementFeet: 30,
  movementLeftFeet: 30,
  action: true,
  bonus: true,
  reaction: true,
  holdReaction: false,
  threats: [],
  attacksLeft: 1,
};

const breath = {
  name: 'Aliento',
  description: '',
  attack: null,
  save: {
    abilityId: 'dex' as const,
    dc: 13,
    halfOnSuccess: true,
    damage: [{ dice: '2d6', damageTypeId: 'fire' }],
  },
};

const turn = () =>
  combatView(
    [
      entry({
        position: 1,
        label: 'Orco',
        side: 'foe',
        tokenIds: [ORC],
        controller: 'gm',
        current: true,
        resources,
      }),
      entry({ position: 2, label: 'Aldara', tokenIds: [ALDARA], mine: true, controller: 'player' }),
    ],
    { round: 3 },
  );

async function table(combat: FakeCombat = createFakeCombat(turn())) {
  const world = await tableWorld('gm', [
    { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
  ]);
  const tokens = (world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>).store
    .board.tokens;
  const orc = tokens.find(({ id }) => id === ORC);
  if (orc) orc.monsterId = 'orc';
  tokens.push(
    boardToken({
      id: GOBLIN,
      side: 'foe',
      ownerId: null,
      x: 5,
      y: 4,
      label: 'Trasgo',
      visibleToParty: true,
    }),
    boardToken({
      id: OGRE,
      side: 'foe',
      ownerId: null,
      x: 4,
      y: 5,
      label: 'Ogro',
      hidden: true,
      visibleToParty: false,
    }),
  );
  combat.views.set('gm', turn());
  const block = monster({ id: 'orc', name: 'Orco', actions: [breath] });
  renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
    tableEvents: createFakeTableEvents(),
    auth: world.auth,
    campaigns: world.campaignStore.as(USER),
    board: world.gateway,
    seats: world.seats,
    combat,
    compendium: createFakeCompendium({
      async monster(id) {
        return id === block.id ? block : null;
      },
    }),
  });
  await screen.findByRole('application');
  await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
  await screen.findByRole('group', { name: 'Tu turno' });
  return { combat, world };
}

/** The form of «Aliento», open on its targets. */
async function form(combat?: FakeCombat) {
  const made = await table(combat);
  fireEvent(stageBox(), createEvent.contextMenu(stageBox(), cell(4, 4)));
  await screen.findByRole('menu', { name: 'Ficha de Orco' });
  fireEvent.click(screen.getByRole('menuitem', { name: 'Salvación…' }));
  fireEvent.click(await within(panel()).findByRole('button', { name: /^Aliento/ }));
  return made;
}

const shape = (name: string) =>
  fireEvent.change(within(panel()).getByLabelText('Zona'), { target: { value: name } });
const reach = (text: string) =>
  fireEvent.input(within(panel()).getByLabelText(/^Alcance de la zona/), {
    target: { value: text },
  });
const tick = (name: RegExp) => fireEvent.click(within(panel()).getByRole('checkbox', { name }));
const ask = () => fireEvent.click(button('Pedir salvación'));

describe('the area of a saving throw in the form', { timeout: 20_000 }, () => {
  test('offers no area by default, and sends what it always sent', async () => {
    const { combat } = await form();
    const select = within(panel()).getByLabelText('Zona') as HTMLSelectElement;
    expect(select.value).toBe('');
    expect([...select.options].map((option) => option.textContent)).toStrictEqual([
      'Sin zona',
      'Esfera',
      'Cono',
      'Línea',
      'Cubo',
    ]);
    expect(within(panel()).queryByLabelText(/^Alcance de la zona/)).toBeNull();
    tick(/^Aldara/);
    ask();
    await waitFor(() => expect(combat.acts).toHaveLength(1));
    expect(combat.acts[0]?.act).toStrictEqual({
      kind: 'save',
      targetIds: [ALDARA],
      source: { entry: 'Aliento' },
      economy: 'action',
    });
  });

  test('asks the reach in the unit of the table, and says what is allowed', async () => {
    await form();
    shape('sphere');
    expect(within(panel()).getByLabelText('Alcance de la zona (en metros)')).toBeTruthy();
    reach('7');
    fireEvent.click(button('Elegir en el tablero'));
    expect(alert()).toBe('Un múltiplo de 1,5 m de 1,5 a 18 m.');
    expect(bar()).toBeNull();
  });

  test('puts a sphere on the board, shows its cells, and keeps the form as it was', async () => {
    const { combat } = await form();
    tick(/^Trasgo/);
    shape('sphere');
    reach('1,5');
    fireEvent.click(button('Elegir en el tablero'));
    expect(bar()).toBeTruthy();
    expect(
      within(bar() as HTMLElement).getByText(/^Elige la casilla del centro de la zona/),
    ).toBeTruthy();
    expect(menuBox().style.display).toBe('none');
    expect(document.activeElement).toBe(canvas());
    expect(status()).toContain('Elige la casilla del centro de la zona');
    expect(cells()).toBe(5);
    cursorAt(5, 4);

    key('ArrowRight');
    expect(status()).toBe('Columna 7, fila 5.');
    expect(barText()).toContain('. La zona cubre 5 casillas.');
    cursorAt(6, 4);
    tap(2, 2);
    cursorAt(2, 2);
    expect(status()).toBe('Columna 3, fila 3.');
    expect(barText()).toContain('. La zona cubre 5 casillas.');
    expect(menuBox().style.display).toBe('none');

    key('Enter');
    expect(bar()).toBeNull();
    expect(cells()).toBe(0);
    expect(menuBox().style.display).toBe('');
    expect(status()).toBe('Esfera en columna 3, fila 3.');
    expect(document.activeElement).toBe(button('Cambiar en el tablero'));
    expect((within(panel()).getByLabelText('Zona') as HTMLSelectElement).value).toBe('sphere');
    expect((within(panel()).getByLabelText(/^Alcance de la zona/) as HTMLInputElement).value).toBe(
      '1,5',
    );
    expect(within(panel()).getByText('Esfera en columna 3, fila 3.')).toBeTruthy();
    expect(
      (within(panel()).getByRole('checkbox', { name: /^Trasgo/ }) as HTMLInputElement).checked,
    ).toBe(true);

    ask();
    await waitFor(() => expect(combat.acts).toHaveLength(1));
    expect(combat.acts[0]?.act).toStrictEqual({
      kind: 'save',
      targetIds: [GOBLIN],
      source: { entry: 'Aliento' },
      economy: 'action',
      area: { shape: 'sphere', x: 2, y: 2, feet: 5 },
    });
  });

  test('centres a sphere on the first creature ticked, or on whoever casts it when none is', async () => {
    await form();
    shape('cube');
    reach('3');
    fireEvent.click(button('Elegir en el tablero'));
    cursorAt(4, 4);
    key('Escape');
    tick(/^Aldara/);
    fireEvent.click(button('Elegir en el tablero'));
    cursorAt(1, 1);
    expect(cells()).toBe(4);
  });

  test('sets a cone at the aim, from whoever casts it, and refuses an aim on the origin', async () => {
    const { combat } = await form();
    tick(/^Aldara/);
    shape('cone');
    reach('3');
    fireEvent.click(button('Elegir en el tablero'));
    expect(within(bar() as HTMLElement).getByText('Elige hacia dónde apunta la zona')).toBeTruthy();
    expect(cells()).toBe(0);
    key(' ');
    expect(status()).toBe('Elige una casilla distinta del origen.');
    expect(bar()).toBeTruthy();
    key('ArrowLeft');
    expect(status()).toBe('Columna 4, fila 5.');
    expect(barText()).toMatch(/^Elige hacia dónde apunta la zona\. La zona cubre \d+ casillas\.$/);
    key('ArrowRight');
    expect(status()).toBe('Columna 5, fila 5.');
    key('ArrowLeft');
    expect(cells()).toBeGreaterThan(0);
    expect(document.querySelector('.piece-area-origin')?.getAttribute('x')).toBe(
      String(fit.x + 4 * fit.cellPx),
    );
    key(' ');
    expect(bar()).toBeNull();
    expect(status()).toBe('Cono desde columna 5, fila 5 hacia columna 4, fila 5.');
    ask();
    await waitFor(() => expect(combat.acts).toHaveLength(1));
    expect(combat.acts[0]?.act).toMatchObject({
      area: { shape: 'cone', x: 4, y: 4, feet: 10, aim: { x: 3, y: 4 } },
    });
  });

  test('lets the origin of a cone or a line be changed, and then asks for the aim again', async () => {
    const { combat } = await form();
    tick(/^Aldara/);
    shape('line');
    reach('3');
    fireEvent.click(button('Elegir en el tablero'));
    expect(
      within(bar() as HTMLElement).queryByRole('button', { name: 'Cambiar el origen' }),
    ).toBeTruthy();
    fireEvent.click(barButton('Cambiar el origen'));
    expect(
      within(bar() as HTMLElement).getByText('Elige la casilla de la que sale la zona'),
    ).toBeTruthy();
    expect(
      within(bar() as HTMLElement).queryByRole('button', { name: 'Cambiar el origen' }),
    ).toBeNull();
    tap(1, 1);
    fireEvent.click(barButton('Elegir esta casilla'));
    expect(within(bar() as HTMLElement).getByText('Elige hacia dónde apunta la zona')).toBeTruthy();
    expect(document.querySelector('.piece-area-origin')?.getAttribute('x')).toBe(
      String(fit.x + 1 * fit.cellPx),
    );
    tap(3, 1);
    fireEvent.click(barButton('Elegir esta casilla'));
    expect(bar()).toBeNull();
    expect(
      within(panel()).getByText('Línea desde columna 2, fila 2 hacia columna 4, fila 2.'),
    ).toBeTruthy();
    ask();
    await waitFor(() => expect(combat.acts).toHaveLength(1));
    expect(combat.acts[0]?.act).toMatchObject({
      area: { shape: 'line', x: 1, y: 1, feet: 10, aim: { x: 3, y: 1 } },
    });
  });

  test('starts again from the place it was put when it is changed', async () => {
    await form();
    shape('cone');
    reach('3');
    fireEvent.click(button('Elegir en el tablero'));
    key('ArrowDown');
    key('Enter');
    fireEvent.click(button('Cambiar en el tablero'));
    cursorAt(4, 5);
    expect(document.querySelector('.piece-area-origin')?.getAttribute('x')).toBe(
      String(fit.x + 4 * fit.cellPx),
    );
  });

  test('keeps the cursor inside the board, and says so', async () => {
    await form();
    shape('sphere');
    reach('1,5');
    fireEvent.click(button('Elegir en el tablero'));
    for (let step = 0; step < 3; step += 1) key('ArrowRight');
    expect(status()).toBe('Columna 8, fila 5.');
    expect(barText()).toContain('. La zona cubre 4 casillas.');
    key('ArrowRight');
    expect(status()).toBe('Esa casilla queda fuera del tablero.');
    cursorAt(7, 4);
    key('b');
    expect(bar()).toBeTruthy();
  });

  test.each(['altKey', 'ctrlKey', 'metaKey'])(
    'ignores the keys pressed with %s',
    async (modifier) => {
      await form();
      shape('sphere');
      reach('1,5');
      fireEvent.click(button('Elegir en el tablero'));
      fireEvent.keyDown(canvas(), { key: 'ArrowRight', [modifier]: true });
      fireEvent.keyDown(canvas(), { key: 'Escape', [modifier]: true });
      cursorAt(4, 4);
      expect(bar()).toBeTruthy();
    },
  );

  test('drops the area when the creature leaves the board while it is being placed', async () => {
    const { world } = await form();
    shape('sphere');
    reach('1,5');
    fireEvent.click(button('Elegir en el tablero'));
    const store = (world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>).store;
    store.board.tokens = store.board.tokens.filter(({ id }) => id !== ORC);
    document.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => expect(bar()).toBeNull());
    expect(cells()).toBe(0);
  });

  test.each([
    ['Escape', () => key('Escape')],
    ['the button', () => fireEvent.click(barButton('Cancelar'))],
  ])('leaves the form as it was with %s, and the menu on it', async (_, leave) => {
    await form();
    tick(/^Aldara/);
    shape('sphere');
    reach('3');
    fireEvent.click(button('Elegir en el tablero'));
    key('ArrowRight');
    leave();
    expect(bar()).toBeNull();
    expect(cells()).toBe(0);
    expect(status()).toBe('Zona sin cambios.');
    expect(menuBox().style.display).toBe('');
    expect(within(panel()).getByLabelText(/^Alcance de la zona/)).toBeTruthy();
    expect(
      (within(panel()).getByRole('checkbox', { name: /^Aldara/ }) as HTMLInputElement).checked,
    ).toBe(true);
    expect(within(panel()).getByText('Elegir en el tablero')).toBeTruthy();
    expect(within(panel()).queryByText(/columna/)).toBeNull();
    expect(document.activeElement).toBe(button('Elegir en el tablero'));
  });

  test('is not left by a touch of the board or of the bar', async () => {
    await form();
    shape('sphere');
    reach('3');
    fireEvent.click(button('Elegir en el tablero'));
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(6, 6) });
    fireEvent.pointerDown(barButton('Cancelar'));
    expect(bar()).toBeTruthy();
    expect(screen.getByRole('group', { name: /^Zona de/ })).toBeTruthy();
    fireEvent.pointerDown(document.body);
    expect(bar()).toBeTruthy();
  });

  test('refuses to ask while the area is not placed, and says so', async () => {
    const { combat } = await form();
    tick(/^Aldara/);
    shape('cone');
    reach('3');
    ask();
    expect(alert()).toBe('Elige en el tablero dónde cae la zona.');
    shape('');
    ask();
    await waitFor(() => expect(combat.acts).toHaveLength(1));
  });

  test('refuses an area whose reach is not right', async () => {
    const { combat } = await form();
    tick(/^Aldara/);
    shape('sphere');
    ask();
    expect(alert()).toBe('Un múltiplo de 1,5 m de 1,5 a 18 m.');
    expect(combat.acts).toStrictEqual([]);
  });

  test('forgets the shape placed when another is chosen, but not the reach', async () => {
    await form();
    shape('sphere');
    reach('3');
    fireEvent.click(button('Elegir en el tablero'));
    key('Enter');
    expect(within(panel()).getByText(/^Esfera en/)).toBeTruthy();
    shape('cube');
    expect(within(panel()).queryByText(/^Esfera en/)).toBeNull();
    expect(within(panel()).queryByText(/^Cubo en/)).toBeNull();
    expect((within(panel()).getByLabelText(/^Alcance de la zona/) as HTMLInputElement).value).toBe(
      '3',
    );
  });

  test('ticks those on the area, and says that one of them is hidden', async () => {
    const { combat } = await form();
    shape('sphere');
    reach('1,5');
    fireEvent.click(button('Elegir en el tablero'));
    tap(4, 4);
    key('Enter');
    expect(within(panel()).getByText('En la zona hay una criatura oculta: Ogro.')).toBeTruthy();
    tick(/^Aldara/);
    fireEvent.click(button('Marcar a quienes están en la zona'));
    expect(within(panel()).getByText('Marcadas 2 criaturas de la zona.')).toBeTruthy();
    const checked = within(panel())
      .getAllByRole('checkbox')
      .filter((box) => (box as HTMLInputElement).checked)
      .map((box) => box.parentElement?.textContent?.trim().split(/,| \(/)[0]);
    expect(checked.sort()).toStrictEqual(['Aldara', 'Ogro', 'Trasgo']);
    fireEvent.click(button('Marcar a quienes están en la zona'));
    expect(
      within(panel())
        .getAllByRole('checkbox')
        .filter((box) => (box as HTMLInputElement).checked),
    ).toHaveLength(3);
    ask();
    await waitFor(() => expect(combat.acts).toHaveLength(1));
    const sent = combat.acts[0]?.act;
    expect(sent?.kind === 'save' && new Set(sent.targetIds)).toStrictEqual(
      new Set([ALDARA, GOBLIN, OGRE]),
    );
  });

  test('says when nobody is on the area, and never ticks anyone by itself', async () => {
    await form();
    shape('sphere');
    reach('1,5');
    fireEvent.click(button('Elegir en el tablero'));
    tap(7, 7);
    key('Enter');
    expect(within(panel()).queryByText(/oculta/)).toBeNull();
    expect(within(panel()).queryByText(/Marcad/)).toBeNull();
    fireEvent.click(button('Marcar a quienes están en la zona'));
    expect(
      within(panel()).getByText('En la zona no hay ninguna criatura que elegir.'),
    ).toBeTruthy();
    expect(
      within(panel())
        .getAllByRole('checkbox')
        .filter((box) => (box as HTMLInputElement).checked),
    ).toHaveLength(0);
  });

  test('says in the singular when one is ticked', async () => {
    await form();
    shape('sphere');
    reach('1,5');
    fireEvent.click(button('Elegir en el tablero'));
    tap(5, 4);
    key('Enter');
    fireEvent.click(button('Marcar a quienes están en la zona'));
    expect(within(panel()).getByText('Marcada 1 criatura de la zona.')).toBeTruthy();
  });

  test('keeps the form and says why when the server refuses', async () => {
    const { combat } = await form();
    tick(/^Aldara/);
    shape('sphere');
    reach('3');
    fireEvent.click(button('Elegir en el tablero'));
    key('Enter');
    combat.failure = 'out_of_range';
    ask();
    await waitFor(() => expect(alert()).toBe('El objetivo queda fuera de alcance.'));
    expect((within(panel()).getByLabelText('Zona') as HTMLSelectElement).value).toBe('sphere');
    expect(within(panel()).getByText(/^Esfera en/)).toBeTruthy();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  test('forgets the area when the form goes back to the list', async () => {
    await form();
    shape('sphere');
    fireEvent.click(button('Volver'));
    fireEvent.click(await within(panel()).findByRole('button', { name: /^Aliento/ }));
    expect((within(panel()).getByLabelText('Zona') as HTMLSelectElement).value).toBe('');
  });
});
