import { cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { GmResult, StoryOpened } from '../../../src/application/ai/GmGateway';
import { gmErrorMessage } from '../../../src/application/ai/gmMessages';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import type { CampaignSeats, Seat } from '../../../src/application/campaign/CampaignSeats';
import { NO_DOSSIER_VERSION } from '../../../src/application/campaign/dossier/DossierRepository';
import { makeDossier as fixture, id } from '../../domain/campaign/dossier/dossierFixtures';
import { createFakeDossierStore } from '../../fakes/fakeDossiers';
import { createFakeGameLog } from '../../fakes/fakeGameLog';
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

const playedSeats = (seats: CampaignSeats): CampaignSeats => ({
  ...seats,
  list: async () => ({
    ok: true,
    value: [
      {
        id: 's1',
        position: 1,
        controller: 'player',
        userId: USER,
        displayName: 'Ana',
        characters: [{ id: 'c1', name: 'Aldara', principal: true }],
      } as unknown as Seat,
    ],
  }),
});

async function table(options: {
  role?: 'gm' | 'player';
  /** Whether a character sits at the table. */
  played?: boolean;
  gmMode?: 'ia' | 'humano';
  current?: string | null;
  /** Whether the first place has no map. */
  mapless?: boolean;
  openings?: GmResult<StoryOpened>[];
  /** What the narrator has told, line by line. */
  told?: number;
  /** What people have said out of character since. */
  asides?: number;
  /** Whether what was said cannot be read. */
  unread?: boolean;
}) {
  const world = await tableWorld(options.role ?? 'gm', [
    { id: A, name: 'La cripta', sourceMapId: MAP_A },
  ]);
  const dossiers = createFakeDossierStore({ campaigns: world.campaignStore }).as(USER);
  const places = dossier.places.map((place) => ({ ...place, mapId: null }));
  const held = options.mapless ? { ...dossier, places } : dossier;
  await dossiers.save(world.campaignId, held, NO_DOSSIER_VERSION);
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
  const record = createFakeGameLog();
  record.seat(world.campaignId, USER, options.role ?? 'gm');
  const line = {
    campaignId: world.campaignId,
    actor: { kind: 'person', userId: USER },
    visibility: 'all',
    audienceUserId: null,
    requestKey: null,
  } as const;
  for (let i = 0; i < (options.told ?? 0); i += 1) {
    await record.store.append({ ...line, kind: 'narration', body: { text: 'Huele a tierra.' } });
  }
  for (let i = 0; i < (options.asides ?? 0); i += 1) {
    await record.store.append({
      ...line,
      kind: 'message',
      body: { style: 'ooc', text: `Un momento (${i})` },
    });
  }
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
    seats: options.played ? playedSeats(world.seats) : world.seats,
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
    gameLog: {
      ...record.as(USER),
      ...(options.unread ? { latest: async () => ({ ok: false, error: 'network' }) } : {}),
    },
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

  test('warns that nobody has a character, and says where to choose one', async () => {
    const { gm } = await table({});
    await card();
    const choose = await screen.findByRole('link', { name: 'Elegir personajes' });
    expect(choose.getAttribute('href')).toMatch(/^\/bedian\/campanas\/[^/]+$/);
    expect((await card()).textContent).toContain('Aún no hay ningún personaje en la mesa');
    fireEvent.click(screen.getByRole('button', { name: 'Empezar la aventura' }));
    await waitFor(() => expect(gm.opened).toHaveLength(1));
  });

  test('has no warning when a character sits at the table', async () => {
    await table({ played: true });
    await card();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(screen.queryByRole('link', { name: 'Elegir personajes' })).toBeNull();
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

  test('offers the ways to draw the first place when it has no map, and opens the story there', async () => {
    const { gm } = await table({ mapless: true });
    await card();
    fireEvent.click(screen.getByRole('button', { name: 'Empezar la aventura' }));
    await screen.findByRole('region', { name: 'Falta un mapa: Cripta' });
    fireEvent.click(screen.getByRole('button', { name: 'Ahora no' }));
    await card();
    expect(gm.opened).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Empezar la aventura' }));
    await screen.findByRole('region', { name: 'Falta un mapa: Cripta' });
    fireEvent.click(screen.getByRole('button', { name: 'Mapa básico' }));
    await waitFor(() => expect(gm.opened).toHaveLength(1));
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Empezar la aventura' })).toBeNull(),
    );
  });

  test('comes back after a reload while nobody has opened the story, and only opens it', async () => {
    const { gm } = await table({ current: SCENE_1, asides: 1 });
    expect((await card()).textContent).toContain('Tu grupo ya está en su sitio');
    fireEvent.click(screen.getByRole('button', { name: 'Empezar la aventura' }));
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Empezar la aventura' })).toBeNull(),
    );
    expect(gm.opened).toHaveLength(1);
  });

  test.each([
    ['a person runs the table', { gmMode: 'humano' }],
    ['the story has begun', { current: SCENE_1, told: 1 }],
    ['the story goes on at a place that no scene holds', { told: 1 }],
    ['the story began long ago', { current: SCENE_1, told: 1, asides: 60 }],
    ['nobody knows whether it has begun', { current: SCENE_1, unread: true }],
    ['the person is a player', { role: 'player' }],
  ] as const)('is not there when %s', async (_name, options) => {
    await table(options);
    await screen.findByRole('application');
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(screen.queryByRole('region', { name: 'Empezar la aventura' })).toBeNull();
  });
});
