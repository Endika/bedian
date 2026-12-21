import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { SecretsAnswer } from '../../../src/application/board/BoardGateway';
import type { GridMap, Zone } from '../../../src/domain/board/GridMap';
import { openMap } from '../../domain/board/moveFixtures';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { openMapTools } from './mapTools';
import type { TableWorld } from './tableWorld';
import { tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';
const MINE = 'a0000000-0000-4000-8000-0000000000a1';
const FOE = 'a0000000-0000-4000-8000-0000000000f1';

const trap: Zone = {
  id: 'z1',
  kind: 'trap',
  name: 'Losa suelta',
  dc: 15,
  skillId: null,
  cells: [10, 11],
};
const secret: Zone = {
  id: 'z2',
  kind: 'secret',
  name: 'Nota tras el cuadro',
  dc: 12,
  skillId: null,
  cells: [30],
};
const hiding = (...zones: Zone[]): GridMap => ({ ...openMap(8, 8), fog: false, zones });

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
  vi.unstubAllGlobals();
});

const open = (world: TableWorld, extra: Parameters<typeof renderApp>[1] = {}) =>
  renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
    auth: world.auth,
    campaigns: world.campaignStore.as(USER),
    board: world.gateway,
    seats: world.seats,
    ...extra,
  });

const table = (role: 'gm' | 'player', ...zones: Zone[]) =>
  tableWorld(role, [{ id: A, name: 'La cripta', map: hiding(...zones) }]);
const store = (world: TableWorld) =>
  (world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>).store;
const noticed = (world: TableWorld, zoneId: string, score: number, dc: number, tokenId = MINE) =>
  store(world).marks.push({ zoneId, tokenId, score, dc, found: score >= dc });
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
const signs = (kind?: string) =>
  document.querySelectorAll(kind ? `.found-zone[data-kind="${kind}"]` : '.found-zone');
const notice = () => document.querySelector('.table-board-found')?.textContent;
const board = async () => {
  const stage = await screen.findByRole('application');
  openMapTools();
  return stage;
};

describe('what a player’s tokens found', () => {
  test('is marked on its cells, in a shape for a trap and another for a secret, and told in the description', async () => {
    const world = await table('player', trap, secret);
    noticed(world, 'z1', 17, 15);
    noticed(world, 'z2', 14, 12);
    open(world);
    await board();
    await waitFor(() => expect(signs()).toHaveLength(2));
    expect(signs('trap')[0]?.querySelectorAll('.found-cell')).toHaveLength(2);
    expect(signs('trap')[0]?.querySelector('.found-sign path')).not.toBeNull();
    expect(signs('secret')[0]?.querySelector('.found-sign circle')).not.toBeNull();
    expect(document.querySelector('.visually-hidden[id^="board-summary"]')?.textContent).toContain(
      'Tus fichas han notado una trampa en la columna 4, fila 2; algo escondido en la columna 7, fila 4.',
    );
    expect(world.gateway.asked).toStrictEqual([{ boardId: A, viewer: 'party' }]);
  });

  test('says nothing, and shows nothing, of what was missed', async () => {
    const world = await table('player', trap, secret);
    noticed(world, 'z1', 17, 15);
    noticed(world, 'z2', 9, 12);
    open(world);
    await board();
    await waitFor(() => expect(signs()).toHaveLength(1));
    const page = document.body.innerHTML;
    for (const leak of [
      'Nota tras el cuadro',
      'z2',
      'CD',
      'contra',
      'Secretos',
      'Losa suelta',
      'No notas',
    ]) {
      expect(page).not.toContain(leak);
    }
    expect(signs('secret')).toHaveLength(0);
  });

  test('does not tell on opening, reloading or changing the viewer, but only on what is new since the last answer', async () => {
    const events = createFakeTableEvents();
    const world = await table('player', trap, secret);
    noticed(world, 'z1', 17, 15);
    open(world, { tableEvents: events });
    await board();
    await waitFor(() => expect(signs()).toHaveLength(1));
    expect(notice()).toBe('');
    noticed(world, 'z2', 14, 12);
    nextVersion(world, events);
    await waitFor(() => expect(notice()).toBe('Notas algo escondido por aquí'));
    expect(signs()).toHaveLength(2);
    expect(
      screen
        .getAllByRole('status')
        .some((element) => element.textContent === 'Notas algo escondido por aquí'),
    ).toBe(true);
    nextVersion(world, events);
    await waitFor(() => expect(world.gateway.asked).toHaveLength(3));
    expect(notice()).toBe('Notas algo escondido por aquí');
  });

  test('tells a trap as something odd on the floor', async () => {
    const events = createFakeTableEvents();
    const world = await table('player', trap);
    open(world, { tableEvents: events });
    await board();
    await waitFor(() => expect(world.gateway.asked).toHaveLength(1));
    noticed(world, 'z1', 20, 15);
    nextVersion(world, events);
    await waitFor(() => expect(notice()).toBe('Notas algo raro en el suelo'));
  });

  test('is asked when the version changes, and never by the five second refresh', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const world = await table('player', trap);
    open(world);
    await board();
    await waitFor(() => expect(world.gateway.asked).toHaveLength(1));
    const views = world.gateway.views.length;
    await act(async () => void (await vi.advanceTimersByTimeAsync(15000)));
    expect(world.gateway.views.length).toBeGreaterThan(views);
    expect(world.gateway.asked).toHaveLength(1);
    store(world).board.version += 1;
    await act(async () => void (await vi.advanceTimersByTimeAsync(5000)));
    await waitFor(() => expect(world.gateway.asked).toHaveLength(2));
  });

  test('goes on as if nothing had been found when the request fails, with no word of it, and tries again with the next version', async () => {
    const events = createFakeTableEvents();
    const world = await table('player', trap);
    noticed(world, 'z1', 17, 15);
    world.gateway.failSecrets({ ok: false, error: 'network' });
    open(world, { tableEvents: events });
    await board();
    await waitFor(() => expect(world.gateway.asked).toHaveLength(1));
    expect(signs()).toHaveLength(0);
    expect(screen.queryAllByRole('alert').map((alert) => alert.textContent)).toStrictEqual(['']);
    expect(notice()).toBe('');
    world.gateway.failSecrets(null);
    nextVersion(world, events);
    await waitFor(() => expect(signs()).toHaveLength(1));
    expect(notice()).toBe('');
  });

  test('keeps what it knew when a later request fails', async () => {
    const events = createFakeTableEvents();
    const world = await table('player', trap);
    noticed(world, 'z1', 17, 15);
    open(world, { tableEvents: events });
    await board();
    await waitFor(() => expect(signs()).toHaveLength(1));
    world.gateway.failSecrets({ ok: false, error: 'unknown' });
    nextVersion(world, events);
    await waitFor(() => expect(world.gateway.asked).toHaveLength(2));
    expect(signs()).toHaveLength(1);
  });

  test('is asked one request at a time, and throws away the answer of an old version', async () => {
    const events = createFakeTableEvents();
    const world = await table('player', trap, secret);
    const held = world.gateway.holdSecrets();
    open(world, { tableEvents: events });
    await board();
    await waitFor(() => expect(held).toHaveLength(1));
    nextVersion(world, events);
    nextVersion(world, events);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(held).toHaveLength(1);
    const version = store(world).board.version;
    const answer = (id: string, kind: 'trap' | 'secret', at: number): SecretsAnswer => ({
      version,
      viewer: 'party',
      view: 'found',
      zones: [{ id, kind, cells: [at] }],
    });
    held[0]?.settle({ ok: true, value: answer('z1', 'trap', 10) });
    await waitFor(() => expect(held).toHaveLength(2));
    expect(signs()).toHaveLength(0);
    held[1]?.settle({ ok: true, value: answer('z2', 'secret', 30) });
    await waitFor(() => expect(signs()).toHaveLength(1));
    expect(signs('secret')).toHaveLength(1);
    expect(held).toHaveLength(2);
  });

  test('throws away an answer that is older than the version on screen', async () => {
    const world = await table('player', trap);
    store(world).board.version = 5;
    const held = world.gateway.holdSecrets();
    open(world);
    await board();
    await waitFor(() => expect(held).toHaveLength(1));
    held[0]?.settle({
      ok: true,
      value: {
        version: 4,
        viewer: 'party',
        view: 'found',
        zones: [{ id: 'z1', kind: 'trap', cells: [10] }],
      },
    });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(signs()).toHaveLength(0);
  });

  test('a move that finds nothing looks the same whether or not the map hides something', async () => {
    const pages: string[] = [];
    for (const zones of [[], [trap, secret]]) {
      const events = createFakeTableEvents();
      const world = await table('player', ...zones);
      open(world, { tableEvents: events });
      await board();
      await waitFor(() => expect(world.gateway.asked).toHaveLength(1));
      await world.gateway.move({
        boardId: A,
        tokenId: MINE,
        path: [{ x: 2, y: 1 }],
        version: store(world).board.version,
      });
      noticed(world, 'z1', 5, 15);
      nextVersion(world, events);
      await waitFor(() => expect(world.gateway.asked).toHaveLength(2));
      await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 50))));
      pages.push(document.querySelector('.table-boards')?.innerHTML ?? '');
      cleanup();
    }
    expect(pages[0]).not.toBe('');
    expect(pages[1]).toBe(pages[0]);
  });
});

describe('the clue of what a player’s tokens found', () => {
  const hiss = { text: 'un siseo tras el muro', sense: 'sound', feet: 20 } as const;
  const smell = { text: '<img src=x onerror=alert(1)> humo', sense: 'smell', feet: 20 } as const;

  test('is told as its words in the notice, the mark and the description, never read as markup', async () => {
    const events = createFakeTableEvents();
    const world = await table('player', { ...trap, clue: hiss }, { ...secret, clue: smell });
    open(world, { tableEvents: events });
    await board();
    await waitFor(() => expect(world.gateway.asked).toHaveLength(1));
    noticed(world, 'z1', 17, 15);
    nextVersion(world, events);
    await waitFor(() => expect(notice()).toBe('Oyes: un siseo tras el muro'));
    expect(signs('trap')[0]?.getAttribute('data-sense')).toBe('sound');
    expect(signs('trap')[0]?.querySelector('.found-sense')).not.toBeNull();
    noticed(world, 'z2', 14, 12);
    nextVersion(world, events);
    await waitFor(() => expect(notice()).toBe('Hueles: <img src=x onerror=alert(1)> humo'));
    expect(document.querySelector('.table-board img[src="x"]')).toBeNull();
    expect(document.querySelector('img[src="x"]')).toBeNull();
    expect(document.querySelector('.visually-hidden[id^="board-summary"]')?.textContent).toContain(
      'una trampa en la columna 4, fila 2 (Oyes: un siseo tras el muro)',
    );
  });

  test('gives a clue seen no badge, and a zone without one the words of its kind', async () => {
    const events = createFakeTableEvents();
    const world = await table(
      'player',
      { ...trap, clue: { text: 'un arañazo', sense: 'sight', feet: 10 } },
      secret,
    );
    open(world, { tableEvents: events });
    await board();
    await waitFor(() => expect(world.gateway.asked).toHaveLength(1));
    noticed(world, 'z1', 17, 15);
    noticed(world, 'z2', 14, 12);
    nextVersion(world, events);
    await waitFor(() => expect(notice()).toBe('Ves: un arañazo. Notas algo escondido por aquí'));
    expect(document.querySelectorAll('.found-sense')).toHaveLength(0);
  });

  test('says nothing of a clue that was missed, and the page is the one of a map with none', async () => {
    const pages: string[] = [];
    for (const zones of [
      [trap, secret],
      [
        { ...trap, clue: hiss },
        { ...secret, clue: smell },
      ],
    ]) {
      const events = createFakeTableEvents();
      const world = await table('player', ...zones);
      open(world, { tableEvents: events });
      await board();
      await waitFor(() => expect(world.gateway.asked).toHaveLength(1));
      noticed(world, 'z1', 5, 15);
      noticed(world, 'z2', 5, 12);
      nextVersion(world, events);
      await waitFor(() => expect(world.gateway.asked).toHaveLength(2));
      await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 50))));
      pages.push(document.body.innerHTML);
      cleanup();
    }
    expect(pages[1]).toBe(pages[0]);
    for (const leak of ['siseo', 'humo', 'found-sense']) expect(pages[1]).not.toContain(leak);
  });

  test('is read by the master in the panel, with the sense, the words and how far it reaches', async () => {
    const world = await table('gm', { ...trap, clue: hiss }, secret);
    open(world);
    await board();
    fireEvent.click(screen.getByRole('button', { name: 'Secretos' }));
    const aside = await screen.findByRole('complementary', { name: 'Secretos' });
    expect(await within(aside).findByText('Oído')).toBeTruthy();
    expect(within(aside).getByText('un siseo tras el muro')).toBeTruthy();
    expect(within(aside).getByText('6 m')).toBeTruthy();
    expect(aside.querySelectorAll('.secret-clue')).toHaveLength(1);
  });

  test('is read by the master looking as the party as the words of what was found, without the reach', async () => {
    const world = await table('gm', { ...trap, clue: hiss });
    noticed(world, 'z1', 17, 15);
    open(world);
    await board();
    fireEvent.change(screen.getByRole('combobox', { name: 'Ver como' }), {
      target: { value: 'party' },
    });
    await waitFor(() => expect(signs()).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: 'Secretos' }));
    const aside = await screen.findByRole('complementary', { name: 'Secretos' });
    expect(within(aside).getByText('un siseo tras el muro')).toBeTruthy();
    expect(within(aside).getByText('Oído')).toBeTruthy();
    expect(aside.textContent).not.toContain('6 m');
  });
});

describe('the game master looking as the party or a person', () => {
  const viewer = () => screen.getByRole('combobox', { name: 'Ver como' });

  test('sees the same marks, the same notice and the same silence as a player, and never what was missed', async () => {
    const events = createFakeTableEvents();
    const world = await table('gm', trap, secret);
    noticed(world, 'z1', 17, 15);
    noticed(world, 'z2', 3, 12);
    open(world, { tableEvents: events });
    await board();
    fireEvent.change(viewer(), { target: { value: 'party' } });
    await waitFor(() => expect(signs()).toHaveLength(1));
    expect(notice()).toBe('');
    const page = document.querySelector('.table-board-stage')?.innerHTML ?? '';
    for (const leak of ['Nota tras el cuadro', 'CD ', 'contra']) expect(page).not.toContain(leak);
    expect(world.gateway.asked.at(-1)).toStrictEqual({ boardId: A, viewer: 'party' });
    noticed(world, 'z2', 14, 12);
    nextVersion(world, events);
    await waitFor(() => expect(notice()).toBe('Notas algo escondido por aquí'));
  });

  test('is asked again when the viewer changes, and a find of the other viewer is not told as new', async () => {
    const world = await table('gm', trap);
    noticed(world, 'z1', 17, 15);
    open(world);
    await board();
    await waitFor(() => expect(world.gateway.asked).toHaveLength(1));
    expect(world.gateway.asked[0]).toStrictEqual({ boardId: A, viewer: 'gm' });
    expect(signs()).toHaveLength(0);
    fireEvent.change(viewer(), { target: { value: 'party' } });
    await waitFor(() => expect(signs()).toHaveLength(1));
    fireEvent.change(viewer(), { target: { value: 'gm' } });
    await waitFor(() => expect(signs()).toHaveLength(0));
    fireEvent.change(viewer(), { target: { value: 'party' } });
    await waitFor(() => expect(signs()).toHaveLength(1));
    expect(notice()).toBe('');
  });

  test('throws away the answer of the viewer they left', async () => {
    const world = await table('gm', trap);
    noticed(world, 'z1', 17, 15);
    const held = world.gateway.holdSecrets();
    open(world);
    await board();
    await waitFor(() => expect(held).toHaveLength(1));
    fireEvent.change(viewer(), { target: { value: 'party' } });
    const version = store(world).board.version;
    held[0]?.settle({ ok: true, value: { version, viewer: 'gm', view: 'gm', zones: [] } });
    await waitFor(() => expect(held).toHaveLength(2));
    held[1]?.settle({
      ok: true,
      value: {
        version,
        viewer: 'party',
        view: 'found',
        zones: [{ id: 'z1', kind: 'trap', cells: [10] }],
      },
    });
    await waitFor(() => expect(signs()).toHaveLength(1));
    expect(notice()).toBe('');
  });
});

describe('the panel of secrets', () => {
  const panel = () => screen.findByRole('complementary', { name: 'Secretos' });
  const openPanel = async () => {
    await board();
    fireEvent.click(screen.getByRole('button', { name: 'Secretos' }));
    return panel();
  };

  test('stands alone in the side column once the pieces panel is shut', async () => {
    const world = await table('gm', trap);
    open(world);
    await board();
    const pieces = screen.getByRole('button', { name: 'Fichas' });
    if (pieces.getAttribute('aria-expanded') === 'true') fireEvent.click(pieces);
    expect(pieces.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Secretos' }));
    expect(await panel()).toBeTruthy();
    expect(document.querySelectorAll('.table-board-side > *')).toHaveLength(1);
  });

  test('is for the game master only', async () => {
    const world = await table('player', trap);
    open(world);
    await board();
    expect(screen.queryByRole('button', { name: 'Secretos' })).toBeNull();
    expect(screen.queryByRole('complementary', { name: 'Secretos' })).toBeNull();
  });

  test('lists each zone that hides something with its difficulty and what each token made of it, read only', async () => {
    const world = await table('gm', trap, secret, {
      id: 'room',
      kind: 'area',
      name: 'Sala',
      dc: null,
      skillId: null,
      cells: [0],
    });
    noticed(world, 'z1', 12, 15);
    noticed(world, 'z2', 14, 12);
    open(world);
    const aside = await openPanel();
    await waitFor(() => expect(within(aside).getAllByRole('listitem').length).toBeGreaterThan(1));
    expect(within(aside).getByText('Losa suelta')).toBeTruthy();
    expect(within(aside).getByText('CD 15')).toBeTruthy();
    expect(within(aside).getByText('Aldara 12 contra 15')).toBeTruthy();
    expect(within(aside).getByText('Aldara 14 contra 12 · lo nota')).toBeTruthy();
    expect(within(aside).queryAllByText('Nadie se ha acercado aún.')).toHaveLength(0);
    expect(within(aside).queryByText('Sala')).toBeNull();
    expect(within(aside).queryByText(/saltan/)).toBeNull();
    expect(within(aside).queryByRole('button', { name: /Rearmar|Desarmar/ })).toBeNull();
    expect(within(aside).queryByRole('textbox')).toBeNull();
    expect(signs()).toHaveLength(0);
  });

  test('says who has not come near, and when the map hides nothing', async () => {
    const world = await table('gm', trap);
    open(world);
    const aside = await openPanel();
    expect(await within(aside).findByText('Nadie se ha acercado aún.')).toBeTruthy();
    cleanup();
    const empty = await table('gm');
    open(empty);
    expect(await within(await openPanel()).findByText('Este mapa no esconde nada.')).toBeTruthy();
  });

  test('says there is no difficulty for a zone that has none', async () => {
    const world = await table('gm', { ...secret, dc: null, name: '' });
    open(world);
    const aside = await openPanel();
    expect(await within(aside).findByText('Sin dificultad: nadie lo comprobará')).toBeTruthy();
    expect(within(aside).getAllByText('Secreto')).toHaveLength(1);
  });

  test('shows where a zone is when it is chosen, and stops when it is chosen again', async () => {
    const world = await table('gm', trap, secret);
    open(world);
    const aside = await openPanel();
    const choice = await within(aside).findByRole('button', { name: /Losa suelta/ });
    expect(choice.getAttribute('aria-pressed')).toBe('false');
    expect(document.querySelectorAll('.found-focus')).toHaveLength(0);
    fireEvent.click(choice);
    expect(choice.getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelectorAll('.found-focus')).toHaveLength(2);
    fireEvent.click(within(aside).getByRole('button', { name: /Nota tras el cuadro/ }));
    expect(document.querySelectorAll('.found-focus')).toHaveLength(1);
    fireEvent.click(within(aside).getByRole('button', { name: /Nota tras el cuadro/ }));
    expect(document.querySelectorAll('.found-focus')).toHaveLength(0);
  });

  test('shows what a person or the party would see, with no numbers', async () => {
    const world = await table('gm', trap, secret);
    noticed(world, 'z1', 17, 15);
    noticed(world, 'z2', 3, 12);
    open(world);
    const aside = await openPanel();
    await within(aside).findByText('Losa suelta');
    fireEvent.change(screen.getByRole('combobox', { name: 'Ver como' }), {
      target: { value: 'party' },
    });
    await waitFor(() => expect(within(aside).queryByText('Losa suelta')).toBeNull());
    expect(
      await within(aside).findByText('Esto es lo que han notado las fichas de El grupo.'),
    ).toBeTruthy();
    expect(await within(aside).findAllByRole('listitem')).toHaveLength(1);
    expect(aside.textContent).not.toContain('CD');
    expect(aside.textContent).not.toContain('contra');
    expect(aside.textContent).not.toContain('Nota tras el cuadro');
    fireEvent.click(within(aside).getByRole('button', { name: /Trampa/ }));
    expect(document.querySelectorAll('.found-focus')).toHaveLength(2);
  });

  test('says when the party has noticed nothing, and closes', async () => {
    const world = await table('gm', trap);
    open(world);
    const aside = await openPanel();
    fireEvent.change(screen.getByRole('combobox', { name: 'Ver como' }), {
      target: { value: 'party' },
    });
    expect(await within(aside).findByText('Todavía no han notado nada.')).toBeTruthy();
    const opener = screen.getByRole('button', { name: 'Secretos' });
    expect(opener.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(within(aside).getByRole('button', { name: 'Cerrar los secretos' }));
    expect(screen.queryByRole('complementary', { name: 'Secretos' })).toBeNull();
    expect(opener.getAttribute('aria-expanded')).toBe('false');
  });

  test('names a token the board does not show as «Una ficha»', async () => {
    const world = await table('gm', trap);
    noticed(world, 'z1', 17, 15, 'a0000000-0000-4000-8000-0000000000ee');
    open(world);
    expect(
      await within(await openPanel()).findByText('Una ficha 17 contra 15 · lo nota'),
    ).toBeTruthy();
    expect(FOE).toBeTruthy();
  });
});

describe('the traps in the panel of secrets', () => {
  const armed: Zone = {
    ...trap,
    trap: {
      abilityId: 'dex',
      dc: 13,
      damage: '2d10',
      damageTypeId: 'bludgeoning',
      halfOnSuccess: true,
      conditionId: null,
      rearms: false,
    },
  };
  const warning: Zone = {
    id: 'z3',
    kind: 'trigger',
    name: 'Aviso',
    dc: null,
    skillId: null,
    cells: [40],
  };
  const trapTable = (role: 'gm' | 'player', ...zones: Zone[]) =>
    tableWorld(role, [{ id: A, name: 'La cripta', map: hiding(...zones) }], null, {
      readTraps: true,
    });
  const panel = () => screen.findByRole('complementary', { name: 'Secretos' });
  const openPanel = async () => {
    await screen.findByRole('application');
    openMapTools();
    fireEvent.click(screen.getByRole('button', { name: 'Secretos' }));
    return panel();
  };
  const traps = (world: TableWorld) =>
    (world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>).traps;

  test('says whether each trap is armed, and how often it went off', async () => {
    const world = await trapTable('gm', armed, secret);
    open(world);
    const aside = await openPanel();
    expect(await within(aside).findByText('Armada')).toBeTruthy();
    cleanup();
    const sprung = await trapTable('gm', armed);
    traps(sprung).read = {
      states: [
        {
          zoneId: 'z1',
          armed: false,
          timesSprung: 2,
          pendingTokenId: MINE,
          pendingKey: 'k',
        },
      ],
      stepped: [],
    };
    open(sprung);
    expect(
      await within(await openPanel()).findByText(
        'Sin rearmar · ha saltado 2 veces · falta aplicar su efecto',
      ),
    ).toBeTruthy();
  });

  test('says once, twice, or never for a trap that was put out of use', async () => {
    const world = await trapTable('gm', armed);
    traps(world).read = {
      states: [
        { zoneId: 'z1', armed: false, timesSprung: 0, pendingTokenId: null, pendingKey: null },
      ],
      stepped: [],
    };
    open(world);
    expect(await within(await openPanel()).findByText('Desarmada')).toBeTruthy();
    cleanup();
    const once = await trapTable('gm', armed);
    traps(once).read = {
      states: [
        { zoneId: 'z1', armed: true, timesSprung: 1, pendingTokenId: null, pendingKey: null },
      ],
      stepped: [],
    };
    open(once);
    expect(await within(await openPanel()).findByText('Armada · ha saltado una vez')).toBeTruthy();
  });

  test('is disarmed and armed again from the panel, and the state follows', async () => {
    const world = await trapTable('gm', armed);
    open(world);
    const aside = await openPanel();
    fireEvent.click(await within(aside).findByRole('button', { name: 'Desarmar' }));
    expect(await within(aside).findByRole('button', { name: 'Rearmar' })).toBeTruthy();
    expect(within(aside).getByText('Desarmada')).toBeTruthy();
    expect(traps(world).acts.map(({ what }) => what)).toStrictEqual(['disarm']);
    fireEvent.click(within(aside).getByRole('button', { name: 'Rearmar' }));
    expect(await within(aside).findByRole('button', { name: 'Desarmar' })).toBeTruthy();
    expect(traps(world).acts.map(({ what }) => what)).toStrictEqual(['disarm', 'rearm']);
  });

  test('is marked as found by the party, and told to a player who then sees it', async () => {
    const world = await trapTable('gm', armed, warning);
    open(world);
    const aside = await openPanel();
    const buttons = await within(aside).findAllByRole('button', { name: 'Marcar como encontrada' });
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0] as HTMLElement);
    await waitFor(() => expect(traps(world).acts).toHaveLength(1));
    expect(traps(world).acts[0]).toMatchObject({ zoneId: 'z1', what: 'found', dc: 15 });
  });

  test('finishes the effect that a trap left to write', async () => {
    const world = await trapTable('gm', armed);
    traps(world).read = {
      states: [
        { zoneId: 'z1', armed: false, timesSprung: 1, pendingTokenId: MINE, pendingKey: 'k' },
      ],
      stepped: [],
    };
    open(world);
    const aside = await openPanel();
    fireEvent.click(await within(aside).findByRole('button', { name: 'Aplicar su efecto' }));
    await waitFor(() => expect(traps(world).effects).toHaveLength(1));
  });

  test('says who stepped on a zone that warns', async () => {
    const world = await trapTable('gm', warning);
    traps(world).read = {
      states: [],
      stepped: [
        { zoneId: 'z3', tokenId: MINE },
        { zoneId: 'z3', tokenId: MINE },
      ],
    };
    open(world);
    expect(await within(await openPanel()).findByText('Pisada por Aldara')).toBeTruthy();
  });

  test('shows a problem when what was asked is refused, and no state a player could read', async () => {
    const world = await trapTable('gm', armed);
    open(world);
    const aside = await openPanel();
    const button = await within(aside).findByRole('button', { name: 'Desarmar' });
    traps(world).boardThere = false;
    fireEvent.click(button);
    expect(await within(aside).findByRole('alert')).toBeTruthy();
    cleanup();
    const player = await trapTable('player', armed);
    open(player);
    await screen.findByRole('application');
    openMapTools();
    expect(document.body.innerHTML).not.toContain('Armada');
  });
});
