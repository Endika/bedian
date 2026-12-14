import { cleanup, fireEvent, screen } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import { UNCONFIGURED_MESSAGE } from '../../../src/application/auth/messages';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';
import { createFakeCharacterStore } from '../../fakes/fakeCharacters';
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
