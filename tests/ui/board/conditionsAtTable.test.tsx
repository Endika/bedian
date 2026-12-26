import { cleanup, createEvent, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fitView, NO_INSET } from '../../../src/application/board/editor/viewport';
import { openMap } from '../../domain/board/moveFixtures';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { type TableWorld, tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';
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
const stageBox = () => document.querySelector('.table-board-stage') as HTMLElement;
const tokenOf = (world: TableWorld, id: string) => {
  const found = (
    world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>
  ).store.board.tokens.find((token) => token.id === id);
  if (!found) throw new Error(id);
  return found;
};
const status = () => document.querySelector('.table-board-status')?.textContent;

async function table(role: 'gm' | 'player', tweak?: (world: TableWorld) => void) {
  const world = await tableWorld(role, [
    { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
  ]);
  tweak?.(world);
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

const openMenuAt = async (x: number, y: number, name: string) => {
  fireEvent(stageBox(), createEvent.contextMenu(stageBox(), cell(x, y)));
  await screen.findByRole('menu', { name });
};
const pick = (name: string) =>
  fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name }));
const form = () => screen.getByRole('form', { name: 'Condiciones de Orco' });
const box = (name: string) => within(form()).getByRole('checkbox', { name }) as HTMLInputElement;
const level = () =>
  within(form()).getByRole('combobox', { name: 'Cansancio' }) as HTMLSelectElement;
const badges = () =>
  [...document.querySelectorAll('.piece-condition')].map((badge) => ({
    title: badge.querySelector('title')?.textContent,
    text: badge.querySelector('text')?.textContent,
  }));
const summary = () => document.querySelector('[id^="board-summary"]')?.textContent;

describe('the conditions in the menu of the game master', () => {
  test('are ticked in a form with the 14 conditions, the surrender, the rage, the concentration and a level of exhaustion, and saved together', async () => {
    const world = await table('gm');
    await openMenuAt(4, 4, 'Ficha de Orco');
    pick('Condiciones');
    expect(within(form()).getAllByRole('checkbox')).toHaveLength(17);
    expect(level().value).toBe('0');
    fireEvent.click(box('Derribado'));
    fireEvent.click(box('Cegado'));
    fireEvent.change(level(), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(tokenOf(world, ORC).conditions).toStrictEqual(['blinded', 'prone']));
    expect(tokenOf(world, ORC).exhaustion).toBe(2);
    expect(status()).toBe('La ficha «Orco» tiene ahora: Cegado, Derribado, Cansancio 2.');
  });

  test('start as the token has them, and unticked they leave it with none', async () => {
    const world = await table('gm', (made) => {
      Object.assign(tokenOf(made, ORC), { conditions: ['prone', 'stunned'], exhaustion: 1 });
    });
    await openMenuAt(4, 4, 'Ficha de Orco');
    pick('Condiciones');
    expect(box('Derribado').checked).toBe(true);
    expect(box('Aturdido').checked).toBe(true);
    expect(box('Cegado').checked).toBe(false);
    expect(level().value).toBe('1');
    fireEvent.click(box('Derribado'));
    fireEvent.click(box('Aturdido'));
    fireEvent.change(level(), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(tokenOf(world, ORC).conditions).toStrictEqual([]));
    expect(tokenOf(world, ORC).exhaustion).toBe(0);
    expect(status()).toBe('La ficha «Orco» se queda sin condiciones.');
  });

  test('saving what the token has already just closes the menu', async () => {
    const world = await table('gm', (made) => {
      Object.assign(tokenOf(made, ORC), { conditions: ['prone'] });
    });
    const before = world.fakes.get(A)?.store.board.version;
    await openMenuAt(4, 4, 'Ficha de Orco');
    pick('Condiciones');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(screen.queryByRole('form')).toBeNull());
    expect(world.fakes.get(A)?.store.board.version).toBe(before);
  });

  test('sending the form again while the first is being answered asks once', async () => {
    const world = await table('gm');
    await openMenuAt(4, 4, 'Ficha de Orco');
    pick('Condiciones');
    fireEvent.click(box('Cegado'));
    const before = world.fakes.get(A)?.store.board.version as number;
    const sent = form();
    fireEvent.submit(sent);
    fireEvent.submit(sent);
    await waitFor(() => expect(tokenOf(world, ORC).conditions).toStrictEqual(['blinded']));
    expect(world.fakes.get(A)?.store.board.version).toBe(before + 1);
  });

  test('Cancelar goes back without changing anything', async () => {
    const world = await table('gm');
    await openMenuAt(4, 4, 'Ficha de Orco');
    pick('Condiciones');
    fireEvent.click(box('Cegado'));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(tokenOf(world, ORC).conditions).toStrictEqual([]);
    expect(screen.queryByRole('form')).toBeNull();
  });
});

describe('the conditions on the board', () => {
  test('are small badges with the name of each as its title, and none for a token that has none', async () => {
    await table('gm', (made) => {
      Object.assign(tokenOf(made, ORC), { conditions: ['prone', 'blinded'] });
    });
    expect(badges()).toStrictEqual([
      { title: 'Cegado', text: 'Ce' },
      { title: 'Derribado', text: 'De' },
    ]);
  });

  test('that do not all fit end in a «+N» whose title names the ones left out', async () => {
    await table('gm', (made) => {
      Object.assign(tokenOf(made, ORC), { conditions: ['prone', 'blinded'], exhaustion: 3 });
    });
    expect(badges()).toStrictEqual([
      { title: 'Cegado', text: 'Ce' },
      { title: 'Derribado, Cansancio 3', text: '+2' },
    ]);
  });

  test('stay inside the cell of the token', async () => {
    await table('gm', (made) => {
      Object.assign(tokenOf(made, ORC), {
        conditions: ['prone', 'blinded', 'stunned', 'poisoned', 'charmed'],
      });
    });
    const at = fit.cellPx;
    const left = fit.x + 4 * at;
    const top = fit.y + 4 * at;
    const rects = [...document.querySelectorAll('.piece-condition rect')];
    expect(rects.length).toBeGreaterThan(0);
    for (const rect of rects) {
      const x = Number(rect.getAttribute('x'));
      const y = Number(rect.getAttribute('y'));
      const size = Number(rect.getAttribute('width'));
      expect(x).toBeGreaterThanOrEqual(left);
      expect(y).toBeGreaterThanOrEqual(top);
      expect(x + size).toBeLessThanOrEqual(left + at);
      expect(y + size).toBeLessThanOrEqual(top + at);
    }
  });

  test('are all told in the summary of the board, for those who do not see the badges', async () => {
    await table('gm', (made) => {
      Object.assign(tokenOf(made, ORC), { conditions: ['prone'], exhaustion: 1 });
    });
    expect(summary()).toContain('Condiciones: Orco: Derribado, Cansancio 1.');
  });

  test('are none, in the summary or the badges, when nobody has any', async () => {
    await table('gm');
    expect(badges()).toStrictEqual([]);
    expect(summary()).not.toContain('Condiciones');
  });

  test('are shown to a player too, on the tokens they are shown', async () => {
    await table('player', (made) => {
      Object.assign(tokenOf(made, ORC), { conditions: ['frightened'] });
    });
    expect(badges()).toStrictEqual([{ title: 'Asustado', text: 'As' }]);
    expect(summary()).toContain('Orco: Asustado');
  });

  test('are not shown on a disguised token: the cover tells nothing of what is under it', async () => {
    await table('player', (made) => {
      Object.assign(tokenOf(made, ORC), {
        conditions: ['poisoned'],
        cover: { label: 'Mercader', side: 'neutral', portrait: null },
      });
    });
    expect(summary()).toContain('Mercader');
    expect(badges()).toStrictEqual([]);
  });
});

describe('the conditions in the menu of a player', () => {
  test('are not theirs to set, not even on their own token', async () => {
    await table('player');
    await openMenuAt(1, 1, 'Ficha de Aldara');
    expect(screen.queryByRole('menuitem', { name: 'Condiciones' })).toBeNull();
  });
});
