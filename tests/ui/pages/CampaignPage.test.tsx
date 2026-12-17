import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { UNCONFIGURED_MESSAGE } from '../../../src/application/auth/messages';
import { NO_DOSSIER_VERSION } from '../../../src/application/campaign/dossier/DossierRepository';
import { id as dossierId, makeDossier } from '../../domain/campaign/dossier/dossierFixtures';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';
import { createFakeCharacterStore } from '../../fakes/fakeCharacters';
import { createFakeDossierStore } from '../../fakes/fakeDossiers';
import { createFakeSeatStore } from '../../fakes/fakeSeats';
import { renderApp } from '../renderApp';

afterEach(cleanup);

const USER = 'user-ana@example.com';
const PATH = '/bedian/campanas';

async function seat() {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  const store = createFakeCampaignStore();
  const seats = createFakeSeatStore({ campaigns: store, characters: createFakeCharacterStore() });
  return { auth, store, campaigns: store.as(USER), seats: seats.as(USER) };
}

describe('access', () => {
  test('without accounts only the closed tavern message shows', async () => {
    renderApp(`${PATH}/x`, { features: { accounts: false } });
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Campaña');
    expect(screen.getByText(UNCONFIGURED_MESSAGE)).toBeTruthy();
  });

  test('signed out, it points at the sign in', async () => {
    renderApp(`${PATH}/x`);
    expect((await screen.findByRole('link', { name: 'entra primero' })).getAttribute('href')).toBe(
      '/bedian/entrar',
    );
  });

  test('is not in the navigation', async () => {
    const { auth, campaigns, seats } = await seat();
    const created = await campaigns.create('La mina');
    if (!created.ok) throw new Error('no campaign');
    renderApp(`${PATH}/${created.value.id}`, { auth, campaigns, seats });
    await screen.findByRole('heading', { level: 1, name: 'La mina' });
    const nav = screen.getByRole('navigation', { name: 'Principal' });
    expect(nav.textContent).not.toContain('La mina');
  });
});

describe('the campaign', () => {
  test('shows the title, the role of a gm and the links to the settings and the list', async () => {
    const { auth, campaigns, seats } = await seat();
    const created = await campaigns.create('La mina');
    if (!created.ok) throw new Error('no campaign');
    renderApp(`${PATH}/${created.value.id}`, { auth, campaigns, seats });
    expect(await screen.findByRole('heading', { level: 1, name: 'La mina' })).toBeTruthy();
    expect(screen.getByText('Diriges esta campaña.')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Plazas' })).toBeTruthy();
    expect(await screen.findByText('Esta mesa aún no tiene plazas.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ajustes de la mesa' }).getAttribute('href')).toBe(
      `/bedian/campanas/${created.value.id}/ajustes`,
    );
    expect(screen.getByRole('link', { name: 'Dosier del máster' }).getAttribute('href')).toBe(
      `/bedian/campanas/${created.value.id}/dosier`,
    );
    expect(screen.getByRole('link', { name: 'Ir a la mesa' }).getAttribute('href')).toBe(
      `/bedian/campanas/${created.value.id}/mesa`,
    );
    expect(screen.getByRole('link', { name: 'Jugar' }).getAttribute('href')).toBe(
      `/bedian/campanas/${created.value.id}/jugar`,
    );
    expect(screen.getByRole('link', { name: 'Volver a tus campañas' }).getAttribute('href')).toBe(
      PATH,
    );
  });

  test('a player sees their role and the same link to the settings', async () => {
    const { auth, store, campaigns, seats } = await seat();
    const id = store.withPlayer('ben', USER);
    renderApp(`${PATH}/${id}`, { auth, campaigns, seats });
    expect(await screen.findByRole('heading', { level: 1, name: 'Lost Mine' })).toBeTruthy();
    expect(screen.getByText('Juegas en esta campaña.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ajustes de la mesa' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Dosier del máster' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Jugar' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Ir a la mesa' })).toBeTruthy();
  });

  describe('where the group left off', () => {
    const scene = (n: number, title: string) => ({
      id: dossierId(n),
      title,
      summary: '',
      placeIds: [],
    });

    async function withDossier(current: string | null) {
      const { auth, store, campaigns, seats } = await seat();
      const created = await campaigns.create('La mina');
      if (!created.ok) throw new Error('no campaign');
      const dossierStore = createFakeDossierStore({ campaigns: store });
      const dossiers = dossierStore.as(USER);
      await dossiers.save(
        created.value.id,
        makeDossier({ scenes: [scene(10, 'El puerto'), scene(11, 'La cripta')] }),
        NO_DOSSIER_VERSION,
      );
      if (current !== null) await dossiers.setCurrentScene(created.value.id, current);
      return { auth, store, campaigns, seats, dossierStore, dossiers, id: created.value.id };
    }

    test('offers the game master to continue from the scene the group is in', async () => {
      const seated = await withDossier(dossierId(11));
      renderApp(`${PATH}/${seated.id}`, { ...seated });
      const link = await screen.findByRole('link', { name: 'Continuar · Escena 2: La cripta' });
      expect(link.getAttribute('href')).toBe(`/bedian/campanas/${seated.id}/jugar`);
      expect(screen.getByRole('link', { name: 'Jugar' })).toBeTruthy();
    });

    test.each([
      ['no scene is noted', null],
      ['the noted scene is gone from the dossier', dossierId(55)],
    ])('offers nothing when %s', async (_name, current) => {
      const seated = await withDossier(current);
      const asked = vi.fn(seated.dossiers.currentScene);
      renderApp(`${PATH}/${seated.id}`, {
        ...seated,
        dossiers: { ...seated.dossiers, currentScene: asked },
      });
      await screen.findByRole('link', { name: 'Jugar' });
      await waitFor(() => expect(asked).toHaveBeenCalled());
      await act(async () => {});
      expect(screen.queryByRole('link', { name: /^Continuar/ })).toBeNull();
    });

    test.each([
      ['the dossier cannot be read', { ok: false as const, error: 'network' as const }],
      ['the campaign has no dossier', { ok: true as const, value: null }],
      ['the dossier is empty', { ok: true as const, value: { dossier: null, version: 1 } }],
    ])('offers nothing when %s', async (_name, answer) => {
      const seated = await withDossier(dossierId(10));
      const load = vi.fn(async () => answer);
      renderApp(`${PATH}/${seated.id}`, { ...seated, dossiers: { ...seated.dossiers, load } });
      await screen.findByRole('link', { name: 'Jugar' });
      await waitFor(() => expect(load).toHaveBeenCalled());
      await act(async () => {});
      expect(screen.queryByRole('link', { name: /^Continuar/ })).toBeNull();
    });

    test('offers nothing when no scene can be told', async () => {
      const seated = await withDossier(dossierId(10));
      const unsure = {
        ...seated.dossiers,
        currentScene: async () => ({ ok: false as const, error: 'network' as const }),
      };
      renderApp(`${PATH}/${seated.id}`, { ...seated, dossiers: unsure });
      await screen.findByRole('link', { name: 'Jugar' });
      expect(screen.queryByRole('link', { name: /^Continuar/ })).toBeNull();
    });

    test('is never offered to a player, whose dossier is closed to them', async () => {
      const seated = await withDossier(dossierId(10));
      const asked = vi.fn(seated.dossiers.currentScene);
      const joined = seated.store.withPlayer('ben', USER);
      renderApp(`${PATH}/${joined}`, {
        ...seated,
        dossiers: { ...seated.dossiers, currentScene: asked },
      });
      await screen.findByText('Juegas en esta campaña.');
      expect(screen.queryByRole('link', { name: /^Continuar/ })).toBeNull();
      expect(asked).not.toHaveBeenCalled();
    });
  });

  test('says it is loading', async () => {
    const { auth, campaigns, seats } = await seat();
    renderApp(`${PATH}/x`, {
      auth,
      seats,
      campaigns: { ...campaigns, listMine: () => new Promise(() => {}) },
    });
    expect((await screen.findByRole('status')).textContent).toBe('Abriendo la campaña…');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Campaña');
  });

  test('an unknown id and a campaign of someone else get the same message, with no retry', async () => {
    const { auth, store, campaigns, seats } = await seat();
    const other = store.seedCampaign('ben', 'De Ben');
    for (const id of ['nope', other]) {
      renderApp(`${PATH}/${id}`, { auth, campaigns, seats });
      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toMatch(/no está en tu estantería/);
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Campaña');
      expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
      expect(screen.getByRole('link', { name: 'Volver a tus campañas' })).toBeTruthy();
      cleanup();
    }
  });

  test('a failure is told and Reintentar tries again', async () => {
    const { auth, campaigns, seats } = await seat();
    const created = await campaigns.create('La mina');
    if (!created.ok) throw new Error('no campaign');
    let fail = true;
    renderApp(`${PATH}/${created.value.id}`, {
      auth,
      seats,
      campaigns: {
        ...campaigns,
        listMine: () =>
          fail ? Promise.resolve({ ok: false, error: 'network' }) : campaigns.listMine(),
      },
    });
    expect((await screen.findByRole('alert')).textContent).toMatch(/cuervos/);
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'La mina' })).toBeTruthy();
  });

  test('a list that throws is told as unknown, with retry', async () => {
    const { auth, campaigns, seats } = await seat();
    renderApp(`${PATH}/x`, {
      auth,
      seats,
      campaigns: { ...campaigns, listMine: () => Promise.reject(new Error('boom')) },
    });
    const alert = await screen.findByRole('alert');
    expect(alert.querySelector('button')).toBeTruthy();
  });

  test('the test table opens as a campaign too, under its fixed name', async () => {
    const { auth, campaigns, seats } = await seat();
    const sandbox = await campaigns.ensureSandbox('srd-5.2');
    if (!sandbox.ok) throw new Error('no sandbox');
    renderApp(`${PATH}/${sandbox.value.id}`, { auth, campaigns, seats });
    expect(await screen.findByRole('heading', { level: 1, name: 'Mesa de pruebas' })).toBeTruthy();
  });
});
