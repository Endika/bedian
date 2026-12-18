import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { openMap } from '../../domain/board/moveFixtures';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { type TableWorld, tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';
const ORC = 'a0000000-0000-4000-8000-0000000000f1';
const BRUMA = 'a0000000-0000-4000-8000-0000000000a0';
const MINE = 'a0000000-0000-4000-8000-0000000000a1';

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

const canvas = () => screen.getByRole('application');
const status = () => document.querySelector('.table-board-status')?.textContent;
const key = (name: string, extra: Partial<KeyboardEventInit> = {}) =>
  fireEvent.keyDown(canvas(), { key: name, ...extra });
const fake = (world: TableWorld) =>
  world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>;
const token = (world: TableWorld, id: string) =>
  fake(world).store.board.tokens.find((candidate) => candidate.id === id);

const ALDARA =
  'Ficha de Aldara, columna 2, fila 2. Mueve con las flechas, M abre su menú, Intro pasa a la siguiente y Escape la suelta.';
const ORCO =
  'Ficha de Orco, columna 5, fila 5. Mueve con las flechas, M abre su menú, Intro pasa a la siguiente y Escape la suelta.';

async function table(role: 'gm' | 'player' = 'gm', prepare?: (world: TableWorld) => void) {
  const world = await tableWorld(role, [
    { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
  ]);
  prepare?.(world);
  renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
    auth: world.auth,
    campaigns: world.campaignStore.as(USER),
    board: world.gateway,
    seats: world.seats,
  });
  await screen.findByRole('application');
  await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
  return world;
}

describe('the game master with the keyboard', () => {
  test('Enter picks the tokens one after another, going round', async () => {
    await table();
    key('Enter');
    expect(status()).toBe(ALDARA);
    key('Enter');
    expect(status()).toBe(ORCO);
    key('Enter');
    expect(status()).toBe(ALDARA);
  });

  test('Shift and Enter go back', async () => {
    await table();
    key('Enter', { shiftKey: true });
    expect(status()).toBe(ORCO);
    key('Enter', { shiftKey: true });
    expect(status()).toBe(ALDARA);
  });

  test('the token picked is the one boxed on the board', async () => {
    await table();
    key('Enter');
    key('Enter');
    const box = document.querySelector('.piece-selected');
    expect(box).toBeTruthy();
    expect(Number(box?.getAttribute('width'))).toBeGreaterThan(0);
  });

  test('any token may be moved with the arrows, not only one of their own', async () => {
    const world = await table();
    key('Enter');
    key('Enter');
    key('ArrowRight');
    await waitFor(() => expect(token(world, ORC)?.x).toBe(5));
    await waitFor(() => expect(status()).toBe('Orco se mueve 1,5 m.'));
  });

  test('P with no token picked asks to pick one, and does not say they have none', async () => {
    const world = await table();
    await fake(world)
      .as(USER)
      .patch({
        boardId: A,
        version: fake(world).store.board.version,
        tokenId: MINE,
        ownerId: null,
      });
    const asked = world.gateway.views.length;
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() => expect(world.gateway.views.length).toBeGreaterThan(asked));
    await act(async () => {});
    key('p');
    expect(status()).toBe('Elige antes una ficha con Intro: la puerta es la que tenga al lado.');
  });

  test('P with a token picked looks at the doors beside that token', async () => {
    await table();
    key('Enter');
    key('p');
    expect(status()).toBe('No tienes ninguna puerta al lado.');
  });

  test('the chat of a player with two tokens is asked who speaks, and the board reports the selection', async () => {
    await table('player', (made) =>
      fake(made).store.board.tokens.push({
        ...(token(made, MINE) as NonNullable<ReturnType<typeof token>>),
        id: BRUMA,
        label: 'Bruma',
        characterId: null,
        x: 0,
        y: 0,
      }),
    );
    const speaker = () =>
      screen.getByRole('combobox', { name: 'Quién habla' }) as HTMLSelectElement;
    await waitFor(() => expect(speaker().value).toBe(BRUMA));
    key('Enter');
    await waitFor(() => expect(speaker().value).toBe(BRUMA));
    key('Escape');
    expect([...speaker().options].map((option) => option.textContent)).toStrictEqual([
      'Bruma',
      'Aldara',
    ]);
  });

  test('Escape lets go of the token', async () => {
    await table();
    key('Enter');
    key('Escape');
    expect(status()).toBe('Has soltado la ficha de Aldara.');
    expect(document.querySelector('.piece-selected')).toBeNull();
  });

  test('with no token on the board there is none to pick', async () => {
    const world = await table();
    const version = () => fake(world).store.board.version;
    await fake(world).as(USER).remove({ boardId: A, version: version(), tokenId: MINE });
    await fake(world).as(USER).remove({ boardId: A, version: version(), tokenId: ORC });
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() =>
      expect(document.querySelector('[id^="board-summary"]')?.textContent).toContain(
        'Ninguna ficha',
      ),
    );
    key('Enter');
    expect(status()).toBe('No hay ninguna ficha a la vista en este tablero.');
    expect(document.querySelector('.piece-selected')).toBeNull();
  });

  test('is told the keys that are its own', async () => {
    await table();
    const help = document.querySelector('[id^="board-help"]')?.textContent;
    expect(help).toContain('Intro elige una ficha y, otra vez, pasa a la siguiente');
  });
});

describe('a player with the keyboard', () => {
  test('keeps choosing only their own token with Enter', async () => {
    await table('player');
    key('Enter');
    expect(status()).toBe(
      'Ficha de Aldara elegida. Mueve con las flechas, P para la puerta, Escape para soltar.',
    );
    key('Enter');
    expect(status()).toBe(
      'Ficha de Aldara elegida. Mueve con las flechas, P para la puerta, Escape para soltar.',
    );
  });

  test('is told the keys that are theirs', async () => {
    await table('player');
    expect(document.querySelector('[id^="board-help"]')?.textContent).toContain(
      'Intro elige tu ficha',
    );
  });
});
