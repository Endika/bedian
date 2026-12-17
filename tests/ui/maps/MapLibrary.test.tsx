import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { UNCONFIGURED_MESSAGE } from '../../../src/application/auth/messages';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { draftKey } from '../../../src/application/board/editor/draftStore';
import { MAP_LIMIT, type MapRepository } from '../../../src/application/board/MapRepository';
import {
  MAP_NAME_MESSAGE,
  MAP_SIZE_MESSAGE,
  mapErrorMessage,
} from '../../../src/application/board/messages';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeMapStore } from '../../fakes/fakeMaps';
import { renderApp } from '../renderApp';
import { recordingContext } from './fakeContext';
import { watchObservers } from './fakeObserver';

const USER = 'user-ana@example.com';
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
    run(0);
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => recordingContext() as never,
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

type Fakes = { maps: MapRepository; store: ReturnType<typeof createFakeMapStore> };
type Options = {
  wrap?(maps: MapRepository): MapRepository;
  seed?: boolean;
  prepare?(fakes: Fakes): Promise<void>;
};

async function openLibrary({ wrap, seed = true, prepare }: Options = {}) {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  const store = createFakeMapStore();
  const maps = store.as(USER);
  if (seed) {
    await maps.create({ id: A, name: 'Cripta', map: blankMap(8, 6) });
    await maps.create({ id: B, name: 'Torre', map: blankMap(12, 10) });
  }
  await prepare?.({ maps, store });
  renderApp('/bedian/mapas', { auth, maps: wrap ? wrap(maps) : maps });
  return { maps, store, auth };
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const isOff = (element: HTMLElement) => element.getAttribute('aria-disabled') === 'true';
const items = () => [...document.querySelectorAll('.map-item')];

describe('access', () => {
  test('accounts off shows the closed tavern message', async () => {
    renderApp('/bedian/mapas', { features: { accounts: false } });
    expect(await screen.findByText(UNCONFIGURED_MESSAGE)).toBeTruthy();
  });

  test('signed out shows the way in', async () => {
    renderApp('/bedian/mapas');
    const link = await screen.findByRole('link', { name: 'entra primero' });
    expect(link.getAttribute('href')).toBe('/bedian/entrar');
    expect(screen.queryByRole('link', { name: 'Mapas' })).toBeNull();
  });

  test('signed in, the nav links to the library', async () => {
    await openLibrary();
    const nav = screen.getByRole('navigation', { name: 'Principal' });
    const link = await within(nav).findByRole('link', { name: 'Mapas' });
    expect(link.getAttribute('href')).toBe('/bedian/mapas');
    expect(link.getAttribute('aria-current')).toBe('page');
  });
});

describe('the list', () => {
  test('shows each map with its size, a link to the editor and its actions', async () => {
    await openLibrary();
    await screen.findByRole('heading', { level: 1, name: 'Tus mapas' });
    await screen.findByText('Cripta');
    const list = items() as HTMLElement[];
    expect(list).toHaveLength(2);
    const names = list.map((item) => within(item).getByRole('heading', { level: 2 }).textContent);
    expect(names.sort()).toEqual(['Cripta', 'Torre']);
    const cripta = list.find((item) => within(item).queryByText('Cripta')) as HTMLElement;
    expect(within(cripta).getByRole('link', { name: 'Cripta' }).getAttribute('href')).toBe(
      `/bedian/mapas/${A}`,
    );
    expect(within(cripta).getByText(/8 × 6 casillas/)).toBeTruthy();
    expect(within(cripta).getByRole('button', { name: 'Renombrar Cripta' })).toBeTruthy();
    expect(within(cripta).getByRole('button', { name: 'Duplicar Cripta' })).toBeTruthy();
    expect(within(cripta).getByRole('button', { name: 'Borrar Cripta' })).toBeTruthy();
    expect(screen.getByText('2 de 100 mapas')).toBeTruthy();
  });

  test('each map shows its picture, and the picture opens the editor', async () => {
    await openLibrary();
    const pictures = await screen.findAllByRole('img');
    expect(pictures.map((picture) => picture.getAttribute('aria-label'))).toStrictEqual([
      'Vista previa del mapa Torre',
      'Vista previa del mapa Cripta',
    ]);
    const link = pictures[1]?.closest('a');
    expect(link?.getAttribute('href')).toBe(`/bedian/mapas/${A}`);
    expect(link?.getAttribute('tabindex')).toBe('-1');
  });

  test('a map far down the list is read only when it comes near the screen', async () => {
    const observers = watchObservers();
    const reads: string[] = [];
    await openLibrary({
      wrap: (maps) => ({
        ...maps,
        list: () => maps.list(),
        get: (id: string) => {
          reads.push(id);
          return maps.get(id);
        },
      }),
    });
    await screen.findByRole('heading', { name: 'Torre' });
    expect(reads).toStrictEqual([]);
    await waitFor(() => expect(observers).toHaveLength(2));
    await act(async () => observers[0]?.report(true));
    await waitFor(() => expect(reads).toStrictEqual([B]));
  });

  test('an empty library shows the empty state', async () => {
    await openLibrary({ seed: false });
    expect(await screen.findByText(/Tu mapoteca está vacía/)).toBeTruthy();
    expect(items()).toHaveLength(0);
    expect(screen.getByText('0 de 100 mapas')).toBeTruthy();
  });

  test('leaving before the list arrives does nothing', async () => {
    let arrive: () => void = () => {};
    await openLibrary({
      wrap: (maps) => ({
        ...maps,
        list: async () => {
          await new Promise<void>((resolve) => {
            arrive = resolve;
          });
          return maps.list();
        },
      }),
    });
    cleanup();
    await act(async () => arrive());
    expect(screen.queryByText('Cripta')).toBeNull();
  });

  test('a failed list says so and can be retried', async () => {
    let failing = true;
    await openLibrary({
      wrap: (maps) => ({
        ...maps,
        list: () => (failing ? Promise.resolve({ ok: false, error: 'network' }) : maps.list()),
      }),
    });
    expect((await screen.findByRole('alert')).textContent).toBe(mapErrorMessage('network'));
    failing = false;
    fireEvent.click(button('Reintentar'));
    await screen.findByText('Cripta');
  });

  test('a map that cannot be read is listed and can be deleted', async () => {
    await openLibrary({ prepare: async ({ store }) => store.overwrite(B, { nonsense: true }) });
    await screen.findByText('Plano ilegible');
    expect(screen.getByText('2 de 100 mapas')).toBeTruthy();
    fireEvent.click(button(`Borrar el plano ilegible ${B}`));
    expect(screen.getByRole('alertdialog').textContent).toMatch(/plano ilegible/);
    fireEvent.click(button('Cancelar'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    fireEvent.click(button(`Borrar el plano ilegible ${B}`));
    fireEvent.click(button('Sí, borrar'));
    await waitFor(() => expect(screen.queryByText('Plano ilegible')).toBeNull());
  });
});

describe('creating', () => {
  test('creates a blank map of the size and opens the editor', async () => {
    const { maps } = await openLibrary();
    await screen.findByText('Cripta');
    fireEvent.input(screen.getByLabelText('Nombre'), { target: { value: '  Mazmorra  ' } });
    fireEvent.input(screen.getByLabelText('Ancho (casillas)'), { target: { value: '9' } });
    fireEvent.input(screen.getByLabelText('Alto (casillas)'), { target: { value: '7' } });
    fireEvent.click(button('Crear mapa'));
    expect((await screen.findByRole('application')).getAttribute('aria-label')).toBe(
      'Plano de Mazmorra, 9 por 7 casillas',
    );
    const listing = await maps.list();
    expect(listing.ok && listing.value.maps.map((m) => [m.name, m.width, m.height])).toContainEqual(
      ['Mazmorra', 9, 7],
    );
  });

  test('the default size is 20 by 15, and the limits 5 and 60 are accepted', async () => {
    const { maps } = await openLibrary();
    await screen.findByText('Cripta');
    expect((screen.getByLabelText('Ancho (casillas)') as HTMLInputElement).value).toBe('20');
    expect((screen.getByLabelText('Alto (casillas)') as HTMLInputElement).value).toBe('15');
    fireEvent.input(screen.getByLabelText('Nombre'), { target: { value: 'Grande' } });
    fireEvent.input(screen.getByLabelText('Ancho (casillas)'), { target: { value: '60' } });
    fireEvent.input(screen.getByLabelText('Alto (casillas)'), { target: { value: '5' } });
    fireEvent.click(button('Crear mapa'));
    await screen.findByRole('application');
    const listing = await maps.list();
    expect(listing.ok && listing.value.maps.map((m) => [m.name, m.width, m.height])).toContainEqual(
      ['Grande', 60, 5],
    );
  });

  test.each(['', '   ', 'x'.repeat(81)])('refuses the name %j', async (name) => {
    const { maps } = await openLibrary();
    await screen.findByText('Cripta');
    fireEvent.input(screen.getByLabelText('Nombre'), { target: { value: name } });
    fireEvent.click(button('Crear mapa'));
    expect(screen.getByText(MAP_NAME_MESSAGE)).toBeTruthy();
    const listing = await maps.list();
    expect(listing.ok && listing.value.maps).toHaveLength(2);
  });

  test.each([
    ['4', '10'],
    ['61', '10'],
    ['10', '4'],
    ['10', '61'],
    ['1e1', '10'],
    ['', '10'],
  ])('refuses the size %s by %s', async (columns, rows) => {
    await openLibrary();
    await screen.findByText('Cripta');
    fireEvent.input(screen.getByLabelText('Nombre'), { target: { value: 'Bien' } });
    fireEvent.input(screen.getByLabelText('Ancho (casillas)'), { target: { value: columns } });
    fireEvent.input(screen.getByLabelText('Alto (casillas)'), { target: { value: rows } });
    fireEvent.click(button('Crear mapa'));
    expect(screen.getByText(MAP_SIZE_MESSAGE)).toBeTruthy();
    expect(screen.queryByText(MAP_NAME_MESSAGE)).toBeNull();
  });

  test('fixing the fields clears the messages', async () => {
    await openLibrary();
    await screen.findByText('Cripta');
    fireEvent.click(button('Crear mapa'));
    expect(screen.getByText(MAP_NAME_MESSAGE)).toBeTruthy();
    fireEvent.input(screen.getByLabelText('Nombre'), { target: { value: 'Bien' } });
    fireEvent.input(screen.getByLabelText('Ancho (casillas)'), { target: { value: '3' } });
    fireEvent.click(button('Crear mapa'));
    expect(screen.queryByText(MAP_NAME_MESSAGE)).toBeNull();
    expect(screen.getByText(MAP_SIZE_MESSAGE)).toBeTruthy();
  });

  test('a store error is shown and nothing opens', async () => {
    await openLibrary({
      wrap: (maps) => ({ ...maps, create: async () => ({ ok: false, error: 'network' }) }),
    });
    await screen.findByText('Cripta');
    fireEvent.input(screen.getByLabelText('Nombre'), { target: { value: 'Bien' } });
    fireEvent.click(button('Crear mapa'));
    expect((await screen.findByRole('alert')).textContent).toBe(mapErrorMessage('network'));
    expect(screen.queryByRole('application')).toBeNull();
  });

  test('one map short of the limit still creates; at 100 creating and duplicating are off', async () => {
    const seedMaps = async ({ maps }: Fakes) => {
      for (let n = 0; n < MAP_LIMIT - 1; n++) {
        const id = `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
        await maps.create({ id, name: `Mapa ${n}`, map: blankMap(5, 5) });
      }
    };
    const { maps, auth } = await openLibrary({ seed: false, prepare: seedMaps });
    await screen.findByText('99 de 100 mapas');
    expect(isOff(button('Crear mapa'))).toBe(false);
    expect(isOff(button('Duplicar Mapa 0'))).toBe(false);
    expect(screen.queryByText(mapErrorMessage('too_many'))).toBeNull();
    cleanup();
    await maps.create({ id: A, name: 'Última', map: blankMap(5, 5) });
    renderApp('/bedian/mapas', { auth, maps });
    await screen.findByText('100 de 100 mapas');
    expect(screen.getByText(mapErrorMessage('too_many'))).toBeTruthy();
    expect(isOff(button('Crear mapa'))).toBe(true);
    expect(isOff(button('Duplicar Mapa 0'))).toBe(true);
    fireEvent.click(button('Duplicar Mapa 0'));
    fireEvent.submit(button('Crear mapa').closest('form') as HTMLFormElement);
    await waitFor(() => expect(isOff(button('Crear mapa'))).toBe(true));
    const listed = await maps.list();
    expect(listed.ok && listed.value.maps).toHaveLength(MAP_LIMIT);
  }, 60000);
});

describe('renaming', () => {
  test('renames in place and keeps the map', async () => {
    const { maps } = await openLibrary();
    fireEvent.click(await screen.findByRole('button', { name: 'Renombrar Cripta' }));
    const field = screen.getByLabelText('Nuevo nombre de Cripta') as HTMLInputElement;
    expect(field.value).toBe('Cripta');
    fireEvent.input(field, { target: { value: ' Cripta honda ' } });
    fireEvent.click(button('Guardar nombre'));
    await screen.findByRole('link', { name: 'Cripta honda' });
    expect(screen.queryByLabelText('Nuevo nombre de Cripta')).toBeNull();
    const stored = await maps.get(A);
    expect(stored.ok && stored.value?.map.width).toBe(8);
  });

  test('refuses an empty name and can be cancelled', async () => {
    await openLibrary();
    fireEvent.click(await screen.findByRole('button', { name: 'Renombrar Cripta' }));
    fireEvent.input(screen.getByLabelText('Nuevo nombre de Cripta'), { target: { value: ' ' } });
    fireEvent.click(button('Guardar nombre'));
    expect(screen.getByText(MAP_NAME_MESSAGE)).toBeTruthy();
    fireEvent.click(button('Cancelar'));
    expect(screen.queryByLabelText('Nuevo nombre de Cripta')).toBeNull();
    fireEvent.click(button('Renombrar Cripta'));
    expect(screen.queryByText(MAP_NAME_MESSAGE)).toBeNull();
  });

  test('shows the store error and stays in the form', async () => {
    await openLibrary({
      wrap: (maps) => ({ ...maps, update: async () => ({ ok: false, error: 'conflict' }) }),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Renombrar Cripta' }));
    fireEvent.input(screen.getByLabelText('Nuevo nombre de Cripta'), { target: { value: 'Otra' } });
    fireEvent.click(button('Guardar nombre'));
    expect((await screen.findByRole('alert')).textContent).toBe(mapErrorMessage('conflict'));
    expect(screen.getByLabelText('Nuevo nombre de Cripta')).toBeTruthy();
  });
});

describe('duplicating', () => {
  test('adds a copy with a new id and the same map', async () => {
    const { maps } = await openLibrary();
    fireEvent.click(await screen.findByRole('button', { name: 'Duplicar Torre' }));
    await screen.findByText('Torre (copia)');
    expect(items()).toHaveLength(3);
    const listing = await maps.list();
    const copy = listing.ok && listing.value.maps.find((m) => m.name === 'Torre (copia)');
    expect(copy ? copy.width : null).toBe(12);
    expect(copy ? copy.id : B).not.toBe(B);
  });

  test('shows the store error', async () => {
    await openLibrary({
      wrap: (maps) => ({ ...maps, create: async () => ({ ok: false, error: 'too_many' }) }),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Duplicar Torre' }));
    expect((await screen.findByRole('alert')).textContent).toBe(mapErrorMessage('too_many'));
  });
});

describe('deleting', () => {
  test('asks first; cancelling keeps the map', async () => {
    await openLibrary();
    fireEvent.click(await screen.findByRole('button', { name: 'Borrar Cripta' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog.textContent).toMatch(/¿Borrar «Cripta»\?/);
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(items()).toHaveLength(2);
  });

  test('confirming deletes the map and its local draft', async () => {
    const { maps } = await openLibrary();
    localStorage.setItem(draftKey(USER, A), 'draft');
    fireEvent.click(await screen.findByRole('button', { name: 'Borrar Cripta' }));
    fireEvent.click(button('Sí, borrar'));
    await waitFor(() => expect(screen.queryByText('Cripta')).toBeNull());
    expect(items()).toHaveLength(1);
    expect(localStorage.getItem(draftKey(USER, A))).toBeNull();
    const stored = await maps.get(A);
    expect(stored.ok && stored.value).toBeNull();
  });

  test('a failed delete shows the error and keeps the map', async () => {
    await openLibrary({
      wrap: (maps) => ({ ...maps, delete: async () => ({ ok: false, error: 'network' }) }),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Borrar Cripta' }));
    fireEvent.click(button('Sí, borrar'));
    expect((await screen.findByRole('alert')).textContent).toBe(mapErrorMessage('network'));
    expect(screen.getByText('Cripta')).toBeTruthy();
  });
});
