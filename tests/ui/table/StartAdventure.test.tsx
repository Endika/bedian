import { cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { GmResult, StoryOpened } from '../../../src/application/ai/GmGateway';
import { gmErrorMessage } from '../../../src/application/ai/gmMessages';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { NO_DOSSIER_VERSION } from '../../../src/application/campaign/dossier/DossierRepository';
import { makeDossier as fixture, id } from '../../domain/campaign/dossier/dossierFixtures';
import { createFakeDossierStore } from '../../fakes/fakeDossiers';
import { createFakeGm } from '../../fakes/fakeGm';
import { createFakeMapStore } from '../../fakes/fakeMaps';
import { tableWorld, USER } from '../board/tableWorld';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';

const A = 'b0000000-0000-4000-8000-00000000000a';
const MAP_A = id(90);
const SCENE_1 = id(10);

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

const dossier = fixture({
  scenes: [
    {
      id: SCENE_1,
      title: 'La cripta',
      summary: '',
      placeIds: [id(20)],
      npcIds: [],
      treasureIds: [],
    },
  ],
  places: [{ id: id(20), name: 'Cripta', description: '', secret: '', mapId: MAP_A }],
});

async function table(options: {
  role?: 'gm' | 'player';
  gmMode?: 'ia' | 'humano';
  current?: string | null;
  openings?: GmResult<StoryOpened>[];
}) {
  const world = await tableWorld(options.role ?? 'gm', [
    { id: A, name: 'La cripta', sourceMapId: MAP_A },
  ]);
  const dossiers = createFakeDossierStore({ campaigns: world.campaignStore }).as(USER);
  await dossiers.save(world.campaignId, dossier, NO_DOSSIER_VERSION);
  if (options.current) await dossiers.setCurrentScene(world.campaignId, options.current);
  const maps = createFakeMapStore().as(USER);
  await maps.create({ id: MAP_A, name: 'Cripta', map: blankMap(8, 8) });
  const queue = [...(options.openings ?? [])];
  const base = createFakeGm();
  const gm = {
    ...base,
    openStory: async (campaignId: string) => {
      await base.openStory(campaignId);
      return queue.shift() ?? { ok: true as const, value: { narrated: 1 } };
    },
  };
  const campaigns = world.campaignStore.as(USER);
  renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
    auth: world.auth,
    campaigns: {
      ...campaigns,
      getSettings: async (campaignId) => {
        const settings = await campaigns.getSettings(campaignId);
        return settings.ok
          ? { ok: true, value: { ...settings.value, gmMode: options.gmMode ?? 'ia' } }
          : settings;
      },
    },
    seats: world.seats,
    board: {
      ...world.gateway,
      goToMap: async () => {
        await world.gateway.activate(A);
        return { ok: true, value: { boardId: A, created: false } };
      },
    },
    dossiers,
    maps,
    gm,
  });
  return { gm: base };
}

const card = () => screen.findByRole('region', { name: 'Empezar la aventura' });

describe('the card to start the adventure', () => {
  test('takes the table to the first scene, has the story opened and goes away', async () => {
    const { gm } = await table({});
    await card();
    fireEvent.click(screen.getByRole('button', { name: 'Empezar la aventura' }));
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Empezar la aventura' })).toBeNull(),
    );
    expect(gm.opened).toHaveLength(1);
  });

  test('stays when the opening fails and tries again from there', async () => {
    const { gm } = await table({ openings: [{ ok: false, error: 'timeout' }] });
    await card();
    fireEvent.click(screen.getByRole('button', { name: 'Empezar la aventura' }));
    expect(await screen.findByText(gmErrorMessage('timeout'))).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Probar otra vez' }));
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Empezar la aventura' })).toBeNull(),
    );
    expect(gm.opened).toHaveLength(2);
  });

  test.each([
    ['a person runs the table', { gmMode: 'humano' }],
    ['a scene is already current', { current: SCENE_1 }],
    ['the person is a player', { role: 'player' }],
  ] as const)('is not there when %s', async (_name, options) => {
    await table(options);
    await screen.findByRole('application');
    expect(screen.queryByRole('region', { name: 'Empezar la aventura' })).toBeNull();
  });
});
