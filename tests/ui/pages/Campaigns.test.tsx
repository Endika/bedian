import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import { NETWORK_MESSAGE, UNCONFIGURED_MESSAGE } from '../../../src/application/auth/messages';
import type { CampaignAccess } from '../../../src/application/campaign/CampaignAccess';
import { QUICK_GAME_LEAD } from '../../../src/application/campaign/summary';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';
import { renderApp } from '../renderApp';

afterEach(cleanup);

const USER = 'user-ana@example.com';
const PATH = '/bedian/campanas';

async function seat() {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  const store = createFakeCampaignStore();
  return { auth, store, campaigns: store.as(USER) };
}

const titleField = () => screen.getByLabelText('Título') as HTMLInputElement;
const create = () => screen.getByRole('button', { name: 'Crear campaña' }) as HTMLButtonElement;
const submit = (title: string) => {
  fireEvent.input(titleField(), { target: { value: title } });
  fireEvent.click(create());
};

describe('access', () => {
  test('without accounts only the closed tavern message shows', async () => {
    renderApp(PATH, { features: { accounts: false } });
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Tus partidas');
    expect(screen.getByText(UNCONFIGURED_MESSAGE)).toBeTruthy();
  });

  test('signed out, it points at the sign in', async () => {
    renderApp(PATH);
    const link = await screen.findByRole('link', { name: 'entra primero' });
    expect(link.getAttribute('href')).toBe('/bedian/entrar');
  });

  test('is in the navigation only once signed in', async () => {
    renderApp('/bedian/catalogo');
    const nav = screen.getByRole('navigation', { name: 'Principal' });
    expect(within(nav).queryByRole('link', { name: 'Tus partidas' })).toBeNull();
    cleanup();
    const { auth, campaigns } = await seat();
    renderApp('/bedian/catalogo', { auth, campaigns });
    const signedIn = screen.getByRole('navigation', { name: 'Principal' });
    const link = await within(signedIn).findByRole('link', { name: 'Tus partidas' });
    expect(link.getAttribute('href')).toBe(PATH);
  });
});

describe('the list', () => {
  test('lists the sandbox first with its role, then the campaigns, with the headcount', async () => {
    const { auth, store, campaigns } = await seat();
    await campaigns.create('La mina');
    await campaigns.ensureSandbox('srd-5.2');
    const joined = store.withPlayer('ben', USER);
    store.addPlayer(joined, 'cleo');
    renderApp(PATH, { auth, campaigns });
    await screen.findByRole('link', { name: 'La mina' });
    const items = [...document.querySelectorAll('.campaign-list > li')] as HTMLElement[];
    expect(items.map((item) => item.textContent)).toStrictEqual([
      `Partida rápida${QUICK_GAME_LEAD}Diriges · 1 persona`,
      'Lost MineJuegas · 3 personasSalir de la partida',
      'La minaDiriges · 1 personaBorrar la partida',
    ]);
    const hrefs = items.map((item) => within(item).getByRole('link').getAttribute('href'));
    expect(hrefs).toStrictEqual(['/bedian/mesa', `/bedian/campanas/${joined}/mesa`, hrefs[2]]);
    expect(hrefs[2]).toMatch(/^\/bedian\/campanas\/[0-9a-f-]+\/mesa$/);
  });

  test('lists the quick game first even before one has been made', async () => {
    const { auth, campaigns } = await seat();
    renderApp(PATH, { auth, campaigns });
    await screen.findByRole('heading', { level: 2, name: 'Nueva campaña' });
    const link = await screen.findByRole('link', { name: 'Partida rápida' });
    expect(link.getAttribute('href')).toBe('/bedian/mesa');
    expect(link.closest('li')?.textContent).toBe(`Partida rápida${QUICK_GAME_LEAD}`);
    expect(document.querySelector('.campaign-list > li:first-child')?.contains(link)).toBe(true);
  });

  test('a person with no campaigns sees the form and an empty shelf', async () => {
    const { auth, campaigns } = await seat();
    renderApp(PATH, { auth, campaigns });
    await screen.findByRole('heading', { level: 2, name: 'Nueva campaña' });
    expect(await screen.findByText('Aún no tienes campañas: crea la primera.')).toBeTruthy();
    expect(document.querySelectorAll('.campaign-list > li')).toHaveLength(1);
  });

  test('says it is loading', async () => {
    const { auth, campaigns } = await seat();
    renderApp(PATH, { auth, campaigns: { ...campaigns, listMine: () => new Promise(() => {}) } });
    expect((await screen.findByRole('status')).textContent).toBe('Repasando tu estantería…');
  });

  test('a failure is told in an alert and Reintentar tries again', async () => {
    const { auth, campaigns } = await seat();
    await campaigns.create('La mina');
    let fail = true;
    renderApp(PATH, {
      auth,
      campaigns: {
        ...campaigns,
        listMine: () =>
          fail ? Promise.resolve({ ok: false, error: 'network' }) : campaigns.listMine(),
      },
    });
    expect(await screen.findByText(/cuervos/)).toBeTruthy();
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('link', { name: 'La mina' })).toBeTruthy();
  });

  test('a list that throws is the unknown failure', async () => {
    const { auth, campaigns } = await seat();
    renderApp(PATH, {
      auth,
      campaigns: { ...campaigns, listMine: () => Promise.reject(new Error('boom')) },
    });
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy();
  });
});

describe('the new campaign form', () => {
  test('creates the campaign and opens its page', async () => {
    const { auth, campaigns } = await seat();
    renderApp(PATH, { auth, campaigns });
    await screen.findByRole('button', { name: 'Crear campaña' });
    submit('  La mina perdida ');
    expect(await screen.findByText('La mina perdida. Diriges esta campaña.')).toBeTruthy();
    expect(location.pathname).toMatch(/^\/bedian\/campanas\/[0-9a-f-]+$/);
  });

  test('an empty title is told at the field, which takes focus, and nothing is created', async () => {
    const { auth, campaigns, store } = await seat();
    renderApp(PATH, { auth, campaigns });
    await screen.findByRole('button', { name: 'Crear campaña' });
    fireEvent.click(create());
    const message = 'Una campaña sin nombre es un pergamino en blanco: ponle un título.';
    expect((await screen.findByText(message)).textContent).toBe(message);
    expect(titleField().getAttribute('aria-invalid')).toBe('true');
    await waitFor(() => expect(document.activeElement).toBe(titleField()));
    expect(store.calls).not.toContain(`create:${USER}`);
  });

  test('a title of 81 characters is told at the field', async () => {
    const { auth, campaigns } = await seat();
    renderApp(PATH, { auth, campaigns });
    await screen.findByRole('button', { name: 'Crear campaña' });
    submit('a'.repeat(81));
    expect(
      await screen.findByText('El título no cabe en la portada: como mucho 80 caracteres.'),
    ).toBeTruthy();
  });

  test('the problem goes away when the title is fixed', async () => {
    const { auth, campaigns } = await seat();
    renderApp(PATH, { auth, campaigns });
    await screen.findByRole('button', { name: 'Crear campaña' });
    fireEvent.click(create());
    await screen.findByText(/pergamino en blanco/);
    submit('Ya tengo título');
    await screen.findByText('Ya tengo título. Diriges esta campaña.');
  });

  test('at the limit it says so clearly and keeps the title', async () => {
    const { auth, store, campaigns } = await seat();
    for (let n = 1; n <= 20; n++) store.seedCampaign(USER, `c${n}`);
    renderApp(PATH, { auth, campaigns });
    await screen.findByRole('button', { name: 'Crear campaña' });
    submit('La vigésimo primera');
    const alert = await screen.findByText(/has llegado al máximo de 20/);
    expect(alert.closest('[role="alert"]')).toBeTruthy();
    expect(titleField().value).toBe('La vigésimo primera');
    expect(create().disabled).toBe(false);
  });

  test('another failure is told in an alert', async () => {
    const { auth, campaigns } = await seat();
    renderApp(PATH, {
      auth,
      campaigns: { ...campaigns, create: async () => ({ ok: false, error: 'network' }) },
    });
    await screen.findByRole('button', { name: 'Crear campaña' });
    submit('Mesa');
    expect(await screen.findByText(/cuervos/)).toBeTruthy();
  });

  test('a second press while it is creating does nothing', async () => {
    const { auth, campaigns } = await seat();
    let calls = 0;
    let finish: (value: Awaited<ReturnType<CampaignAccess['create']>>) => void = () => {};
    renderApp(PATH, {
      auth,
      campaigns: {
        ...campaigns,
        create: () => {
          calls++;
          return new Promise((resolve) => {
            finish = resolve;
          });
        },
      },
    });
    await screen.findByRole('button', { name: 'Crear campaña' });
    submit('Mesa');
    await waitFor(() => expect(create().disabled).toBe(true));
    fireEvent.submit(create().closest('form') as HTMLFormElement);
    expect(calls).toBe(1);
    await act(async () => finish({ ok: false, error: 'network' }));
    expect(create().disabled).toBe(false);
  });
});

describe('removing a campaign from the list', () => {
  const itemOf = (name: string) => screen.getByRole('link', { name }).closest('li') as HTMLElement;

  test('the gm is asked, with the dialog saying it goes for everyone, and then it is gone', async () => {
    const { auth, store, campaigns } = await seat();
    await campaigns.create('La mina');
    const joined = store.withPlayer(USER, 'ben');
    renderApp(PATH, { auth, campaigns });
    await screen.findByRole('link', { name: 'La mina' });
    fireEvent.click(within(itemOf('La mina')).getByRole('button', { name: 'Borrar la partida' }));
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByRole('heading', { name: '¿Borrar «La mina»?' })).toBeTruthy();
    expect(
      within(dialog).getByText(/para todo el mundo, también para las personas invitadas/),
    ).toBeTruthy();
    expect(within(dialog).getByText(/no se puede deshacer/)).toBeTruthy();
    expect(document.activeElement).toBe(
      within(dialog).getByRole('button', { name: 'Conservarla' }),
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Conservarla' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('link', { name: 'La mina' })).toBeTruthy();

    fireEvent.click(within(itemOf('La mina')).getByRole('button', { name: 'Borrar la partida' }));
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Borrar la partida' }),
    );
    const notice = await screen.findByText('Has borrado «La mina».');
    expect(screen.queryByRole('link', { name: 'La mina' })).toBeNull();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(notice));
    expect(store.roleOf(joined, 'ben')).toBe('player');
    const left = await campaigns.listMine();
    expect(left.ok && left.value.map((campaign) => campaign.title)).toStrictEqual(['Lost Mine']);
  });

  test('a player is asked to leave, told they will need a new invitation, and the campaign goes on', async () => {
    const { auth, store, campaigns } = await seat();
    const id = store.withPlayer('ben', USER);
    renderApp(PATH, { auth, campaigns });
    await screen.findByRole('link', { name: 'Lost Mine' });
    expect(
      within(itemOf('Lost Mine')).queryByRole('button', { name: 'Borrar la partida' }),
    ).toBeNull();
    fireEvent.click(
      within(itemOf('Lost Mine')).getByRole('button', { name: 'Salir de la partida' }),
    );
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByRole('heading', { name: '¿Salir de «Lost Mine»?' })).toBeTruthy();
    expect(within(dialog).getByText(/necesitarás una invitación nueva/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salir de la partida' }));
    expect(
      await screen.findByText(
        'Has salido de «Lost Mine». Para volver necesitarás una invitación nueva.',
      ),
    ).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Lost Mine' })).toBeNull();
    expect(store.roleOf(id, USER)).toBeUndefined();
    expect(store.roleOf(id, 'ben')).toBe('gm');
  });

  test('the quick game has nothing to remove', async () => {
    const { auth, campaigns } = await seat();
    await campaigns.ensureSandbox('srd-5.2');
    renderApp(PATH, { auth, campaigns });
    await screen.findByRole('link', { name: 'Partida rápida' });
    expect(
      screen.queryByRole('button', { name: /Borrar la partida|Salir de la partida/ }),
    ).toBeNull();
  });

  test('a refusal is told inside the dialog, which stays open, and the campaign stays', async () => {
    const { auth, campaigns } = await seat();
    await campaigns.create('La mina');
    renderApp(PATH, {
      auth,
      campaigns: { ...campaigns, deleteCampaign: async () => ({ ok: false, error: 'network' }) },
    });
    await screen.findByRole('link', { name: 'La mina' });
    fireEvent.click(within(itemOf('La mina')).getByRole('button', { name: 'Borrar la partida' }));
    const dialog = screen.getByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Borrar la partida' }));
    expect((await within(dialog).findByRole('alert')).textContent).toBe(NETWORK_MESSAGE);
    expect(screen.getByRole('link', { name: 'La mina' })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Conservarla' }));
    fireEvent.click(within(itemOf('La mina')).getByRole('button', { name: 'Borrar la partida' }));
    expect(within(screen.getByRole('alertdialog')).queryByRole('alert')).toBeNull();
  });
});
