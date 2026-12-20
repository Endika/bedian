import { cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';
import { createFakeRest } from '../../fakes/fakeRest';
import { bareSession, createFakeSessions } from '../../fakes/fakeSessions';
import { renderApp } from '../renderApp';

afterEach(cleanup);

const USER = 'user-ana@example.com';

async function seat() {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  const store = createFakeCampaignStore();
  return { auth, store, campaigns: store.as(USER) };
}

describe('the header of a table', () => {
  test('is titled with the game, and leads to managing it', async () => {
    const { auth, store, campaigns } = await seat();
    const id = store.seedCampaign(USER, 'La mina perdida');
    renderApp(`/bedian/campanas/${id}/mesa`, { auth, campaigns });
    expect(await screen.findByRole('heading', { level: 1, name: 'La mina perdida' })).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Gestionar la partida' });
    expect(link.getAttribute('href')).toBe(`/bedian/campanas/${id}`);
  });

  test('has the button of the sound, for a game and for the quick game, where the person sees it', async () => {
    const { auth, store, campaigns } = await seat();
    const id = store.seedCampaign(USER, 'La mina perdida');
    const view = renderApp(`/bedian/campanas/${id}/mesa`, { auth, campaigns });
    expect((await screen.findByRole('button', { name: 'Sonido: 60 %' })).textContent).toContain(
      'Sonido',
    );
    view.view.unmount();
    cleanup();
    renderApp('/bedian/mesa', { auth, campaigns });
    expect(await screen.findByRole('button', { name: 'Sonido: 60 %' })).toBeTruthy();
  });

  test('is just «Mesa» while the title is not known, or if the list fails', async () => {
    const { auth, store, campaigns } = await seat();
    const id = store.seedCampaign(USER, 'La mina perdida');
    renderApp(`/bedian/campanas/${id}/mesa`, {
      auth,
      campaigns: { ...campaigns, listMine: async () => ({ ok: false, error: 'network' }) },
    });
    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Gestionar la partida' })).toBeTruthy(),
    );
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Mesa');
  });

  test('is just «Mesa» for a game that is not on the list', async () => {
    const { auth, campaigns } = await seat();
    renderApp('/bedian/campanas/00000000-0000-4000-8000-0000000000ff/mesa', { auth, campaigns });
    await screen.findByRole('link', { name: 'Gestionar la partida' });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Mesa');
  });

  test('of the quick game says so, with nothing to manage and no look at the list', async () => {
    const { auth, campaigns } = await seat();
    let listed = 0;
    renderApp('/bedian/mesa', {
      auth,
      campaigns: {
        ...campaigns,
        listMine: () => {
          listed += 1;
          return campaigns.listMine();
        },
      },
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'Partida rápida' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Gestionar la partida' })).toBeNull();
    expect(listed).toBe(0);
  });

  describe('and its sessions', () => {
    const open = bareSession({
      id: 's1',
      number: 1,
      startedAt: '2026-12-19T20:00:00Z',
      endedAt: null,
    });

    test('lets the game master of the table start and close them, beside the way to manage it', async () => {
      const { auth, store, campaigns } = await seat();
      const id = store.seedCampaign(USER, 'La mina perdida');
      const sessions = createFakeSessions();
      renderApp(`/bedian/campanas/${id}/mesa`, { auth, campaigns, sessions });
      fireEvent.click(await screen.findByRole('button', { name: 'Empezar una sesión' }));
      await screen.findByText('Sesión 1 en curso');
      expect(screen.getByRole('button', { name: 'Cerrar la sesión' })).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Gestionar la partida' })).toBeTruthy();
      expect(sessions.calls).toContain('start');
    });

    test('tells a player only that one is going on, with no way to change it', async () => {
      const { auth, store, campaigns } = await seat();
      const id = store.withPlayer('someone-else', USER);
      renderApp(`/bedian/campanas/${id}/mesa`, {
        auth,
        campaigns,
        sessions: createFakeSessions([open]),
      });
      await screen.findByText('Sesión 1 en curso');
      expect(screen.queryByRole('button', { name: /sesión/i })).toBeNull();
    });

    test('has none in the quick game, which has no sessions to ask for', async () => {
      const { auth, campaigns } = await seat();
      const sessions = createFakeSessions([open]);
      renderApp('/bedian/mesa', { auth, campaigns, sessions });
      await screen.findByRole('heading', { level: 1, name: 'Partida rápida' });
      expect(sessions.calls).toStrictEqual([]);
      expect(screen.queryByText('Sesión 1 en curso')).toBeNull();
    });
  });

  test('says the day of the game when the server has days, and has a way to rest only for its game master', async () => {
    const { auth, store, campaigns } = await seat();
    const id = store.seedCampaign(USER, 'La mina perdida');
    renderApp(`/bedian/campanas/${id}/mesa`, {
      auth,
      campaigns,
      rest: createFakeRest({ current: 5 }),
    });
    expect(await screen.findByText('Día 5')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Descansar' })).toBeTruthy();
  });
});
