import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fitView, NO_INSET } from '../../../src/application/board/editor/viewport';
import type { Resources } from '../../../src/application/combat/CombatGateway';
import { DEFAULT_TABLE_SETTINGS } from '../../../src/domain/campaign/tableSettings';
import { openMap } from '../../domain/board/moveFixtures';
import {
  combatView,
  createFakeCombat,
  entry,
  type FakeCombat,
} from '../../fakes/fakeCombatGateway';
import { type TableWorld, tableWorld, USER } from '../board/tableWorld';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';

const A = 'b0000000-0000-4000-8000-00000000000a';
const ALDARA = 'a0000000-0000-4000-8000-0000000000a1';
const ORC = 'a0000000-0000-4000-8000-0000000000f1';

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

const resources = (changes: Partial<Resources> = {}): Resources => ({
  movementFeet: 30,
  movementLeftFeet: 30,
  action: true,
  bonus: true,
  reaction: true,
  attacksLeft: 1,
  ...changes,
});

const ownTurn = (changes: Partial<Resources> = {}) =>
  combatView(
    [
      entry({
        position: 1,
        label: 'Aldara',
        tokenIds: [ALDARA],
        mine: true,
        current: true,
        resources: resources(changes),
      }),
      entry({ position: 2, label: 'Orco', side: 'foe', tokenIds: [ORC], controller: 'gm' }),
    ],
    { round: 3 },
  );

async function table(
  combat: FakeCombat,
  tweak?: (world: TableWorld) => void,
  role: 'gm' | 'player' = 'player',
) {
  const world = await tableWorld(role, [
    { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
  ]);
  await world.campaignStore
    .as(role === 'gm' ? USER : 'owner')
    .setTableSettings(world.campaignId, { ...DEFAULT_TABLE_SETTINGS, distanceUnit: 'm' });
  tweak?.(world);
  renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
    auth: world.auth,
    campaigns: world.campaignStore.as(USER),
    board: world.gateway,
    seats: world.seats,
    combat,
  });
  await screen.findByRole('application');
  await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
  return world;
}

const bar = () => screen.findByRole('group', { name: 'Tu turno' });
const status = () => document.querySelector('.table-board-status')?.textContent;
const costLabel = () => document.querySelector('.piece-cost text')?.textContent;

describe('the bar of the turn', () => {
  test('tells the movement, and the action, bonus action and reaction as free or spent', async () => {
    await table(createFakeCombat(ownTurn({ movementLeftFeet: 20, bonus: false })));
    const group = await bar();
    expect(within(group).getByText('Movimiento: 6 m de 9 m')).toBeTruthy();
    expect(
      [...group.querySelectorAll('.turn-bar-chip')].map((chip) => chip.textContent),
    ).toStrictEqual(['Acción: libre', 'Adicional: gastada', 'Reacción: libre']);
    expect(
      within(group)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toStrictEqual(['Esprintar', 'Destrabarse', 'Esquivar']);
  });

  test('sends the act with the creature of the person, and says it is done', async () => {
    const combat = createFakeCombat(ownTurn());
    await table(combat);
    fireEvent.click(within(await bar()).getByRole('button', { name: 'Esquivar' }));
    await waitFor(() =>
      expect(combat.acts).toStrictEqual([
        {
          campaignId: expect.any(String),
          requestKey: expect.any(String),
          tokenId: ALDARA,
          act: { kind: 'action', action: 'dodge' },
        },
      ]),
    );
    await waitFor(() =>
      expect(
        within(screen.getByRole('group', { name: 'Tu turno' })).getByText(
          'Esquivar: hecho con Aldara.',
        ),
      ).toBeTruthy(),
    );
  });

  test('says why a button cannot be used, to the keyboard and the screen reader, and sends nothing', async () => {
    const combat = createFakeCombat(ownTurn({ action: false }));
    await table(combat);
    const dash = within(await bar()).getByRole('button', { name: /Esprintar/ });
    expect(dash.getAttribute('aria-disabled')).toBe('true');
    expect(dash.getAttribute('title')).toBe('Ya se ha gastado la acción de este turno.');
    expect(dash.getAttribute('aria-describedby')).toBe(dash.querySelector('span')?.id);
    expect(dash.textContent).toBe('Esprintar (Ya se ha gastado la acción de este turno.)');
    dash.focus();
    expect(document.activeElement).toBe(dash);
    fireEvent.click(dash);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(combat.acts).toStrictEqual([]);
  });

  test('says what the server refused, in Spanish', async () => {
    const combat = createFakeCombat(ownTurn());
    await table(combat);
    const group = await bar();
    combat.failure = 'nothing_left';
    fireEvent.click(within(group).getByRole('button', { name: 'Esprintar' }));
    await waitFor(() =>
      expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toContain(
        'Ya no te queda eso en este turno.',
      ),
    );
    expect(within(group).queryByText(/hecho con/)).toBeNull();
  });

  test('offers to stand up only to a prone creature', async () => {
    const combat = createFakeCombat(ownTurn());
    await table(combat, (world) => {
      const token = (world.fakes.get(A)?.store.board.tokens ?? []).find(({ id }) => id === ALDARA);
      if (token) token.conditions = ['prone'];
    });
    const group = await bar();
    expect(
      within(group)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toStrictEqual(['Levantarse', 'Esprintar', 'Destrabarse', 'Esquivar']);
    fireEvent.click(within(group).getByRole('button', { name: 'Levantarse' }));
    await waitFor(() =>
      expect(combat.acts[0]?.act).toStrictEqual({ kind: 'action', action: 'stand' }),
    );
  });

  test('is not there for a creature that is not the person’s, nor with no combat', async () => {
    const other = combatView([entry({ current: true, tokenIds: [ORC], resources: resources() })]);
    await table(createFakeCombat(other));
    await waitFor(() =>
      expect(screen.getByRole('region', { name: 'Combate Asalto 2' })).toBeTruthy(),
    );
    expect(screen.queryByRole('group', { name: 'Tu turno' })).toBeNull();
  });
});

describe('the bar in a slot of several creatures', () => {
  const pack = () =>
    combatView([
      entry({
        current: true,
        label: 'Orco',
        side: 'foe',
        count: 2,
        tokenIds: [ORC, ALDARA],
        controller: 'gm',
        resources: resources(),
      }),
    ]);

  test('says which creature acts, and acts with the one the game master chooses', async () => {
    const combat = createFakeCombat(pack());
    combat.views.set('gm', pack());
    await table(combat, undefined, 'gm');
    const group = await bar();
    const chooser = within(group).getByRole('combobox', { name: 'Actúa con' }) as HTMLSelectElement;
    expect(chooser.value).toBe(ORC);
    expect([...chooser.options].map((option) => option.textContent)).toStrictEqual([
      'Orco',
      'Aldara',
    ]);
    fireEvent.change(chooser, { target: { value: ALDARA } });
    fireEvent.click(within(group).getByRole('button', { name: 'Destrabarse' }));
    await waitFor(() => expect(combat.acts[0]).toMatchObject({ tokenId: ALDARA }));
    await waitFor(() =>
      expect(within(group).getByText('Destrabarse: hecho con Aldara.')).toBeTruthy(),
    );
  });

  test('has no chooser for a slot of one', async () => {
    await table(createFakeCombat(ownTurn()));
    await bar();
    expect(screen.queryByRole('combobox', { name: 'Actúa con' })).toBeNull();
  });
});

describe('the board in a combat', () => {
  test('rings the creature in turn, with a solid ring that the selection does not hide', async () => {
    await table(createFakeCombat(ownTurn()));
    await waitFor(() => expect(document.querySelector('.piece-turn')).toBeTruthy());
    expect(document.querySelectorAll('.piece-turn')).toHaveLength(1);
    expect(document.querySelector('.piece-turn')?.getAttribute('data-turn')).toBe(ALDARA);
  });

  test('rings nobody out of a combat, nor a creature the person does not see', async () => {
    await table(createFakeCombat(null));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(document.querySelector('.piece-turn')).toBeNull();
    const unseen = combatView([entry({ current: true, tokenIds: ['gone'] })]);
    cleanup();
    await table(createFakeCombat(unseen));
    await waitFor(() => expect(screen.getByRole('region', { name: /Combate/ })).toBeTruthy());
    expect(document.querySelector('.piece-turn')).toBeNull();
  });

  test('counts what is left of the turn: a route that does not reach says so', async () => {
    await table(createFakeCombat(ownTurn({ movementLeftFeet: 10 })));
    await bar();
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(1, 1) });
    fireEvent.pointerMove(canvas(), { ...mouse, ...cell(5, 1) });
    await waitFor(() => expect(costLabel()).toBe('6 m: no te llega, te quedan 3 m'));
    fireEvent.pointerUp(canvas(), { ...mouse, ...cell(5, 1) });
    await waitFor(() =>
      expect(status()).toBe('Queda lejos: te quedan 3 m de movimiento en este turno.'),
    );
  });

  test('lets it walk what is left of the turn', async () => {
    const world = await table(createFakeCombat(ownTurn({ movementLeftFeet: 10 })));
    await bar();
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(1, 1) });
    fireEvent.pointerMove(canvas(), { ...mouse, ...cell(3, 1) });
    await waitFor(() => expect(costLabel()).toBe('3 m'));
    fireEvent.pointerUp(canvas(), { ...mouse, ...cell(3, 1) });
    await waitFor(() => expect(status()).toContain('Te mueves'));
    const moved = world.fakes.get(A)?.store.board.tokens.find(({ id }) => id === ALDARA);
    expect(moved).toMatchObject({ x: 3, y: 1 });
  });

  test('tells a prone creature to stand up, in the preview and after the drop, and sends no move', async () => {
    const world = await table(createFakeCombat(ownTurn()), (made) => {
      const token = (made.fakes.get(A)?.store.board.tokens ?? []).find(({ id }) => id === ALDARA);
      if (token) token.conditions = ['prone'];
    });
    await bar();
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(1, 1) });
    fireEvent.pointerMove(canvas(), { ...mouse, ...cell(3, 1) });
    await waitFor(() => expect(costLabel()).toBe('Derribado: levántate primero'));
    fireEvent.pointerUp(canvas(), { ...mouse, ...cell(3, 1) });
    await waitFor(() =>
      expect(status()).toBe('Derribado: hay que levantarse antes de echar a andar.'),
    );
    const still = world.fakes.get(A)?.store.board.tokens.find(({ id }) => id === ALDARA);
    expect(still).toMatchObject({ x: 1, y: 1 });
  });

  test('walks as it did when it is not the turn of the creature', async () => {
    const waiting = combatView([
      entry({ position: 1, tokenIds: [ORC], current: true, controller: 'gm' }),
      entry({
        position: 2,
        tokenIds: [ALDARA],
        mine: true,
        resources: resources({ movementLeftFeet: 0 }),
      }),
    ]);
    await table(createFakeCombat(waiting));
    await waitFor(() => expect(screen.getByRole('region', { name: /Combate/ })).toBeTruthy());
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(1, 1) });
    fireEvent.pointerMove(canvas(), { ...mouse, ...cell(3, 1) });
    await waitFor(() => expect(costLabel()).toBe('3 m'));
  });
});
