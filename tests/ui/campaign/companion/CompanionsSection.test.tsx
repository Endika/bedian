import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Seat } from '../../../../src/application/campaign/CampaignSeats';
import type { CompanionWriter } from '../../../../src/application/campaign/companion/CompanionWriter';
import { LOAD_FAILED_MESSAGE } from '../../../../src/application/campaign/companionTable/companionMessages';
import type { WriterResult } from '../../../../src/application/campaign/dossier/CampaignWriter';
import type { CharacterSummary } from '../../../../src/application/character/CharacterRepository';
import { DEFAULT_TABLE_SETTINGS } from '../../../../src/domain/campaign/tableSettings';
import {
  companionFrom,
  makeCompanion,
  RAW_ROGUE,
} from '../../../application/campaign/companion/companionFixtures';
import { createFakeCompanionStore } from '../../../fakes/fakeCompanionWriter';
import { renderApp } from '../../renderApp';
import { ME, seatsWorld } from '../../seatsWorld';

beforeEach(() => {
  vi.useRealTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const aiSeat = (position: number, characterId: string | null): Seat => ({
  id: `seat-${position}`,
  controller: 'ai',
  position,
  userId: null,
  displayName: null,
  characters: characterId === null ? [] : [{ id: characterId, name: characterId, principal: true }],
  isMe: false,
});

const summary = (id: string, level: number): CharacterSummary => ({
  id,
  name: id,
  profileId: 'srd-5.2',
  classes: [{ classId: 'fighter', level }],
  speciesId: 'human',
  backgroundId: 'soldier',
  grammaticalGender: 'neutral',
  updatedAt: '2026-01-01T00:00:00Z',
  portraitAssetId: null,
});

type Options = {
  role?: 'gm' | 'player';
  gmMode?: 'ia' | 'copiloto' | 'humano';
  seats?: readonly Seat[];
  mine?: readonly CharacterSummary[];
  companions?: (store: ReturnType<typeof createFakeCompanionStore>) => CompanionWriter;
};

async function page(options: Options = {}) {
  const world = await seatsWorld();
  const table = await world.table(options.role === 'player' ? 'owner' : ME, []);
  if (options.role === 'player') world.campaigns.addPlayer(table.id, ME);
  if (options.gmMode && options.role !== 'player') {
    await world.props.campaigns.setTableSettings(table.id, {
      ...DEFAULT_TABLE_SETTINGS,
      gmMode: options.gmMode,
    });
  }
  const store = createFakeCompanionStore({ campaigns: world.campaigns });
  const seats = options.seats;
  const characters = options.mine
    ? {
        ...world.props.characters,
        list: async () => ({
          ok: true as const,
          value: { characters: options.mine ?? [], unreadableIds: [] },
        }),
      }
    : world.props.characters;
  renderApp(`/bedian/campanas/${table.id}`, {
    ...world.props,
    characters,
    seats: seats
      ? { ...world.props.seats, list: async () => ({ ok: true, value: seats }) }
      : world.props.seats,
    companions: options.companions ? options.companions(store) : store.as(ME),
  });
  return { world, table, store };
}

const concept = (n = 1) => screen.findByLabelText(`Idea del compañero ${n}`);
const type = async (text: string, n = 1) =>
  fireEvent.input(await concept(n), { target: { value: text } });
const prepare = () => fireEvent.click(screen.getByRole('button', { name: 'Preparar compañeros' }));

describe('who sees it', () => {
  test('the game master of a table the AI runs', async () => {
    await page();
    expect(await screen.findByRole('heading', { level: 2, name: 'Compañeros IA' })).toBeTruthy();
    expect(await concept()).toBeTruthy();
  });

  test('not a table run by a person', async () => {
    await page({ gmMode: 'humano' });
    await screen.findByRole('heading', { level: 2, name: 'Plazas' });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.queryByRole('heading', { name: 'Compañeros IA' })).toBeNull();
  });

  test('not a player', async () => {
    await page({ role: 'player' });
    await screen.findByRole('heading', { level: 2, name: 'Plazas' });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.queryByRole('heading', { name: 'Compañeros IA' })).toBeNull();
  });

  test('a table that cannot be read says so', async () => {
    const { world } = await page();
    cleanup();
    const failing = {
      ...world.props.campaigns,
      getSettings: async () => ({ ok: false as const, error: 'network' as const }),
      listMine: world.props.campaigns.listMine,
    };
    const created = await world.props.campaigns.listMine();
    const id = created.ok ? (created.value[0]?.id as string) : '';
    renderApp(`/bedian/campanas/${id}`, { ...world.props, campaigns: failing });
    const heading = await screen.findByRole('heading', { level: 2, name: 'Compañeros IA' });
    expect(heading.closest('section')?.querySelector('[role=alert]')?.textContent).toBe(
      LOAD_FAILED_MESSAGE,
    );
  });

  test('a full table has no room for more', async () => {
    await page({ seats: [aiSeat(1, 'a'), aiSeat(2, 'b'), aiSeat(3, 'c')] });
    expect(
      await screen.findByText('La mesa ya tiene sus tres compañeros: no caben más.'),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Preparar compañeros' })).toBeNull();
  });
});

describe('asking for companions', () => {
  test('asks how many, up to the room left, and a concept for each', async () => {
    await page({ seats: [aiSeat(1, 'a')] });
    const count = (await screen.findByLabelText(
      '¿Cuántos compañeros quieres sumar?',
    )) as HTMLInputElement;
    expect(screen.getByText('De 0 a 2.')).toBeTruthy();
    fireEvent.input(count, { target: { value: '2' } });
    expect(await concept(2)).toBeTruthy();
    fireEvent.input(count, { target: { value: '3' } });
    expect(screen.queryByLabelText('Idea del compañero 3')).toBeNull();
    fireEvent.input(count, { target: { value: '1' } });
    expect(screen.queryByLabelText('Idea del compañero 2')).toBeNull();
  });

  test('tells the level of the group again when somebody sits down in the page', async () => {
    const { world, table } = await page({ mine: [summary('hero', 5)] });
    fireEvent.click(await screen.findByRole('button', { name: 'Añadir plaza para una persona' }));
    const sit = await screen.findByRole('button', { name: 'Sentarme aquí en la plaza 1' });
    expect(screen.getByText('El nivel del grupo es 1.')).toBeTruthy();
    const level = () =>
      (screen.getByLabelText('¿A qué nivel empiezan?') as HTMLSelectElement).value;
    expect(level()).toBe('1');
    const { list } = world.props.seats;
    world.props.seats.list = async (id) => {
      const seats = await list(id);
      return seats.ok
        ? {
            ok: true,
            value: seats.value.map((seat) => ({
              ...seat,
              characters: [{ id: 'hero', name: 'Ignea', principal: true }],
            })),
          }
        : seats;
    };
    expect(table).toBeTruthy();
    fireEvent.click(sit);
    expect(await screen.findByText('El nivel del grupo es 5.')).toBeTruthy();
    expect(level()).toBe('5');
  });

  test('takes them at another level, up to the highest there is', async () => {
    const { store } = await page();
    const level = await screen.findByLabelText('¿A qué nivel empiezan?');
    const options = within(level).getAllByRole('option');
    expect([options.length, options[0]?.textContent, options.at(-1)?.textContent]).toStrictEqual([
      20,
      'Nivel 1',
      'Nivel 20',
    ]);
    fireEvent.change(level, { target: { value: '4' } });
    await type('Una clériga gruñona');
    prepare();
    await waitFor(() => expect(store.requests).toHaveLength(1));
    expect(store.requests[0]).toMatchObject({ request: { level: 4 } });
  });

  test('a suggestion fills in the idea of its companion', async () => {
    await page();
    const buttons = await screen.findAllByRole('button', {
      name: 'Una clériga gruñona que odia los barcos',
    });
    fireEvent.click(buttons[0] as HTMLElement);
    expect(((await concept()) as HTMLTextAreaElement).value).toBe(
      'Una clériga gruñona que odia los barcos',
    );
  });

  test('a blank idea is told and focused, and nothing is asked', async () => {
    const { store } = await page();
    await type('   ');
    prepare();
    const error = await screen.findByText('Cuéntale al máster cómo es el compañero 1.');
    expect(error.id).toBe('companion-concept-0-error');
    await waitFor(() => expect(document.activeElement?.id).toBe('companion-concept-0'));
    expect((await concept()).getAttribute('aria-invalid')).toBe('true');
    expect(store.requests).toHaveLength(0);
    await type('algo');
    expect(screen.queryByText('Cuéntale al máster cómo es el compañero 1.')).toBeNull();
  });
});

describe('reading and accepting the draft', () => {
  test('asks the AI for the idea at the level of the party, and shows the sheet and the personality', async () => {
    const { store } = await page({
      seats: [
        {
          ...aiSeat(1, null),
          controller: 'player',
          characters: [{ id: 'p1', name: 'p1', principal: true }],
        },
      ],
      mine: [summary('p1', 5)],
    });
    await type('  Una clériga gruñona que odia los barcos ');
    prepare();
    expect(await screen.findByRole('heading', { level: 4, name: 'Brunilda' })).toBeTruthy();
    expect(store.requests).toStrictEqual([
      {
        userId: ME,
        request: expect.objectContaining({
          concept: 'Una clériga gruñona que odia los barcos',
          level: 5,
        }),
      },
    ]);
    expect(screen.getByText('Clériga · Enana · Acólita · nivel 3')).toBeTruthy();
    expect(screen.getByText(/^Puntos de golpe: \d+\. Clase de armadura: \d+\.$/)).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Características' }).children).toHaveLength(6);
    const personality = screen.getByText('Miedos').closest('div') as HTMLElement;
    expect(within(personality).getByText('El mar abierto.')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3, name: 'Compañero 1 de 1' })).toBeTruthy();
    expect(store.saved).toHaveLength(0);
  });

  test('nothing is saved until it is accepted; accepting saves that sheet and says so', async () => {
    const { store } = await page();
    await type('Una clériga');
    prepare();
    fireEvent.click(await screen.findByRole('button', { name: 'Aceptar' }));
    await waitFor(() => expect(store.saved).toHaveLength(1));
    expect(store.saved[0]?.companion).toStrictEqual(makeCompanion());
    expect(await screen.findByText('Se han sumado a la mesa: Brunilda.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Preparar compañeros' })).toBeTruthy();
  });

  test('another idea asks again for the same concept and drops the first draft', async () => {
    const { store } = await page();
    store.willDraft(makeCompanion(), companionFrom(RAW_ROGUE, 3));
    await type('Un pícaro');
    prepare();
    fireEvent.click(await screen.findByRole('button', { name: 'Otra idea' }));
    expect(await screen.findByRole('heading', { level: 4, name: 'Pip Tejón' })).toBeTruthy();
    expect(store.requests.map(({ request }) => request.concept)).toStrictEqual([
      'Un pícaro',
      'Un pícaro',
    ]);
    expect(store.saved).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Aceptar' }));
    await waitFor(() => expect(store.saved[0]?.companion.character.name).toBe('Pip Tejón'));
  });

  test('discarding goes back to the form with the idea kept, and saves nothing', async () => {
    const { store } = await page();
    await type('Una clériga');
    prepare();
    fireEvent.click(await screen.findByRole('button', { name: 'Descartar' }));
    expect(((await concept()) as HTMLTextAreaElement).value).toBe('Una clériga');
    expect(store.saved).toHaveLength(0);
  });

  test('two ideas are drafted one after the other, each accepted before the next', async () => {
    const { store } = await page();
    store.willDraft(makeCompanion(), companionFrom(RAW_ROGUE, 3));
    fireEvent.input(await screen.findByLabelText('¿Cuántos compañeros quieres sumar?'), {
      target: { value: '2' },
    });
    await type('Una clériga', 1);
    await type('Un pícaro', 2);
    prepare();
    expect(await screen.findByRole('heading', { level: 3, name: 'Compañero 1 de 2' })).toBeTruthy();
    expect(store.requests).toHaveLength(1);
    fireEvent.click(await screen.findByRole('button', { name: 'Aceptar' }));
    expect(await screen.findByRole('heading', { level: 3, name: 'Compañero 2 de 2' })).toBeTruthy();
    expect(await screen.findByRole('heading', { level: 4, name: 'Pip Tejón' })).toBeTruthy();
    expect(store.requests.map(({ request }) => request.concept)).toStrictEqual([
      'Una clériga',
      'Un pícaro',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Aceptar' }));
    expect(await screen.findByText('Se han sumado a la mesa: Brunilda, Pip Tejón.')).toBeTruthy();
    expect(store.saved.map(({ companion }) => companion.character.name)).toStrictEqual([
      'Brunilda',
      'Pip Tejón',
    ]);
  });
});

describe('when it goes wrong', () => {
  test('a failed draft is told in the form and the idea is kept', async () => {
    const { store } = await page();
    store.willFail('invalid_draft');
    await type('Una clériga');
    prepare();
    const alert = await screen.findByText(
      'La IA no ha conseguido una ficha válida; prueba con otra idea.',
    );
    expect(alert.getAttribute('role')).toBe('alert');
    expect(((await concept()) as HTMLTextAreaElement).value).toBe('Una clériga');
  });

  test('a save that fails is told next to the draft, which stays to try again', async () => {
    await page({
      companions: (store) => ({
        draft: store.as(ME).draft,
        save: async () => ({ ok: false, error: 'too_many' }),
      }),
    });
    await type('Una clériga');
    prepare();
    fireEvent.click(await screen.findByRole('button', { name: 'Aceptar' }));
    expect(
      await screen.findByText('La mesa ya está completa: no caben más compañeros.'),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { level: 4, name: 'Brunilda' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Aceptar' })).toBeTruthy();
  });

  test('accepting twice at once saves once', async () => {
    let release: (value: Awaited<ReturnType<CompanionWriter['save']>>) => void = () => {};
    let saves = 0;
    await page({
      companions: (store) => ({
        draft: store.as(ME).draft,
        save: () => {
          saves += 1;
          return new Promise((resolve) => (release = resolve));
        },
      }),
    });
    await type('Una clériga');
    prepare();
    const accept = await screen.findByRole('button', { name: 'Aceptar' });
    fireEvent.click(accept);
    fireEvent.click(accept);
    expect(saves).toBe(1);
    expect(accept.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByRole('button', { name: 'Otra idea' }).getAttribute('aria-disabled')).toBe(
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Otra idea' }));
    await act(async () =>
      release({ ok: true, value: { seatId: 's', characterId: makeCompanion().character.id } }),
    );
    expect(await screen.findByText('Se han sumado a la mesa: Brunilda.')).toBeTruthy();
  });
});

describe('waiting', () => {
  function slow() {
    const waiting: ((result: WriterResult<ReturnType<typeof makeCompanion>>) => void)[] = [];
    const writer = (store: ReturnType<typeof createFakeCompanionStore>): CompanionWriter => ({
      draft: () => new Promise((resolve) => waiting.push(resolve)),
      save: store.as(ME).save,
    });
    return { writer, waiting };
  }

  test('says the AI is working, with a note, a flourish after a while, and a way to cancel', async () => {
    const ticks: (() => void)[] = [];
    const real = globalThis.setInterval;
    vi.spyOn(globalThis, 'setInterval').mockImplementation(((
      handler: () => void,
      delay?: number,
    ) => {
      if (delay !== 1000) return real(handler, delay);
      ticks.push(handler);
      return 0 as never;
    }) as never);
    const { writer } = slow();
    await page({ companions: writer });
    await type('Una clériga');
    prepare();
    expect(
      (await screen.findByText('El máster está dando vida al compañero…')).getAttribute('role'),
    ).toBe('status');
    expect(screen.getByText(/Suele tardar de 20 a 40 segundos/)).toBeTruthy();
    expect(document.querySelector('.companions-flow')?.getAttribute('aria-busy')).toBe('true');
    expect(document.querySelector('p[aria-hidden=true]')?.textContent).toBe('');
    await act(async () => {
      for (let second = 0; second < 8; second++) for (const tick of ticks) tick();
    });
    expect(document.querySelector('p[aria-hidden=true]')?.textContent).toMatch(/…$/);
  });

  test('cancelling the wait goes back to the form, says so, and drops the late answer', async () => {
    const { writer, waiting } = slow();
    const { store } = await page({ companions: writer });
    await type('Una clériga');
    prepare();
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar la espera' }));
    expect(await screen.findByText(/Has cancelado la espera/)).toBeTruthy();
    expect(((await concept()) as HTMLTextAreaElement).value).toBe('Una clériga');
    await act(async () => waiting[0]?.({ ok: true, value: makeCompanion() }));
    expect(screen.queryByRole('button', { name: 'Aceptar' })).toBeNull();
    expect(store.saved).toHaveLength(0);
    prepare();
    expect(await screen.findByRole('button', { name: 'Cancelar la espera' })).toBeTruthy();
    expect(screen.queryByText(/Has cancelado la espera/)).toBeNull();
  });
});
