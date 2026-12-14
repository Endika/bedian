import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { BoardGateway } from '../../../src/application/board/BoardGateway';
import { boardFailureMessage } from '../../../src/application/board/boardMessages';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { BOARD_NAME_MESSAGE } from '../../../src/application/board/table/carryToTable';
import type { CampaignAccess } from '../../../src/application/campaign/CampaignAccess';
import { campaignErrorMessage } from '../../../src/application/campaign/messages';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';
import { createFakeMapStore } from '../../fakes/fakeMaps';
import { renderApp } from '../renderApp';
import { recordingContext } from './fakeContext';

const USER = 'user-ana@example.com';
const MAP = '11111111-1111-4111-8111-111111111111';
const OTHER_MAP = '22222222-2222-4222-8222-222222222222';
const NEW_BOARD = 'b9999999-9999-4999-8999-999999999999';

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => recordingContext() as never,
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type Reply = Awaited<ReturnType<BoardGateway['create']>>;

async function openLibrary({
  campaigns = (store) => {
    store.seedCampaign(USER, 'La mina');
    store.seedCampaign('ben', 'De Ben');
    store.addPlayer(store.seedCampaign('ben', 'Donde juego'), USER);
  },
  reply = { ok: true, value: { boardId: NEW_BOARD, version: 1 } },
  wrap = (access) => access,
}: {
  campaigns?(store: ReturnType<typeof createFakeCampaignStore>): void;
  reply?: Reply;
  wrap?(access: CampaignAccess): CampaignAccess;
} = {}) {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  const maps = createFakeMapStore().as(USER);
  await maps.create({ id: MAP, name: 'Cripta', map: blankMap(8, 6) });
  await maps.create({ id: OTHER_MAP, name: 'Torre', map: blankMap(8, 6) });
  const store = createFakeCampaignStore();
  campaigns(store);
  const create = vi.fn(async () => reply);
  const board = {
    create,
    listBoards: async () => ({
      ok: true,
      value: [
        { id: 'b-old', name: 'Antiguo', version: 1, createdAt: '' },
        { id: NEW_BOARD, name: 'Cripta', version: 1, createdAt: '' },
      ],
    }),
    viewAs: async () => ({ ok: false, error: 'network' }),
  } as unknown as BoardGateway;
  renderApp('/bedian/mapas', { auth, maps, campaigns: wrap(store.as(USER)), board });
  return { create };
}

const opener = (name = 'Cripta') =>
  screen.findByRole('button', { name: `Llevar ${name} a la mesa` });
const panel = () => screen.getByRole('region', { name: 'Llevar «Cripta» a la mesa' });

describe('the panel', () => {
  test('takes the focus, offers only the campaigns the person runs and proposes the map name', async () => {
    await openLibrary();
    fireEvent.click(await opener());
    const heading = await screen.findByRole('heading', { name: 'Llevar «Cripta» a la mesa' });
    expect(document.activeElement).toBe(heading);
    const select = (await screen.findByLabelText('Campaña')) as HTMLSelectElement;
    expect([...select.options].map((option) => option.textContent)).toEqual([
      'Elige una campaña',
      'La mina',
    ]);
    expect((screen.getByLabelText('Nombre del tablero') as HTMLInputElement).value).toBe('Cripta');
    expect(opener('Torre')).toBeTruthy();
  });

  test('Escape and Cancelar close it and give the focus back to its button', async () => {
    await openLibrary();
    const button = await opener();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button);
    await screen.findByLabelText('Campaña');
    expect(button.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(panel(), { key: 'Enter' });
    expect(screen.queryByLabelText('Campaña')).not.toBeNull();
    fireEvent.keyDown(panel(), { key: 'Escape' });
    expect(screen.queryByLabelText('Campaña')).toBeNull();
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByLabelText('Campaña')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  test('says in one line that there is no campaign to run, with a link to make one', async () => {
    await openLibrary({ campaigns: (store) => void store.withPlayer('ben', USER) });
    fireEvent.click(await opener());
    const link = await screen.findByRole('link', { name: 'crea una campaña' });
    expect(link.getAttribute('href')).toBe('/bedian/campanas');
    expect(panel().textContent).toContain('No diriges ninguna campaña');
    expect(screen.queryByLabelText('Campaña')).toBeNull();
    fireEvent.click(within(panel()).getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('link', { name: 'crea una campaña' })).toBeNull();
  });

  test('a failed list of campaigns says so and can be retried', async () => {
    let failing = true;
    await openLibrary({
      wrap: (access) => ({
        ...access,
        listMine: () =>
          failing ? Promise.resolve({ ok: false, error: 'network' }) : access.listMine(),
      }),
    });
    fireEvent.click(await opener());
    expect((await screen.findByRole('alert')).textContent).toContain(
      campaignErrorMessage('network'),
    );
    failing = false;
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByLabelText('Campaña')).toBeTruthy();
  });

  test('closing before the campaigns arrive does nothing', async () => {
    let arrive: () => void = () => {};
    await openLibrary({
      wrap: (access) => ({
        ...access,
        listMine: async () => {
          await new Promise<void>((resolve) => {
            arrive = resolve;
          });
          return access.listMine();
        },
      }),
    });
    fireEvent.click(await opener());
    expect(await screen.findByText('Buscando tus campañas…')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    await act(async () => arrive());
    expect(screen.queryByLabelText('Campaña')).toBeNull();
  });
});

describe('carrying the map', () => {
  test('asks for a campaign before calling the server', async () => {
    const { create } = await openLibrary();
    fireEvent.click(await opener());
    fireEvent.click(await screen.findByRole('button', { name: 'Llevar a la mesa' }));
    const select = screen.getByLabelText('Campaña');
    expect(await screen.findByText('Elige la campaña a cuya mesa lo llevas.')).toBeTruthy();
    expect(select.getAttribute('aria-invalid')).toBe('true');
    expect(select.getAttribute('aria-describedby')).toBe(`carry-${MAP}-campaign-error`);
    expect(create).not.toHaveBeenCalled();
  });

  test('refuses a blank name before calling the server', async () => {
    const { create } = await openLibrary();
    fireEvent.click(await opener());
    const select = await screen.findByLabelText('Campaña');
    fireEvent.change(select, {
      target: { value: (select as HTMLSelectElement).options[1]?.value },
    });
    const name = screen.getByLabelText('Nombre del tablero');
    fireEvent.input(name, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Llevar a la mesa' }));
    expect(await screen.findByText(BOARD_NAME_MESSAGE)).toBeTruthy();
    expect(name.getAttribute('aria-invalid')).toBe('true');
    expect(create).not.toHaveBeenCalled();
  });

  test('creates the board with the chosen name and opens that table with that board', async () => {
    const { create } = await openLibrary();
    fireEvent.click(await opener());
    const select = await screen.findByLabelText('Campaña');
    const campaignId = (select as HTMLSelectElement).options[1]?.value;
    fireEvent.change(select, { target: { value: campaignId } });
    fireEvent.input(screen.getByLabelText('Nombre del tablero'), {
      target: { value: ' Planta baja ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Llevar a la mesa' }));
    await waitFor(() =>
      expect(window.location.pathname).toBe(`/bedian/campanas/${campaignId}/mesa`),
    );
    expect(create).toHaveBeenCalledWith({ campaignId, mapId: MAP, name: 'Planta baja' });
    expect(localStorage.getItem(`bedian.table.board.v1.${campaignId}`)).toBe(NEW_BOARD);
    const pick = (await screen.findByRole('combobox', { name: 'Tablero' })) as HTMLSelectElement;
    expect(pick.value).toBe(NEW_BOARD);
  });

  test('tells what the server refused and stays in the library', async () => {
    const failure = { ok: false, error: 'map_too_crowded' } as const;
    await openLibrary({ reply: failure });
    fireEvent.click(await opener());
    const select = await screen.findByLabelText('Campaña');
    fireEvent.change(select, {
      target: { value: (select as HTMLSelectElement).options[1]?.value },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Llevar a la mesa' }));
    expect((await screen.findByRole('alert')).textContent).toBe(boardFailureMessage(failure));
    expect(window.location.pathname).toBe('/bedian/mapas');
  });
});
