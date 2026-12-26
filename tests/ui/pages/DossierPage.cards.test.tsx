import { act, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { describe, expect, test, vi } from 'vitest';
import { UNKNOWN_MESSAGE } from '../../../src/application/auth/messages';
import { boardErrorMessage } from '../../../src/application/board/boardMessages';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import {
  WENT_TO_BOARD_MESSAGE,
  WENT_TO_NEW_BOARD_MESSAGE,
} from '../../../src/application/board/goToPlace';
import type { MapRepository } from '../../../src/application/board/MapRepository';
import { mapErrorMessage } from '../../../src/application/board/messages';
import {
  type DossierRepository,
  NO_DOSSIER_VERSION,
} from '../../../src/application/campaign/dossier/DossierRepository';
import type { Dossier } from '../../../src/domain/campaign/dossier/Dossier';
import { id } from '../../domain/campaign/dossier/dossierFixtures';
import { createFakeMapStore } from '../../fakes/fakeMaps';
import type { renderApp } from '../renderApp';
import {
  card,
  field,
  itemField,
  makeDossier,
  onTheDossierPage,
  open,
  openWith,
  press,
  ready,
  saved,
  saveOff,
  seat,
  section,
  showSection,
  type,
  typeIn,
  USER,
} from './dossierPageHarness';

onTheDossierPage();

describe('the map of a place', () => {
  const MISSING =
    'El mapa de este lugar ya no está en tu mapoteca: se ha borrado o es de otra cuenta. Elige otro, genera uno nuevo o quita el enlace.';
  const PLACE = 'Lugar 1: El pozo';
  const MAP = '00000000-0000-4000-8000-0000000000a1';
  const OTHER = '00000000-0000-4000-8000-0000000000a2';

  async function library(...names: string[]) {
    const maps = createFakeMapStore().as(USER);
    for (const [n, name] of names.entries()) {
      await maps.create({
        id: n === 0 ? MAP : OTHER.replace(/.$/, String(n + 1)),
        name,
        map: blankMap(20, 15),
      });
    }
    return maps;
  }

  const linkedTo = (mapId: string | null) =>
    makeDossier({ places: [{ ...makeDossier().places[0]!, mapId }] });

  async function show(
    dossier: Dossier,
    maps: MapRepository,
    more: Parameters<typeof renderApp>[1] = {},
  ) {
    const seated = await seat();
    await seated.dossiers.save(seated.id, dossier, NO_DOSSIER_VERSION);
    await open(seated, seated.dossiers, { maps, ...more });
    await ready();
    showSection('Lugares');
    return seated;
  }

  const box = () => within(card(PLACE));
  const buttons = () =>
    within(box().getByRole('group', { name: 'Mapa' }))
      .getAllByRole('button')
      .map((button) => button.textContent);
  const linkedName = (name: string) => box().findByText(name);
  const pickMap = (name: RegExp) => {
    fireEvent.focus(box().getByRole('combobox', { name: 'Buscar en tus mapas' }));
    fireEvent.click(box().getByRole('option', { name }));
  };

  test('a place with no map says so and offers to draw one or pick one', async () => {
    await show(linkedTo(null), await library('Cripta'));
    expect(await box().findByRole('button', { name: `Elegir mapa para ${PLACE}` })).toBeTruthy();
    expect(box().getByText('Este lugar aún no tiene mapa.')).toBeTruthy();
    expect(buttons()).toStrictEqual(['Generar mapa', 'Elegir mapa']);
    expect(box().queryByRole('link')).toBeNull();
  });

  test('a place with a map shows its picture, its name and its size, and what can be done', async () => {
    await show(linkedTo(MAP), await library('Cripta'));
    expect(await linkedName('Cripta')).toBeTruthy();
    expect(box().getByText('20 × 15 casillas')).toBeTruthy();
    expect(await box().findByRole('img', { name: 'Vista previa del mapa Cripta' })).toBeTruthy();
    expect(buttons()).toStrictEqual(['Ir a este lugar', 'Cambiar mapa', 'Quitar mapa']);
    expect(box().queryByText('Este lugar aún no tiene mapa.')).toBeNull();
    expect(box().queryByRole('alert')).toBeNull();
  });

  test('opens the map in the editor, which can come back to this dossier', async () => {
    const seated = await show(linkedTo(MAP), await library('Cripta'));
    const link = await box().findByRole('link', {
      name: `Abrir en el editor el mapa de ${PLACE}`,
    });
    expect(link.getAttribute('href')).toBe(
      `/bedian/mapas/${MAP}?dosier=${seated.id}&lugar=${makeDossier().places[0]!.id}`,
    );
    expect(link.textContent).toBe('Abrir en el editor');
  });

  describe('going to the place', () => {
    const go = () => box().getByRole('button', { name: `Ir a este lugar: ${PLACE}` });

    function board(reply: unknown = { ok: true, value: { boardId: 'b1', created: true } }) {
      const goToMap = vi.fn(async (_campaign: string, _map: string) => reply);
      return { goToMap, services: { board: { goToMap } as never } };
    }

    test('takes the table to the map of the place and says so, keeping the focus on the button', async () => {
      const { goToMap, services } = board();
      const seated = await show(linkedTo(MAP), await library('Cripta'), services);
      await linkedName('Cripta');
      fireEvent.click(go());
      expect(await screen.findByText(WENT_TO_NEW_BOARD_MESSAGE)).toBeTruthy();
      expect(goToMap).toHaveBeenCalledWith(seated.id, MAP);
      await waitFor(() => expect(document.activeElement).toBe(go()));
      expect(saveOff()).toBe(true);
    });

    test('says the table went back to a board that was already there', async () => {
      const { services } = board({ ok: true, value: { boardId: 'b1', created: false } });
      await show(linkedTo(MAP), await library('Cripta'), services);
      await linkedName('Cripta');
      fireEvent.click(go());
      expect(await screen.findByText(WENT_TO_BOARD_MESSAGE)).toBeTruthy();
    });

    test('says why when the table cannot go', async () => {
      const { services } = board({ ok: false, error: 'map_not_found' });
      await show(linkedTo(MAP), await library('Cripta'), services);
      await linkedName('Cripta');
      fireEvent.click(go());
      expect(await screen.findByText(boardErrorMessage('map_not_found'))).toBeTruthy();
    });

    test('comes back to the button when the table fails with an exception, which is not stuck on «Yendo…»', async () => {
      const goToMap = vi
        .fn()
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValue({ ok: true, value: { boardId: 'b1', created: true } });
      await show(linkedTo(MAP), await library('Cripta'), { board: { goToMap } as never });
      await linkedName('Cripta');
      fireEvent.click(go());
      expect(await screen.findByText(UNKNOWN_MESSAGE)).toBeTruthy();
      await waitFor(() => expect(go().textContent).toBe('Ir a este lugar'));
      expect((go() as HTMLButtonElement).disabled).toBe(false);
      fireEvent.click(go());
      expect(await screen.findByText(WENT_TO_NEW_BOARD_MESSAGE)).toBeTruthy();
    });
  });

  test('a map that is gone is told on its place, kept as it is, and can be replaced', async () => {
    const seated = await show(linkedTo(MAP), await library());
    expect(await box().findByText(MISSING)).toBeTruthy();
    expect(box().queryByRole('alert')).toBeNull();
    expect(buttons()).toStrictEqual(['Generar mapa', 'Elegir otro', 'Quitar mapa']);
    expect(saveOff()).toBe(true);
    expect(screen.queryByText(/Tienes cambios sin guardar/)).toBeNull();
    expect((await saved(seated))?.dossier?.places[0]?.mapId).toBe(MAP);
    expect(box().queryByRole('img')).toBeNull();
  });

  test('picks a map from the library by name, and the pick is announced and focused', async () => {
    await show(linkedTo(null), await library('Cripta', 'Mina vieja', 'Torre'));
    const choose = await box().findByRole('button', { name: `Elegir mapa para ${PLACE}` });
    expect(choose.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(choose);
    expect(choose.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(box().getByRole('combobox'));
    const search = box().getByRole('combobox', { name: 'Buscar en tus mapas' });
    fireEvent.input(search, { target: { value: 'mina' } });
    const option = box().getByRole('option', { name: /Mina vieja/ });
    expect(option.textContent).toContain('20 × 15 casillas');
    expect(box().queryByRole('option', { name: /Torre/ })).toBeNull();
    fireEvent.click(option);
    expect(await linkedName('Mina vieja')).toBeTruthy();
    expect(box().queryByRole('combobox')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe(
      'Se ha enlazado el mapa «Mina vieja» al lugar.',
    );
    expect(document.activeElement).toBe(box().getByRole('link', { name: /^Abrir en el editor/ }));
    expect(saveOff()).toBe(false);
  });

  test('a link made by a pick is saved with the dossier', async () => {
    const seated = await show(linkedTo(null), await library('Cripta'));
    fireEvent.click(await box().findByRole('button', { name: `Elegir mapa para ${PLACE}` }));
    pickMap(/Cripta/);
    press('Guardar');
    await screen.findByText('Dosier guardado.');
    expect((await saved(seated))?.dossier?.places[0]?.mapId).toBe(MAP);
  });

  test('unlinking takes the map off the place and never deletes it', async () => {
    const maps = await library('Cripta');
    await show(linkedTo(MAP), maps);
    const unlink = await box().findByRole('button', { name: `Quitar el mapa de ${PLACE}` });
    fireEvent.click(unlink);
    expect(box().getByText('Este lugar aún no tiene mapa.')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe(
      'Se ha quitado el enlace al mapa. El mapa sigue en tu mapoteca.',
    );
    expect(document.activeElement).toBe(
      box().getByRole('button', { name: `Elegir mapa para ${PLACE}` }),
    );
    expect(box().queryByRole('button', { name: /^Quitar el mapa/ })).toBeNull();
    const kept = await maps.get(MAP);
    expect(kept.ok && kept.value?.name).toBe('Cripta');
    expect(saveOff()).toBe(false);
  });

  test('a library that cannot be read says why, and reading it again works', async () => {
    const maps = await library('Cripta');
    let broken = true;
    const flaky = {
      ...maps,
      outline: () =>
        broken ? Promise.resolve({ ok: false, error: 'network' } as const) : maps.outline(),
    } as MapRepository;
    await show(linkedTo(MAP), flaky);
    const alert = await box().findByRole('alert');
    expect(alert.textContent).toBe(mapErrorMessage('network'));
    expect(box().queryByText(MISSING)).toBeNull();
    expect(box().queryByRole('button', { name: /^Elegir/ })).toBeNull();
    broken = false;
    fireEvent.click(box().getByRole('button', { name: 'Reintentar' }));
    expect(await linkedName('Cripta')).toBeTruthy();
    expect(box().queryByRole('alert')).toBeNull();
  });

  test('while saving, the map cannot be changed', async () => {
    let finish: (version: number) => void = () => {};
    const seated = await seat();
    await seated.dossiers.save(seated.id, linkedTo(MAP), NO_DOSSIER_VERSION);
    const dossiers: DossierRepository = {
      ...seated.dossiers,
      save: () => new Promise((resolve) => (finish = (value) => resolve({ ok: true, value }))),
    };
    await open(seated, dossiers, { maps: await library('Cripta') });
    await ready();
    showSection('Lugares');
    typeIn(PLACE, 'Descripción', 'Otra');
    await linkedName('Cripta');
    fireEvent.click(box().getByRole('button', { name: `Cambiar mapa para ${PLACE}` }));
    press('Guardar');
    await screen.findByRole('button', { name: 'Guardando…' });
    expect((box().getByRole('combobox') as HTMLInputElement).disabled).toBe(true);
    for (const name of [`Cambiar mapa para ${PLACE}`, `Quitar el mapa de ${PLACE}`]) {
      expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(true);
    }
    await act(async () => finish(2));
    await screen.findByText('Dosier guardado.');
  });
});

describe('the index', () => {
  const side = () => within(screen.getByRole('navigation', { name: 'Índice' }));
  const chips = () => within(screen.getByRole('navigation', { name: 'Índice del dosier, fichas' }));
  const summaryOf = (name: string) => section(name).querySelector('summary') as HTMLElement;

  test('lists the general data and every section with its state in words and a line of summary', async () => {
    await openWith(makeDossier());
    await ready();
    expect(side().getAllByRole('listitem')).toHaveLength(7);
    const scenes = side().getByRole('button', { name: /^Escenas \(1\)/ });
    expect(scenes.textContent).toContain('▲ 1 aviso');
    expect(scenes.textContent).toContain('1 escena · 1 sin lugar');
    const places = side().getByRole('button', { name: /^Lugares/ });
    expect(places.textContent).toContain('▲ 2 avisos');
    expect(places.textContent).toContain('1 lugar · 1 sin mapa · 1 sin uso');
    expect(side().getByRole('button', { name: /^Datos generales/ }).textContent).toContain(
      '✓ Completa',
    );
    expect(side().getByText('4 avisos')).toBeTruthy();
    expect(summaryOf('Escenas').textContent).toContain('1 escena · 1 sin lugar');
    expect(summaryOf('Escenas').textContent).toContain('▲ 1 aviso');
  });

  test('follows what is typed: states, plural and the total', async () => {
    await openWith(makeDossier());
    await ready();
    type('Título', '');
    expect(side().getByRole('button', { name: /^Datos generales/ }).textContent).toContain(
      '✕ Falta 1 dato',
    );
    expect(side().getByText('1 dato obligatorio · 4 avisos')).toBeTruthy();
    showSection('Escenas');
    fireEvent.click(screen.getByRole('button', { name: 'Añadir una escena' }));
    expect(side().getByText('2 escenas · 2 sin lugar')).toBeTruthy();
    expect(side().getByRole('button', { name: /^Escenas/ }).textContent).toContain(
      '✕ Falta 1 dato',
    );
  });

  test('going to a section opens it, puts the focus on it and closes the one that was open', async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    await openWith(makeDossier());
    await ready();
    fireEvent.click(side().getByRole('button', { name: /^Escenas/ }));
    await waitFor(() => expect(document.activeElement).toBe(summaryOf('Escenas')));
    expect(scrollIntoView).toHaveBeenLastCalledWith({ block: 'start' });
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    expect(section('Escenas').open).toBe(true);
    expect(
      side()
        .getByRole('button', { name: /^Escenas/ })
        .getAttribute('aria-current'),
    ).toBe('true');
    expect(
      side()
        .getByRole('button', { name: /^Lugares/ })
        .getAttribute('aria-current'),
    ).toBeNull();
    fireEvent.click(chips().getByRole('button', { name: /^Lugares/ }));
    await waitFor(() => expect(section('Lugares').open).toBe(true));
    expect(section('Escenas').open).toBe(false);
    expect(document.activeElement).toBe(summaryOf('Lugares'));
  });

  test('«next» goes through what is pending, one by one, and starts again', async () => {
    await openWith(makeDossier());
    await ready();
    type('Premisa', '');
    const next = () =>
      fireEvent.click(side().getByRole('button', { name: 'Ir al siguiente pendiente' }));
    next();
    await waitFor(() => expect(document.activeElement).toBe(field('Premisa')));
    next();
    await waitFor(() => expect(section('Escenas').open).toBe(true));
    expect(document.activeElement).toBe(itemField('Escena 1: La entrada', 'Título'));
    next();
    await waitFor(() => expect(section('Lugares').open).toBe(true));
    next();
    next();
    await waitFor(() => expect(section('Encuentros').open).toBe(true));
    next();
    await waitFor(() => expect(document.activeElement).toBe(field('Premisa')));
  });
});

describe('item cards', () => {
  const side = () => within(screen.getByRole('navigation', { name: 'Índice' }));
  const heads = (name: string) => [
    ...section(name).querySelectorAll<HTMLElement>('.dossier-card-head'),
  ];
  const opened = (name: string) =>
    heads(name).map((head) => head.getAttribute('aria-expanded') === 'true');
  const two = () =>
    makeDossier({
      scenes: [
        {
          id: id(1),
          title: 'La entrada',
          summary: 'Un portón.',
          placeIds: [],
          npcIds: [],
          treasureIds: [],
        },
        {
          id: id(7),
          title: 'Segunda',
          summary: 'Otra.',
          placeIds: [],
          npcIds: [],
          treasureIds: [],
        },
      ],
    });

  test('every card starts shut, with its name, a line about it and its state', async () => {
    await openWith(two());
    await ready();
    showSection('Escenas');
    expect(opened('Escenas')).toEqual([false, false]);
    const [first, second] = heads('Escenas');
    expect(first!.textContent).toContain('La entrada');
    expect(first!.textContent).toContain('Lugar: ninguno · Mapa: no · Encuentros: 0');
    expect(first!.textContent).toContain('▲ 1 aviso');
    expect(second!.textContent).toContain('Segunda');
    typeIn('Escena 2: Segunda', 'Título', '');
    fireEvent.click(second!);
    expect(second!.textContent).toContain('Escena sin título');
    expect(second!.textContent).toContain('✕ Falta 1 dato');
    expect(section('Escenas').querySelector('fieldset')).toBeNull();
  });

  test('a new item opens with the focus on its first field, and the one open before shuts', async () => {
    await openWith(two());
    await ready();
    showSection('Escenas');
    fireEvent.click(heads('Escenas')[0]!);
    press('Añadir una escena');
    expect(opened('Escenas')).toEqual([false, false, true]);
    expect(document.activeElement).toBe(itemField('Escena 3', 'Título'));
  });

  test('«next» opens the card of what is pending and puts the focus on the field', async () => {
    await openWith(two());
    await ready();
    const next = () =>
      fireEvent.click(side().getByRole('button', { name: 'Ir al siguiente pendiente' }));
    next();
    await waitFor(() => expect(opened('Escenas')).toEqual([true, false]));
    expect(document.activeElement).toBe(itemField('Escena 1: La entrada', 'Título'));
    next();
    await waitFor(() => expect(opened('Escenas')).toEqual([false, true]));
    expect(document.activeElement).toBe(itemField('Escena 2: Segunda', 'Título'));
  });

  test('a save that is refused opens the card of the field to fix', async () => {
    await openWith(two());
    await ready();
    typeIn('Escena 2: Segunda', 'Título', '');
    fireEvent.click(heads('Escenas')[0]!);
    expect(opened('Escenas')).toEqual([true, false]);
    press('Guardar');
    await waitFor(() => expect(opened('Escenas')).toEqual([false, true]));
    expect(document.activeElement).toBe(itemField('Escena 2', 'Título'));
  });
});
