import { cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { NO_DOSSIER_VERSION } from '../../../src/application/campaign/dossier/DossierRepository';
import { mapWriterErrorMessage } from '../../../src/application/campaign/dossier/writerMessages';
import { id, makeDossier } from '../../domain/campaign/dossier/dossierFixtures';
import { createFakeWriterStore } from '../../fakes/fakeCampaignWriter';
import { createFakeDossierStore } from '../../fakes/fakeDossiers';
import { createFakeGameLog } from '../../fakes/fakeGameLog';
import { createFakeMapStore } from '../../fakes/fakeMaps';
import { tableWorld, USER } from '../board/tableWorld';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';

const A = 'b0000000-0000-4000-8000-00000000000a';
const MAP = id(90);
const PLACE = id(20);

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(recordingContext() as never);
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function table(role: 'gm' | 'player' = 'gm') {
  const world = await tableWorld(role, [{ id: A, name: 'La posada' }]);
  const dossiers = createFakeDossierStore({ campaigns: world.campaignStore }).as(USER);
  const place = { id: PLACE, name: 'La torre', description: 'Alta.', secret: '', mapId: null };
  await dossiers.save(
    world.campaignId,
    makeDossier({ scenes: [], encounters: [], places: [place] }),
    NO_DOSSIER_VERSION,
  );
  const maps = createFakeMapStore().as(USER);
  await maps.create({ id: MAP, name: 'Torre vieja', map: blankMap(8, 8) });
  const writer = createFakeWriterStore({ campaigns: world.campaignStore });
  const record = createFakeGameLog();
  record.seat(world.campaignId, USER, role);
  await record.store.append({
    campaignId: world.campaignId,
    actor: { kind: 'ai_gm' },
    visibility: 'gm',
    audienceUserId: null,
    requestKey: null,
    kind: 'map_wanted',
    body: { place_id: PLACE },
  });
  const went: string[] = [];
  renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
    auth: world.auth,
    campaigns: world.campaignStore.as(USER),
    seats: world.seats,
    board: {
      ...world.gateway,
      goToMap: async (_campaignId: string, mapId: string) => {
        went.push(mapId);
        await world.gateway.activate(A);
        return { ok: true, value: { boardId: A, created: false } };
      },
    },
    dossiers,
    maps,
    writer: writer.as(USER),
    gameLog: record.as(USER),
  });
  const mapOfPlace = async () => {
    const stored = await dossiers.load(world.campaignId);
    return stored.ok ? stored.value?.dossier?.places[0]?.mapId : undefined;
  };
  return { went, mapOfPlace, writer };
}

const NAME = 'Falta un mapa: La torre';
const notice = () => screen.findByRole('region', { name: NAME });
const gone = () => waitFor(() => expect(screen.queryByRole('region', { name: NAME })).toBeNull());
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('the notice of a place that waits for its map', () => {
  test('draws one with the AI, gives it to the place and takes the party there', async () => {
    const { went, mapOfPlace, writer } = await table();
    await notice();
    press('Generar con IA');
    await gone();
    expect(writer.mapRequests).toMatchObject([{ request: { request: 'La torre: Alta.' } }]);
    expect(went).toStrictEqual([await mapOfPlace()]);
  });

  test('takes one of the library', async () => {
    const { went, mapOfPlace } = await table();
    await notice();
    press('Elegir de mis mapas');
    const box = await screen.findByRole('combobox', { name: 'Buscar en tus mapas' });
    fireEvent.input(box, { target: { value: 'Torre' } });
    fireEvent.click(await screen.findByRole('option', { name: /Torre vieja/ }));
    await gone();
    expect(went).toStrictEqual([MAP]);
    expect(await mapOfPlace()).toBe(MAP);
  });

  test('takes a blank one', async () => {
    const { went, mapOfPlace } = await table();
    await notice();
    press('Mapa básico');
    await gone();
    expect(went).toStrictEqual([await mapOfPlace()]);
    expect(went).not.toStrictEqual([MAP]);
  });

  test('says why no map was drawn, and stays', async () => {
    const { went, writer } = await table();
    writer.willFail('timeout');
    await notice();
    press('Generar con IA');
    expect(
      await screen.findByText(mapWriterErrorMessage({ ok: false, error: 'timeout' })),
    ).toBeTruthy();
    expect(await notice()).toBeTruthy();
    expect(went).toStrictEqual([]);
  });

  test('goes away when it is left for later', async () => {
    const { went } = await table();
    await notice();
    press('Ahora no');
    await gone();
    expect(went).toStrictEqual([]);
  });

  test('is not for a player', async () => {
    await table('player');
    await screen.findByRole('application');
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(screen.queryByRole('region', { name: NAME })).toBeNull();
  });
});
