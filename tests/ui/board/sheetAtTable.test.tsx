import { cleanup, createEvent, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fitView, NO_INSET } from '../../../src/application/board/editor/viewport';
import type { GmMode } from '../../../src/domain/campaign/tableSettings';
import { openMap } from '../../domain/board/moveFixtures';
import { fighterCharacter } from '../../domain/character/creationFixtures';
import { createFakeRest } from '../../fakes/fakeRest';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { type TableWorld, tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';
const ORC = 'a0000000-0000-4000-8000-0000000000f1';
const MINE = 'a0000000-0000-4000-8000-0000000000a1';
const CHARACTER = 'd0000000-0000-4000-8000-0000000000c1';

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
const rightClick = (x: number, y: number) =>
  fireEvent(stageBox(), createEvent.contextMenu(stageBox(), cell(x, y)));
const store = (world: TableWorld) =>
  (world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>).store;
const tab = (name: string) => screen.queryByRole('tab', { name });

type Tweak = (world: TableWorld) => void | Promise<void>;
const tokenOf = (world: TableWorld, id: string) => {
  const found = store(world).board.tokens.find((token) => token.id === id);
  if (!found) throw new Error(id);
  return found;
};

/** The table with the world as `tweak` leaves it, before anything is read from it. */
async function table(
  role: 'gm' | 'player',
  own: boolean,
  tweak?: Tweak,
  extra: Partial<Parameters<typeof renderApp>[1]> = {},
) {
  const world = await tableWorld(
    role,
    [{ id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } }],
    own ? CHARACTER : null,
  );
  const mine = world.characters.as(USER);
  if (own) {
    const made = await mine.create(
      fighterCharacter({ id: CHARACTER, name: 'Aldara la Fuerte' }),
      'srd-5.2',
    );
    if (!made.ok) throw new Error(made.error);
  }
  await tweak?.(world);
  renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
    auth: world.auth,
    campaigns: world.campaignStore.as(USER),
    board: world.gateway,
    seats: world.seats,
    characters: mine,
    ...extra,
  });
  await screen.findByRole('application');
  await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
  return world;
}

describe('the sheet tab of a player', () => {
  test('is there when their token stands for a character, and shows that sheet without leaving the table', async () => {
    await table('player', true);
    const sheet = await screen.findByRole('tab', { name: 'Ficha' });
    fireEvent.click(sheet);
    expect(await screen.findByRole('heading', { level: 1, name: 'Aldara la Fuerte' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeTruthy();
  });

  test('keeps what leaves the table off the sheet: renaming, experience, printing and deleting', async () => {
    await table('player', true);
    fireEvent.click(await screen.findByRole('tab', { name: 'Ficha' }));
    await screen.findByRole('heading', { level: 1, name: 'Aldara la Fuerte' });
    expect(screen.queryByText('Cambiar el nombre')).toBeNull();
    expect(screen.queryByText('Experiencia ganada')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Imprimir la ficha' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Borrar el personaje' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Tus personajes' })).toBeNull();
  });

  test('is not there when their token is no character', async () => {
    await table('player', false);
    expect(tab('Ficha')).toBeNull();
  });

  test('right click on their own token, then «Ver ficha», opens it', async () => {
    await table('player', true);
    rightClick(1, 1);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Ver ficha' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Aldara la Fuerte' })).toBeTruthy();
    expect(tab('Ficha')?.getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  test('right click on a foe gives a card with its side and how hurt it is, and no stat block', async () => {
    await table('player', true, (world) => {
      Object.assign(tokenOf(world, ORC), { monsterId: 'goblin', hpCurrent: 3, hpMax: 20 });
    });
    await waitFor(() => expect(document.querySelector('.piece-hp')).toBeTruthy());
    rightClick(4, 4);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Ver ficha' }));
    const panel = await screen.findByRole('tabpanel', { name: 'Ficha' });
    expect(within(panel).getByRole('heading', { level: 2, name: 'Orco' })).toBeTruthy();
    expect(within(panel).getByText('Hostil')).toBeTruthy();
    expect(within(panel).getByText('Malherido')).toBeTruthy();
    expect(panel.textContent).not.toContain('3 de 20');
    expect(panel.querySelector('.statblock')).toBeNull();
  });

  test('can go back to their own sheet after looking at another token', async () => {
    await table('player', true);
    rightClick(4, 4);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Ver ficha' }));
    const panel = await screen.findByRole('tabpanel', { name: 'Ficha' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Ver mi ficha' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Aldara la Fuerte' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ver mi ficha' })).toBeNull();
  });
});

describe('the sheet at a table run by the game master', () => {
  test('has no tab until the game master asks for a sheet', async () => {
    await table('gm', false);
    expect(tab('Ficha')).toBeNull();
  });

  test('a creature of the bestiary opens its stat block', async () => {
    await table('gm', false, (world) => {
      tokenOf(world, ORC).monsterId = 'goblin';
    });
    rightClick(4, 4);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Ver ficha' }));
    const panel = await screen.findByRole('tabpanel', { name: 'Ficha' });
    await waitFor(() => expect(panel.querySelector('.statblock')).toBeTruthy());
    expect(within(panel).getByRole('heading', { level: 2, name: 'Orco' })).toBeTruthy();
    expect(within(panel).getByRole('button', { name: 'Cerrar la ficha' })).toBeTruthy();
  });

  test('a token that is no creature gets a card with its numbers, and closing it takes the tab away', async () => {
    await table('gm', false, (world) => {
      Object.assign(tokenOf(world, ORC), { hpCurrent: 3, hpMax: 20 });
    });
    rightClick(4, 4);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Ver ficha' }));
    const panel = await screen.findByRole('tabpanel', { name: 'Ficha' });
    expect(within(panel).getByText('Hostil')).toBeTruthy();
    expect(within(panel).getByText('3 de 20 PG')).toBeTruthy();
    fireEvent.click(within(panel).getByRole('button', { name: 'Cerrar la ficha' }));
    await waitFor(() => expect(tab('Ficha')).toBeNull());
  });

  test('the sheet of a character cast at the table is read, not changed', async () => {
    await table('gm', false, async (world) => {
      const made = await world.characters
        .as('ben')
        .create(fighterCharacter({ id: CHARACTER, name: 'Bran el Torpe' }), 'srd-5.2');
      if (!made.ok) throw new Error(made.error);
      Object.assign(tokenOf(world, MINE), { characterId: CHARACTER, ownerId: 'ben' });
    });
    rightClick(1, 1);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Ver ficha' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Bran el Torpe' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Guardar cambios' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Borrar el personaje' })).toBeNull();
    expect(document.querySelector('fieldset.sheet-grid')?.hasAttribute('disabled')).toBe(true);
  });
});

describe('asking for a rest from the sheet at the table', () => {
  async function sheetRunBy(gmMode: GmMode) {
    const rest = createFakeRest({
      hitDiceOf: {
        [CHARACTER]: {
          characterId: CHARACTER,
          hitPoints: { current: 5, max: 9 },
          dice: [],
          open: false,
          needs: null,
        },
      },
    });
    await table(
      'player',
      true,
      async (world) => {
        const gm = world.campaignStore.as('owner');
        const settings = await gm.getSettings(world.campaignId);
        if (!settings.ok) throw new Error(settings.error);
        const set = await gm.setTableSettings(world.campaignId, {
          ...settings.value,
          gmMode,
        });
        if (!set.ok) throw new Error(set.error);
      },
      { rest },
    );
    fireEvent.click(await screen.findByRole('tab', { name: 'Ficha' }));
    await screen.findByRole('heading', { name: 'Descanso' });
  }

  test.each(['ia', 'copiloto'] as const)('is offered when the table is run as %s', async (mode) => {
    await sheetRunBy(mode);
    expect(await screen.findByRole('button', { name: 'Pedir un descanso' })).toBeTruthy();
  });

  test('is not offered at a table that a person runs alone', async () => {
    await sheetRunBy('humano');
    expect(screen.queryByRole('button', { name: 'Pedir un descanso' })).toBeNull();
  });
});

describe('the sheet after the day ends', () => {
  const gets = (world: TableWorld) =>
    world.characters.calls.filter((call) => call.startsWith('get:')).length;

  async function resting() {
    const tableEvents = createFakeTableEvents();
    const world = await table('player', true, undefined, { tableEvents });
    fireEvent.click(await screen.findByRole('tab', { name: 'Ficha' }));
    await screen.findByRole('heading', { level: 1, name: 'Aldara la Fuerte' });
    return { world, tableEvents };
  }

  test('is read again when the table says a day ended, if nothing on it is waiting to be saved', async () => {
    const { world, tableEvents } = await resting();
    const before = gets(world);
    tableEvents.emit(world.campaignId, { kind: 'days' });
    await waitFor(() => expect(gets(world)).toBeGreaterThan(before));
    expect(await screen.findByRole('heading', { level: 1, name: 'Aldara la Fuerte' })).toBeTruthy();
  });

  test('is not read again for a notice that is not of a day', async () => {
    const { world, tableEvents } = await resting();
    const before = gets(world);
    tableEvents.emit(world.campaignId, { kind: 'sessions' });
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(gets(world)).toBe(before);
  });

  test('keeps the changes that are not saved, and says so, until the person asks to read it again', async () => {
    const { world, tableEvents } = await resting();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar 1 punto de golpe' }));
    await screen.findByText('Hay cambios sin guardar.');
    const before = gets(world);
    tableEvents.emit(world.campaignId, { kind: 'days' });
    const note = await screen.findByText(/La ficha ha cambiado en la partida/);
    expect(note).toBeTruthy();
    expect(gets(world)).toBe(before);
    expect(screen.getByText('Hay cambios sin guardar.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Recargar la ficha' }));
    await waitFor(() =>
      expect(screen.queryByText(/La ficha ha cambiado en la partida/)).toBeNull(),
    );
    await waitFor(() => expect(gets(world)).toBeGreaterThan(before));
    await waitFor(() => expect(screen.queryByText('Hay cambios sin guardar.')).toBeNull());
  });

  test('stops warning once the changes are saved', async () => {
    const { world, tableEvents } = await resting();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar 1 punto de golpe' }));
    tableEvents.emit(world.campaignId, { kind: 'days' });
    await screen.findByText(/La ficha ha cambiado en la partida/);
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() =>
      expect(screen.queryByText(/La ficha ha cambiado en la partida/)).toBeNull(),
    );
  });

  const wound = async (world: TableWorld, current: number) => {
    const mine = world.characters.as(USER);
    const found = await mine.get(CHARACTER);
    if (!found.ok || found.value === null) throw new Error('no character');
    const { character, updatedAt } = found.value;
    const hitPoints = { ...character.hitPoints, current };
    const saved = await mine.update({ ...character, hitPoints }, updatedAt);
    if (!saved.ok) throw new Error(saved.error);
  };
  const shownHp = () => screen.getByLabelText<HTMLInputElement>('Puntos de golpe actuales').value;

  test.each(['combat', 'events'] as const)(
    'shows what the game did to it when the table tells of %s',
    async (kind) => {
      const { world, tableEvents } = await resting();
      await wound(world, 3);
      tableEvents.emit(world.campaignId, { kind });
      await waitFor(() => expect(shownHp()).toBe('3'));
    },
  );

  test('stays as it is, with what was typed and not saved, when the game did not change it', async () => {
    const { world, tableEvents } = await resting();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar 1 punto de golpe' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(screen.queryByText('Hay cambios sin guardar.')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Quitar 1 punto de golpe' }));
    const before = gets(world);
    tableEvents.emit(world.campaignId, { kind: 'events' });
    await waitFor(() => expect(gets(world)).toBe(before + 1));
    expect(await screen.findByText('Hay cambios sin guardar.')).toBeTruthy();
    expect(screen.queryByText(/La ficha ha cambiado en la partida/)).toBeNull();
  });
});
