import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { AssetGateway } from '../../../src/application/assets/AssetGateway';
import { assetErrorMessage, compressErrorMessage } from '../../../src/application/assets/messages';
import { SEND_FAILED_MESSAGE, STAGE_LABELS } from '../../../src/application/assets/uploadImage';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { paintEdge, setBackground } from '../../../src/application/board/editor/EditorCommand';
import type { MapRepository, StoredMap } from '../../../src/application/board/MapRepository';
import type { GridMap } from '../../../src/domain/board/GridMap';
import { BACKGROUND_UNREADABLE_MESSAGE } from '../../../src/ui/maps/useBackgroundImage';
import { createFakeAssetGatewayStore } from '../../fakes/fakeAssetGateway';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeMapStore } from '../../fakes/fakeMaps';
import { createFakeUploads } from '../../fakes/fakeUploads';
import { renderApp } from '../renderApp';
import { type Call, recordingContext } from './fakeContext';

const ID = '11111111-1111-4111-8111-111111111111';
const USER = 'user-ana@example.com';
const ASSET = 'b0000000-0000-4000-8000-000000000042';

let ctx = recordingContext();
let loads: { src: string }[] = [];
let failLoads = false;
/** Loads that wait to be settled by the test instead of by the next microtask. */
let held: (() => void)[] | null = null;

class FakeImage {
  naturalWidth = 1000;
  naturalHeight = 800;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(value: string) {
    loads.push({ src: value });
    const settle = () => (failLoads ? this.onerror?.() : this.onload?.());
    if (held) held.push(settle);
    else queueMicrotask(settle);
  }
}

const realMatchMedia = window.matchMedia.bind(window);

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
  loads = [];
  failLoads = false;
  held = null;
  ctx = recordingContext();
  vi.stubGlobal('Image', FakeImage);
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
  vi.unstubAllGlobals();
});

const be32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));
const picture = (width = 4000, height = 3000) =>
  new File(
    [
      new Uint8Array([
        0x89,
        0x50,
        0x4e,
        0x47,
        0x0d,
        0x0a,
        0x1a,
        0x0a,
        ...be32(13),
        ...ascii('IHDR'),
        ...be32(width),
        ...be32(height),
        8,
        6,
        0,
        0,
        0,
      ]),
    ],
    'mapa.png',
    { type: 'image/png' },
  );

type Setup = { map?: GridMap; assets?: (real: AssetGateway) => AssetGateway; seed?: boolean };

async function openEditor({ map = blankMap(8, 6), assets, seed = false }: Setup = {}) {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  const maps = createFakeMapStore().as(USER);
  await maps.create({ id: ID, name: 'Cripta', map });
  const files = createFakeAssetGatewayStore();
  if (seed) files.store.seed({ id: ASSET, owner_id: 'ana', width: 1000, height: 800 });
  const uploads = createFakeUploads(files, 'ana');
  const real = files.as('ana');
  const rendered = renderApp(`/bedian/mapas/${ID}`, {
    auth,
    maps,
    assets: assets ? assets(real) : real,
    uploads,
  });
  await screen.findByRole('application');
  return { ...rendered, maps, files, uploads, real };
}

const stored = async (maps: MapRepository): Promise<StoredMap> => {
  const found = await maps.get(ID);
  if (!found.ok || !found.value) throw new Error('no map');
  return found.value;
};

const open = () => fireEvent.click(screen.getByRole('button', { name: 'Propiedades del mapa' }));
const panel = () => document.getElementById('map-properties') as HTMLElement;
const chooser = () => screen.getByLabelText('Elegir una imagen de fondo') as HTMLInputElement;
const send = (file: File) => fireEvent.change(chooser(), { target: { files: [file] } });
const dialog = () => screen.findByRole('dialog', { name: 'Calibrar la rejilla' });
const heard = () =>
  (document.querySelector('.map-heard')?.textContent ?? '').replace(/\u200b/g, '');
const pictures = (): Call[] =>
  ctx.calls.filter((c) => c.name === 'drawImage' && c.args[0] instanceof FakeImage);
const state = () => document.querySelector('.map-state')?.textContent;

async function uploadAndCalibrate() {
  open();
  send(picture());
  return dialog();
}

describe('the panel', () => {
  test('opens from the top bar, names itself and gives the focus to its title', async () => {
    await openEditor();
    const trigger = screen.getByRole('button', { name: 'Propiedades del mapa' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(trigger.getAttribute('aria-controls')).toBe('map-properties');
    const box = screen.getByRole('dialog', { name: 'Propiedades del mapa' });
    expect(document.activeElement).toBe(
      within(box).getByRole('heading', { name: 'Propiedades del mapa' }),
    );
    expect(within(box).getByText(/Admite JPEG, PNG y WebP/)).toBeTruthy();
    expect(within(box).queryByRole('button', { name: 'Quitar el fondo' })).toBeNull();
    expect(within(box).queryByRole('button', { name: 'Calibrar la rejilla' })).toBeNull();
    expect(within(box).getByRole('button', { name: 'Subir una imagen' }).className).toBe(
      'tool tool-primary',
    );
  });

  test('closes with Escape and gives the focus back to its button', async () => {
    await openEditor();
    open();
    fireEvent.keyDown(panel(), { key: 'Escape' });
    expect(document.getElementById('map-properties')).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Propiedades del mapa' }),
    );
  });

  test('the button to pick a file opens the chooser', async () => {
    await openEditor();
    open();
    const click = vi.spyOn(chooser(), 'click');
    fireEvent.click(screen.getByRole('button', { name: 'Subir una imagen' }));
    expect(click).toHaveBeenCalledTimes(1);
    expect(chooser().accept).toBe('image/jpeg,image/png,image/webp');
  });
});

describe('uploading a background', () => {
  test('shrinks, sends and checks the picture, then opens the calibrator on a first guess of the grid', async () => {
    const { uploads, files } = await openEditor();
    const box = await uploadAndCalibrate();
    expect(uploads.sent).toHaveLength(1);
    expect(files.store.rows.map((row) => [row.status, row.kind])).toEqual([['ready', 'image']]);
    expect(within(box).getByLabelText('Píxeles de la imagen por casilla')).toHaveProperty(
      'value',
      '320',
    );
    expect(state()).toBe('Cambios sin guardar');
    expect(heard()).toBe('Imagen de fondo subida. Calibra la rejilla sobre el dibujo.');
    expect(summaryText()).toContain('Con imagen de fondo.');
  });

  test('shows each stage while it waits, and keeps the button off', async () => {
    const files = createFakeAssetGatewayStore();
    let release: () => void = () => {};
    let sending: () => void = () => {};
    const reached = new Promise<void>((resolve) => {
      sending = resolve;
    });
    const uploads = createFakeUploads(files, 'ana');
    const slow = {
      ...uploads,
      put: (url: string, headers: Readonly<Record<string, string>>, bytes: Uint8Array) =>
        new Promise<boolean>((resolve) => {
          release = () => resolve(uploads.put(url, headers, bytes));
          sending();
        }),
    };
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    const maps = createFakeMapStore().as(USER);
    await maps.create({ id: ID, name: 'Cripta', map: blankMap(8, 6) });
    renderApp(`/bedian/mapas/${ID}`, { auth, maps, assets: files.as('ana'), uploads: slow });
    await screen.findByRole('application');
    open();
    send(picture());
    expect(await screen.findByText(STAGE_LABELS.sending)).toBeTruthy();
    const pick = screen.getByRole('button', { name: 'Subir una imagen' });
    expect(pick.getAttribute('aria-disabled')).toBe('true');
    const click = vi.spyOn(chooser(), 'click');
    fireEvent.click(pick);
    expect(click).not.toHaveBeenCalled();
    send(picture());
    await reached;
    await act(async () => release());
    await dialog();
    expect(screen.queryByText(STAGE_LABELS.sending)).toBeNull();
  });

  test('says each failure in words and leaves the map as it was', async () => {
    const cases: [string, Setup, File][] = [
      [
        assetErrorMessage('quota_exceeded'),
        {
          assets: (real) => ({
            ...real,
            requestUpload: async () => ({ ok: false, error: 'quota_exceeded' }),
          }),
        },
        picture(),
      ],
      [
        assetErrorMessage('rejected'),
        {
          assets: (real) => ({
            ...real,
            confirmUpload: async () => ({ ok: false, error: 'rejected' }),
          }),
        },
        picture(),
      ],
      [
        compressErrorMessage('unsupported_type'),
        {},
        new File([new Uint8Array([1, 2, 3, 4])], 'x.png'),
      ],
    ];
    for (const [message, setup, file] of cases) {
      const { maps } = await openEditor(setup);
      open();
      send(file);
      expect((await screen.findByRole('alert')).textContent).toBe(message);
      expect(state()).toBe('Todo guardado');
      expect((await stored(maps)).map.background).toBeNull();
      expect(
        screen.getByRole('button', { name: 'Subir una imagen' }).getAttribute('aria-disabled'),
      ).toBeNull();
      cleanup();
    }
  });

  test('says so when the file did not reach the bucket', async () => {
    const { uploads } = await openEditor();
    uploads.failNextPut();
    open();
    send(picture());
    expect((await screen.findByRole('alert')).textContent).toBe(SEND_FAILED_MESSAGE);
  });

  test('forgets the old failure when a new picture is sent', async () => {
    const { uploads } = await openEditor();
    uploads.failNextPut();
    open();
    send(picture());
    await screen.findByRole('alert');
    send(picture());
    await dialog();
    expect(screen.queryByText(SEND_FAILED_MESSAGE)).toBeNull();
  });

  test('does nothing when the chooser closes without a file', async () => {
    const { uploads } = await openEditor();
    open();
    fireEvent.change(chooser(), { target: { files: [] } });
    expect(uploads.sent).toHaveLength(0);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

const summaryText = () => document.getElementById('map-summary')?.textContent ?? '';

describe('calibrating', () => {
  test('Aplicar puts the grid on the map as one step that can be undone and redone, and saves', async () => {
    const { maps } = await openEditor();
    const box = await uploadAndCalibrate();
    fireEvent.keyDown(within(box).getByRole('application'), { key: 'ArrowRight', shiftKey: true });
    fireEvent.click(within(box).getByRole('button', { name: 'Aplicar rejilla' }));
    expect(screen.queryByRole('dialog', { name: 'Calibrar la rejilla' })).toBeNull();
    expect(document.getElementById('map-properties')).toBeNull();
    expect(heard()).toBe('Rejilla calibrada sobre el fondo.');
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Propiedades del mapa' }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(state()).toBe('Todo guardado'));
    const saved = (await stored(maps)).map;
    expect(saved.grid).toEqual({ cellPx: 320, offsetX: 10, offsetY: 0 });
    expect(saved.background).toEqual({ assetId: 'b0000000-0000-4000-8000-000000000001' });

    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Propiedades del mapa' }));
    expect(screen.getByText(/con casillas de 320 píxeles/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(screen.queryByText(/con casillas de/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Rehacer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Rehacer' }));
    expect(await screen.findByText(/con casillas de 320 píxeles/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Calibrar la rejilla' }));
    expect(within(await dialog()).getByLabelText('Horizontal')).toHaveProperty('value', '10');
  });

  test('Cancelar leaves the picture with its first grid and gives the focus back', async () => {
    await openEditor();
    const box = await uploadAndCalibrate();
    fireEvent.keyDown(within(box).getByRole('application'), { key: 'ArrowRight' });
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Calibrar la rejilla' })).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Propiedades del mapa' }),
    );
    expect(panel()).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Calibrar la rejilla' }));
    const again = await dialog();
    expect(within(again).getByLabelText('Horizontal')).toHaveProperty('value', '0');
  });

  test('the calibrator does not undo the editor under it', async () => {
    await openEditor();
    const box = await uploadAndCalibrate();
    fireEvent.keyDown(within(box).getByRole('application'), { key: 'z', ctrlKey: true });
    expect(state()).toBe('Cambios sin guardar');
    expect(screen.getByRole('dialog', { name: 'Calibrar la rejilla' })).toBeTruthy();
  });
});

describe('the picture under the grid', () => {
  test('is asked for with a signed address, drawn under the grid and described', async () => {
    await openEditor({
      seed: true,
      map: setBackground(blankMap(8, 6), ASSET, { cellPx: 100, offsetX: 0, offsetY: 0 }),
    });
    await waitFor(() => expect(pictures().length).toBeGreaterThan(0));
    expect(loads).toHaveLength(1);
    expect(loads[0]?.src).toContain(`u/ana/${ASSET}.webp`);
    // the picture is 1000 × 800 and a cell of its grid is 100 px, drawn at 32 px a cell
    expect(pictures()[0]?.args.slice(3)).toEqual([320, 256]);
    open();
    expect(
      screen.getByText('Imagen de 1000 × 800 píxeles, con casillas de 100 píxeles.'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cambiar la imagen' }).className).toBe('tool');
    expect(screen.getByRole('button', { name: 'Calibrar la rejilla' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Quitar el fondo' })).toBeTruthy();
  });

  test('says while it loads, and warns when the map goes past it', async () => {
    await openEditor({
      seed: true,
      map: setBackground(blankMap(12, 6), ASSET, { cellPx: 100, offsetX: 0, offsetY: 0 }),
    });
    open();
    await screen.findByText(/le faltan 2 columnas de dibujo/);
  });

  test('Quitar el fondo takes it off, as a step that can be undone', async () => {
    await openEditor({
      seed: true,
      map: setBackground(blankMap(8, 6), ASSET, { cellPx: 100, offsetX: 0, offsetY: 0 }),
    });
    open();
    await screen.findByText(/con casillas de 100/);
    fireEvent.click(screen.getByRole('button', { name: 'Quitar el fondo' }));
    expect(heard()).toBe('Fondo quitado.');
    expect(screen.getByRole('button', { name: 'Subir una imagen' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Quitar el fondo' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    await screen.findByText(/con casillas de 100/);
  });

  test('Quitar el fondo waits while a picture is being sent', async () => {
    const { uploads } = await openEditor({
      seed: true,
      map: setBackground(blankMap(8, 6), ASSET, { cellPx: 100, offsetX: 0, offsetY: 0 }),
    });
    open();
    await screen.findByText(/con casillas de 100/);
    uploads.failNextPut();
    send(picture());
    const remove = screen.getByRole('button', { name: 'Quitar el fondo' });
    expect(remove.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(remove);
    expect(heard()).not.toBe('Fondo quitado.');
    await screen.findByRole('alert');
  });

  test('a file that cannot be opened says so and can be tried again', async () => {
    failLoads = true;
    await openEditor({
      seed: true,
      map: setBackground(blankMap(8, 6), ASSET, { cellPx: 100, offsetX: 0, offsetY: 0 }),
    });
    open();
    expect((await screen.findByRole('alert')).textContent).toBe(BACKGROUND_UNREADABLE_MESSAGE);
    expect(screen.queryByRole('button', { name: 'Calibrar la rejilla' })).toBeNull();
    failLoads = false;
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await screen.findByText(/con casillas de 100/);
    expect(loads).toHaveLength(2);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('a file the server will not sign says why', async () => {
    await openEditor({
      seed: true,
      map: setBackground(blankMap(8, 6), ASSET, { cellPx: 100, offsetX: 0, offsetY: 0 }),
      assets: (real) => ({ ...real, signUrls: async () => ({ ok: false, error: 'network' }) }),
    });
    open();
    expect((await screen.findByRole('alert')).textContent).toBe(assetErrorMessage('network'));
    expect(loads).toHaveLength(0);
  });

  test('a file that was lost says so', async () => {
    await openEditor({
      seed: false,
      map: setBackground(blankMap(8, 6), ASSET, { cellPx: 100, offsetX: 0, offsetY: 0 }),
    });
    open();
    expect((await screen.findByRole('alert')).textContent).toBe(assetErrorMessage('not_found'));
  });

  test('a picture that arrives after the editor was left is dropped, loaded or not', async () => {
    held = [];
    const { view } = await openEditor({
      seed: true,
      map: setBackground(blankMap(8, 6), ASSET, { cellPx: 100, offsetX: 0, offsetY: 0 }),
    });
    await waitFor(() => expect(held).toHaveLength(1));
    await act(async () => view.unmount());
    for (const failing of [false, true]) {
      failLoads = failing;
      held?.[0]?.();
    }
    expect(screen.queryByRole('application')).toBeNull();
  });

  test('a signed address that arrives after the editor was left is dropped', async () => {
    let answer: (() => void) | null = null;
    const { view } = await openEditor({
      seed: true,
      map: setBackground(blankMap(8, 6), ASSET, { cellPx: 100, offsetX: 0, offsetY: 0 }),
      assets: (real) => ({
        ...real,
        signUrls: (ids) =>
          new Promise((resolve) => {
            answer = () => resolve(real.signUrls(ids));
          }),
      }),
    });
    await waitFor(() => expect(answer).not.toBeNull());
    await act(async () => view.unmount());
    await act(async () => answer?.());
    expect(loads).toHaveLength(0);
  });

  test('a map without a picture asks for none', async () => {
    await openEditor();
    expect(loads).toHaveLength(0);
  });
});

describe('the grid of Bedian over the picture', () => {
  const withPicture = (over: Partial<GridMap> = {}): GridMap => ({
    ...setBackground(blankMap(8, 6), ASSET, { cellPx: 100, offsetX: 0, offsetY: 0 }),
    ...over,
  });
  const SHOW = 'Mostrar la rejilla de Bedian';
  const PREVIEW = 'Ver el plano como se verá en la mesa';
  /** The case that the grid gets over a picture: it is there only while a grid is drawn over one. */
  const gridCases = (): number =>
    ctx.calls.filter((c) => c.name === 'stroke' && c.lineWidth === 3 && c.alpha === 0.4).length;
  const drawnPicture = () => waitFor(() => expect(pictures().length).toBeGreaterThan(0));

  test('has a checkbox, checked by default, only when the map has a picture', async () => {
    await openEditor({ seed: true, map: withPicture() });
    open();
    expect((screen.getByRole('checkbox', { name: SHOW }) as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByRole('checkbox', { name: PREVIEW })).toBeNull();
    cleanup();
    await openEditor();
    open();
    expect(screen.queryByRole('checkbox', { name: SHOW })).toBeNull();
  });

  test('hiding it is a step that can be undone and saved, and says what the table will show', async () => {
    const { maps } = await openEditor({ seed: true, map: withPicture() });
    open();
    fireEvent.click(screen.getByRole('checkbox', { name: SHOW }));
    expect((screen.getByRole('checkbox', { name: SHOW }) as HTMLInputElement).checked).toBe(false);
    expect(heard()).toBe('La mesa ya no mostrará la rejilla de Bedian, solo la de la imagen.');
    expect(state()).toBe('Cambios sin guardar');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(state()).toBe('Todo guardado'));
    expect((await stored(maps)).map.gridShown).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect((screen.getByRole('checkbox', { name: SHOW }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: SHOW }));
    fireEvent.click(screen.getByRole('checkbox', { name: SHOW }));
    expect(heard()).toBe('La mesa mostrará la rejilla de Bedian.');
  });

  test('keeps drawing the grid in the editor while the map hides it, to place walls', async () => {
    await openEditor({ seed: true, map: withPicture({ gridShown: false }) });
    await drawnPicture();
    expect(gridCases()).toBeGreaterThan(0);
  });

  test('previews the table without it, and goes back', async () => {
    await openEditor({ seed: true, map: withPicture({ gridShown: false }) });
    await drawnPicture();
    open();
    const toggle = () => fireEvent.click(screen.getByRole('checkbox', { name: PREVIEW }));
    ctx.calls.length = 0;
    toggle();
    await drawnPicture();
    expect(gridCases()).toBe(0);
    ctx.calls.length = 0;
    toggle();
    await drawnPicture();
    expect(gridCases()).toBeGreaterThan(0);
  });

  test('offers no preview while the grid is shown', async () => {
    await openEditor({ seed: true, map: withPicture() });
    open();
    expect(screen.queryByRole('checkbox', { name: PREVIEW })).toBeNull();
  });
});

describe('the walls of Bedian over the picture', () => {
  const withPicture = (over: Partial<GridMap> = {}): GridMap => ({
    ...setBackground(blankMap(8, 6), ASSET, { cellPx: 100, offsetX: 0, offsetY: 0 }),
    ...over,
  });
  const WALLS = 'Dibujar los muros de Bedian';
  const PREVIEW = 'Ver el plano como se verá en la mesa';
  const walled = (over: Partial<GridMap> = {}): GridMap =>
    paintEdge(withPicture(over), { axis: 'horizontal', index: 9 }, { kind: 'wall' });
  const wallStrokes = (): number =>
    ctx.calls.filter((c) => c.name === 'stroke' && c.lineWidth >= 6).length;
  const drawnPicture = () => waitFor(() => expect(pictures().length).toBeGreaterThan(0));

  test('has a checkbox, checked by default, only when the map has a picture', async () => {
    await openEditor({ seed: true, map: withPicture() });
    open();
    expect((screen.getByRole('checkbox', { name: WALLS }) as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByRole('checkbox', { name: PREVIEW })).toBeNull();
    cleanup();
    await openEditor();
    open();
    expect(screen.queryByRole('checkbox', { name: WALLS })).toBeNull();
  });

  test('hiding them is a step that can be undone and saved, and says what the table will show', async () => {
    const { maps } = await openEditor({ seed: true, map: withPicture() });
    open();
    fireEvent.click(screen.getByRole('checkbox', { name: WALLS }));
    expect((screen.getByRole('checkbox', { name: WALLS }) as HTMLInputElement).checked).toBe(false);
    expect(heard()).toBe('La mesa ya no dibujará los muros de Bedian, solo las puertas.');
    expect(screen.getByText(/no se dibujarán los muros ni las ventanas/)).toBeTruthy();
    expect(screen.queryByText(/solo se verá la rejilla de la imagen/)).toBeNull();
    expect(state()).toBe('Cambios sin guardar');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(state()).toBe('Todo guardado'));
    const saved = (await stored(maps)).map;
    expect(saved.wallsShown).toBe(false);
    expect(saved.gridShown).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect((screen.getByRole('checkbox', { name: WALLS }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: WALLS }));
    fireEvent.click(screen.getByRole('checkbox', { name: WALLS }));
    expect(heard()).toBe('La mesa dibujará los muros de Bedian.');
  });

  test('keeps drawing the walls in the editor while the map hides them, to edit them', async () => {
    await openEditor({ seed: true, map: walled({ wallsShown: false }) });
    await drawnPicture();
    expect(wallStrokes()).toBeGreaterThan(0);
  });

  test('previews the table without them, and goes back', async () => {
    await openEditor({ seed: true, map: walled({ wallsShown: false }) });
    await drawnPicture();
    open();
    const toggle = () => fireEvent.click(screen.getByRole('checkbox', { name: PREVIEW }));
    ctx.calls.length = 0;
    toggle();
    await drawnPicture();
    expect(wallStrokes()).toBe(0);
    ctx.calls.length = 0;
    toggle();
    await drawnPicture();
    expect(wallStrokes()).toBeGreaterThan(0);
  });

  test('offers the preview, and the note of the grid only when the grid is hidden', async () => {
    await openEditor({ seed: true, map: withPicture({ wallsShown: false, gridShown: false }) });
    open();
    expect(screen.getByRole('checkbox', { name: PREVIEW })).toBeTruthy();
    expect(screen.getByText(/solo se verá la rejilla de la imagen/)).toBeTruthy();
    expect(screen.getByText(/no se dibujarán los muros ni las ventanas/)).toBeTruthy();
  });
});
