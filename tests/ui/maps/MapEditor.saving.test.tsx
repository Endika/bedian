import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { describe, expect, test, vi } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import {
  createDraftStore,
  draftKey,
  NEVER_SAVED,
} from '../../../src/application/board/editor/draftStore';
import type { MapRepository } from '../../../src/application/board/MapRepository';
import { DRAFT_KEPT_MESSAGE, mapErrorMessage } from '../../../src/application/board/messages';
import { createFakeMapStore } from '../../fakes/fakeMaps';
import { renderApp } from '../renderApp';
import {
  button,
  canvasOf,
  cell,
  drag,
  field,
  heard,
  ID,
  isOff,
  mouse,
  onTheEditor,
  openEditor,
  point,
  signedIn,
  storedDraft,
  summary,
  tap,
  USER,
} from './mapEditorHarness';

onTheEditor();

describe('saving and drafts', () => {
  const draw = async () => {
    const canvas = await canvasOf();
    drag(canvas, point(1, 0.5), point(1, 0.5));
    return canvas;
  };

  test('every change is kept as a local draft, and undoing to the saved map drops it', async () => {
    await openEditor();
    await draw();
    await waitFor(() => expect(storedDraft()).not.toBeNull());
    fireEvent.click(button('Deshacer'));
    await waitFor(() => expect(storedDraft()).toBeNull());
  });

  test('saving stores the map, clears the draft and marks it saved', async () => {
    const { maps } = await openEditor();
    await draw();
    fireEvent.click(button('Guardar'));
    await screen.findByText('Todo guardado');
    expect(heard()).toBe('Mapa guardado.');
    await waitFor(() => expect(storedDraft()).toBeNull());
    const stored = await maps.get(ID);
    expect(
      stored.ok && stored.value?.map.edges.vertical.filter((e) => e.kind === 'wall'),
    ).toHaveLength(1);
    expect(isOff(button('Guardar'))).toBe(true);
  });

  test('changes made while saving stay unsaved', async () => {
    let release: () => void = () => {};
    await openEditor({
      wrap: (store) => ({
        ...store,
        update: async (draft, expected) => {
          await new Promise<void>((resolve) => {
            release = resolve;
          });
          return store.update(draft, expected);
        },
      }),
    });
    const canvas = await draw();
    fireEvent.click(button('Guardar'));
    expect(isOff(button('Guardar'))).toBe(true);
    drag(canvas, point(2, 0.5), point(2, 0.5));
    await act(async () => release());
    await waitFor(() => expect(heard()).toBe('Mapa guardado.'));
    expect(screen.getByText('Cambios sin guardar')).toBeTruthy();
    expect(storedDraft()).not.toBeNull();
  });

  test('without a connection the draft stays and the message says so', async () => {
    await openEditor({
      wrap: (maps) => ({ ...maps, update: async () => ({ ok: false, error: 'network' }) }),
    });
    await draw();
    fireEvent.click(button('Guardar'));
    expect((await screen.findByRole('alert')).textContent).toBe(DRAFT_KEPT_MESSAGE);
    expect(screen.getByText('Cambios sin guardar')).toBeTruthy();
    expect(storedDraft()).not.toBeNull();
    expect(summary()).toContain('1 muro');
    expect(isOff(button('Guardar'))).toBe(false);
  });

  test('a conflict offers both versions, and overwriting saves the draft over the newer one', async () => {
    const { maps } = await openEditor();
    await draw();
    const stored = await maps.get(ID);
    await maps.update(
      { id: ID, name: 'Renombrada', map: blankMap(8, 6) },
      (stored.ok && stored.value?.updatedAt) as string,
    );
    fireEvent.click(button('Guardar'));
    expect(await screen.findByRole('alertdialog')).toBeTruthy();
    expect(button('Quedarme con la guardada')).toBeTruthy();
    expect(storedDraft()).not.toBeNull();
    fireEvent.click(button('Sobrescribir con mi versión'));
    await waitFor(async () => {
      const now = await maps.get(ID);
      expect(
        now.ok &&
          now.value?.map.edges.horizontal
            .concat(now.value.map.edges.vertical)
            .some((e) => e.kind === 'wall'),
      ).toBe(true);
    });
    const now = await maps.get(ID);
    expect(now.ok && now.value?.name).toBe('Renombrada');
    await waitFor(() => expect(storedDraft()).toBeNull());
    expect(await screen.findByText('Todo guardado')).toBeTruthy();
  });

  test('a conflict can be answered by keeping the stored map, which drops the draft', async () => {
    const { maps } = await openEditor();
    await draw();
    const stored = await maps.get(ID);
    await maps.update(
      { id: ID, name: 'Cripta', map: blankMap(9, 9) },
      (stored.ok && stored.value?.updatedAt) as string,
    );
    fireEvent.click(button('Guardar'));
    fireEvent.click(await screen.findByRole('button', { name: 'Quedarme con la guardada' }));
    await waitFor(() => expect(storedDraft()).toBeNull());
    await waitFor(() => expect(summary()).toContain('9 por 9'));
  });

  test('a rename made elsewhere never leaves the draft in a permanent conflict: the base follows it when opened', async () => {
    const { maps, store } = await openEditor();
    await draw();
    await waitFor(() => expect(storedDraft()).not.toBeNull());
    cleanup();
    const stored = await maps.get(ID);
    await maps.update(
      { id: ID, name: 'Torre', map: (stored.ok && stored.value?.map) as never },
      (stored.ok && stored.value?.updatedAt) as string,
    );
    renderApp(`/bedian/mapas/${ID}`, { auth: await signedIn(), maps: store.as(USER) });
    await canvasOf();
    expect(screen.getByText(/parte de una versión anterior/)).toBeTruthy();
    fireEvent.click(button('Guardar'));
    fireEvent.click(await screen.findByRole('button', { name: 'Sobrescribir con mi versión' }));
    await waitFor(() => expect(storedDraft()).toBeNull());
    const now = await maps.get(ID);
    expect(now.ok && now.value?.name).toBe('Torre');
  });

  test('a map deleted elsewhere offers to save the draft as a new map or to discard it', async () => {
    const { maps, store } = await openEditor();
    await draw();
    await maps.delete(ID);
    fireEvent.click(button('Guardar'));
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar como mapa nuevo' }));
    await waitFor(() => expect(storedDraft()).toBeNull());
    const listed = await store.as(USER).list();
    expect(listed.ok && listed.value.maps.length).toBe(1);
  });

  test('a map deleted elsewhere can be discarded with its draft', async () => {
    const { maps } = await openEditor();
    await draw();
    await maps.delete(ID);
    fireEvent.click(button('Guardar'));
    fireEvent.click(await screen.findByRole('button', { name: 'Descartar' }));
    expect(storedDraft()).toBeNull();
  });

  test('opening a map that is gone with a draft left shows the orphan bar, not a silent drop', async () => {
    const { maps, store } = await openEditor();
    await draw();
    await waitFor(() => expect(storedDraft()).not.toBeNull());
    cleanup();
    await maps.delete(ID);
    renderApp(`/bedian/mapas/${ID}`, { auth: await signedIn(), maps: store.as(USER) });
    expect(await screen.findByRole('button', { name: 'Guardar como mapa nuevo' })).toBeTruthy();
    expect(storedDraft()).not.toBeNull();
  });

  test('a draft the browser refuses to keep is warned about, and leaving is guarded while unsaved', async () => {
    await openEditor();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    const guard = (): Event => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event;
    };
    expect(guard().defaultPrevented).toBe(false);
    await draw();
    expect(await screen.findByText(/no deja guardar el borrador/)).toBeTruthy();
    expect(guard().defaultPrevented).toBe(true);
    fireEvent.click(button('Deshacer'));
    await waitFor(() => expect(guard().defaultPrevented).toBe(false));
    expect(screen.queryByText(/no deja guardar el borrador/)).toBeNull();
  });

  test('undo and redo shortcuts and buttons cancel a stroke in progress', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.pointerDown(canvas, { ...mouse, ...point(1, 0.5) });
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    fireEvent.pointerMove(canvas, { ...mouse, ...point(1, 3.5) });
    fireEvent.pointerUp(canvas, { ...mouse, ...point(1, 3.5) });
    expect(summary()).toContain('sin muros');
    drag(canvas, point(3, 0.5), point(3, 0.5));
    expect(summary()).toContain('1 muro');
    fireEvent.pointerDown(canvas, { ...mouse, ...point(1, 0.5) });
    fireEvent.click(button('Deshacer'));
    fireEvent.pointerMove(canvas, { ...mouse, ...point(1, 3.5) });
    fireEvent.pointerUp(canvas, { ...mouse, ...point(1, 3.5) });
    expect(summary()).toContain('sin muros');
    fireEvent.pointerDown(canvas, { ...mouse, ...point(1, 0.5) });
    fireEvent.keyDown(window, { key: 'y', ctrlKey: true });
    fireEvent.pointerUp(canvas, { ...mouse, ...point(1, 0.5) });
    expect(summary()).toContain('1 muro.');
  });

  test('a save that fails after choosing to overwrite shows the problem and keeps the draft', async () => {
    let failing = false;
    const { maps } = await openEditor({
      wrap: (store) => ({
        ...store,
        update: async (draft, expected) =>
          failing ? { ok: false, error: 'unknown' } : store.update(draft, expected),
      }),
    });
    await draw();
    const stored = await maps.get(ID);
    await maps.update(
      { id: ID, name: 'Cripta', map: blankMap(8, 6) },
      (stored.ok && stored.value?.updatedAt) as string,
    );
    fireEvent.click(button('Guardar'));
    const overwrite = await screen.findByRole('button', { name: 'Sobrescribir con mi versión' });
    failing = true;
    fireEvent.click(overwrite);
    expect((await screen.findByRole('alert')).textContent).toBe(mapErrorMessage('unknown'));
    expect(storedDraft()).not.toBeNull();
  });

  test('reloading restores the draft and marks it unsaved', async () => {
    const { store } = await openEditor();
    await draw();
    cleanup();
    renderApp(`/bedian/mapas/${ID}`, { auth: await signedIn(), maps: store.as(USER) });
    const canvas = await canvasOf();
    expect(canvas).toBeTruthy();
    expect(screen.getByText('Cambios sin guardar')).toBeTruthy();
    expect(summary()).toContain('1 muro');
    fireEvent.click(button('Guardar'));
    await screen.findByText('Todo guardado');
  });

  test('a draft of another person under this key is ignored', async () => {
    const foreign = JSON.stringify({
      mapId: ID,
      ownerId: 'user-ben',
      name: 'x',
      baseUpdatedAt: 'y',
      columns: {},
    });
    localStorage.setItem(draftKey(USER, ID), foreign);
    await openEditor();
    await canvasOf();
    expect(screen.getByText('Todo guardado')).toBeTruthy();
  });

  test('with no connection the draft opens the map and the save waits', async () => {
    const { store } = await openEditor();
    await draw();
    cleanup();
    const offline: MapRepository = {
      ...store.as(USER),
      get: async () => ({ ok: false, error: 'network' }),
      update: async () => ({ ok: false, error: 'network' }),
    };
    renderApp(`/bedian/mapas/${ID}`, { auth: await signedIn(), maps: offline });
    await canvasOf();
    expect(screen.getByText('Cambios sin guardar')).toBeTruthy();
    expect(summary()).toContain('1 muro');
    expect(screen.queryByRole('button', { name: 'Descartar cambios' })).toBeNull();
    fireEvent.click(button('Guardar'));
    expect((await screen.findByRole('alert')).textContent).toBe(DRAFT_KEPT_MESSAGE);
  });

  test('discarding asks first, then goes back to the saved map', async () => {
    await openEditor();
    await draw();
    fireEvent.click(button('Descartar cambios'));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog.textContent).toMatch(/¿Descartar los cambios sin guardar\?/);
    expect(document.activeElement).toBe(button('Cancelar'));
    fireEvent.click(button('Cancelar'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(summary()).toContain('1 muro');
    fireEvent.click(button('Descartar cambios'));
    fireEvent.click(button('Sí, descartar'));
    await waitFor(() => expect(summary()).toContain('sin muros'));
    expect(storedDraft()).toBeNull();
    expect(screen.getByText('Todo guardado')).toBeTruthy();
  });
});

describe('saving a map with things', () => {
  test('comes back identical when reopened', async () => {
    const { maps } = await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Zona'));
    drag(canvas, cell(0, 0), cell(2, 0));
    fireEvent.change(field(/^CD/), { target: { value: '13' } });
    fireEvent.click(button('Luz'));
    tap(canvas, 4, 3);
    fireEvent.click(button('Ficha'));
    fireEvent.input(field('Nombre de la ficha'), { target: { value: 'Trasgo' } });
    fireEvent.click(screen.getByLabelText('Ficha nueva oculta para el grupo'));
    tap(canvas, 6, 2);
    const before = JSON.parse(storedDraft() as string).columns.data;
    fireEvent.click(button('Guardar'));
    await waitFor(() => expect(heard()).toBe('Mapa guardado.'));
    const stored = await maps.get(ID);
    expect(stored.ok && stored.value?.map.zones[0]).toMatchObject({ dc: 13, cells: [0, 1, 2] });
    expect(stored.ok && stored.value?.map.lights).toHaveLength(1);
    expect(stored.ok && stored.value?.map.tokens[0]).toMatchObject({
      label: 'Trasgo',
      hidden: true,
      monsterId: null,
      side: 'foe',
    });
    expect(before.tokens).toHaveLength(1);
  });
});

describe('a map the AI drew, which was never stored', () => {
  async function openGenerated() {
    const auth = await signedIn();
    const store = createFakeMapStore();
    const maps = store.as(USER);
    const drafts = createDraftStore(localStorage, USER);
    drafts.save(ID, { name: 'Cripta generada', map: blankMap(9, 7), baseUpdatedAt: NEVER_SAVED });
    renderApp(`/bedian/mapas/${ID}`, { auth, maps });
    await canvasOf();
    return { maps };
  }

  test('opens as it was drawn, unsaved, and says so', async () => {
    const { maps } = await openGenerated();
    expect(screen.getByText(/Este mapa aún no está guardado/)).toBeTruthy();
    expect(summary()).toContain('9 por 7');
    expect(isOff(button('Guardar'))).toBe(false);
    expect(screen.queryByRole('button', { name: 'Descartar cambios' })).toBeNull();
    const stored = await maps.get(ID);
    expect(stored.ok && stored.value).toBeNull();
  });

  test('saving creates the map in the library with the name it was given, and the note goes away', async () => {
    const { maps } = await openGenerated();
    fireEvent.click(button('Guardar'));
    await waitFor(() => expect(storedDraft()).toBeNull());
    const stored = await maps.get(ID);
    expect(stored.ok && stored.value?.name).toBe('Cripta generada');
    expect(screen.queryByText(/Este mapa aún no está guardado/)).toBeNull();
    expect(isOff(button('Guardar'))).toBe(true);
  });

  test('keeps the draft when the library cannot be reached, with the note still there', async () => {
    const auth = await signedIn();
    const offline = createFakeMapStore({ failWith: 'network' }).as(USER);
    createDraftStore(localStorage, USER).save(ID, {
      name: 'Cripta generada',
      map: blankMap(9, 7),
      baseUpdatedAt: NEVER_SAVED,
    });
    renderApp(`/bedian/mapas/${ID}`, { auth, maps: offline });
    await canvasOf();
    fireEvent.click(button('Guardar'));
    expect(await screen.findByText(DRAFT_KEPT_MESSAGE)).toBeTruthy();
    expect(storedDraft()).not.toBeNull();
    expect(screen.getByText(/Este mapa aún no está guardado/)).toBeTruthy();
  });
});
