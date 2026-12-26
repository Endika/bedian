import { cleanup, fireEvent, screen, within } from '@testing-library/preact';
import { afterEach, beforeEach, vi } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { draftKey } from '../../../src/application/board/editor/draftStore';
import type { MapRepository } from '../../../src/application/board/MapRepository';
import type { GridMap } from '../../../src/domain/board/GridMap';
import { createFakeAuth } from '../../fakes/fakeAuth';
import type { FakeCompendium } from '../../fakes/fakeCompendium';
import { createFakeMapStore } from '../../fakes/fakeMaps';
import { renderApp } from '../renderApp';
import { recordingContext } from './fakeContext';

export const ID = '11111111-1111-4111-8111-111111111111';

export const OTHER = '33333333-3333-4333-8333-333333333333';

export const USER = 'user-ana@example.com';

export let ctx = recordingContext();

const realMatchMedia = window.matchMedia.bind(window);

export async function signedIn() {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  return auth;
}

export type Setup = {
  wrap?(maps: MapRepository): MapRepository;
  id?: string;
  seed?: boolean;
  compendium?: FakeCompendium;
  map?: GridMap;
  query?: string;
};

export async function openEditor({
  wrap,
  id = ID,
  seed = true,
  compendium: given,
  map = blankMap(8, 6),
  query = '',
}: Setup = {}) {
  const auth = await signedIn();
  const store = createFakeMapStore();
  const maps = store.as(USER);
  if (seed) await maps.create({ id: ID, name: 'Cripta', map });
  const repo = wrap ? wrap(maps) : maps;
  const { view, compendium } = renderApp(`/bedian/mapas/${id}${query}`, {
    auth,
    maps: repo,
    ...(given ? { compendium: given } : {}),
  });
  return { maps, store, repo, view, compendium };
}

export const canvasOf = async () => (await screen.findByRole('application')) as HTMLCanvasElement;

/** A grid point in client pixels at the default zoom: 32 px cells and a 10 px margin. */
export const point = (column: number, row: number) => ({
  clientX: 10 + column * 32,
  clientY: 10 + row * 32,
});

export const mouse = { pointerType: 'mouse', button: 0, pointerId: 1 };

export function drag(canvas: HTMLElement, from: object, to: object) {
  fireEvent.pointerDown(canvas, { ...mouse, ...from });
  fireEvent.pointerMove(canvas, { ...mouse, ...to });
  fireEvent.pointerUp(canvas, { ...mouse, ...to });
}

export const button = (name: string | RegExp) => screen.getByRole('button', { name });

/** What a screen reader is told by the live region, without the invisible character that makes repeats count. */
export const search = () => screen.findByRole('combobox', { name: 'Buscar monstruo' });

export const monsters = () =>
  within(screen.getByRole('listbox', { name: 'Buscar monstruo' })).getAllByRole('option');

export const option = (name: RegExp) =>
  within(screen.getByRole('listbox', { name: 'Buscar monstruo' })).getByRole('option', { name });

export const heard = () =>
  (document.querySelector('[aria-live="polite"]')?.textContent ?? '').replace(/\u200b/g, '');

export const isOff = (element: HTMLElement) => element.getAttribute('aria-disabled') === 'true';

export const summary = () => document.getElementById('map-summary')?.textContent ?? '';

/** A field of the map's properties, opening their panel first if it is closed. */
export const property = (name: string) => {
  if (!document.getElementById('map-properties')) {
    fireEvent.click(screen.getByRole('button', { name: 'Propiedades del mapa' }));
  }
  return name === 'Niebla'
    ? screen.getByRole('switch', { name })
    : (screen.getByLabelText(name) as HTMLInputElement);
};

export const storedDraft = () => localStorage.getItem(draftKey(USER, ID));

/** The middle of a cell at the default zoom. */
export const cell = (column: number, row: number) => point(column + 0.5, row + 0.5);

export const tap = (canvas: HTMLElement, column: number, row: number) =>
  drag(canvas, cell(column, row), cell(column, row));

export const field = (name: string | RegExp) => screen.getByLabelText(name) as HTMLInputElement;

export const inspector = () => screen.getByRole('complementary', { name: 'Inspector' });

export const choices = (name: string) => within(inspector()).getByRole('group', { name });

export const choose = (group: string, name: string | RegExp) =>
  fireEvent.click(within(choices(group)).getByRole('button', { name }));

export const chosen = (group: string) =>
  within(choices(group)).getByRole('button', { pressed: true }).textContent;

export const stored = () => JSON.parse(storedDraft() as string).columns.data;

export function onTheEditor() {
  beforeEach(() => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) =>
      query.includes('reduced-motion')
        ? ({
            matches: false,
            addEventListener: () => {},
            removeEventListener: () => {},
          } as unknown as MediaQueryList)
        : realMatchMedia(query),
    );
    localStorage.clear();
    ctx = recordingContext();
    vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
      run(0);
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {});
    vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ctx as never);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    document.documentElement.removeAttribute('data-theme');
  });
}
