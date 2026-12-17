import { cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { UNCONFIGURED_MESSAGE } from '../../../src/application/auth/messages';
import type { CampaignSeats } from '../../../src/application/campaign/CampaignSeats';
import { PENDING_INVITE_KEY } from '../../../src/application/campaign/pendingInvite';
import { MISSING_INVITE_MESSAGE } from '../../../src/application/campaign/seatMessages';
import { pendingInvite } from '../../../src/ui/campaign/pendingInvite';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { renderApp } from '../renderApp';
import { BEN, ME, seatsWorld, value } from '../seatsWorld';

beforeEach(() => pendingInvite.clear());
afterEach(() => {
  cleanup();
  pendingInvite.clear();
});

const PATH = '/bedian/unirse';
const TITLE = 'Te han invitado a una mesa';

/** A table run by Ben with a free seat, and the token of its invitation. */
async function invitation() {
  const world = await seatsWorld();
  const { id, seats } = await world.table(BEN, ['player']);
  const token = value(await world.store.as(BEN).createInvite(seats[0] as string));
  return { world, id, token };
}

describe('access', () => {
  test('without accounts only the closed tavern message shows', async () => {
    const { token } = await invitation();
    renderApp(`${PATH}#${token}`, { features: { accounts: false } });
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe(TITLE);
    expect(screen.getByText(UNCONFIGURED_MESSAGE)).toBeTruthy();
  });

  test('shows only the heading until the session is known', async () => {
    const { token } = await invitation();
    const auth = { ...createFakeAuth({}), onSessionChange: () => () => {} };
    renderApp(`${PATH}#${token}`, { auth: auth as never });
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe(TITLE);
    expect(screen.queryByRole('button', { name: 'Unirme' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Entrar o crear cuenta' })).toBeNull();
  });

  test('is not in the navigation', async () => {
    const { world, token } = await invitation();
    renderApp(`${PATH}#${token}`, world.props);
    await screen.findByRole('button', { name: 'Unirme' });
    const nav = screen.getByRole('navigation', { name: 'Principal' });
    expect(nav.textContent).not.toMatch(/Invitación|Unirse|unirse/);
  });

  test('is a page of its own with the title of the invitation', async () => {
    const { world, token } = await invitation();
    renderApp(`${PATH}#${token}`, world.props);
    await screen.findByRole('button', { name: 'Unirme' });
    expect(document.title).toBe('Invitación · Bedian');
  });
});

describe('the token in the address', () => {
  test('is taken off the address bar and, signed in, kept by the page alone', async () => {
    const { world, token } = await invitation();
    renderApp(`${PATH}?x=1#${token}`, world.props);
    await screen.findByRole('button', { name: 'Unirme' });
    expect(location.hash).toBe('');
    expect(location.pathname + location.search).toBe(`${PATH}?x=1`);
    expect(window.sessionStorage.getItem(PENDING_INVITE_KEY)).toBeNull();
  });

  test('a hash that is not a token is removed too, and says the link is incomplete', async () => {
    const { world } = await invitation();
    renderApp(`${PATH}#nope`, world.props);
    expect(await screen.findByText(MISSING_INVITE_MESSAGE)).toBeTruthy();
    expect(location.hash).toBe('');
    expect(screen.getByRole('link', { name: 'Ir al inicio' }).getAttribute('href')).toBe(
      '/bedian/',
    );
    expect(screen.queryByRole('button', { name: 'Unirme' })).toBeNull();
  });

  test('no hash and nothing kept is the same incomplete link', async () => {
    const { world } = await invitation();
    renderApp(PATH, world.props);
    expect((await screen.findByRole('alert')).textContent).toContain(MISSING_INVITE_MESSAGE);
  });

  test('without a hash it picks up the token kept for the tab', async () => {
    const { world, id, token } = await invitation();
    pendingInvite.save(token);
    renderApp(PATH, world.props);
    fireEvent.click(await screen.findByRole('button', { name: 'Unirme' }));
    await waitFor(() => expect(location.pathname).toBe(`/bedian/campanas/${id}`));
  });
});

describe('signed out', () => {
  test('asks to sign in or sign up and keeps the token, without accepting', async () => {
    const { world, token } = await invitation();
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    renderApp(`${PATH}#${token}`, { ...world.props, auth });
    expect(await screen.findByRole('heading', { level: 1, name: TITLE })).toBeTruthy();
    expect(screen.getByText(/necesitas una cuenta/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Entrar o crear cuenta' }).getAttribute('href')).toBe(
      '/bedian/entrar',
    );
    expect(screen.queryByRole('button', { name: 'Unirme' })).toBeNull();
    expect(window.sessionStorage.getItem(PENDING_INVITE_KEY)).toBe(token);
  });

  test('the token survives the sign in and the person comes back to join', async () => {
    const { world, id, token } = await invitation();
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    renderApp(`${PATH}#${token}`, { ...world.props, auth });
    fireEvent.click(await screen.findByRole('link', { name: 'Entrar o crear cuenta' }));
    fireEvent.input(await screen.findByLabelText('Email'), {
      target: { value: 'ana@example.com' },
    });
    fireEvent.input(screen.getByLabelText('Contraseña'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByRole('button', { name: 'Unirme' })).toBeTruthy();
    expect(location.pathname).toBe(PATH);
    expect(location.hash).toBe('');
    expect(world.campaigns.roleOf(id, ME)).toBeUndefined();
    fireEvent.click(screen.getByRole('button', { name: 'Unirme' }));
    await waitFor(() => expect(location.pathname).toBe(`/bedian/campanas/${id}`));
    expect(world.campaigns.roleOf(id, ME)).toBe('player');
  });

  test('the same after creating the account, where it signs in at once', async () => {
    const { world, token } = await invitation();
    const auth = createFakeAuth({}, { autoConfirm: true });
    renderApp(`${PATH}#${token}`, { ...world.props, auth });
    fireEvent.click(await screen.findByRole('link', { name: 'Entrar o crear cuenta' }));
    fireEvent.click(await screen.findByRole('button', { name: '¿Aún no tienes cuenta? Crea una' }));
    fireEvent.input(screen.getByLabelText('Email'), { target: { value: 'ana@example.com' } });
    fireEvent.input(screen.getByLabelText('Contraseña'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }));
    expect(await screen.findByRole('button', { name: 'Unirme' })).toBeTruthy();
  });

  test('coming back to the home page signed in, the person is taken to the invitation', async () => {
    const { world, token } = await invitation();
    pendingInvite.save(token);
    renderApp('/bedian/', world.props);
    expect(await screen.findByRole('button', { name: 'Unirme' })).toBeTruthy();
    expect(location.pathname).toBe(PATH);
  });

  test('nowhere else is the person pulled away', async () => {
    const { world, token } = await invitation();
    pendingInvite.save(token);
    renderApp('/bedian/campanas', world.props);
    expect(await screen.findByRole('heading', { level: 1, name: 'Tus partidas' })).toBeTruthy();
    expect(location.pathname).toBe('/bedian/campanas');
  });

  test('signed in, the token leaves the tab, so the home page does not pull the person back', async () => {
    const { world, token } = await invitation();
    renderApp(`${PATH}#${token}`, world.props);
    await screen.findByRole('button', { name: 'Unirme' });
    fireEvent.click(screen.getByRole('link', { name: 'Inicio' }));
    await waitFor(() => expect(location.pathname).toBe('/bedian/'));
    expect(pendingInvite.load()).toBeNull();
    expect(screen.queryByRole('button', { name: 'Unirme' })).toBeNull();
  });

  test('signed out on the home page nothing happens', async () => {
    const { token } = await invitation();
    pendingInvite.save(token);
    renderApp('/bedian/', { auth: createFakeAuth({}) });
    await screen.findByRole('heading', { level: 1 });
    expect(location.pathname).toBe('/bedian/');
  });
});

describe('signed in', () => {
  test('does not accept on load; the button does, then opens the campaign', async () => {
    const { world, id, token } = await invitation();
    renderApp(`${PATH}#${token}`, world.props);
    expect(await screen.findByRole('heading', { level: 1, name: TITLE })).toBeTruthy();
    expect(world.campaigns.roleOf(id, ME)).toBeUndefined();
    expect(world.store.rows(id)[0]?.userId).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Unirme' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Gestionar la partida' }),
    ).toBeTruthy();
    expect(location.pathname).toBe(`/bedian/campanas/${id}`);
    expect(world.store.rows(id)[0]?.userId).toBe(ME);
    expect(pendingInvite.load()).toBeNull();
    expect(await screen.findByText('Ana (tú)')).toBeTruthy();
  });

  test('disables the button while it works', async () => {
    const { world, token } = await invitation();
    let release = () => {};
    const seats: CampaignSeats = {
      ...world.props.seats,
      acceptInvite: (t) =>
        new Promise((resolve) => {
          release = () => resolve(world.props.seats.acceptInvite(t));
        }),
    };
    renderApp(`${PATH}#${token}`, world.withSeats(seats));
    fireEvent.click(await screen.findByRole('button', { name: 'Unirme' }));
    expect((screen.getByRole('button', { name: 'Unirme' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    release();
    await screen.findByRole('heading', { level: 1, name: 'Gestionar la partida' });
  });

  test('an invitation already used is told with humour, focus goes to the message and the token is dropped', async () => {
    const { world, token } = await invitation();
    value(await world.store.as('cai').acceptInvite(token));
    renderApp(`${PATH}#${token}`, world.props);
    fireEvent.click(await screen.findByRole('button', { name: 'Unirme' }));
    const message = await screen.findByText(
      'Este pergamino ha caducado o ya se usó: pide otra invitación a quien dirige la mesa.',
    );
    await waitFor(() => expect(document.activeElement).toBe(message));
    expect(message.closest('[role=alert]')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Unirme' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Ir a tus campañas' }).getAttribute('href')).toBe(
      '/bedian/campanas',
    );
    expect(pendingInvite.load()).toBeNull();
  });

  test('a network failure keeps the button, to try again with the same token', async () => {
    const { world, id, token } = await invitation();
    let fail = true;
    const seats: CampaignSeats = {
      ...world.props.seats,
      acceptInvite: (t) =>
        fail ? Promise.resolve({ ok: false, error: 'network' }) : world.props.seats.acceptInvite(t),
    };
    renderApp(`${PATH}#${token}`, world.withSeats(seats));
    fireEvent.click(await screen.findByRole('button', { name: 'Unirme' }));
    expect(await screen.findByText(/cuervos mensajeros/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Unirme' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Unirme' }));
    await waitFor(() => expect(location.pathname).toBe(`/bedian/campanas/${id}`));
    expect(screen.queryByText(/cuervos mensajeros/)).toBeNull();
  });

  test('an unknown failure uses the usual message', async () => {
    const { world, token } = await invitation();
    const seats: CampaignSeats = {
      ...world.props.seats,
      acceptInvite: () => Promise.resolve({ ok: false, error: 'unknown' }),
    };
    renderApp(`${PATH}#${token}`, world.withSeats(seats));
    fireEvent.click(await screen.findByRole('button', { name: 'Unirme' }));
    expect(await screen.findByText(/dragón se ha comido/)).toBeTruthy();
  });

  test('the gm of the table is sent to sit from the seats instead', async () => {
    const world = await seatsWorld();
    const { id, seats } = await world.table(ME, ['player']);
    const token = value(await world.store.as(ME).createInvite(seats[0] as string));
    renderApp(`${PATH}#${token}`, world.props);
    fireEvent.click(await screen.findByRole('button', { name: 'Unirme' }));
    expect(await screen.findByText(/tu plaza se gestiona desde Plazas/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Unirme' })).toBeNull();
    expect(screen.queryByText(/Hay una plaza esperándote/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Ir a tus campañas' })).toBeTruthy();
    expect(world.store.rows(id)[0]?.userId).toBeNull();
  });

  test('the token is gone from the tab once it has been used', async () => {
    const { world, id, token } = await invitation();
    renderApp(`${PATH}#${token}`, world.props);
    fireEvent.click(await screen.findByRole('button', { name: 'Unirme' }));
    await waitFor(() => expect(location.pathname).toBe(`/bedian/campanas/${id}`));
    expect(window.sessionStorage.getItem(PENDING_INVITE_KEY)).toBeNull();
  });
});
