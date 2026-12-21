import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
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

const prepared = () => waitFor(() => expect(screen.queryByText('Preparando la mesa…')).toBeNull());

const menu = async (name: 'Máster' | 'Mesa') => {
  const button = await screen.findByRole('button', { name });
  if (button.getAttribute('aria-expanded') === 'false') fireEvent.click(button);
  return button;
};

describe('the header of a table', () => {
  test('is titled with the game, with no lead, and leads to managing it from its menu', async () => {
    const { auth, store, campaigns } = await seat();
    const id = store.seedCampaign(USER, 'La mina perdida');
    renderApp(`/bedian/campanas/${id}/mesa`, { auth, campaigns });
    expect(await screen.findByRole('heading', { level: 1, name: 'La mina perdida' })).toBeTruthy();
    expect(screen.queryByText(/la decide el servidor/)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Gestionar la partida' })).toBeNull();
    await menu('Máster');
    const link = screen.getByRole('link', { name: 'Gestionar la partida' });
    expect(link.getAttribute('href')).toBe(`/bedian/campanas/${id}`);
  });

  test('has the button of the sound, for a game and for the quick game, where the person sees it', async () => {
    const { auth, store, campaigns } = await seat();
    const id = store.seedCampaign(USER, 'La mina perdida');
    const view = renderApp(`/bedian/campanas/${id}/mesa`, { auth, campaigns });
    await menu('Máster');
    expect((await screen.findByRole('button', { name: 'Sonido: 60 %' })).textContent).toContain(
      'Sonido',
    );
    view.view.unmount();
    cleanup();
    renderApp('/bedian/mesa', { auth, campaigns });
    await screen.findByRole('heading', { level: 1, name: 'Partida rápida' });
    await prepared();
    await menu('Mesa');
    expect(await screen.findByRole('button', { name: 'Sonido: 60 %' })).toBeTruthy();
  });

  test('is just «Mesa» while the title is not known, or if the list fails', async () => {
    const { auth, store, campaigns } = await seat();
    const id = store.seedCampaign(USER, 'La mina perdida');
    renderApp(`/bedian/campanas/${id}/mesa`, {
      auth,
      campaigns: { ...campaigns, listMine: async () => ({ ok: false, error: 'network' }) },
    });
    await menu('Máster');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Mesa');
  });

  test('is just «Mesa» for a game that is not on the list', async () => {
    const { auth, campaigns } = await seat();
    renderApp('/bedian/campanas/00000000-0000-4000-8000-0000000000ff/mesa', { auth, campaigns });
    await act(async () => {});
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Mesa');
    expect(screen.queryByRole('button', { name: /^(Mesa|Máster)$/ })).toBeNull();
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
    await prepared();
    await menu('Mesa');
    expect(screen.queryByRole('link', { name: 'Gestionar la partida' })).toBeNull();
    expect(
      within(screen.getByRole('region', { name: 'Mesa' })).getAllByRole('listitem'),
    ).toHaveLength(1);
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
      await menu('Máster');
      fireEvent.click(await screen.findByRole('button', { name: 'Empezar una sesión' }));
      await screen.findByText('Sesión 1 en curso');
      expect(screen.getByRole('button', { name: 'Cerrar la sesión' })).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Gestionar la partida' })).toBeTruthy();
      expect(sessions.calls).toContain('start');
      fireEvent.keyDown(screen.getByRole('link', { name: 'Gestionar la partida' }), {
        key: 'Escape',
      });
      expect(screen.getByText('Sesión 1 en curso')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Cerrar la sesión' })).toBeNull();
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
      await menu('Mesa');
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
    expect(screen.queryByRole('button', { name: 'Descansar' })).toBeNull();
    await menu('Máster');
    expect(screen.getByRole('button', { name: 'Descansar' })).toBeTruthy();
  });

  test('tells a player the day, with no way to rest', async () => {
    const { auth, store, campaigns } = await seat();
    const id = store.withPlayer('someone-else', USER);
    renderApp(`/bedian/campanas/${id}/mesa`, {
      auth,
      campaigns,
      rest: createFakeRest({ current: 5 }),
    });
    await menu('Mesa');
    expect(await screen.findByText('Día 5')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Descansar' })).toBeNull();
  });
});

describe('the menu of the header', () => {
  const open = async () => {
    const { auth, store, campaigns } = await seat();
    const id = store.seedCampaign(USER, 'La mina perdida');
    renderApp(`/bedian/campanas/${id}/mesa`, { auth, campaigns });
    return screen.findByRole('button', { name: 'Máster' });
  };

  test('says whether it is open, and puts the focus on its first thing when it opens', async () => {
    const button = await open();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    const panel = screen.getByRole('region', { name: 'Máster' });
    expect(button.getAttribute('aria-controls')).toBe(panel.id);
    expect(document.activeElement).toBe(within(panel).getAllByRole('button')[0]);
    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('region', { name: 'Máster' })).toBeNull();
  });

  test('closes with Escape and gives the focus back to its button, and other keys leave it open', async () => {
    const button = await open();
    fireEvent.click(button);
    const link = screen.getByRole('link', { name: 'Gestionar la partida' });
    fireEvent.keyDown(link, { key: 'a' });
    expect(button.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(link, { key: 'Escape' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button);
  });

  test('closes when the person presses anywhere else, but not inside it', async () => {
    const button = await open();
    fireEvent.click(button);
    fireEvent.pointerDown(screen.getByRole('link', { name: 'Gestionar la partida' }));
    expect(button.getAttribute('aria-expanded')).toBe('true');
    fireEvent.pointerDown(document.body);
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  test('lets Escape be answered by the sound panel before it closes itself', async () => {
    const button = await open();
    fireEvent.click(button);
    fireEvent.click(screen.getByRole('button', { name: 'Sonido: 60 %' }));
    fireEvent.keyDown(screen.getByRole('checkbox', { name: 'Silenciar' }), { key: 'Escape' });
    expect(screen.queryByRole('checkbox', { name: 'Silenciar' })).toBeNull();
    expect(button.getAttribute('aria-expanded')).toBe('true');
  });
});
