import { act, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { MAP_LIMIT, type MapRepository } from '../../../src/application/board/MapRepository';
import { mapErrorMessage } from '../../../src/application/board/messages';
import type {
  CampaignSeats,
  Seat as TableSeat,
} from '../../../src/application/campaign/CampaignSeats';
import type {
  CampaignWriter,
  DraftRequest,
  GeneratedMap,
  MapDraftRequest,
  WriterResult,
} from '../../../src/application/campaign/dossier/CampaignWriter';
import { NO_DOSSIER_VERSION } from '../../../src/application/campaign/dossier/DossierRepository';
import {
  MAP_WORKING_MESSAGE,
  MAP_WORKING_NOTE,
  mapWriterErrorMessage,
  WORKING_MESSAGE,
  WORKING_NOTE,
  writerErrorMessage,
} from '../../../src/application/campaign/dossier/writerMessages';
import type { CharacterRepository } from '../../../src/application/character/CharacterRepository';
import type { Dossier } from '../../../src/domain/campaign/dossier/Dossier';
import { CANCELLED_MESSAGE } from '../../../src/ui/campaign/dossier/useMapGeneration';
import { mapOf } from '../../application/board/generated/generatedMapFixtures';
import { id } from '../../domain/campaign/dossier/dossierFixtures';
import { createFakeMapStore } from '../../fakes/fakeMaps';
import type { renderApp } from '../renderApp';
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
  saved,
  saveOff,
  seat,
  showSection,
  type,
  typeIn,
  USER,
} from './dossierPageHarness';

onTheDossierPage();

describe('asking the AI', () => {
  type Pending = { request: DraftRequest; answer(result: WriterResult<Dossier>): void };

  function manualWriter() {
    const pending: Pending[] = [];
    const writer: CampaignWriter = {
      draft: (request) =>
        new Promise((resolve) => {
          pending.push({ request, answer: resolve });
        }),
      draftMap: () => Promise.reject(new Error('the dossier panel never asks for a map')),
      draftTown: () => Promise.reject(new Error('nor for the people of a place')),
    };
    return { writer, pending };
  }

  const tableSeat = (position: number, characterId: string | null): TableSeat => ({
    id: `seat-${position}`,
    controller: 'player',
    position,
    userId: null,
    displayName: null,
    characters: characterId ? [{ id: characterId, name: characterId, principal: true }] : [],
    isMe: false,
  });

  const seatsOf = (...list: TableSeat[]) =>
    ({ list: async () => ({ ok: true, value: list }) }) as unknown as CampaignSeats;

  const charactersOf = (...levels: number[]) =>
    ({
      list: async () => ({
        ok: true,
        value: {
          characters: levels.map((level, index) => ({
            id: `ch-${index}`,
            classes: [{ classId: 'fighter', level }],
          })),
          unreadableIds: [],
        },
      }),
    }) as unknown as CharacterRepository;

  const asking = async (more: Parameters<typeof renderApp>[1] = {}) => {
    const seated = await seat();
    await open(seated, seated.dossiers, more);
    fireEvent.click(await screen.findByRole('button', { name: 'Que lo prepare la IA' }));
    await screen.findByLabelText('Jugadores');
    return seated;
  };

  const answer = (call: Pending, result: WriterResult<Dossier>) =>
    act(async () => {
      call.answer(result);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

  const request = () => screen.getByLabelText('Tu petición') as HTMLTextAreaElement;
  const level = (n: number) => screen.getByLabelText(`Nivel del jugador ${n}`) as HTMLInputElement;
  const ask = (text = 'Una aventura corta en un pantano') => {
    fireEvent.input(request(), { target: { value: text } });
    fireEvent.click(screen.getByRole('button', { name: 'Preparar el dosier' }));
  };

  test('opens a panel with the focus on its heading, and cancelling gives the focus back', async () => {
    await openWith(null);
    const button = await screen.findByRole('button', { name: 'Que lo prepare la IA' });
    fireEvent.click(button);
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { level: 3, name: 'Que lo prepare la IA' }),
    );
    expect(button.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('heading', { name: 'Que lo prepare la IA' })).toBeNull();
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  test('limits the request to 500 characters and starts with one player of level 1', async () => {
    await asking();
    expect(request().maxLength).toBe(500);
    expect((screen.getByLabelText('Jugadores') as HTMLInputElement).value).toBe('1');
    expect(level(1).value).toBe('1');
    expect(screen.queryByLabelText('Nivel del jugador 2')).toBeNull();
    fireEvent.input(request(), { target: { value: 'Pantano' } });
    expect(screen.getByText('Hasta 500 caracteres. Lleva 7.')).toBeTruthy();
  });

  test('starts with the seats of the table and the levels of the characters that can be read', async () => {
    await asking({
      seats: seatsOf(tableSeat(1, 'ch-0'), tableSeat(2, null), tableSeat(3, 'otro')),
      characters: charactersOf(4),
    });
    expect((screen.getByLabelText('Jugadores') as HTMLInputElement).value).toBe('3');
    expect([1, 2, 3].map((n) => level(n).value)).toEqual(['4', '1', '1']);
  });

  test('changing the number of players changes the levels to fill in', async () => {
    await asking();
    fireEvent.input(level(1), { target: { value: '3' } });
    fireEvent.input(screen.getByLabelText('Jugadores'), { target: { value: '3' } });
    expect([1, 2, 3].map((n) => level(n).value)).toEqual(['3', '3', '3']);
    fireEvent.input(screen.getByLabelText('Jugadores'), { target: { value: '1' } });
    expect(screen.queryByLabelText('Nivel del jugador 2')).toBeNull();
  });

  test('a blank request is not sent and the focus goes to it', async () => {
    const { writer, pending } = manualWriter();
    await asking({ writer });
    fireEvent.click(screen.getByRole('button', { name: 'Preparar el dosier' }));
    expect(screen.getByText('Cuéntale al máster qué aventura quieres.')).toBeTruthy();
    expect(request().getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(request());
    expect(pending).toHaveLength(0);
    fireEvent.input(request(), { target: { value: 'a' } });
    expect(screen.queryByText('Cuéntale al máster qué aventura quieres.')).toBeNull();
    expect(request().getAttribute('aria-invalid')).toBeNull();
  });

  test('sends the campaign, the request and the party', async () => {
    const { writer, pending } = manualWriter();
    const seated = await asking({ writer, seats: seatsOf(tableSeat(1, null), tableSeat(2, null)) });
    ask('  Una mina  ');
    expect(pending.map((call) => call.request)).toEqual([
      { campaignId: seated.id, request: 'Una mina', players: { count: 2, levels: [1, 1] } },
    ]);
  });

  describe('while it works', () => {
    test('says so, keeps the focus on the button and does not ask twice', async () => {
      const { writer, pending } = manualWriter();
      await asking({ writer });
      const button = screen.getByRole('button', { name: 'Preparar el dosier' });
      button.focus();
      ask();
      expect(screen.getByRole('status').textContent).toBe(WORKING_MESSAGE);
      expect(screen.getByText(WORKING_NOTE)).toBeTruthy();
      expect(button.textContent).toBe('Preparando…');
      expect(button.getAttribute('aria-disabled')).toBe('true');
      expect(document.activeElement).toBe(button);
      expect(request().readOnly).toBe(true);
      fireEvent.click(button);
      fireEvent.click(
        screen.getByRole('button', { name: 'Misterio en un monasterio en la nieve' }),
      );
      expect(request().value).toBe('Una aventura corta en un pantano');
      expect(pending).toHaveLength(1);
    });

    test('cancelling the wait drops the answer, says what it cannot stop and lets ask again', async () => {
      const { writer, pending } = manualWriter();
      await asking({ writer });
      ask();
      const cancel = screen.getByRole('button', { name: 'Cancelar la espera' });
      cancel.focus();
      fireEvent.click(cancel);
      expect(document.activeElement).toBe(cancel);
      expect(screen.getByRole('status').textContent).toBe(
        'Has cancelado la espera. La IA puede seguir trabajando en el servidor, y su respuesta se descarta.',
      );
      expect(screen.getByRole('button', { name: 'Preparar el dosier' })).toBeTruthy();
      await answer(pending[0]!, { ok: true, value: makeDossier({ title: 'Tarde' }) });
      expect(screen.queryByLabelText('Título')).toBeNull();
      expect(screen.getByRole('heading', { name: 'Que lo prepare la IA' })).toBeTruthy();
      expect(screen.queryByRole('alert')).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: 'Preparar el dosier' }));
      expect(pending).toHaveLength(2);
      expect(screen.getByRole('status').textContent).toBe(WORKING_MESSAGE);
    });
  });

  describe('the answer', () => {
    test('opens in the editor without saving, announced and with the focus on the title', async () => {
      const { writer, pending } = manualWriter();
      const seated = await asking({ writer });
      ask();
      await answer(pending[0]!, { ok: true, value: makeDossier({ title: 'La ciénaga' }) });
      expect(screen.queryByRole('heading', { name: 'Aún no hay dosier' })).toBeNull();
      expect(field('Título').value).toBe('La ciénaga');
      expect(document.activeElement).toBe(field('Título'));
      expect(screen.getByRole('status').textContent).toBe(
        'El máster ha preparado el dosier: revísalo y guarda cuando quieras.',
      );
      expect(screen.getByText('Tienes cambios sin guardar.')).toBeTruthy();
      expect(await saved(seated)).toBeNull();
    });

    test('a dossier it writes is linked by its texts, says so, and saves the links', async () => {
      const { writer, pending } = manualWriter();
      const seated = await asking({ writer });
      ask();
      const drafted = legacy();
      await answer(pending[0]!, {
        ok: true,
        value: { ...drafted, encounters: [{ ...drafted.encounters[0]!, placeId: id(2) }] },
      });
      expect(
        screen.getByText(
          'Hemos enlazado 1 encuentro con sus enemigos a partir del texto. Revisa y guarda.',
        ),
      ).toBeTruthy();
      press('Guardar');
      await screen.findByText('Dosier guardado.');
      expect((await saved(seated))!.dossier!.encounters[0]).toMatchObject({
        placeId: id(2),
        foeList: [{ monsterId: 'goblin', count: 3 }],
      });
    });
  });

  describe('when it fails', () => {
    test.each([
      [{ ok: false, error: 'out_of_budget', scope: 'monthly' }],
      [{ ok: false, error: 'network' }],
    ] as const)('says it in Spanish and stays on the panel: %j', async (failure) => {
      const { writer, pending } = manualWriter();
      await asking({ writer });
      const button = screen.getByRole('button', { name: 'Preparar el dosier' });
      button.focus();
      ask();
      await answer(pending[0]!, failure);
      expect(screen.getByRole('alert').textContent).toBe(writerErrorMessage(failure));
      expect(screen.getByRole('button', { name: 'Preparar el dosier' })).toBe(button);
      expect(button.getAttribute('aria-disabled')).toBeNull();
      expect(document.activeElement).toBe(button);
      expect(request().value).toBe('Una aventura corta en un pantano');
    });
  });

  describe('to complete a dossier that is begun', () => {
    const begun = (): Dossier => ({ ...makeDossier(), hook: '' });
    const complete = () => screen.getByRole('button', { name: 'Completar con la IA' });
    const send = () => fireEvent.click(screen.getByRole('button', { name: 'Completar el dosier' }));

    const completing = async (dossier = begun(), options = {}) => {
      const { writer, pending } = manualWriter();
      const seated = await seat();
      await seated.dossiers.save(seated.id, dossier, NO_DOSSIER_VERSION);
      await open(seated, seated.dossiers, { writer, ...options });
      await ready();
      fireEvent.click(complete());
      await screen.findByLabelText('Jugadores');
      return { seated, pending };
    };

    const reply = (call: Pending, over: Partial<Dossier> = {}) =>
      answer(call, { ok: true, value: { ...makeDossier(), ...over } });

    test('opens its own panel, without ideas, and cancelling gives the focus back', async () => {
      await completing();
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { level: 3, name: 'Completar con la IA' }),
      );
      expect(complete().getAttribute('aria-expanded')).toBe('true');
      expect(screen.queryByText('¿Sin ideas? Prueba con una:')).toBeNull();
      expect(
        screen.getByLabelText('Tu petición (opcional)').getAttribute('aria-required'),
      ).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
      expect(screen.queryByRole('heading', { name: 'Completar con la IA' })).toBeNull();
      expect(document.activeElement).toBe(complete());
      expect(complete().getAttribute('aria-expanded')).toBe('false');
    });

    test('sends the dossier as it is on the screen, with no need of a request', async () => {
      const { seated, pending } = await completing();
      type('Título', 'La mina abierta');
      send();
      expect(screen.getByRole('button', { name: 'Completando…' })).toBeTruthy();
      expect(pending.map((call) => call.request)).toEqual([
        {
          campaignId: seated.id,
          request: '',
          players: { count: 1, levels: [1] },
          dossier: { ...begun(), title: 'La mina abierta' },
        },
      ]);
    });

    test('puts what was missing in the form, without saving, and says how much', async () => {
      const { seated, pending } = await completing();
      send();
      screen.getByRole('button', { name: 'Completando…' }).focus();
      await reply(pending[0]!, { title: 'Otro', hook: 'Alguien la ha abierto.' });
      expect(field('Título').value).toBe('La mina perdida');
      expect(screen.getByDisplayValue('Alguien la ha abierto.')).toBeTruthy();
      expect(screen.getByRole('status').textContent).toBe(
        'La IA ha rellenado 1 hueco: revísalo y guarda cuando quieras.',
      );
      expect(screen.queryByRole('heading', { name: 'Completar con la IA' })).toBeNull();
      expect(document.activeElement).toBe(complete());
      expect((await saved(seated))!.version).toBe(1);
    });

    test('keeps what is written while it works, and leaves the focus there', async () => {
      const { pending } = await completing();
      send();
      type('Título', 'Mío');
      field('Título').focus();
      await reply(pending[0]!);
      expect(field('Título').value).toBe('Mío');
      expect(document.activeElement).toBe(field('Título'));
      expect(screen.getByDisplayValue(makeDossier().hook)).toBeTruthy();
    });

    test('links the creatures of the encounters it adds to the bestiary', async () => {
      const { seated, pending } = await completing(makeDossier());
      send();
      const added = { ...makeDossier().encounters[0]!, id: id(44), foes: '2 × Goblin' };
      await reply(pending[0]!, { encounters: [...makeDossier().encounters, added] });
      press('Guardar');
      await screen.findByText('Dosier guardado.');
      expect((await saved(seated))!.dossier!.encounters[1]!.foeList).toEqual([
        { monsterId: 'goblin', count: 2 },
      ]);
    });

    test('does not ask while something written cannot be sent', async () => {
      const { pending } = await completing();
      type('Título', 'a'.repeat(81));
      send();
      expect(screen.getByRole('alert').textContent).toBe(
        'Corrige esto antes de pedírselo a la IA: Este texto no cabe: como mucho 80 caracteres.',
      );
      expect(pending).toEqual([]);
    });

    test('an answer that comes during a save waits for it, and neither is lost', async () => {
      const { writer, pending } = manualWriter();
      const seated = await seat();
      await seated.dossiers.save(seated.id, makeDossier(), NO_DOSSIER_VERSION);
      let finish = () => {};
      const slow: typeof seated.dossiers = {
        ...seated.dossiers,
        save: async (...args) => {
          await new Promise<void>((resolve) => {
            finish = resolve;
          });
          return seated.dossiers.save(...args);
        },
      };
      await open(seated, slow, { writer });
      await ready();
      type('Título', 'Mío');
      fireEvent.click(complete());
      await screen.findByLabelText('Jugadores');
      send();
      press('Guardar');
      const npc = { ...makeDossier().npcs[0]!, id: id(45), name: 'Olmo' };
      await reply(pending[0]!, { npcs: [...makeDossier().npcs, npc] });
      expect(screen.queryByText(/La IA ha añadido/)).toBeNull();
      await act(async () => finish());
      expect(
        await screen.findByText('La IA ha añadido 1 elemento: revísalo y guarda cuando quieras.'),
      ).toBeTruthy();
      expect((await saved(seated))!.dossier!.title).toBe('Mío');
      expect(field('Título').value).toBe('Mío');
      expect(screen.getByText('Tienes cambios sin guardar.')).toBeTruthy();
    });
  });
});

describe('drawing the map of a place', () => {
  type PendingMap = { request: MapDraftRequest; answer(result: WriterResult<GeneratedMap>): void };

  function mapWriter() {
    const pending: PendingMap[] = [];
    const writer: CampaignWriter = {
      draft: () => Promise.reject(new Error('a place never asks for a dossier')),
      draftTown: () => Promise.reject(new Error('nobody asks for the people of a place')),
      draftMap: (request) =>
        new Promise((resolve) => {
          pending.push({ request, answer: resolve });
        }),
    };
    return { writer, pending };
  }

  const PLACE = 'Lugar 1: El pozo';

  async function drawing(
    dossier: Dossier = makeDossier(),
    more: Parameters<typeof renderApp>[1] = {},
  ) {
    const { writer, pending } = mapWriter();
    const seated = await seat();
    await seated.dossiers.save(seated.id, dossier, NO_DOSSIER_VERSION);
    await open(seated, seated.dossiers, { writer, ...more });
    await ready();
    showSection('Lugares');
    return { seated, pending };
  }

  const draw = () => {
    card(PLACE);
    return screen.getByRole('button', { name: `Generar mapa de ${PLACE}` });
  };
  const answerFirst = async (pending: PendingMap[], result: WriterResult<GeneratedMap>) => {
    await waitFor(() => expect(pending.length).toBeGreaterThan(0));
    await answerMap(pending[0] as PendingMap, result);
  };
  const answerMap = (call: PendingMap, result: WriterResult<GeneratedMap>) =>
    act(async () => {
      call.answer(result);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

  test('asks for the name and the description of the place as written now, never its secret', async () => {
    const { pending } = await drawing();
    typeIn(PLACE, 'Descripción', 'Hondo\ny frío.');
    fireEvent.click(draw());
    await waitFor(() => expect(pending).toHaveLength(1));
    expect(pending.map((call) => call.request)).toStrictEqual([
      {
        campaignId: expect.any(String),
        request: 'El pozo: Hondo y frío.',
        secrets: false,
        arriving: false,
      },
    ]);
    expect(JSON.stringify(pending)).not.toContain('Hay un pasaje');
  });

  test('says that the master is drawing, shows the note and a way to stop waiting, and does not ask twice', async () => {
    const { pending } = await drawing();
    fireEvent.click(draw());
    expect(await screen.findByText(MAP_WORKING_MESSAGE)).toBeTruthy();
    expect(screen.getByText(MAP_WORKING_NOTE)).toBeTruthy();
    expect(draw().textContent).toBe('Dibujando…');
    expect(draw().getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(draw());
    expect(pending).toHaveLength(1);
  });

  test('keeps the map in the library, links it to the place and stays on the dossier', async () => {
    const maps = createFakeMapStore().as(USER);
    const { seated, pending } = await drawing(makeDossier(), { maps });
    fireEvent.click(draw());
    await answerFirst(pending, { ok: true, value: mapOf() });
    const group = card(PLACE);
    expect(await within(group).findByText('Cripta del pantano')).toBeTruthy();
    const listed = await maps.list();
    expect(listed.ok && listed.value.maps.map((map) => map.name)).toStrictEqual([
      'Cripta del pantano',
    ]);
    expect(location.pathname).toContain('/dosier');
    expect(
      within(group)
        .getByRole('link', { name: `Abrir en el editor el mapa de ${PLACE}` })
        .getAttribute('href'),
    ).toBe(
      `/bedian/mapas/${listed.ok && listed.value.maps[0]?.id}?dosier=${seated.id}&lugar=${makeDossier().places[0]!.id}`,
    );
    expect(within(group).queryByRole('button', { name: /^Generar mapa/ })).toBeNull();
    expect(screen.getByRole('status').textContent).toBe(
      'Se ha creado el mapa «Cripta del pantano» en tu mapoteca y se ha enlazado al lugar. Guarda el dosier para conservar el enlace.',
    );
    expect(document.activeElement).toBe(
      within(group).getByRole('link', { name: /^Abrir en el editor/ }),
    );
    expect(saveOff()).toBe(false);
    expect(localStorage.getItem('bedian.mapDraft.v1.user-ana@example.com')).toBeNull();
  });

  test('draws the map from inside the scene and shows it in both places', async () => {
    const maps = createFakeMapStore().as(USER);
    const linked = makeDossier({
      scenes: [{ ...makeDossier().scenes[0]!, placeIds: [id(2)], npcIds: [], treasureIds: [] }],
    });
    const { pending } = await drawing(linked, { maps });
    showSection('Escenas');
    const inScene = within(card('Escena 1: La entrada'));
    fireEvent.click(inScene.getByRole('button', { name: `Generar mapa de ${PLACE}` }));
    await answerFirst(pending, { ok: true, value: mapOf() });
    const open = await inScene.findByRole('link', {
      name: `Abrir en el editor el mapa de ${PLACE}`,
    });
    expect(document.activeElement).toBe(open);
    const here = within(card(PLACE));
    expect(
      await here.findByRole('link', { name: `Abrir en el editor el mapa de ${PLACE}` }),
    ).toBeTruthy();
    expect(here.getAllByText('Cripta del pantano')).toHaveLength(1);
    fireEvent.click(inScene.getByRole('button', { name: `Quitar el mapa de ${PLACE}` }));
    expect(document.activeElement).toBe(inScene.getByRole('button', { name: /^Elegir mapa para/ }));
    expect(here.getByText('Este lugar aún no tiene mapa.')).toBeTruthy();
  });

  test('the link is saved with the dossier, and the map is the one in the library', async () => {
    const maps = createFakeMapStore().as(USER);
    const { seated, pending } = await drawing(makeDossier(), { maps });
    fireEvent.click(draw());
    await answerFirst(pending, { ok: true, value: mapOf() });
    await screen.findByText('Cripta del pantano');
    press('Guardar');
    await screen.findByText('Dosier guardado.');
    const listed = await maps.list();
    const mapId = listed.ok ? listed.value.maps[0]?.id : null;
    expect((await saved(seated))?.dossier?.places[0]?.mapId).toBe(mapId);
  });

  test('a library that is full is told before the AI is asked', async () => {
    const maps = createFakeMapStore().as(USER);
    for (let n = 0; n < MAP_LIMIT; n++) {
      await maps.create({
        id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
        name: `Mapa ${n}`,
        map: blankMap(5, 5),
      });
    }
    const { pending } = await drawing(makeDossier(), { maps });
    fireEvent.click(draw());
    expect((await screen.findByRole('alert')).textContent).toBe(mapErrorMessage('too_many'));
    expect(pending).toHaveLength(0);
    expect(draw().textContent).toBe('Generar mapa');
  });

  test('a map that could not be kept is tried again without asking the AI again', async () => {
    const store = createFakeMapStore().as(USER);
    let refuse = true;
    const maps = {
      ...store,
      create: (draft: Parameters<MapRepository['create']>[0]) =>
        refuse ? Promise.resolve({ ok: false, error: 'network' } as const) : store.create(draft),
    } as MapRepository;
    const { pending } = await drawing(makeDossier(), { maps });
    fireEvent.click(draw());
    await answerFirst(pending, { ok: true, value: mapOf() });
    expect((await screen.findByRole('alert')).textContent).toContain(
      'El mapa de «El pozo» está dibujado, pero no se ha guardado.',
    );
    expect(draw().getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(draw());
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Hay un mapa dibujado sin guardar: reintenta guardarlo o descártalo antes de generar otro.',
    );
    expect(pending).toHaveLength(1);
    refuse = false;
    press('Reintentar guardar el mapa');
    expect(await screen.findByText('Cripta del pantano')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reintentar guardar el mapa' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(pending).toHaveLength(1);
  });

  test('a place that is gone when the map arrives leaves the map in the library and says so', async () => {
    const maps = createFakeMapStore().as(USER);
    const { pending } = await drawing(makeDossier(), { maps });
    fireEvent.click(draw());
    await waitFor(() => expect(pending).toHaveLength(1));
    press(`Quitar ${PLACE}`);
    await answerFirst(pending, { ok: true, value: mapOf() });
    expect(
      await screen.findByText(
        'El mapa «Cripta del pantano» se ha guardado en tu mapoteca, pero el lugar ya no está en el dosier: queda sin enlazar.',
      ),
    ).toBeTruthy();
    const listed = await maps.list();
    expect(listed.ok && listed.value.maps).toHaveLength(1);
    expect(screen.queryByText('Lugar 1')).toBeNull();
  });

  test('the save waits while a map is being drawn, and says so', async () => {
    const { seated, pending } = await drawing();
    typeIn(PLACE, 'Descripción', 'Hondo y frío.');
    fireEvent.click(draw());
    await screen.findByText(MAP_WORKING_MESSAGE);
    press('Guardar');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'El máster aún está dibujando un mapa: espera a que termine, o cancela la espera, para guardar.',
    );
    expect((await saved(seated))?.dossier?.places[0]?.description).toBe('Hondo.');
    expect(pending).toHaveLength(1);
  });

  test('a failure is told in an alert and the place can be tried again', async () => {
    const failure = { ok: false, error: 'out_of_budget', scope: 'monthly' } as const;
    const { pending } = await drawing();
    fireEvent.click(draw());
    await answerFirst(pending, failure);
    expect((await screen.findByRole('alert')).textContent).toBe(mapWriterErrorMessage(failure));
    expect(draw().textContent).toBe('Generar mapa');
    expect(draw().getAttribute('aria-disabled')).toBeNull();
    expect(location.pathname).toBe(pathOf(location.pathname.split('/')[3] as string));
    fireEvent.click(draw());
    await waitFor(() => expect(pending).toHaveLength(2));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('cancelling the wait frees the button, says so, and drops the answer when it comes', async () => {
    const { pending } = await drawing();
    fireEvent.click(draw());
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar la espera' }));
    expect(screen.getByText(CANCELLED_MESSAGE)).toBeTruthy();
    expect(screen.queryByText(MAP_WORKING_MESSAGE)).toBeNull();
    expect(draw().textContent).toBe('Generar mapa');
    await answerFirst(pending, { ok: true, value: mapOf() });
    expect(location.pathname).toContain('/dosier');
    expect(localStorage.length).toBe(0);
    expect(screen.queryByText('Cripta del pantano')).toBeNull();
  });

  test('a place with neither name nor description is not sent, and the focus goes to its name', async () => {
    const { pending } = await drawing();
    typeIn(PLACE, 'Nombre', '');
    typeIn('Lugar 1', 'Descripción', '');
    fireEvent.click(screen.getByRole('button', { name: /^Generar mapa de/ }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Ponle un nombre o una descripción al lugar antes de pedir su mapa.',
    );
    expect(pending).toHaveLength(0);
    expect(document.activeElement).toBe(itemField('Lugar 1', 'Nombre'));
  });
});
