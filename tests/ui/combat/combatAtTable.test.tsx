import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { openMap } from '../../domain/board/moveFixtures';
import {
  combatView,
  createFakeCombat,
  entry,
  type FakeCombat,
} from '../../fakes/fakeCombatGateway';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';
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

const truth = combatView(
  [
    entry({ position: 1, label: 'Aldara', tokenIds: [ALDARA], mine: false, initiative: 15 }),
    entry({
      position: 2,
      label: 'Orco',
      side: 'foe',
      tokenIds: [ORC],
      current: true,
      initiative: 12,
    }),
  ],
  { round: 3 },
);
const group = combatView(
  [
    entry({ position: 1, label: 'Aldara', tokenIds: [ALDARA], mine: true, initiative: 15 }),
    entry({ position: 2, label: null, side: null, count: 0, current: true, initiative: null }),
  ],
  { round: 3 },
);

function narrow() {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: false,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  );
}

async function table(role: 'gm' | 'player', combat: FakeCombat) {
  const world: TableWorld = await tableWorld(role, [
    { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
  ]);
  const tableEvents = createFakeTableEvents();
  renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
    tableEvents,
    auth: world.auth,
    campaigns: world.campaignStore.as(USER),
    board: world.gateway,
    seats: world.seats,
    combat,
  });
  await screen.findByRole('application');
  return { world, tableEvents };
}

const asked = (combat: FakeCombat) => combat.calls.filter((call) => call.startsWith('view:'));

describe('the combat at the table, with room', () => {
  test('is a panel over the chat, in the same column, and has no tab', async () => {
    const combat = createFakeCombat(group);
    combat.views.set('gm', truth);
    await table('player', combat);
    const panel = await screen.findByRole('region', { name: 'Combate Asalto 3' });
    expect(panel.closest('#table-panel-chat')).toBeTruthy();
    expect(panel.nextElementSibling?.className).toContain('chat-panel');
    expect(screen.queryAllByRole('tab')).toEqual([]);
    expect(within(panel).getByText('Desconocido')).toBeTruthy();
    expect(asked(combat)).toStrictEqual(['view:party']);
  });

  test('the game master is told the truth, and follows where the board is looked from', async () => {
    const combat = createFakeCombat(group);
    combat.views.set('gm', truth);
    await table('gm', combat);
    const panel = await screen.findByRole('region', { name: 'Combate Asalto 3' });
    await waitFor(() => expect(within(panel).getByText('Orco')).toBeTruthy());
    expect(asked(combat)).toStrictEqual(['view:gm']);
    fireEvent.change(screen.getByRole('combobox', { name: 'Ver como' }), {
      target: { value: 'party' },
    });
    await waitFor(() => expect(within(panel).getByText('Desconocido')).toBeTruthy());
    expect(asked(combat)).toStrictEqual(['view:gm', 'view:party']);
  });

  test('has no panel while there is no combat, and says nothing when the function is not there', async () => {
    const combat = createFakeCombat(null);
    combat.failure = 'unavailable';
    await table('gm', combat);
    await waitFor(() => expect(asked(combat).length).toBeGreaterThan(0));
    expect(screen.queryByRole('region', { name: /Combate/ })).toBeNull();
    expect(screen.queryAllByRole('alert').map((alert) => alert.textContent)).toStrictEqual(['']);
  });

  test('the banner says whose turn it is', async () => {
    const combat = createFakeCombat(group);
    await table('player', combat);
    await waitFor(() =>
      expect(screen.getByRole('region', { name: 'Turno de la mesa' }).textContent).toContain(
        'Asalto 3 · Turno de Desconocido',
      ),
    );
  });
});

describe('the combat at the table, narrow', () => {
  test('is a tab of its own while there is a combat, and the board still opens first', async () => {
    narrow();
    const combat = createFakeCombat(group);
    await table('player', combat);
    await waitFor(() =>
      expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toStrictEqual([
        'Tablero',
        'Combate',
        'Chat',
      ]),
    );
    expect(screen.getByRole('tab', { name: 'Tablero' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('tab', { name: 'Combate' }));
    const panel = screen.getByRole('tabpanel', { name: 'Combate' });
    expect(panel.id).toBe('table-panel-combat');
    expect(within(panel).getByRole('region', { name: 'Combate Asalto 3' })).toBeTruthy();
  });

  test('has no tab without a combat, and the tab goes when the combat ends', async () => {
    narrow();
    const combat = createFakeCombat(null);
    const { tableEvents, world } = await table('player', combat);
    expect(screen.queryByRole('tab', { name: 'Combate' })).toBeNull();
    combat.views.set('party', group);
    tableEvents.emit(world.campaignId, { kind: 'combat' });
    fireEvent.click(await screen.findByRole('tab', { name: 'Combate' }));
    expect(screen.getByRole('tab', { name: 'Combate' }).getAttribute('aria-selected')).toBe('true');
    combat.views.set('party', null);
    tableEvents.emit(world.campaignId, { kind: 'combat' });
    await waitFor(() => expect(screen.queryByRole('tab', { name: 'Combate' })).toBeNull());
    expect(screen.getByRole('tab', { name: 'Chat' }).getAttribute('aria-selected')).toBe('true');
  });
});

describe('the buttons of the game master', () => {
  const startButton = () => screen.findByRole('button', { name: '¡Combate!' });

  test('a player has none', async () => {
    await table('player', createFakeCombat(null));
    await screen.findByRole('link', { name: 'Gestionar la partida' });
    expect(screen.queryByRole('button', { name: '¡Combate!' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Fin del combate' })).toBeNull();
  });

  test('«¡Combate!» is in the header, beside the way to manage the game', async () => {
    await table('gm', createFakeCombat(null));
    const start = await startButton();
    expect(start.closest('.table-header')).toBeTruthy();
    expect(start.getAttribute('aria-haspopup')).toBe('dialog');
    expect(start.getAttribute('aria-expanded')).toBe('false');
  });

  test('starts a combat with the party and the foes in view, and gives the focus back', async () => {
    const combat = createFakeCombat(null);
    await table('gm', combat);
    const start = await startButton();
    fireEvent.click(start);
    const dialog = await screen.findByRole('dialog', { name: 'Empezar un combate' });
    expect(start.getAttribute('aria-expanded')).toBe('true');
    expect(within(dialog).getByRole('checkbox', { name: 'Aldara Grupo' })).toBeTruthy();
    expect(within(dialog).getByRole('checkbox', { name: 'Orco Enemigo' })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Empezar el combate' }));
    await waitFor(() => expect(combat.started).toHaveLength(1));
    expect(combat.started[0]).toMatchObject({ tokenIds: [ALDARA, ORC], surprised: [] });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(start);
  });

  test('says why a start was refused, and a retry is the same start', async () => {
    const combat = createFakeCombat(null);
    combat.failure = 'combat_running';
    await table('gm', combat);
    fireEvent.click(await startButton());
    const submit = await screen.findByRole('button', { name: 'Empezar el combate' });
    fireEvent.click(submit);
    expect((await screen.findByText('Ya hay un combate en marcha.')).getAttribute('role')).toBe(
      'alert',
    );
    combat.failure = null;
    fireEvent.click(screen.getByRole('button', { name: 'Empezar el combate' }));
    await waitFor(() => expect(combat.started).toHaveLength(2));
    expect(combat.started[1]?.requestKey).toBe(combat.started[0]?.requestKey);
  });

  test('Escape closes the dialog and the focus goes back to the button', async () => {
    await table('gm', createFakeCombat(null));
    const start = await startButton();
    fireEvent.click(start);
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(start);
  });

  test('with a combat on, the button ends it, after a confirmation', async () => {
    const combat = createFakeCombat(truth);
    combat.views.set('gm', truth);
    await table('gm', combat);
    expect(screen.queryByRole('button', { name: '¡Combate!' })).toBeNull();
    const end = await screen.findByRole('button', { name: 'Fin del combate' });
    fireEvent.click(end);
    const dialog = await screen.findByRole('alertdialog', { name: '¿Terminar el combate?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Seguir con el combate' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(combat.calls).not.toContain('end');
    fireEvent.click(end);
    fireEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Sí, terminar el combate',
      }),
    );
    await waitFor(() => expect(combat.calls).toContain('end'));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });

  test('the dialog that opened for a start does not turn into the end when the combat begins', async () => {
    const combat = createFakeCombat(null);
    combat.views.set('gm', null);
    await table('gm', combat);
    fireEvent.click(await startButton());
    combat.views.set('gm', truth);
    fireEvent.click(await screen.findByRole('button', { name: 'Empezar el combate' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(await screen.findByRole('button', { name: 'Fin del combate' })).toBeTruthy();
  });
});
