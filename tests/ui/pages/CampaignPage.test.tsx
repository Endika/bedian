import { cleanup, fireEvent, screen, within } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import { UNCONFIGURED_MESSAGE } from '../../../src/application/auth/messages';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import {
  CAMPAIGN_MAPS_UNKNOWN_MESSAGE,
  CHECKING_CAMPAIGN_MAPS_MESSAGE,
} from '../../../src/application/campaign/campaignMaps';
import { makeDossier } from '../../domain/campaign/dossier/dossierFixtures';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';
import { createFakeCharacterStore } from '../../fakes/fakeCharacters';
import { createFakeDossierStore } from '../../fakes/fakeDossiers';
import { createFakeMapStore } from '../../fakes/fakeMaps';
import { createFakeSeatStore } from '../../fakes/fakeSeats';
import { renderApp } from '../renderApp';

afterEach(cleanup);

const USER = 'user-ana@example.com';
const PATH = '/bedian/campanas';
const MAP = '11111111-1111-4111-8111-111111111111';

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
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe(
      'Gestionar la partida',
    );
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
    await screen.findByRole('heading', { level: 1, name: 'Gestionar la partida' });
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
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Gestionar la partida' }),
    ).toBeTruthy();
    expect(screen.getByText('La mina. Diriges esta campaña.')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Plazas' })).toBeTruthy();
    expect(await screen.findByText('Esta mesa aún no tiene plazas.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ajustes de la mesa' }).getAttribute('href')).toBe(
      `/bedian/campanas/${created.value.id}/ajustes`,
    );
    expect(screen.getByRole('link', { name: 'Dosier del máster' }).getAttribute('href')).toBe(
      `/bedian/campanas/${created.value.id}/dosier`,
    );
    expect(screen.getByRole('link', { name: 'Volver a la mesa' }).getAttribute('href')).toBe(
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
    expect(await screen.findByText('Lost Mine. Juegas en esta campaña.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ajustes de la mesa' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Dosier del máster' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Escenas y mapas' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Volver a la mesa' })).toBeTruthy();
  });

  test('has no page of its own for playing: the table is where the game goes on', async () => {
    const { auth, campaigns, seats } = await seat();
    const created = await campaigns.create('La mina');
    if (!created.ok) throw new Error('no campaign');
    renderApp(`${PATH}/${created.value.id}`, { auth, campaigns, seats });
    await screen.findByRole('link', { name: 'Volver a la mesa' });
    expect(screen.queryByRole('link', { name: 'Jugar' })).toBeNull();
    expect(screen.queryByRole('link', { name: /^Continuar/ })).toBeNull();
    expect(await screen.findByRole('region', { name: 'Escenas y mapas' })).toBeTruthy();
  });

  test('says it is loading', async () => {
    const { auth, campaigns, seats } = await seat();
    renderApp(`${PATH}/x`, {
      auth,
      seats,
      campaigns: { ...campaigns, listMine: () => new Promise(() => {}) },
    });
    expect((await screen.findByRole('status')).textContent).toBe('Abriendo la campaña…');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Gestionar la partida');
  });

  test('an unknown id and a campaign of someone else get the same message, with no retry', async () => {
    const { auth, store, campaigns, seats } = await seat();
    const other = store.seedCampaign('ben', 'De Ben');
    for (const id of ['nope', other]) {
      renderApp(`${PATH}/${id}`, { auth, campaigns, seats });
      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toMatch(/no está en tu estantería/);
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Gestionar la partida');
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
    expect(await screen.findByText('La mina. Diriges esta campaña.')).toBeTruthy();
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

  test('the quick game opens as a campaign too, under its fixed name, and goes back to its own table', async () => {
    const { auth, campaigns, seats } = await seat();
    const sandbox = await campaigns.ensureSandbox('srd-5.2');
    if (!sandbox.ok) throw new Error('no sandbox');
    renderApp(`${PATH}/${sandbox.value.id}`, { auth, campaigns, seats });
    expect(await screen.findByText(/^Partida rápida\. /)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Volver a la mesa' }).getAttribute('href')).toBe(
      '/bedian/mesa',
    );
    expect(screen.queryByRole('region', { name: 'Escenas y mapas' })).toBeNull();
  });
});

describe('removing the campaign', () => {
  test('the gm deletes it after the question and lands on the list, which tells it', async () => {
    const { auth, store, campaigns, seats } = await seat();
    const created = await campaigns.create('La mina');
    if (!created.ok) throw new Error('no campaign');
    renderApp(`${PATH}/${created.value.id}`, { auth, campaigns, seats });
    fireEvent.click(await screen.findByRole('button', { name: 'Borrar la partida' }));
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText(/también para las personas invitadas/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Borrar la partida' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Tus partidas' })).toBeTruthy();
    expect(location.pathname).toBe('/bedian/campanas');
    expect(await screen.findByText('Has borrado «La mina».')).toBeTruthy();
    expect(store.roleOf(created.value.id, USER)).toBeUndefined();
  });

  test('its maps go with it only when the box is ticked', async () => {
    for (const tick of [false, true]) {
      const { auth, store, campaigns, seats } = await seat();
      const created = await campaigns.create('La mina');
      if (!created.ok) throw new Error('no campaign');
      const maps = createFakeMapStore().as(USER);
      await maps.create({ id: MAP, name: 'Plaza', map: blankMap(5, 5) });
      const dossiers = createFakeDossierStore({ campaigns: store }).as(USER);
      const base = makeDossier();
      const places = base.places.map((place) => ({ ...place, mapId: MAP }));
      await dossiers.save(created.value.id, { ...base, places }, 0);
      renderApp(`${PATH}/${created.value.id}`, { auth, campaigns, seats, maps, dossiers });
      fireEvent.click(await screen.findByRole('button', { name: 'Borrar la partida' }));
      const dialog = within(screen.getByRole('alertdialog'));
      expect(dialog.getByRole('status').textContent).toBe(CHECKING_CAMPAIGN_MAPS_MESSAGE);
      const box = await dialog.findByRole<HTMLInputElement>('checkbox', { name: /«Plaza»/ });
      expect(box.checked).toBe(false);
      if (tick) fireEvent.click(box);
      fireEvent.click(dialog.getByRole('button', { name: 'Borrar la partida' }));
      await screen.findByText('Has borrado «La mina».');
      expect(await maps.get(MAP)).toMatchObject({ value: tick ? null : { name: 'Plaza' } });
      cleanup();
    }
  });

  test('says that the maps stay when it cannot tell which are its own', async () => {
    const { auth, store, campaigns, seats } = await seat();
    const created = await campaigns.create('La mina');
    if (!created.ok) throw new Error('no campaign');
    const dossiers = createFakeDossierStore({ campaigns: store, failWith: 'network' }).as(USER);
    renderApp(`${PATH}/${created.value.id}`, { auth, campaigns, seats, dossiers });
    fireEvent.click(await screen.findByRole('button', { name: 'Borrar la partida' }));
    const dialog = within(screen.getByRole('alertdialog'));
    expect(await dialog.findByText(CAMPAIGN_MAPS_UNKNOWN_MESSAGE)).toBeTruthy();
    expect(dialog.queryByRole('checkbox')).toBeNull();
  });

  test('a player leaves it after the question and lands on the list, which tells it', async () => {
    const { auth, store, campaigns, seats } = await seat();
    const id = store.withPlayer('ben', USER);
    renderApp(`${PATH}/${id}`, { auth, campaigns, seats });
    expect(screen.queryByRole('button', { name: 'Borrar la partida' })).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Salir de la partida' }));
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Salir de la partida' }),
    );
    expect(await screen.findByText(/Has salido de «Lost Mine»/)).toBeTruthy();
    expect(location.pathname).toBe('/bedian/campanas');
    expect(store.roleOf(id, 'ben')).toBe('gm');
  });

  test('the quick game has no such button', async () => {
    const { auth, campaigns, seats } = await seat();
    const sandbox = await campaigns.ensureSandbox('srd-5.2');
    if (!sandbox.ok) throw new Error('no sandbox');
    renderApp(`${PATH}/${sandbox.value.id}`, { auth, campaigns, seats });
    await screen.findByRole('heading', { level: 2, name: 'Plazas' });
    expect(
      screen.queryByRole('button', { name: /Borrar la partida|Salir de la partida/ }),
    ).toBeNull();
  });
});
