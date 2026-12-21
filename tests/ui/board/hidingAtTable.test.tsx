import {
  act,
  cleanup,
  createEvent,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fitView, NO_INSET } from '../../../src/application/board/editor/viewport';
import { openMap } from '../../domain/board/moveFixtures';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';
import { boardToken } from '../../server/board/boardFixtures';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { openMapTools } from './mapTools';
import type { TableWorld } from './tableWorld';
import { tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';
const MINE = 'a0000000-0000-4000-8000-0000000000a1';
const WOLF = 'a0000000-0000-4000-8000-0000000000c1';
const WOLF_PLACE = [11];

beforeEach(() => {
  localStorage.clear();
  const ctx = recordingContext();
  vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ctx as never);
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const fit = fitView({ width: 8, height: 8 }, { width: 800, height: 600 }, NO_INSET);
const store = (world: TableWorld) =>
  (world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>).store;
const wolf = (world: TableWorld) => store(world).board.tokens.find(({ id }) => id === WOLF);

async function table(role: 'gm' | 'player', marks: [number, number][] = [], noticeDc = 12) {
  const world = await tableWorld(role, [
    { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
  ]);
  store(world).board.tokens.push(
    boardToken({
      id: WOLF,
      side: 'foe',
      ownerId: null,
      label: 'Lobo',
      x: 3,
      y: 1,
      hidden: true,
      noticeDc,
    }),
  );
  for (const [score, dc] of marks) {
    const found = score >= dc;
    store(world).marks.push({
      zoneId: WOLF,
      tokenId: MINE,
      score,
      dc,
      found,
      ...(found && { cells: WOLF_PLACE }),
    });
  }
  return world;
}

const open = (world: TableWorld, events = createFakeTableEvents()) =>
  renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
    auth: world.auth,
    campaigns: world.campaignStore.as(USER),
    board: world.gateway,
    seats: world.seats,
    tableEvents: events,
  });

const nextVersion = (world: TableWorld, events: ReturnType<typeof createFakeTableEvents>) => {
  store(world).board.version += 1;
  act(() =>
    events.emit(world.campaignId, {
      kind: 'board',
      boardId: A,
      version: store(world).board.version,
    }),
  );
};

const board = async () => {
  const stage = await screen.findByRole('application');
  openMapTools();
  return stage;
};
const stirs = () => document.querySelectorAll('.found-zone[data-kind="stir"]');
const notice = () => document.querySelector('.table-board-found')?.textContent;
const summary = () => document.querySelector('.visually-hidden[id^="board-summary"]')?.textContent;

describe('a creature that hides and that a player’s token noticed', () => {
  test('is something that stirs where it is, marked with its own sign and told in the description', async () => {
    const world = await table('player', [[14, 12]]);
    open(world);
    await board();
    await waitFor(() => expect(stirs()).toHaveLength(1));
    expect(stirs()[0]?.querySelectorAll('.found-cell')).toHaveLength(1);
    expect(stirs()[0]?.querySelector('.found-sign circle.found-sign-spot')).not.toBeNull();
    expect(stirs()[0]?.querySelector('.found-sign circle.found-sign-ink')).not.toBeNull();
    expect(stirs()[0]?.querySelector('.found-sign path')).toBeNull();
    expect(summary()).toContain('algo que se movía en la columna 4, fila 2');
  });

  test('is not shown, named or numbered: the page is the one of a board where nothing hides', async () => {
    const world = await table('player', [[14, 12]]);
    open(world);
    await board();
    await waitFor(() => expect(stirs()).toHaveLength(1));
    const page = document.body.innerHTML;
    for (const leak of ['Lobo', WOLF, 'CD', 'contra', 'Criatura', 'Revelar', 'Secretos']) {
      expect(page).not.toContain(leak);
    }
    expect(wolf(world)).toMatchObject({ hidden: true });
  });

  test('is missed without a sign, a word or a difference when the check fails', async () => {
    const world = await table('player', [[11, 12]]);
    open(world);
    await board();
    await waitFor(() => expect(world.gateway.asked).toHaveLength(1));
    expect(stirs()).toHaveLength(0);
    expect(summary()).not.toContain('algo que se movía');
    expect(notice()).toBe('');
  });

  test('is told as that something moves there when it is noticed after the board was open, and not again', async () => {
    const events = createFakeTableEvents();
    const world = await table('player');
    open(world, events);
    await board();
    await waitFor(() => expect(world.gateway.asked).toHaveLength(1));
    expect(notice()).toBe('');
    store(world).marks.push({
      zoneId: WOLF,
      tokenId: MINE,
      score: 14,
      dc: 12,
      found: true,
      cells: WOLF_PLACE,
    });
    nextVersion(world, events);
    await waitFor(() => expect(notice()).toBe('Algo se mueve ahí'));
    expect(stirs()).toHaveLength(1);
    nextVersion(world, events);
    await waitFor(() => expect(world.gateway.asked).toHaveLength(3));
    expect(notice()).toBe('Algo se mueve ahí');
  });

  test('is not there any more once the game master shows it', async () => {
    const events = createFakeTableEvents();
    const world = await table('player', [[14, 12]]);
    open(world, events);
    await board();
    await waitFor(() => expect(stirs()).toHaveLength(1));
    (wolf(world) as { hidden: boolean }).hidden = false;
    nextVersion(world, events);
    await waitFor(() => expect(stirs()).toHaveLength(0));
  });
});

describe('a creature that hides, as the game master reads it', () => {
  const panel = () => screen.findByRole('complementary', { name: 'Secretos' });
  const openPanel = async () => {
    await board();
    fireEvent.click(screen.getByRole('button', { name: 'Secretos' }));
    return panel();
  };

  test('is a row with its name, its difficulty and what each token made of it, and a button to reveal it once it was noticed', async () => {
    const world = await table('gm', [[14, 12]]);
    open(world);
    const aside = await openPanel();
    await waitFor(() => expect(within(aside).getByText('Lobo')).toBeTruthy());
    expect(within(aside).getByText('Criatura oculta')).toBeTruthy();
    expect(within(aside).getByText('CD 12')).toBeTruthy();
    expect(within(aside).getByText('Aldara 14 contra 12 · lo nota')).toBeTruthy();
    expect(within(aside).getByRole('button', { name: 'Revelar' })).toBeTruthy();
  });

  test('has no button while nobody noticed it', async () => {
    const world = await table('gm', [[9, 12]]);
    open(world);
    const aside = await openPanel();
    await waitFor(() => expect(within(aside).getByText('Aldara 9 contra 12')).toBeTruthy());
    expect(within(aside).queryByRole('button', { name: 'Revelar' })).toBeNull();
  });

  test('is shown to the players with the button, and leaves the panel', async () => {
    const world = await table('gm', [[14, 12]]);
    open(world);
    const aside = await openPanel();
    fireEvent.click(await within(aside).findByRole('button', { name: 'Revelar' }));
    await waitFor(() => expect(wolf(world)?.hidden).toBe(false));
    await waitFor(() =>
      expect(document.querySelector('.table-board-status')?.textContent).toBe(
        'La ficha «Lobo» se muestra a los jugadores.',
      ),
    );
    await waitFor(() =>
      expect(within(aside).queryByRole('button', { name: 'Revelar' })).toBeNull(),
    );
  });

  test('is told to the game master when a token notices it, and where to reveal it', async () => {
    const events = createFakeTableEvents();
    const world = await table('gm');
    open(world, events);
    await board();
    await waitFor(() => expect(world.gateway.asked).toHaveLength(1));
    expect(notice()).toBe('');
    store(world).marks.push({
      zoneId: WOLF,
      tokenId: MINE,
      score: 14,
      dc: 12,
      found: true,
      cells: WOLF_PLACE,
    });
    nextVersion(world, events);
    await waitFor(() =>
      expect(notice()).toBe(
        'Aldara ha notado a «Lobo», que se esconde. Puedes revelar la ficha desde Secretos.',
      ),
    );
  });
});

describe('the difficulty to notice, in the menu of a token', () => {
  const stage = () => document.querySelector('.table-board-stage') as HTMLElement;
  const rightClick = (x: number, y: number) =>
    fireEvent(
      stage(),
      createEvent.contextMenu(stage(), {
        clientX: fit.x + (x + 0.5) * fit.cellPx,
        clientY: fit.y + (y + 0.5) * fit.cellPx,
      }),
    );
  const pick = (name: string) =>
    fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name }));

  test('is chosen for a token that hides, and the answer says nothing of what it is for', async () => {
    const world = await table('gm', [], 12);
    store(world).board.tokens = store(world).board.tokens.map((token) =>
      token.id === WOLF ? { ...token, noticeDc: null } : token,
    );
    open(world);
    await board();
    await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
    rightClick(3, 1);
    await screen.findByRole('menu', { name: 'Ficha de Lobo' });
    pick('Que la noten (nadie la nota)');
    pick('CD 15');
    await waitFor(() => expect(wolf(world)?.noticeDc).toBe(15));
    await waitFor(() =>
      expect(document.querySelector('.table-board-status')?.textContent).toBe(
        'La ficha «Lobo» se esconde y el grupo podrá notarla.',
      ),
    );
  });

  test('is taken away from the same menu', async () => {
    const world = await table('gm');
    open(world);
    await board();
    await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
    rightClick(3, 1);
    await screen.findByRole('menu', { name: 'Ficha de Lobo' });
    pick('Que la noten (CD 12)');
    pick('Que nadie la note');
    await waitFor(() => expect(wolf(world)?.noticeDc).toBeNull());
  });
});

describe('revealing a creature that is no longer there', () => {
  test('asks nothing of the server when the token was removed since the panel was read', async () => {
    const events = createFakeTableEvents();
    const world = await table('gm', [[14, 12]]);
    open(world, events);
    await board();
    fireEvent.click(screen.getByRole('button', { name: 'Secretos' }));
    const aside = await screen.findByRole('complementary', { name: 'Secretos' });
    const button = await within(aside).findByRole('button', { name: 'Revelar' });
    world.gateway.holdSecrets();
    store(world).board.tokens = store(world).board.tokens.filter(({ id }) => id !== WOLF);
    nextVersion(world, events);
    await waitFor(() => expect(world.gateway.asked.length).toBeGreaterThan(1));
    const version = store(world).board.version;
    fireEvent.click(button);
    expect(store(world).board.version).toBe(version);
    expect(document.querySelector('.table-board-status')?.textContent).not.toContain('Lobo');
  });
});

describe('who noticed it', () => {
  test('is told as «Una ficha» when the token is not on the board any more', async () => {
    const events = createFakeTableEvents();
    const world = await table('gm');
    open(world, events);
    await board();
    await waitFor(() => expect(world.gateway.asked).toHaveLength(1));
    store(world).marks.push({
      zoneId: WOLF,
      tokenId: 'a0000000-0000-4000-8000-0000000000ee',
      score: 14,
      dc: 12,
      found: true,
    });
    nextVersion(world, events);
    await waitFor(() =>
      expect(notice()).toBe(
        'Una ficha ha notado a «Lobo», que se esconde. Puedes revelar la ficha desde Secretos.',
      ),
    );
  });
});
