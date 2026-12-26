import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { describe, expect, test } from 'vitest';
import {
  type DossierRepository,
  NO_DOSSIER_VERSION,
} from '../../../src/application/campaign/dossier/DossierRepository';
import { createDossierDraftStore } from '../../../src/application/campaign/dossier/dossierDraftStore';
import { LOAD_ERROR } from '../../../src/application/compendium/messages';
import { browserStorage } from '../../../src/application/shared/storage';
import type { Dossier } from '../../../src/domain/campaign/dossier/Dossier';
import {
  compactDossier,
  MAX_DOSSIER_BYTES,
} from '../../../src/domain/campaign/dossier/parseDossier';
import { cardId } from '../../../src/ui/campaign/dossier/sections';
import {
  makeDossier as fixture,
  id,
  makeLinkedDossier,
} from '../../domain/campaign/dossier/dossierFixtures';
import { createFakeCompendium } from '../../fakes/fakeCompendium';
import { renderApp } from '../renderApp';
import {
  card,
  field,
  itemField,
  legacy,
  makeDossier,
  onTheDossierPage,
  open,
  openWith,
  pathOf,
  press,
  ready,
  type Seat,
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

describe('the links', () => {
  const POZO = id(2);
  const SALA = id(50);
  const withPlaces = () =>
    makeDossier({
      places: [
        ...makeDossier().places,
        { id: SALA, name: 'La sala', description: '', secret: '', mapId: null },
      ],
    });
  const encounter = () => card('Encuentro 1: Ratas');
  const search = () =>
    within(encounter()).getByRole('combobox', {
      name: 'Buscar enemigo del bestiario',
    }) as HTMLInputElement;
  const pickFoe = (text: string) => {
    fireEvent.input(search(), { target: { value: text } });
    fireEvent.keyDown(search(), { key: 'ArrowDown' });
    fireEvent.keyDown(search(), { key: 'Enter' });
  };
  const foeRow = (name: string) => within(encounter()).getByText(name).closest('li')!;
  const draftKeys = () => Object.keys(localStorage);
  const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
  const savedDossier = async (seated: Seat) => (await saved(seated))!.dossier!;

  test('an encounter picks the place of the dossier, or none', async () => {
    const seated = await openWith(withPlaces());
    await ready();
    showSection('Encuentros');
    const select = within(encounter()).getByLabelText('Lugar') as HTMLSelectElement;
    expect([...select.options].map((option) => option.textContent)).toEqual([
      'Sin lugar',
      'El pozo',
      'La sala',
    ]);
    expect(select.value).toBe('');
    fireEvent.change(select, { target: { value: SALA } });
    press('Guardar');
    await screen.findByText('Dosier guardado.');
    expect((await savedDossier(seated)).encounters[0]!.placeId).toBe(SALA);
    fireEvent.change(select, { target: { value: '' } });
    press('Guardar');
    await waitFor(async () =>
      expect((await savedDossier(seated)).encounters[0]!.placeId).toBeNull(),
    );
  });

  test('the enemies are searched in the bestiary, counted, and saved', async () => {
    const seated = await openWith(makeDossier());
    await ready();
    showSection('Encuentros');
    await within(encounter()).findByRole('combobox', { name: 'Buscar enemigo del bestiario' });
    pickFoe('gob');
    expect(within(foeRow('Goblin')).getByText('1')).toBeTruthy();
    expect(search().value).toBe('');
    pickFoe('gob');
    expect(within(foeRow('Goblin')).getByText('2')).toBeTruthy();
    fireEvent.click(within(foeRow('Goblin')).getByRole('button', { name: 'Añadir uno: Goblin' }));
    expect(within(foeRow('Goblin')).getByText('3')).toBeTruthy();
    fireEvent.click(within(foeRow('Goblin')).getByRole('button', { name: 'Quitar uno: Goblin' }));
    expect(within(foeRow('Goblin')).getByText('2')).toBeTruthy();
    fireEvent.input(screen.getByLabelText('Cómo se llama en el tablero: Goblin'), {
      target: { value: 'El mozo' },
    });
    pickFoe('band');
    expect(within(foeRow('Bandido')).getByText('1')).toBeTruthy();
    fireEvent.click(
      within(foeRow('Bandido')).getByRole('button', { name: 'Quitar Bandido de los enemigos' }),
    );
    expect(within(encounter()).queryByText('Bandido')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('Se ha quitado Bandido de los enemigos.');
    press('Guardar');
    await screen.findByText(/Dosier guardado/);
    expect((await savedDossier(seated)).encounters[0]!.foeList).toEqual([
      { monsterId: 'goblin', count: 2, name: 'El mozo' },
    ]);
  });

  test('the count stops at 1 and at 20, and says so when picking at the top', async () => {
    await openWith(makeDossier());
    await ready();
    showSection('Encuentros');
    await within(encounter()).findByRole('combobox', { name: 'Buscar enemigo del bestiario' });
    pickFoe('gob');
    const less = within(foeRow('Goblin')).getByRole('button', { name: 'Quitar uno: Goblin' });
    expect(less.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(less);
    expect(within(foeRow('Goblin')).getByText('1')).toBeTruthy();
    const more = within(foeRow('Goblin')).getByRole('button', { name: 'Añadir uno: Goblin' });
    for (let at = 0; at < 25; at++) fireEvent.click(more);
    expect(within(foeRow('Goblin')).getByText('20')).toBeTruthy();
    expect(more.getAttribute('aria-disabled')).toBe('true');
    pickFoe('gob');
    expect(screen.getByRole('status').textContent).toBe('Goblin ya está al máximo: 20.');
    expect(within(foeRow('Goblin')).getByText('20')).toBeTruthy();
  });

  test('a bestiary that does not open can be tried again', async () => {
    const compendium = createFakeCompendium();
    compendium.failNext('monsters', 2);
    const seated = await seat();
    await seated.dossiers.save(seated.id, makeDossier(), NO_DOSSIER_VERSION);
    await open(seated, seated.dossiers, { compendium });
    await ready();
    showSection('Encuentros');
    const alert = await within(encounter()).findByRole('alert');
    expect(alert.textContent).toContain(LOAD_ERROR);
    compendium.failNext('monsters', 0);
    fireEvent.click(within(alert).getByRole('button', { name: 'Reintentar' }));
    expect(
      await within(encounter()).findByRole('combobox', { name: 'Buscar enemigo del bestiario' }),
    ).toBeTruthy();
  });

  describe('who and what appears in a scene', () => {
    const inScene = () => within(card('Escena 1: La entrada'));
    const check = (name: string) => inScene().getByRole('checkbox', { name }) as HTMLInputElement;
    const openScenes = async (dossier: Dossier) => {
      const seated = await openWith(dossier);
      await ready();
      showSection('Escenas');
      return seated;
    };

    test('ticks and unticks a person and a treasure, and saves them', async () => {
      const seated = await openScenes(makeLinkedDossier());
      expect([check('Marta').checked, check('Pico de plata').checked]).toEqual([true, true]);
      fireEvent.click(check('Marta'));
      expect(check('Marta').checked).toBe(false);
      press('Guardar');
      await screen.findByText(/Dosier guardado/);
      expect((await savedDossier(seated)).scenes[0]).toMatchObject({
        npcIds: [],
        treasureIds: [id(5)],
      });
      fireEvent.click(check('Marta'));
      fireEvent.click(check('Pico de plata'));
      press('Guardar');
      await waitFor(async () =>
        expect((await savedDossier(seated)).scenes[0]).toMatchObject({
          npcIds: [id(3)],
          treasureIds: [],
        }),
      );
    });

    test('makes a person with a name and a role, already in the scene', async () => {
      const seated = await openScenes(makeDossier());
      fireEvent.click(inScene().getByRole('button', { name: 'Nuevo PNJ' }));
      expect(document.activeElement).toBe(inScene().getByLabelText('Nombre del PNJ nuevo'));
      fireEvent.click(inScene().getByRole('button', { name: 'Crear y añadir a la escena' }));
      expect(inScene().getByText('Ponle un nombre al PNJ para crearlo.')).toBeTruthy();
      fireEvent.input(inScene().getByLabelText('Nombre del PNJ nuevo'), {
        target: { value: ' Orin ' },
      });
      fireEvent.input(inScene().getByLabelText('Papel del PNJ nuevo'), {
        target: { value: 'Tabernero' },
      });
      fireEvent.keyDown(inScene().getByLabelText('Papel del PNJ nuevo'), { key: 'Enter' });
      await waitFor(() => expect(document.activeElement).toBe(check('Orin')));
      expect(check('Orin').checked).toBe(true);
      expect(screen.getByRole('status').textContent).toBe(
        'Se ha creado el PNJ Orin y aparece en la escena.',
      );
      press('Guardar');
      await screen.findByText(/Dosier guardado/);
      const saved = await savedDossier(seated);
      expect(saved.npcs[1]).toMatchObject({ name: 'Orin', role: 'Tabernero', secret: '' });
      expect(saved.scenes[0]!.npcIds).toEqual([saved.npcs[1]!.id]);
    });
  });

  describe('where a scene happens', () => {
    const scene = () => card('Escena 1: La entrada');
    const inScene = () => within(scene());
    const withPozoLinked = () =>
      makeDossier({ scenes: [{ ...makeDossier().scenes[0]!, placeIds: [POZO] }] });
    const placeCard = (name: string) => within(inScene().getByRole('group', { name }));

    test('warns that the scene has no place, and stops once one is picked', async () => {
      await openWith(withPlaces());
      await ready();
      showSection('Escenas');
      expect(inScene().getByText(/Esta escena no tiene lugar/)).toBeTruthy();
      fireEvent.change(inScene().getByLabelText('Elegir un lugar'), { target: { value: SALA } });
      fireEvent.click(inScene().getByRole('button', { name: 'Añadir a la escena' }));
      expect(inScene().queryByText(/Esta escena no tiene lugar/)).toBeNull();
      expect(screen.getByRole('status').textContent).toBe('Se ha añadido La sala a la escena.');
    });

    describe('coming back from the map of a place', () => {
      const SCENE = makeDossier().scenes[0]!.id;
      const LOFT = id(51);
      const twoPlaces = () => {
        const dossier = withPlaces();
        return {
          ...dossier,
          places: [...dossier.places, { ...dossier.places[0]!, id: LOFT, name: 'El desván' }],
          scenes: [{ ...dossier.scenes[0]!, placeIds: [POZO, SALA] }],
        };
      };
      const comeBack = (seated: Awaited<ReturnType<typeof openWith>>, key: string) => {
        renderApp(`${pathOf(seated.id)}?lugar=${key}`, {
          auth: seated.auth,
          campaigns: seated.campaigns,
          dossiers: seated.dossiers,
        });
      };
      const back = async (key: string) => {
        const seated = await openWith(twoPlaces());
        await ready();
        cleanup();
        comeBack(seated, key);
        await ready();
        return seated;
      };
      const mapBox = (key: string) => document.getElementById(`dossier-map-${key}`);

      test('opens its scene, with only that place open, and takes the focus to its map', async () => {
        const key = `${SCENE}-${SALA}`;
        await back(key);
        await waitFor(() => expect(document.activeElement).toBe(mapBox(key)));
        expect(section('Escenas').open).toBe(true);
        const open = [...document.querySelectorAll<HTMLDetailsElement>('.dossier-scene-place')];
        expect(
          open.map((place) => [place.querySelector('summary')!.textContent, place.open]),
        ).toEqual([
          ['El pozo', false],
          ['La sala', true],
        ]);
      });

      test('a place that is gone opens nothing', async () => {
        await back(id(999));
        type('Título', 'Otra');
        expect(section('Escenas').open).toBe(false);
        expect(section('Lugares').open).toBe(false);
      });

      test('waits for the answer about what was left unsaved, and looks for the place in it', async () => {
        const seated = await openWith(makeDossier({ places: [] }));
        await ready();
        showSection('Escenas');
        fireEvent.click(inScene().getByRole('button', { name: 'Crear lugar nuevo' }));
        fireEvent.input(inScene().getByLabelText('Nombre del lugar nuevo'), {
          target: { value: 'Cueva' },
        });
        fireEvent.click(inScene().getByRole('button', { name: 'Crear y añadir a la escena' }));
        const key = document.querySelector('.dossier-map')!.id.replace('dossier-map-', '');
        cleanup();
        comeBack(seated, key);
        await screen.findByRole('alertdialog');
        await act(async () => {});
        expect(section('Escenas').open).toBe(false);
        press('Recuperarlos');
        await waitFor(() => expect(document.activeElement).toBe(mapBox(key)));
        expect(section('Escenas').open).toBe(true);
      });
    });

    describe('the encounters of its places', () => {
      const encounter = (n: number, over: object = {}) => ({
        ...makeDossier().encounters[0]!,
        id: id(200 + n),
        title: `Pelea ${n}`,
        placeId: POZO,
        ...over,
      });
      const list = () => within(inScene().getByRole('group', { name: 'Encuentros en este lugar' }));
      const openScene = async (encounters: Dossier['encounters']) => {
        const seated = await openWith({ ...withPozoLinked(), encounters });
        await ready();
        showSection('Escenas');
        scene();
        return seated;
      };

      test('are listed with their foes, only the ones of that place, and lead to their card', async () => {
        await openScene([
          encounter(1, { placeId: null }),
          encounter(2),
          encounter(3, { foes: '' }),
          encounter(4, { foeList: [{ monsterId: 'goblin', count: 1 }] }),
          encounter(5, {
            foeList: [
              { monsterId: 'goblin', count: 2 },
              { monsterId: 'giant-rat', count: 3 },
            ],
          }),
        ]);
        showSection('Encuentros');
        typeIn('Encuentro 3: Pelea 3', 'Título', ' ');
        showSection('Escenas');
        expect(
          list()
            .getAllByRole('listitem')
            .map((item) => item.textContent),
        ).toEqual([
          'Encuentro 2: Pelea 23 ratas gigantes',
          'Encuentro 3: sin títuloSin enemigos',
          'Encuentro 4: Pelea 41 enemigo',
          'Encuentro 5: Pelea 55 enemigos',
        ]);
        fireEvent.click(list().getByRole('button', { name: 'Encuentro 3: sin título' }));
        expect(section('Encuentros').open).toBe(true);
        const head = document.querySelector(`#${cardId(id(203))}`)!;
        expect(document.activeElement).toBe(head);
        expect(head.getAttribute('aria-expanded')).toBe('true');
      });

      test('can be made there, without leaving the scene', async () => {
        const seated = await openScene([]);
        expect(list().getByText('Aquí no hay ningún encuentro.')).toBeTruthy();
        fireEvent.click(list().getByRole('button', { name: 'Añadir encuentro aquí' }));
        fireEvent.input(list().getByLabelText('Nombre del encuentro nuevo'), {
          target: { value: 'Emboscada' },
        });
        fireEvent.input(list().getByLabelText('Notas del encuentro nuevo'), {
          target: { value: 'Salen del agua.' },
        });
        fireEvent.click(list().getByRole('button', { name: 'Crear y añadir a la escena' }));
        await waitFor(() =>
          expect(document.activeElement).toBe(
            list().getByRole('button', { name: 'Encuentro 1: Emboscada' }),
          ),
        );
        expect(screen.getByRole('status').textContent).toBe(
          'Se ha creado el encuentro Emboscada en El pozo.',
        );
        press('Guardar');
        await screen.findByText(/Dosier guardado/);
        expect((await savedDossier(seated)).encounters).toMatchObject([
          { title: 'Emboscada', notes: 'Salen del agua.', placeId: POZO, foes: '', foeList: [] },
        ]);
      });
    });

    test('picks an existing place, shows its editor and keeps it when saved', async () => {
      const seated = await openWith(withPlaces());
      await ready();
      showSection('Escenas');
      const picker = inScene().getByLabelText('Elegir un lugar') as HTMLSelectElement;
      expect([...picker.options].map((option) => option.textContent)).toStrictEqual([
        'Un lugar que ya existe…',
        'El pozo',
        'La sala',
      ]);
      fireEvent.click(inScene().getByRole('button', { name: 'Añadir a la escena' }));
      expect(inScene().queryByRole('group', { name: /Lugar de la escena/ })).toBeNull();
      fireEvent.change(picker, { target: { value: SALA } });
      fireEvent.click(inScene().getByRole('button', { name: 'Añadir a la escena' }));
      const sala = placeCard('Lugar de la escena: La sala');
      expect(document.activeElement).toBe(sala.getByLabelText(/^Nombre/));
      expect(sala.getByText('Este lugar aún no tiene mapa.')).toBeTruthy();
      expect(inScene().queryByRole('option', { name: 'La sala' })).toBeNull();
      press('Guardar');
      await screen.findByText(/Dosier guardado/);
      expect((await savedDossier(seated)).scenes[0]!.placeIds).toEqual([SALA]);
    });

    test('creates a place with its name and description and links it in one step', async () => {
      const seated = await openWith(withPlaces());
      await ready();
      showSection('Escenas');
      fireEvent.click(inScene().getByRole('button', { name: 'Crear lugar nuevo' }));
      expect(document.activeElement).toBe(inScene().getByLabelText('Nombre del lugar nuevo'));
      fireEvent.click(inScene().getByRole('button', { name: 'Crear y añadir a la escena' }));
      expect(inScene().getByText('Ponle un nombre al lugar para crearlo.')).toBeTruthy();
      expect(document.activeElement).toBe(inScene().getByLabelText('Nombre del lugar nuevo'));
      fireEvent.input(inScene().getByLabelText('Nombre del lugar nuevo'), {
        target: { value: ' La cripta ' },
      });
      expect(inScene().queryByText('Ponle un nombre al lugar para crearlo.')).toBeNull();
      fireEvent.input(inScene().getByLabelText('Descripción del lugar nuevo'), {
        target: { value: 'Fría.' },
      });
      fireEvent.keyDown(inScene().getByLabelText('Nombre del lugar nuevo'), { key: 'a' });
      expect(inScene().queryByRole('group', { name: /Lugar de la escena/ })).toBeNull();
      fireEvent.keyDown(inScene().getByLabelText('Nombre del lugar nuevo'), { key: 'Enter' });
      const crypt = placeCard('Lugar de la escena: La cripta');
      expect((crypt.getByLabelText(/^Nombre/) as HTMLInputElement).value).toBe('La cripta');
      expect((crypt.getByLabelText(/^Descripción/) as HTMLTextAreaElement).value).toBe('Fría.');
      expect(document.activeElement).toBe(crypt.getByLabelText(/^Nombre/));
      expect(inScene().queryByLabelText('Nombre del lugar nuevo')).toBeNull();
      expect(screen.getByRole('status').textContent).toBe(
        'Se ha creado el lugar La cripta y se ha añadido a la escena.',
      );
      press('Guardar');
      await screen.findByText(/Dosier guardado/);
      const dossier = await savedDossier(seated);
      expect(dossier.places.map((place) => place.name)).toEqual([
        'El pozo',
        'La sala',
        'La cripta',
      ]);
      expect(dossier.scenes[0]!.placeIds).toEqual([dossier.places[2]!.id]);
    });

    test('takes a place out of the scene without deleting it', async () => {
      const seated = await openWith(withPozoLinked());
      await ready();
      showSection('Escenas');
      fireEvent.click(inScene().getByRole('button', { name: 'Quitar El pozo de la escena' }));
      expect(inScene().getByText(/Esta escena no tiene lugar/)).toBeTruthy();
      expect(document.activeElement).toBe(inScene().getByLabelText('Elegir un lugar'));
      expect(screen.getByRole('status').textContent).toBe(
        'Se ha quitado El pozo de la escena. El lugar sigue en el dosier.',
      );
      expect(inScene().getByRole('option', { name: 'El pozo' })).toBeTruthy();
      press('Guardar');
      await screen.findByText(/Dosier guardado/);
      const dossier = await savedDossier(seated);
      expect(dossier.places.map((place) => place.id)).toEqual([POZO]);
      expect(dossier.scenes[0]!.placeIds).toEqual([]);
    });

    test('a place edited in the scene is the same one in the section of places', async () => {
      await openWith(withPozoLinked());
      await ready();
      showSection('Escenas');
      fireEvent.input(placeCard('Lugar de la escena: El pozo').getByLabelText(/^Nombre/), {
        target: { value: 'El aljibe' },
      });
      showSection('Lugares');
      expect((itemField('Lugar 1: El aljibe', 'Nombre') as HTMLInputElement).value).toBe(
        'El aljibe',
      );
      expect(scene().isConnected).toBe(true);
      expect(inScene().getByRole('group', { name: 'Lugar de la escena: El aljibe' })).toBeTruthy();
    });

    test('says "Aparece en" in the places, and each name goes to its card', async () => {
      await openWith(
        makeDossier({
          scenes: [
            { ...makeDossier().scenes[0]!, placeIds: [POZO] },
            {
              id: id(60),
              title: 'La bajada',
              summary: '',
              placeIds: [POZO],
              npcIds: [],
              treasureIds: [],
            },
          ],
          encounters: [{ ...makeDossier().encounters[0]!, placeId: POZO }],
        }),
      );
      await ready();
      showSection('Lugares');
      const pozo = within(card('Lugar 1: El pozo'));
      expect(pozo.getByText('Aparece en:')).toBeTruthy();
      expect(
        pozo.getAllByRole('button', { name: /^(Escena|Encuentro) \d$/ }).map((b) => b.textContent),
      ).toEqual(['Escena 1', 'Escena 2', 'Encuentro 1']);
      fireEvent.click(pozo.getByRole('button', { name: 'Escena 2' }));
      const second = document.getElementById(cardId(id(60)))!;
      expect(second.getAttribute('aria-expanded')).toBe('true');
      expect(document.activeElement).toBe(second);
      expect(section('Escenas').open).toBe(true);
      fireEvent.click(pozo.getByRole('button', { name: 'Encuentro 1' }));
      expect(section('Encuentros').open).toBe(true);
      expect(
        document
          .getElementById(cardId(makeDossier().encounters[0]!.id))!
          .getAttribute('aria-expanded'),
      ).toBe('true');
    });

    test('a place that fails to save says why in its own fields, in the scene too', async () => {
      await openWith(withPozoLinked());
      await ready();
      showSection('Escenas');
      fireEvent.input(placeCard('Lugar de la escena: El pozo').getByLabelText(/^Nombre/), {
        target: { value: '' },
      });
      press('Guardar');
      await waitFor(() =>
        expect(
          placeCard('Lugar de la escena: Lugar 1').getByText(
            'Este campo no puede quedarse en blanco: escribe algo.',
          ),
        ).toBeTruthy(),
      );
    });
  });

  test('while saving, the links cannot be changed and nothing is announced', async () => {
    const seated = await seat();
    let finish: (value: number) => void = () => {};
    const dossiers = {
      ...seated.dossiers,
      save: () =>
        new Promise<never>(
          (resolve) => (finish = (value) => resolve({ ok: true, value } as never)),
        ),
    } as DossierRepository;
    await seated.dossiers.save(
      seated.id,
      makeDossier({
        places: withPlaces().places,
        encounters: [
          { ...makeDossier().encounters[0]!, foeList: [{ monsterId: 'goblin', count: 2 }] },
        ],
      }),
      NO_DOSSIER_VERSION,
    );
    await open(seated, dossiers);
    await ready();
    showSection('Encuentros');
    showSection('Escenas');
    await within(encounter()).findByRole('combobox', { name: 'Buscar enemigo del bestiario' });
    type('Título', 'Otro');
    press('Guardar');
    await screen.findByRole('button', { name: 'Guardando…' });
    const row = foeRow('Goblin');
    expect(search().disabled).toBe(true);
    for (const name of [
      'Quitar uno: Goblin',
      'Añadir uno: Goblin',
      'Quitar Goblin de los enemigos',
    ]) {
      const button = within(row).getByRole('button', { name });
      expect(button.getAttribute('aria-disabled')).toBe('true');
      fireEvent.click(button);
    }
    expect(within(row).getByText('2')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('');
    const scene = card('Escena 1: La entrada');
    expect((within(scene).getByLabelText('Elegir un lugar') as HTMLSelectElement).disabled).toBe(
      true,
    );
    expect(
      (within(scene).getByRole('button', { name: 'Crear lugar nuevo' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    await act(async () => finish(2));
  });

  describe('a place that is linked', () => {
    const linkedDossier = () =>
      makeDossier({
        scenes: [{ ...makeDossier().scenes[0]!, placeIds: [POZO] }],
        encounters: [
          { ...makeDossier().encounters[0]!, placeId: POZO },
          { ...makeDossier().encounters[0]!, id: id(60), title: 'Otra', placeId: POZO },
        ],
      });

    test('asks first, saying how many encounters and scenes point at it', async () => {
      await openWith(linkedDossier());
      await ready();
      showSection('Lugares');
      press('Quitar Lugar 1: El pozo');
      const bar = await screen.findByRole('alertdialog');
      expect(bar.textContent).toContain(
        'El lugar «El pozo» está enlazado con 2 encuentros y 1 escena.',
      );
      expect(field('Título').closest('form')!.hasAttribute('inert')).toBe(true);
      expect(screen.getAllByRole('group', { name: /^Lugar 1/ })).toHaveLength(1);
    });

    test('keeping it leaves everything as it was and returns to its button', async () => {
      await openWith(linkedDossier());
      await ready();
      showSection('Lugares');
      press('Quitar Lugar 1: El pozo');
      press('Conservarlo');
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(card('Lugar 1: El pozo')).toBeTruthy();
      await waitFor(() =>
        expect(document.activeElement).toBe(
          screen.getByRole('button', { name: 'Quitar Lugar 1: El pozo' }),
        ),
      );
      expect(saveOff()).toBe(true);
    });

    test('removing it takes the links away and keeps the texts', async () => {
      const seated = await openWith(linkedDossier());
      await ready();
      showSection('Lugares');
      press('Quitar Lugar 1: El pozo');
      press('Quitar el lugar');
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(screen.getByRole('status').textContent).toBe('Se ha quitado el lugar 1: El pozo.');
      press('Guardar');
      await screen.findByText('Dosier guardado.');
      const dossier = await savedDossier(seated);
      expect(dossier.places).toEqual([]);
      expect(dossier.scenes[0]!.placeIds).toEqual([]);
      expect(dossier.encounters.map((item) => item.placeId)).toEqual([null, null]);
      expect(dossier.encounters[0]!.notes).toBe('Al fondo de la mina');
    });
  });

  describe('on opening', () => {
    test('opening one that was linked writes no draft, so coming back asks nothing', async () => {
      const seated = await openWith(legacy());
      await ready();
      await settle();
      expect(draftKeys()).toEqual([]);
      cleanup();
      await open(seated);
      await ready();
      await settle();
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(draftKeys()).toEqual([]);
      expect(saveOff()).toBe(false);
    });

    test('a change on top of what was linked is kept as a draft, and undoing it clears it', async () => {
      await openWith(fixture());
      await ready();
      type('Título', 'Otro');
      await waitFor(() => expect(draftKeys()).toHaveLength(1));
      type('Título', 'La mina perdida');
      await waitFor(() => expect(draftKeys()).toEqual([]));
    });

    test('links to places that were gone are said to be taken out, and the dossier is not linked again', async () => {
      const seated = await openWith(makeDossier());
      const dangling = JSON.parse(JSON.stringify(legacy()));
      dangling.encounters[0].placeId = id(77);
      seated.dossierStore.corrupt(seated.id, dangling);
      cleanup();
      await open(seated);
      await ready();
      expect(
        screen.getByText(
          'Se ha quitado 1 enlace a algo que ya no está en el dosier (encuentro «Ratas»). Se guardará con tu próximo cambio.',
        ),
      ).toBeTruthy();
      expect(screen.queryByText(/Hemos enlazado/)).toBeNull();
      showSection('Encuentros');
      expect((within(encounter()).getByLabelText('Lugar') as HTMLSelectElement).value).toBe('');
    });

    test('a dossier of the old kind is linked by its texts, says so and asks to save', async () => {
      const seated = await openWith(legacy());
      await ready();
      expect(
        screen.getByText(
          'Hemos enlazado 1 encuentro con sus enemigos a partir del texto. Revisa y guarda.',
        ),
      ).toBeTruthy();
      expect(saveOff()).toBe(false);
      press('Guardar');
      await screen.findByText('Dosier guardado.');
      expect(screen.queryByText(/Hemos enlazado/)).toBeNull();
      expect((await savedDossier(seated)).encounters[0]!.foeList).toEqual([
        { monsterId: 'goblin', count: 3 },
      ]);
    });

    test('a dossier that would not fit once linked says why it was not', async () => {
      const room = (notes: string) =>
        legacy({
          treasures: Array.from({ length: 23 }, (_, at) => ({
            id: id(300 + at),
            name: 'T',
            where: '',
            notes: at === 0 ? notes : 'x'.repeat(990),
          })),
        });
      const bytes = (dossier: Dossier) =>
        new TextEncoder().encode(JSON.stringify(compactDossier(dossier))).length;
      const target = MAX_DOSSIER_BYTES - 5;
      const excess = bytes(room('x'.repeat(1000))) - target;
      const dossier = room('x'.repeat(1000 - excess));
      expect(bytes(dossier)).toBe(target);
      const seated = await seat();
      await seated.dossiers.save(seated.id, dossier, NO_DOSSIER_VERSION);
      await open(seated);
      await ready();
      expect(screen.getByText(/pasaría de 24 KB/)).toBeTruthy();
      expect(saveOff()).toBe(true);
    }, 20000);
  });

  describe('on saving', () => {
    test('says which links to places that no longer exist were dropped', async () => {
      const seated = await openWith(makeDossier());
      const dangling = makeDossier({
        encounters: [{ ...makeDossier().encounters[0]!, placeId: id(77) }],
        scenes: [{ ...makeDossier().scenes[0]!, placeIds: [id(77), POZO] }],
      });
      createDossierDraftStore(browserStorage(), USER).save(seated.id, {
        dossier: dangling,
        baseVersion: 1,
      });
      cleanup();
      await open(seated);
      await screen.findByRole('alertdialog');
      press('Recuperarlos');
      press('Guardar');
      expect(
        await screen.findByText(
          'Dosier guardado. Se han quitado 2 enlaces a cosas que ya no están en el dosier (encuentro «Ratas»; escena «La entrada»).',
        ),
      ).toBeTruthy();
      const dossier = await savedDossier(seated);
      expect(dossier.encounters[0]!.placeId).toBeNull();
      expect(dossier.scenes[0]!.placeIds).toEqual([POZO]);
    });
  });

  describe('the size of the dossier', () => {
    const heavy = (notes: number) =>
      makeDossier({
        treasures: Array.from({ length: 20 }, (_, at) => ({
          id: id(300 + at),
          name: 'T',
          where: '',
          notes: 'x'.repeat(notes),
        })),
      });

    test('is told from 80 % of the limit on', async () => {
      await openWith(heavy(1000));
      await ready();
      expect(
        screen.getByText(/^El dosier ocupa \d+,\d de 24 KB: te queda poco margen\.$/),
      ).toBeTruthy();
    });
  });
});
