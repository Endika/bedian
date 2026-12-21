import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import { UNCONFIGURED_MESSAGE } from '../../../../src/application/auth/messages';
import {
  DELETE_BODY,
  DELETE_FAILED,
  DELETE_TITLE,
  LIST_EMPTY,
  LIST_LEAD,
  LIST_LOAD_ERROR,
  UNREADABLE,
} from '../../../../src/application/character/sheet/messages';
import { createFakeAssetGatewayStore } from '../../../fakes/fakeAssetGateway';
import { createFakeAuth } from '../../../fakes/fakeAuth';
import { createFakeCharacterStore } from '../../../fakes/fakeCharacters';
import { createFakeProfiles } from '../../../fakes/fakeProfiles';
import { renderApp } from '../../renderApp';
import { FIGHTER_ID, fighter, openAt, signedIn, USER, WIZARD_ID, wizard } from './sheetHarness';

afterEach(cleanup);

const ASSET = 'b0000000-0000-4000-8000-000000000042';

const rows = () => screen.getAllByRole('listitem').filter((item) => item.matches('.roster-item'));

describe('the list of characters', () => {
  test('an empty archive says so and offers to create the first one', async () => {
    await openAt('/personajes', []);
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Tus personajes');
    expect(screen.getByText(LIST_LEAD)).toBeTruthy();
    expect(await screen.findByText(LIST_EMPTY)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Crear personaje' }).getAttribute('href')).toBe(
      '/bedian/personajes/nuevo',
    );
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0);
  });

  test('each character shows its name, its line, its level and when it was changed', async () => {
    await openAt('/personajes', [fighter(0), wizard(0)]);
    const first = await screen.findByRole('link', { name: 'Merel' });
    expect(first.getAttribute('href')).toBe(`/bedian/personajes/${WIZARD_ID}`);
    expect(screen.getByRole('link', { name: 'Aldara' }).getAttribute('href')).toBe(
      `/bedian/personajes/${FIGHTER_ID}`,
    );
    expect(rows().map((row) => row.textContent)).toStrictEqual([
      'MerelMague · Humane · Erudite · Nivel 1Actualizado el 12 de diciembre de 2026Borrar',
      'AldaraGuerrera · Humana · Soldado · Nivel 1Actualizado el 12 de diciembre de 2026Borrar',
    ]);
    expect(screen.queryByText(LIST_EMPTY)).toBeNull();
  });

  test('a character that cannot be read is told apart, and can be deleted', async () => {
    const store = createFakeCharacterStore();
    await store.as(USER).create(fighter(0), 'srd-5.2');
    store.overwrite(FIGHTER_ID, { nonsense: true });
    await store.as(USER).create(wizard(0), 'srd-5.2');
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    renderApp('/bedian/personajes', { auth, characters: store.as(USER) });
    await screen.findByRole('link', { name: 'Merel' });
    expect(screen.getByRole('heading', { level: 2, name: 'Pergamino ilegible 1' })).toBeTruthy();
    expect(screen.getByText(UNREADABLE)).toBeTruthy();
    expect(screen.queryByText(LIST_EMPTY)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Borrar: Pergamino ilegible 1' }));
    const dialog = screen.getByRole('alertdialog', { name: DELETE_TITLE });
    expect(within(dialog).getByText(`Pergamino ilegible 1. ${DELETE_BODY}`)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Borrar para siempre' }));
    await waitFor(() => expect(screen.queryByText(UNREADABLE)).toBeNull());
    expect(store.calls).toContain(`delete:${USER}:${FIGHTER_ID}`);
  });

  test('only unreadable characters still show the list, not the empty note', async () => {
    const store = createFakeCharacterStore();
    await store.as(USER).create(fighter(0), 'srd-5.2');
    store.overwrite(FIGHTER_ID, { nonsense: true });
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    renderApp('/bedian/personajes', { auth, characters: store.as(USER) });
    await screen.findByText(UNREADABLE);
    expect(screen.queryByText(LIST_EMPTY)).toBeNull();
  });
});

describe('deleting from the list', () => {
  test('asks first, and keeping the character closes the question', async () => {
    const { store } = await openAt('/personajes', [fighter(0)]);
    fireEvent.click(await screen.findByRole('button', { name: 'Borrar a Aldara' }));
    const dialog = screen.getByRole('alertdialog', { name: DELETE_TITLE });
    expect(within(dialog).getByText(`Aldara. ${DELETE_BODY}`)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Conservarlo' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(store.calls.filter((call) => call.startsWith('delete'))).toStrictEqual([]);
    expect(screen.getByRole('link', { name: 'Aldara' })).toBeTruthy();
  });

  test('confirming deletes it and shows the empty archive', async () => {
    const { store } = await openAt('/personajes', [fighter(0)]);
    fireEvent.click(await screen.findByRole('button', { name: 'Borrar a Aldara' }));
    fireEvent.click(screen.getByRole('button', { name: 'Borrar para siempre' }));
    await screen.findByText(LIST_EMPTY);
    expect(store.calls).toContain(`delete:${USER}:${FIGHTER_ID}`);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  test('the deletion is announced and focus goes to the title, not to the void', async () => {
    const { store } = await openAt('/personajes', [fighter(0), wizard(0)]);
    fireEvent.click(await screen.findByRole('button', { name: 'Borrar a Aldara' }));
    fireEvent.click(screen.getByRole('button', { name: 'Borrar para siempre' }));
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Aldara' })).toBeNull());
    const title = screen.getByRole('heading', { level: 1, name: 'Tus personajes' });
    await waitFor(() => expect(document.activeElement).toBe(title));
    expect(
      screen
        .getAllByRole('status')
        .map((region) => region.textContent)
        .includes('Pergamino quemado: Aldara.'),
    ).toBe(true);
    expect(screen.getByRole('link', { name: 'Merel' })).toBeTruthy();
    expect(store.calls.filter((call) => call.startsWith('list'))).toHaveLength(1);
  });

  test('a failure is told in the dialog, which stays open and can be asked again', async () => {
    const store = createFakeCharacterStore();
    await store.as(USER).create(fighter(0), 'srd-5.2');
    const repository = store.as(USER);
    let fail = true;
    const characters = {
      ...repository,
      delete: async (id: string) =>
        fail ? ({ ok: false, error: 'network' } as const) : repository.delete(id),
    };
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    renderApp('/bedian/personajes', { auth, characters });
    fireEvent.click(await screen.findByRole('button', { name: 'Borrar a Aldara' }));
    fireEvent.click(screen.getByRole('button', { name: 'Borrar para siempre' }));
    expect((await screen.findByRole('alert')).textContent).toBe(DELETE_FAILED);
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Borrar para siempre' }) as HTMLButtonElement).disabled,
    ).toBe(false);
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Borrar para siempre' }));
    await screen.findByText(LIST_EMPTY);
  });

  test('asking again after a failure starts without the old error', async () => {
    const store = createFakeCharacterStore();
    await store.as(USER).create(fighter(0), 'srd-5.2');
    const repository = store.as(USER);
    const characters = {
      ...repository,
      delete: async () => ({ ok: false, error: 'network' }) as const,
    };
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    renderApp('/bedian/personajes', { auth, characters });
    fireEvent.click(await screen.findByRole('button', { name: 'Borrar a Aldara' }));
    fireEvent.click(screen.getByRole('button', { name: 'Borrar para siempre' }));
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Conservarlo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Borrar a Aldara' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('when the archive cannot be opened', () => {
  test('the list store failing offers to try again', async () => {
    const store = createFakeCharacterStore({ failWith: 'network' });
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    renderApp('/bedian/personajes', { auth, characters: store.as(USER) });
    expect((await screen.findByRole('alert')).textContent).toContain(LIST_LOAD_ERROR);
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await screen.findByRole('alert');
    expect(store.calls.filter((call) => call.startsWith('list'))).toHaveLength(2);
  });

  test('the rules failing to load is the same message', async () => {
    const profiles = createFakeProfiles();
    profiles.failNext();
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    renderApp('/bedian/personajes', { auth, profiles });
    expect((await screen.findByRole('alert')).textContent).toContain(LIST_LOAD_ERROR);
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await screen.findByText(LIST_EMPTY);
  });
});

describe('who can see it', () => {
  test('without a session the door is closed', async () => {
    renderApp('/bedian/personajes');
    expect(await screen.findByText(/La puerta está cerrada/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'entra primero' }).getAttribute('href')).toBe(
      '/bedian/entrar',
    );
    expect(screen.getByRole('main').textContent).toContain('para ver tus personajes.');
    expect(screen.queryByRole('link', { name: 'Personajes' })).toBeNull();
  });

  test('without accounts it says so', async () => {
    renderApp('/bedian/personajes', { features: { accounts: false } });
    expect((await screen.findByRole('status')).textContent).toBe(UNCONFIGURED_MESSAGE);
  });

  test('signed in, the navigation has the page and marks it as current', async () => {
    await openAt('/personajes', []);
    const nav = screen.getByRole('navigation', { name: 'Principal' });
    const link = await within(nav).findByRole('link', { name: 'Personajes' });
    expect(link.getAttribute('href')).toBe('/bedian/personajes');
    expect(link.getAttribute('aria-current')).toBe('page');
  });
});

describe('the faces in the list of characters', () => {
  async function openWithPortrait(seed: boolean) {
    const files = createFakeAssetGatewayStore();
    if (seed) files.store.seed({ id: ASSET, owner_id: 'ana', kind: 'portrait' });
    const gateway = files.as('ana');
    const requests: (readonly string[])[] = [];
    const store = createFakeCharacterStore();
    const repository = store.as(USER);
    await repository.create(fighter(), 'srd-5.2');
    await repository.create(wizard(), 'srd-5.2');
    await repository.setPortrait(FIGHTER_ID, ASSET);
    renderApp('/bedian/personajes', {
      auth: await signedIn(),
      characters: repository,
      assets: {
        ...gateway,
        signUrls: (ids) => {
          requests.push(ids);
          return gateway.signUrls(ids);
        },
      },
    });
    await screen.findByRole('link', { name: 'Merel' });
    return { gateway, requests };
  }

  const faceOf = (name: string) =>
    (screen.getByRole('link', { name }).closest('.roster-who') as HTMLElement).querySelector(
      '.roster-face',
    ) as HTMLElement;

  test('a character with a portrait wears it, decorative and lazy, and one without wears the stock portrait of its kind', async () => {
    const { gateway, requests } = await openWithPortrait(true);
    const signed = await gateway.signUrls([ASSET]);
    const url = signed.ok ? signed.value.urls[ASSET] : undefined;
    await waitFor(() => expect(faceOf('Aldara').tagName).toBe('IMG'));
    const image = faceOf('Aldara') as HTMLImageElement;
    expect(image.getAttribute('src')).toBe(url);
    expect(image.getAttribute('alt')).toBe('');
    expect(image.getAttribute('loading')).toBe('lazy');
    expect(image.getAttribute('width')).toBe('56');
    expect(image.getAttribute('height')).toBe('56');
    const stock = faceOf('Merel');
    expect(stock.tagName).toBe('IMG');
    expect(stock.getAttribute('src')).toBe('/bedian/portraits/humano-nb-magico.webp');
    expect(requests).toStrictEqual([[ASSET]]);
  });

  test('a portrait that cannot be read gives way to the initial', async () => {
    await openWithPortrait(true);
    await waitFor(() => expect(faceOf('Aldara').tagName).toBe('IMG'));
    fireEvent.error(faceOf('Aldara'));
    await waitFor(() => expect(faceOf('Aldara').tagName).toBe('SPAN'));
    expect(faceOf('Aldara').textContent).toBe('A');
  });

  test('a portrait the server does not sign gives the initial', async () => {
    const { requests } = await openWithPortrait(false);
    expect(requests).toStrictEqual([[ASSET]]);
    expect(faceOf('Aldara').tagName).toBe('SPAN');
    expect(faceOf('Aldara').textContent).toBe('A');
  });

  test('a character whose species has no stock portrait wears its initial', async () => {
    await openAt('/personajes', [fighter(0, { name: 'aldara', speciesId: 'homebrew' })]);
    await screen.findByRole('link', { name: 'aldara' });
    expect(faceOf('aldara').tagName).toBe('SPAN');
    expect(faceOf('aldara').textContent).toBe('A');
  });

  test('asks for no addresses when nobody has a portrait', async () => {
    const files = createFakeAssetGatewayStore();
    const gateway = files.as('ana');
    const requests: (readonly string[])[] = [];
    await openAt('/personajes', [fighter(0, { name: 'aldara' })], {
      assets: {
        ...gateway,
        signUrls: (ids) => {
          requests.push(ids);
          return gateway.signUrls(ids);
        },
      },
    });
    await screen.findByRole('link', { name: 'aldara' });
    expect(requests).toStrictEqual([]);
    expect(faceOf('aldara').getAttribute('src')).toBe(
      '/bedian/portraits/humano-f-combatiente.webp',
    );
  });
});
