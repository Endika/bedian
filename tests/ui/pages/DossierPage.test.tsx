import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { UNCONFIGURED_MESSAGE, UNKNOWN_MESSAGE } from '../../../src/application/auth/messages';
import { boardErrorMessage } from '../../../src/application/board/boardMessages';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import {
  WENT_TO_BOARD_MESSAGE,
  WENT_TO_NEW_BOARD_MESSAGE,
} from '../../../src/application/board/goToPlace';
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
import {
  type DossierRepository,
  NO_DOSSIER_VERSION,
} from '../../../src/application/campaign/dossier/DossierRepository';
import {
  createDossierDraftStore,
  dossierDraftPrefix,
} from '../../../src/application/campaign/dossier/dossierDraftStore';
import { emptyDossier } from '../../../src/application/campaign/dossier/dossierEditor';
import { dossierErrorMessage } from '../../../src/application/campaign/dossier/dossierMessages';
import {
  FLOURISH_SECONDS,
  MAP_FLOURISHES,
  MAP_WORKING_MESSAGE,
  MAP_WORKING_NOTE,
  mapWriterErrorMessage,
  WORKING_MESSAGE,
  WORKING_NOTE,
  writerErrorMessage,
} from '../../../src/application/campaign/dossier/writerMessages';
import type { CharacterRepository } from '../../../src/application/character/CharacterRepository';
import { LOAD_ERROR } from '../../../src/application/compendium/messages';
import { browserStorage } from '../../../src/application/shared/storage';
import { catalog } from '../../../src/content/catalog';
import type { Dossier } from '../../../src/domain/campaign/dossier/Dossier';
import {
  compactDossier,
  MAX_DOSSIER_BYTES,
} from '../../../src/domain/campaign/dossier/parseDossier';
import type { CatalogEntry } from '../../../src/domain/catalog/CatalogEntry';
import { cardId, SECTIONS, sectionId } from '../../../src/ui/campaign/dossier/sections';
import { CANCELLED_MESSAGE } from '../../../src/ui/campaign/dossier/useMapGeneration';
import { mapOf } from '../../application/board/generated/generatedMapFixtures';
import {
  makeDossier as fixture,
  id,
  makeLinkedDossier,
} from '../../domain/campaign/dossier/dossierFixtures';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';
import { createFakeCompendium } from '../../fakes/fakeCompendium';
import { createFakeDossierStore } from '../../fakes/fakeDossiers';
import { createFakeMapStore } from '../../fakes/fakeMaps';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(recordingContext() as never);
});

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

const USER = 'user-ana@example.com';

/** The fixture with a `where` that names no place, so that opening it links nothing and it opens clean. */
const makeDossier = (overrides: Partial<Dossier> = {}): Dossier =>
  fixture({
    encounters: [{ ...fixture().encounters[0]!, notes: 'Al fondo de la mina' }],
    ...overrides,
  });

/** One from before the links, with a creature named as the compendium does. */
const legacy = (overrides: Partial<Dossier> = {}): Dossier =>
  fixture({
    encounters: [{ ...fixture().encounters[0]!, foes: '3 × Goblin' }],
    ...overrides,
  });

async function seat() {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  const store = createFakeCampaignStore();
  const dossierStore = createFakeDossierStore({ campaigns: store });
  const id = store.seedCampaign(USER, 'La mina');
  return {
    auth,
    store,
    dossierStore,
    id,
    campaigns: store.as(USER),
    dossiers: dossierStore.as(USER),
  };
}

type Seat = Awaited<ReturnType<typeof seat>>;

const pathOf = (id: string) => `/bedian/campanas/${id}/dosier`;

async function open(
  seated: Seat,
  dossiers: DossierRepository = seated.dossiers,
  more: Parameters<typeof renderApp>[1] = {},
) {
  renderApp(pathOf(seated.id), {
    auth: seated.auth,
    campaigns: seated.campaigns,
    dossiers,
    ...more,
  });
}

async function openWith(dossier: Dossier | null) {
  const seated = await seat();
  if (dossier) await seated.dossiers.save(seated.id, dossier, NO_DOSSIER_VERSION);
  await open(seated);
  return seated;
}

const general = () => within(document.querySelector('.dossier-general') as HTMLElement);
const ready = () => screen.findByRole('group', { name: 'Datos generales' });
const field = (name: string | RegExp) => general().getByLabelText(name) as HTMLInputElement;
const type = (name: string | RegExp, value: string) =>
  fireEvent.input(field(name), { target: { value } });

const cardSection = (heading: string) => {
  const noun = heading.split(' ')[0]!.toLowerCase();
  return SECTIONS.find((spec) => spec.noun.toLowerCase() === noun)!;
};
/** The group of an item, opening its card first when it is shut. */
const card = (name: string | RegExp): HTMLElement => {
  const found = screen.queryAllByRole('group', { name });
  if (found.length === 1) return found[0]!;
  const text = typeof name === 'string' ? name : name.source.replace(/[\\^$]/g, '');
  const match = /^(\S+) (\d+)/.exec(text)!;
  const spec = cardSection(match[1]!);
  const list = document.querySelector(`#${sectionId(spec.key)}`)!.closest('details')!;
  const heads = list.querySelectorAll<HTMLElement>('.dossier-card-head');
  const head = heads[Number(match[2]) - 1]!;
  if (head.getAttribute('aria-expanded') !== 'true') fireEvent.click(head);
  return screen.getByRole('group', { name });
};
const itemField = (group: string, name: string) =>
  within(card(group)).getByLabelText(name) as HTMLInputElement;
const typeIn = (group: string, name: string, value: string) =>
  fireEvent.input(itemField(group, name), { target: { value } });
const press = (name: string) => {
  const own = /^(?:Subir|Bajar|Quitar) (.+)/.exec(name);
  if (own && !screen.queryByRole('button', { name })) card(own[1]!);
  fireEvent.click(screen.getByRole('button', { name }));
  if (name === 'Guardar') screen.queryByRole('button', { name: 'Guardar igualmente' })?.click();
};
const section = (name: string) =>
  screen.getByRole('heading', { level: 2, name: new RegExp(`^${name}`) }).closest('details')!;
const showSection = (name: string) => {
  const details = section(name);
  details.open = true;
  fireEvent(details, new Event('toggle'));
  return details;
};
const saveOff = () =>
  screen.getByRole('button', { name: 'Guardar' }).getAttribute('aria-disabled') === 'true';
const saved = async (seated: Seat) => {
  const result = await seated.dossiers.load(seated.id);
  if (!result.ok) throw new Error('no load');
  return result.value;
};

describe('access', () => {
  test('without accounts only the closed tavern message shows', async () => {
    renderApp(pathOf('x'), { features: { accounts: false } });
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Dosier');
    expect(screen.getByText(UNCONFIGURED_MESSAGE)).toBeTruthy();
  });

  test('signed out, it points at the sign in', async () => {
    renderApp(pathOf('x'));
    expect((await screen.findByRole('link', { name: 'entra primero' })).getAttribute('href')).toBe(
      '/bedian/entrar',
    );
  });

  test('a player is told it is for the game master and no dossier is asked for', async () => {
    const seated = await seat();
    seated.store.addPlayer(seated.id, 'user-ben@example.com');
    const ben = seated.store.as('user-ben@example.com');
    renderApp(pathOf(seated.id), {
      auth: seated.auth,
      campaigns: ben,
      dossiers: seated.dossierStore.as('user-ben@example.com'),
    });
    expect(await screen.findByText('Esto es cosa del máster')).toBeTruthy();
    expect(seated.dossierStore.calls).toEqual([]);
    expect(screen.getByRole('link', { name: 'Volver a la campaña' }).getAttribute('href')).toBe(
      `/bedian/campanas/${seated.id}`,
    );
  });

  test('a campaign the person does not sit at says so, with no retry', async () => {
    const seated = await seat();
    renderApp(pathOf('00000000-0000-4000-8000-0000000000ff'), {
      auth: seated.auth,
      campaigns: seated.campaigns,
      dossiers: seated.dossiers,
    });
    expect(await screen.findByText(/no está en tu estantería/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Volver a tus campañas' }).getAttribute('href')).toBe(
      '/bedian/campanas',
    );
  });

  test('a campaign list that fails offers to try again', async () => {
    const seated = await seat();
    const broken = createFakeCampaignStore({ failWith: 'network' });
    renderApp(pathOf(seated.id), {
      auth: seated.auth,
      campaigns: broken.as(USER),
      dossiers: seated.dossiers,
    });
    expect(await screen.findByText(/sin conexión|conexión/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
  });

  test('a dossier that fails to load says why and tries again', async () => {
    const seated = await seat();
    let fail = true;
    const dossiers: DossierRepository = {
      ...seated.dossiers,
      load: (campaignId) =>
        fail ? Promise.resolve({ ok: false, error: 'network' }) : seated.dossiers.load(campaignId),
    };
    await open(seated, dossiers);
    expect((await screen.findByRole('alert')).textContent).toContain(
      dossierErrorMessage('network'),
    );
    fail = false;
    press('Reintentar');
    expect(await screen.findByRole('heading', { name: 'Aún no hay dosier' })).toBeTruthy();
  });

  test('a load that throws shows the unknown error', async () => {
    const seated = await seat();
    const dossiers: DossierRepository = {
      ...seated.dossiers,
      load: () => Promise.reject(new Error('boom')),
    };
    await open(seated, dossiers);
    expect((await screen.findByRole('alert')).textContent).toContain(
      dossierErrorMessage('unknown'),
    );
  });

  test('says it is loading', async () => {
    const seated = await seat();
    await open(seated);
    expect(screen.getByText('Abriendo el dosier…')).toBeTruthy();
    await screen.findByRole('heading', { name: 'Aún no hay dosier' });
  });
});

describe('no dossier yet', () => {
  test('offers three ways, all of them open', async () => {
    await openWith(null);
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Aún no hay dosier' }),
    ).toBeTruthy();
    expect(screen.queryByText('Próximamente')).toBeNull();
    for (const name of [
      'Escribirlo a mano',
      'Preparar desde el catálogo',
      'Que lo prepare la IA',
    ]) {
      expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(false);
    }
  });

  test('the catalog lists its adventures and focuses the list', async () => {
    await openWith(null);
    fireEvent.click(await screen.findByRole('button', { name: 'Preparar desde el catálogo' }));
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { level: 3, name: 'Elige una aventura' }),
    );
    expect(
      screen.getAllByRole('heading', { level: 4 }).map((heading) => heading.textContent),
    ).toEqual(catalog.map((entry) => entry.title));
    expect(
      screen
        .getByRole('button', { name: 'Preparar desde el catálogo' })
        .getAttribute('aria-expanded'),
    ).toBe('true');
  });

  test('cancelling the catalog closes it and returns the focus to its button', async () => {
    await openWith(null);
    fireEvent.click(await screen.findByRole('button', { name: 'Preparar desde el catálogo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('heading', { name: 'Elige una aventura' })).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Preparar desde el catálogo' }),
    );
  });

  test('picking an adventure loads its dossier unsaved, then saving keeps it', async () => {
    const seated = await openWith(null);
    const [first] = catalog as [CatalogEntry, CatalogEntry, CatalogEntry];
    fireEvent.click(await screen.findByRole('button', { name: 'Preparar desde el catálogo' }));
    fireEvent.click(screen.getByRole('button', { name: `Cargar el dosier de ${first.title}` }));
    expect(
      await screen.findByText(
        `Se ha cargado el dosier de ${first.title}: revísalo y guarda cuando quieras.`,
      ),
    ).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Aún no hay dosier' })).toBeNull();
    expect(field('Título').value).toBe(first.dossier.title);
    await waitFor(() => expect(document.activeElement).toBe(field('Título')));
    expect(screen.getByText('Tienes cambios sin guardar.')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe(
      `Se ha cargado el dosier de ${first.title}: revísalo y guarda cuando quieras.`,
    );
    expect(await saved(seated)).toBeNull();

    press('Guardar');
    await screen.findByText('Dosier guardado.');
    const kept = (await saved(seated))!.dossier!;
    expect(kept.encounters.some((item) => item.placeId !== null)).toBe(true);
    expect(kept.encounters.map((item) => item.notes)).toEqual(
      first.dossier.encounters.map((item) => item.notes),
    );
  });

  test('writing it by hand opens the form and puts focus on the title', async () => {
    await openWith(null);
    fireEvent.click(await screen.findByRole('button', { name: 'Escribirlo a mano' }));
    expect(document.activeElement).toBe(field('Título'));
    expect(screen.queryByRole('heading', { name: 'Aún no hay dosier' })).toBeNull();
  });

  test('writes a first dossier and keeps it', async () => {
    const seated = await openWith(null);
    fireEvent.click(await screen.findByRole('button', { name: 'Escribirlo a mano' }));
    expect(saveOff()).toBe(true);
    type('Título', 'La mina');
    type('Premisa', 'Sellada.');
    type(/^Gancho/, 'Un minero llama.');
    expect(screen.getByText('Tienes cambios sin guardar.')).toBeTruthy();
    press('Guardar');
    expect((await screen.findByRole('status', { name: '' })).textContent).toBe('Dosier guardado.');
    await waitFor(() => expect(screen.queryByText('Tienes cambios sin guardar.')).toBeNull());
    const stored = await saved(seated);
    expect(stored?.version).toBe(1);
    expect(stored?.dossier?.title).toBe('La mina');
    expect(saveOff()).toBe(true);
  });
});

describe('an existing dossier', () => {
  test('shows its texts and counts, with the sections folded', async () => {
    await openWith(makeDossier());
    await ready();
    expect(document.querySelector('.dossier-campaign')!.textContent).toBe('La mina');
    expect(
      screen.getByText('Lo que sabe el máster y el grupo no. Solo lo ve quien dirige la mesa.'),
    ).toBeTruthy();
    expect(field('Título').value).toBe('La mina perdida');
    expect(section('Escenas').open).toBe(false);
    expect(section('Escenas').textContent).toContain('(1)');
    expect(section('Escenas').querySelector('summary')!.textContent).not.toContain(
      'Solo el máster',
    );
    expect(section('Secretos').querySelector('summary')!.textContent).toContain('Solo el máster');
  });

  test('a section opens and folds again', async () => {
    await openWith(makeDossier());
    await ready();
    const scenes = showSection('Escenas');
    expect(scenes.open).toBe(true);
    scenes.open = false;
    fireEvent(scenes, new Event('toggle'));
    expect(scenes.open).toBe(false);
  });

  test('marks the secret fields as for the game master only', async () => {
    await openWith(makeDossier());
    await ready();
    showSection('PNJ');
    card(/^PNJ 1/);
    const label = screen.getByText('Secreto del PNJ').closest('label')!;
    expect(label.textContent).toContain('Solo el máster');
    expect(screen.getByText('Personalidad').closest('label')!.textContent).not.toContain(
      'Solo el máster',
    );
  });

  test('edits an item and saves it with the version read', async () => {
    const seated = await openWith(makeDossier());
    await ready();
    showSection('Escenas');
    typeIn('Escena 1: La entrada', 'Título', 'Otra');
    expect(card('Escena 1: Otra')).toBeTruthy();
    press('Guardar');
    await screen.findByText('Dosier guardado.');
    const stored = await saved(seated);
    expect(stored?.version).toBe(2);
    expect(stored?.dossier?.scenes[0]?.title).toBe('Otra');
  });

  test('an item without a name is only numbered', async () => {
    await openWith(makeDossier());
    await ready();
    showSection('Tesoros');
    typeIn('Tesoro 1: Pico de plata', 'Nombre', '  ');
    expect(card('Tesoro 1')).toBeTruthy();
  });
});

describe('items', () => {
  test('adding one puts focus on its first field and says so', async () => {
    await openWith(makeDossier());
    await ready();
    showSection('Encuentros');
    press('Añadir un encuentro');
    const group = card('Encuentro 2');
    expect(document.activeElement).toBe(within(group).getByLabelText('Título'));
    expect(screen.getByRole('status').textContent).toBe('Se ha añadido el encuentro 2.');
  });

  test('says when a section has nothing', async () => {
    await openWith(makeDossier({ scenes: [] }));
    await ready();
    showSection('Escenas');
    expect(screen.getByText('Aún no hay escenas.')).toBeTruthy();
  });

  test('removing one puts focus on the add button and says so', async () => {
    await openWith(makeDossier());
    await ready();
    showSection('Escenas');
    press('Quitar Escena 1: La entrada');
    expect(screen.queryByRole('group', { name: /Escena 1/ })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Añadir una escena' }));
    expect(screen.getByRole('status').textContent).toBe('Se ha quitado la escena 1: La entrada.');
  });

  test('an item that has no name is spoken of by its number', async () => {
    await openWith(makeDossier({ scenes: [] }));
    await ready();
    showSection('Escenas');
    press('Añadir una escena');
    press('Añadir una escena');
    press('Subir Escena 2');
    expect(screen.getByRole('status').textContent).toBe('Escena 2 pasa al puesto 1 de 2.');
    press('Quitar Escena 1');
    expect(screen.getByRole('status').textContent).toBe('Se ha quitado la escena 1.');
  });

  describe('order', () => {
    const three = () =>
      makeDossier({
        scenes: ['Uno', 'Dos', 'Tres'].map((title, n) => ({
          id: `d0551e00-0000-4000-8000-0000000001${n}0`,
          title,
          summary: '',
          placeIds: [],
          npcIds: [],
          treasureIds: [],
        })),
      });
    const order = () =>
      [...section('Escenas').querySelectorAll('.dossier-card-name')].map(
        (name) => name.textContent,
      );

    test('moves one up and down, keeping focus on the button that moved it', async () => {
      await openWith(three());
      await ready();
      showSection('Escenas');
      press('Subir Escena 2: Dos');
      expect(order()).toEqual(['Dos', 'Uno', 'Tres']);
      expect(screen.getByRole('status').textContent).toBe('Dos pasa al puesto 1 de 3.');
      press('Bajar Escena 1: Dos');
      expect(order()).toEqual(['Uno', 'Dos', 'Tres']);
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Bajar Escena 2: Dos' }),
      );
    });

    test('at the top the focus goes to the button that still works, and the same at the bottom', async () => {
      await openWith(three());
      await ready();
      showSection('Escenas');
      press('Subir Escena 2: Dos');
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Bajar Escena 1: Dos' }),
      );
      press('Bajar Escena 2: Uno');
      expect(order()).toEqual(['Dos', 'Tres', 'Uno']);
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Subir Escena 3: Uno' }),
      );
    });

    test('the first cannot go up and the last cannot go down', async () => {
      await openWith(three());
      await ready();
      showSection('Escenas');
      card('Escena 1: Uno');
      const up = screen.getByRole('button', { name: 'Subir Escena 1: Uno' }) as HTMLButtonElement;
      card('Escena 3: Tres');
      const down = screen.getByRole('button', {
        name: 'Bajar Escena 3: Tres',
      }) as HTMLButtonElement;
      expect(up.disabled).toBe(true);
      expect(down.disabled).toBe(true);
    });
  });
});

describe('what is wrong', () => {
  test('a blank title is pointed at, with focus on it, and goes away when it is typed', async () => {
    const seated = await openWith(makeDossier());
    await ready();
    type('Título', '');
    press('Guardar');
    const title = field('Título');
    await waitFor(() => expect(document.activeElement).toBe(title));
    expect(title.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Este campo no puede quedarse en blanco: escribe algo.').id).toBe(
      'dossier-title-error',
    );
    expect(title.getAttribute('aria-describedby')).toBe('dossier-title-hint dossier-title-error');
    expect(seated.dossierStore.calls.filter((call) => call.startsWith('save'))).toHaveLength(1);
    type('Título', 'Otro');
    expect(title.getAttribute('aria-invalid')).toBeNull();
    expect(title.getAttribute('aria-describedby')).toBe('dossier-title-hint');
  });

  test('a field of a folded section opens it and takes focus', async () => {
    await openWith(makeDossier());
    await ready();
    showSection('PNJ');
    typeIn('PNJ 1: Marta', 'Nombre', '');
    section('PNJ').open = false;
    fireEvent(section('PNJ'), new Event('toggle'));
    press('Guardar');
    await waitFor(() => expect(section('PNJ').open).toBe(true));
    await waitFor(() => expect(document.activeElement).toBe(itemField('PNJ 1', 'Nombre')));
    expect(screen.getByText('Este campo no puede quedarse en blanco: escribe algo.')).toBeTruthy();
  });

  test('a text that is too long says so next to its field', async () => {
    await openWith(makeDossier());
    await ready();
    type(/^Gancho/, 'x'.repeat(601));
    press('Guardar');
    expect(await screen.findByText('Este texto no cabe: como mucho 600 caracteres.')).toBeTruthy();
  });

  test('a dossier too heavy as a whole is said by the save button', async () => {
    const npcs = Array.from({ length: 11 }, (_, n) => ({
      id: `d0551e00-0000-4000-8000-0000000003${String(n).padStart(2, '0')}`,
      name: `PNJ ${n}`,
      role: '',
      personality: 'p'.repeat(1000),
      goal: 'g'.repeat(1000),
      secret: '',
    }));
    await openWith(makeDossier({ npcs }));
    await ready();
    type('Premisa', 'x'.repeat(2000));
    press('Guardar');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'El dosier entero pesa demasiado: no puede pasar de 24 KB. Acorta textos o quita elementos.',
    );
  });
});

describe('a dossier that cannot be read', () => {
  test('warns, starts empty and saves a new one over the stored version', async () => {
    const seated = await seat();
    await seated.dossiers.save(seated.id, makeDossier(), NO_DOSSIER_VERSION);
    seated.dossierStore.corrupt(seated.id, { title: 3 });
    await open(seated);
    expect((await screen.findByRole('alert')).textContent).toBe(
      'El dosier guardado está dañado y no se puede abrir. Si guardas, lo sustituyes por uno nuevo.',
    );
    expect(field('Título').value).toBe('');
    type('Título', 'Nuevo');
    type('Premisa', 'Otra vez.');
    press('Guardar');
    await screen.findByText('Dosier guardado.');
    const stored = await saved(seated);
    expect(stored?.version).toBe(2);
    expect(stored?.dossier?.title).toBe('Nuevo');
    expect(screen.queryByText(/está dañado/)).toBeNull();
  });
});

describe('saving', () => {
  test('lets the person know while it saves and keeps the focus where it was', async () => {
    const seated = await seat();
    let finish: (version: number) => void = () => {};
    const dossiers: DossierRepository = {
      ...seated.dossiers,
      save: () => new Promise((resolve) => (finish = (value) => resolve({ ok: true, value }))),
    };
    const two = [
      { id: id(30), title: 'Uno', summary: '', placeIds: [], npcIds: [], treasureIds: [] },
      { id: id(31), title: 'Dos', summary: '', placeIds: [], npcIds: [], treasureIds: [] },
    ];
    await seated.dossiers.save(seated.id, makeDossier({ scenes: two }), NO_DOSSIER_VERSION);
    await open(seated, dossiers);
    await ready();
    showSection('Escenas');
    type('Título', 'Otro');
    const button = screen.getByRole('button', { name: 'Guardar' });
    button.focus();
    press('Guardar');
    const busy = await screen.findByRole('button', { name: 'Guardando…' });
    expect(busy).toBe(button);
    expect(busy.getAttribute('aria-disabled')).toBe('true');
    expect((busy as HTMLButtonElement).disabled).toBe(false);
    expect(document.activeElement).toBe(button);
    expect(busy.closest('form')!.getAttribute('aria-busy')).toBe('true');
    expect(field('Título').readOnly).toBe(true);
    type('Título', 'Cambio a medias');
    press('Quitar Escena 1: Uno');
    press('Bajar Escena 1: Uno');
    press('Añadir una escena');
    expect(
      [...section('Escenas').querySelectorAll('.dossier-card-name')].map(
        (name) => name.textContent,
      ),
    ).toEqual(['Uno', 'Dos']);
    fireEvent.submit(busy.closest('form')!);
    await act(async () => finish(2));
    expect(await screen.findByText('Dosier guardado.')).toBeTruthy();
    expect(field('Título').readOnly).toBe(false);
    expect(document.activeElement).toBe(button);
    expect(saveOff()).toBe(true);
  });

  test('a button that is off ignores a submit', async () => {
    const seated = await openWith(makeDossier());
    await ready();
    press('Guardar');
    expect(seated.dossierStore.calls.filter((call) => call.startsWith('save'))).toHaveLength(1);
  });

  describe('when someone else saved in between', () => {
    async function conflicted() {
      const seated = await openWith(makeDossier());
      await ready();
      await seated.dossiers.save(seated.id, makeDossier({ title: 'De la otra pestaña' }), 1);
      type('Título', 'Mío');
      press('Guardar');
      await screen.findByRole('alertdialog');
      return seated;
    }

    test('asks which version stays and says what each answer loses', async () => {
      await conflicted();
      const bar = screen.getByRole('alertdialog');
      expect(bar.textContent).toContain(
        'Si te quedas con la guardada, pierdes lo que has escrito aquí',
      );
      expect(bar.textContent).toContain('se pierde lo que guardó la otra persona');
      await waitFor(() =>
        expect(document.activeElement).toBe(
          within(bar).getByRole('button', { name: 'Quedarme con la guardada' }),
        ),
      );
      expect(screen.getByRole('button', { name: 'Sobrescribir con mi versión' })).toBeTruthy();
      expect(field('Título').closest('form')!.hasAttribute('inert')).toBe(true);
    });

    test('keeping the stored one reloads it, drops the draft and gives the title the focus', async () => {
      const seated = await conflicted();
      press('Quedarme con la guardada');
      await waitFor(() => expect(field('Título').value).toBe('De la otra pestaña'));
      await waitFor(() =>
        expect(document.activeElement).toBe(
          screen.getByRole('heading', { level: 1, name: 'Dosier' }),
        ),
      );
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(localStorage.length).toBe(0);
      type('Título', 'Ahora sí');
      press('Guardar');
      await screen.findByText('Dosier guardado.');
      expect((await saved(seated))?.version).toBe(3);
    });

    test('overwriting saves mine over theirs and gives the focus back to the save button', async () => {
      const seated = await conflicted();
      press('Sobrescribir con mi versión');
      expect(await screen.findByText('Dosier guardado.')).toBeTruthy();
      const stored = await saved(seated);
      expect(stored?.version).toBe(3);
      expect(stored?.dossier?.title).toBe('Mío');
      expect(screen.queryByRole('alertdialog')).toBeNull();
      await waitFor(() =>
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Guardar' })),
      );
    });

    test('an overwrite that fails says why and puts the focus on the message', async () => {
      const seated = await seat();
      await seated.dossiers.save(seated.id, makeDossier(), NO_DOSSIER_VERSION);
      let loads = 0;
      const dossiers: DossierRepository = {
        ...seated.dossiers,
        load: (campaignId) =>
          ++loads === 1
            ? seated.dossiers.load(campaignId)
            : Promise.resolve({ ok: false, error: 'network' }),
      };
      await open(seated, dossiers);
      await ready();
      await seated.dossiers.save(seated.id, makeDossier({ title: 'Otra' }), 1);
      type('Título', 'Mío');
      press('Guardar');
      await screen.findByRole('alertdialog');
      press('Sobrescribir con mi versión');
      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toBe(dossierErrorMessage('network'));
      await waitFor(() => expect(document.activeElement).toBe(alert));
      expect(field('Título').value).toBe('Mío');
    });
  });

  test('another failure is told without a choice, and what was typed stays', async () => {
    const seated = await seat();
    await seated.dossiers.save(seated.id, makeDossier(), NO_DOSSIER_VERSION);
    const dossiers: DossierRepository = {
      ...seated.dossiers,
      save: () => Promise.resolve({ ok: false, error: 'network' }),
    };
    await open(seated, dossiers);
    await ready();
    type('Título', 'Mío');
    press('Guardar');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(dossierErrorMessage('network'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(field('Título').value).toBe('Mío');
  });

  test('a save that does not pass the checks says so in the announcement', async () => {
    await openWith(makeDossier());
    await ready();
    type('Título', '');
    press('Guardar');
    expect((await screen.findByRole('status')).textContent).toBe(
      'No se ha guardado: revisa el campo marcado.',
    );
  });
});

describe('the draft kept in the browser', () => {
  const draftKeys = () => Object.keys(localStorage);

  test('is kept while there are changes and gone once they are saved', async () => {
    const seated = await openWith(makeDossier());
    await ready();
    expect(draftKeys()).toEqual([]);
    type('Título', 'Otro');
    await waitFor(() => expect(draftKeys()).toHaveLength(1));
    expect(draftKeys()[0]).toBe(`bedian.dossierDraft.v1.${USER}.${seated.id}`);
    press('Guardar');
    await screen.findByText('Dosier guardado.');
    await waitFor(() => expect(draftKeys()).toEqual([]));
  });

  test('is gone when the changes are undone by hand', async () => {
    await openWith(makeDossier());
    await ready();
    type('Título', 'Otro');
    await waitFor(() => expect(draftKeys()).toHaveLength(1));
    type('Título', 'La mina perdida');
    await waitFor(() => expect(draftKeys()).toEqual([]));
  });

  describe('on coming back', () => {
    async function comeBack() {
      const seated = await openWith(makeDossier());
      await ready();
      type('Título', 'Lo que escribí');
      await waitFor(() => expect(draftKeys()).toHaveLength(1));
      cleanup();
      await open(seated);
      await screen.findByRole('alertdialog');
      await act(async () => {});
      return seated;
    }

    test('offers to recover it, with the form still and the safe answer first', async () => {
      await comeBack();
      const bar = screen.getByRole('alertdialog');
      expect(bar.textContent).toContain('Tienes cambios sin guardar de la última vez');
      expect(
        within(bar)
          .getAllByRole('button')
          .map((button) => button.textContent),
      ).toEqual(['Recuperarlos', 'Descartarlos']);
      expect(field('Título').value).toBe('La mina perdida');
      expect(field('Título').closest('form')!.hasAttribute('inert')).toBe(true);
      expect(draftKeys()).toHaveLength(1);
    });

    test('recovering puts it back, dirty, and gives the title the focus', async () => {
      await comeBack();
      press('Recuperarlos');
      expect(field('Título').value).toBe('Lo que escribí');
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(screen.getByText('Tienes cambios sin guardar.')).toBeTruthy();
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { level: 1, name: 'Dosier' }),
      );
      expect(field('Título').closest('form')!.hasAttribute('inert')).toBe(false);
    });

    test('a recovered draft that links a scene to a place that is gone shows only the places that are there', async () => {
      const seated = await openWith(makeDossier());
      await ready();
      type('Título', 'Lo que escribí');
      await waitFor(() => expect(draftKeys()).toHaveLength(1));
      cleanup();
      const [key] = draftKeys();
      const kept = JSON.parse(localStorage.getItem(key!)!);
      const draft = kept.dossier;
      draft.scenes[0].placeIds = [id(999)];
      localStorage.setItem(key!, JSON.stringify(kept));
      await open(seated);
      await screen.findByRole('alertdialog');
      press('Recuperarlos');
      showSection('Escenas');
      const scene = within(card('Escena 1: La entrada'));
      expect(scene.queryAllByRole('group', { name: /^Lugar de la escena/ })).toHaveLength(0);
    });

    test('a recovered draft saves, and the stored version moved on it is a conflict', async () => {
      const seated = await comeBack();
      await seated.dossiers.save(seated.id, makeDossier({ title: 'Mientras tanto' }), 1);
      press('Recuperarlos');
      press('Guardar');
      expect(await screen.findByRole('alertdialog')).toBeTruthy();
    });

    test('discarding drops it, and the stored one stays', async () => {
      await comeBack();
      press('Descartarlos');
      expect(field('Título').value).toBe('La mina perdida');
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(draftKeys()).toEqual([]);
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { level: 1, name: 'Dosier' }),
      );
    });
  });

  test('a draft for a campaign with no dossier opens the form, not the empty state', async () => {
    const seated = await openWith(null);
    fireEvent.click(await screen.findByRole('button', { name: 'Escribirlo a mano' }));
    type('Título', 'A medias');
    await waitFor(() => expect(draftKeys()).toHaveLength(1));
    cleanup();
    await open(seated);
    await screen.findByRole('alertdialog');
    press('Recuperarlos');
    expect(field('Título').value).toBe('A medias');
    press('Guardar');
    expect(await screen.findByText('No se ha guardado: revisa el campo marcado.')).toBeTruthy();
  });

  test('says so when the browser refuses to keep it', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    await openWith(makeDossier());
    await ready();
    type('Título', 'Otro');
    expect(
      await screen.findByText(
        'Este navegador no deja guardar el borrador: guarda el dosier antes de salir.',
      ),
    ).toBeTruthy();
    vi.restoreAllMocks();
  });
});

describe('limits in sight', () => {
  test('every field says how long it may be, and the needed ones say so', async () => {
    await openWith(makeDossier());
    await ready();
    expect(field('Título').getAttribute('aria-required')).toBe('true');
    expect(document.getElementById(`${field('Título').id}-hint`)!.textContent).toBe(
      'Obligatorio. Hasta 80 caracteres.',
    );
    expect(document.getElementById(`${field(/^Gancho/).id}-hint`)!.textContent).toBe(
      'Lo que atrae al grupo a la aventura: es lo único que se les cuenta. Hasta 600 caracteres.',
    );
    expect(field(/^Gancho/).getAttribute('aria-required')).toBeNull();
    expect(itemField('Escena 1: La entrada', 'Resumen').getAttribute('aria-required')).toBeNull();
    expect(itemField('Escena 1: La entrada', 'Título').getAttribute('aria-required')).toBe('true');
  });

  test('a section says how many it holds, and a full one explains why Añadir does nothing', async () => {
    const scenes = Array.from({ length: 30 }, (_, n) => ({
      id: `d0551e00-0000-4000-8000-0000000004${String(n).padStart(2, '0')}`,
      title: `Escena ${n}`,
      summary: '',
      placeIds: [],
      npcIds: [],
      treasureIds: [],
    }));
    await openWith(makeDossier({ scenes, places: [] }));
    await ready();
    showSection('Lugares');
    expect(screen.getByText('Puedes tener hasta 40 lugares.')).toBeTruthy();
    showSection('Escenas');
    const add = screen.getByRole('button', { name: 'Añadir una escena' });
    expect(add.getAttribute('aria-disabled')).toBe('true');
    expect(add.getAttribute('aria-describedby')).toBe('dossier-limit-scenes');
    expect(document.getElementById('dossier-limit-scenes')!.textContent).toBe(
      'Has llegado al máximo: 30 escenas. Quita alguna para poder añadir otra.',
    );
    fireEvent.click(add);
    expect(section('Escenas').querySelectorAll('.dossier-card-head')).toHaveLength(30);
  });

  test('a text too long says the limit in the message', async () => {
    await openWith(makeDossier());
    await ready();
    type(/^Gancho/, 'x'.repeat(601));
    press('Guardar');
    expect(await screen.findByText('Este texto no cabe: como mucho 600 caracteres.')).toBeTruthy();
  });
});

describe('the sticky bar and the header', () => {
  test('their heights are given to the page while the form is there, and taken back after', async () => {
    const observed: Element[] = [];
    let measure: () => void = () => {};
    let disconnected = false;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          measure = callback;
        }
        observe(element: Element) {
          observed.push(element);
        }
        disconnect() {
          disconnected = true;
        }
      },
    );
    await openWith(makeDossier());
    await waitFor(() => expect(observed).toHaveLength(3));
    const root = document.documentElement;
    expect(root.style.getPropertyValue('--dossier-header-h')).toBe('0px');
    expect(root.style.getPropertyValue('--dossier-bar-h')).toBe('0px');
    expect(root.style.getPropertyValue('--dossier-chips-h')).toBe('0px');
    expect(observed.map((element) => element.className)).toEqual([
      'shell-header',
      'dossier-bar',
      'dossier-index-bar',
    ]);
    Object.defineProperty(observed[1], 'offsetHeight', { value: 96 });
    act(() => measure());
    expect(root.style.getPropertyValue('--dossier-bar-h')).toBe('96px');
    Object.defineProperty(observed[2], 'offsetHeight', { value: 56 });
    act(() => measure());
    expect(root.style.getPropertyValue('--dossier-chips-h')).toBe('56px');
    cleanup();
    expect(() => measure()).not.toThrow();
    await waitFor(() => expect(disconnected).toBe(true));
    expect(root.style.getPropertyValue('--dossier-bar-h')).toBe('');
    expect(root.style.getPropertyValue('--dossier-chips-h')).toBe('');
    expect(root.style.getPropertyValue('--dossier-header-h')).toBe('');
  });

  test('a field that gets the focus is brought into view, and the bar itself is left alone', async () => {
    const scrolled: Element[] = [];
    const scrollIntoView = vi.fn(function (this: Element) {
      scrolled.push(this);
    });
    Element.prototype.scrollIntoView = scrollIntoView;
    await openWith(makeDossier());
    await ready();
    await waitFor(() => {
      field('Premisa').blur();
      field('Premisa').focus();
      expect(scrolled).toContain(field('Premisa'));
    });
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
    scrolled.length = 0;
    field(/^Gancho/).focus();
    expect(scrolled).toEqual([field(/^Gancho/)]);
    scrolled.length = 0;
    screen.getByRole('button', { name: 'Guardar' }).focus();
    screen.getByRole('link', { name: 'Volver a la campaña' }).focus();
    expect(scrolled).toEqual([]);
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  });

  test('without ResizeObserver it still gives what it measured once', async () => {
    vi.stubGlobal('ResizeObserver', undefined);
    await openWith(makeDossier());
    await ready();
    await waitFor(() =>
      expect(document.documentElement.style.getPropertyValue('--dossier-bar-h')).toBe('0px'),
    );
  });
});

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

  test('starts with one player of level 1 when the seats cannot be read', async () => {
    const failing = { list: async () => ({ ok: false, error: 'network' }) };
    await asking({
      seats: failing as unknown as CampaignSeats,
      characters: failing as unknown as CharacterRepository,
    });
    expect(level(1).value).toBe('1');
  });

  test('changing the number of players changes the levels to fill in', async () => {
    await asking();
    fireEvent.input(level(1), { target: { value: '3' } });
    fireEvent.input(screen.getByLabelText('Jugadores'), { target: { value: '3' } });
    expect([1, 2, 3].map((n) => level(n).value)).toEqual(['3', '3', '3']);
    fireEvent.input(screen.getByLabelText('Jugadores'), { target: { value: '1' } });
    expect(screen.queryByLabelText('Nivel del jugador 2')).toBeNull();
  });

  test('a suggestion fills in the request and puts the focus on it', async () => {
    await asking();
    fireEvent.click(screen.getByRole('button', { name: 'Misterio en un monasterio en la nieve' }));
    expect(request().value).toBe('Misterio en un monasterio en la nieve');
    expect(document.activeElement).toBe(request());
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

  test('a count out of range is not sent and the focus goes to it', async () => {
    const { writer, pending } = manualWriter();
    await asking({ writer });
    fireEvent.input(screen.getByLabelText('Jugadores'), { target: { value: '13' } });
    ask();
    expect(screen.getByText('Indica entre 1 y 12 jugadores.')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText('Jugadores'));
    expect(pending).toHaveLength(0);
  });

  test('a level out of range is not sent and the focus goes to it', async () => {
    const { writer, pending } = manualWriter();
    await asking({ writer });
    fireEvent.input(level(1), { target: { value: '21' } });
    ask();
    expect(screen.getByText('El nivel del jugador 1 va de 1 a 20.')).toBeTruthy();
    expect(document.activeElement).toBe(level(1));
    expect(level(1).getAttribute('aria-invalid')).toBe('true');
    expect(pending).toHaveLength(0);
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

    test('rotates a line every few seconds, out of the reach of the screen reader', async () => {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
      try {
        const { writer } = manualWriter();
        await asking({ writer });
        ask();
        const flourish = () => document.querySelector('.dossier-ai-notices [aria-hidden]')!;
        expect(flourish().textContent).toBe('');
        act(() => {
          vi.advanceTimersByTime(8000);
        });
        const first = flourish().textContent;
        expect(first).not.toBe('');
        act(() => {
          vi.advanceTimersByTime(8000);
        });
        expect(flourish().textContent).not.toBe(first);
        expect(screen.getByRole('status').textContent).toBe(WORKING_MESSAGE);
      } finally {
        vi.useRealTimers();
      }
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

    test('leaving the empty screen drops the answer too', async () => {
      const { writer, pending } = manualWriter();
      await asking({ writer });
      ask();
      fireEvent.click(screen.getByRole('button', { name: 'Escribirlo a mano' }));
      await answer(pending[0]!, { ok: true, value: makeDossier({ title: 'Tarde' }) });
      expect(field('Título').value).toBe('');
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

    test('is kept as a draft in the browser until it is saved', async () => {
      const { writer, pending } = manualWriter();
      await asking({ writer });
      ask();
      await answer(pending[0]!, { ok: true, value: makeDossier({ title: 'La ciénaga' }) });
      const keys = Object.keys(localStorage).filter((key) =>
        key.startsWith(dossierDraftPrefix(USER)),
      );
      expect(keys).toHaveLength(1);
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

    test('saving keeps it', async () => {
      const { writer, pending } = manualWriter();
      const seated = await asking({ writer });
      ask();
      const drafted = makeDossier({ title: 'La ciénaga' });
      await answer(pending[0]!, { ok: true, value: drafted });
      press('Guardar');
      await screen.findByText('Dosier guardado.');
      expect(await saved(seated)).toEqual({ dossier: drafted, version: 1 });
    });
  });

  describe('when it fails', () => {
    test.each([
      [{ ok: false, error: 'out_of_budget', scope: 'daily' }],
      [{ ok: false, error: 'out_of_budget', scope: 'monthly' }],
      [{ ok: false, error: 'invalid_draft' }],
      [{ ok: false, error: 'unavailable' }],
      [{ ok: false, error: 'network' }],
      [{ ok: false, error: 'not_found' }],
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

    test('the alert goes away when it asks again', async () => {
      const { writer, pending } = manualWriter();
      await asking({ writer });
      ask();
      await answer(pending[0]!, { ok: false, error: 'timeout' });
      fireEvent.click(screen.getByRole('button', { name: 'Preparar el dosier' }));
      expect(screen.queryByRole('alert')).toBeNull();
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

  test('every place has its button in its map box, and no other section has one', async () => {
    await drawing();
    const group = within(card(PLACE));
    await group.findByRole('button', { name: /^Elegir mapa/ });
    expect(group.getAllByRole('button').map((button) => button.textContent)).toStrictEqual([
      'Generar mapa',
      'Elegir mapa',
      'Subir',
      'Bajar',
      'Quitar',
    ]);
    expect(screen.getAllByRole('button', { name: /^Generar mapa/ })).toHaveLength(1);
  });

  test('asks for the name and the description of the place as written now, never its secret', async () => {
    const { pending } = await drawing();
    typeIn(PLACE, 'Descripción', 'Hondo\ny frío.');
    fireEvent.click(draw());
    await waitFor(() => expect(pending).toHaveLength(1));
    expect(pending.map((call) => call.request)).toStrictEqual([
      { campaignId: expect.any(String), request: 'El pozo: Hondo y frío.', secrets: false },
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

  test('shows a flourish after a few seconds of waiting, hidden from the screen readers', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      await drawing();
      fireEvent.click(draw());
      await screen.findByText(MAP_WORKING_MESSAGE);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(FLOURISH_SECONDS * 1000);
      });
      const flourish = screen.getByText(MAP_FLOURISHES[0] as string);
      expect(flourish.getAttribute('aria-hidden')).toBe('true');
    } finally {
      vi.useRealTimers();
    }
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

  test('the link goes to the draft of the dossier and is offered again when it is opened', async () => {
    const maps = createFakeMapStore().as(USER);
    const { seated, pending } = await drawing(makeDossier(), { maps });
    fireEvent.click(draw());
    await answerFirst(pending, { ok: true, value: mapOf() });
    await screen.findByText('Cripta del pantano');
    const listed = await maps.list();
    const mapId = listed.ok ? listed.value.maps[0]?.id : null;
    const kept = createDossierDraftStore(browserStorage(), USER).load(seated.id);
    expect(kept?.dossier.places[0]?.mapId).toBe(mapId);
    cleanup();
    await open(seated, seated.dossiers, { maps });
    await ready();
    press('Recuperarlos');
    showSection('Lugares');
    card(PLACE);
    expect(await screen.findByText('Cripta del pantano')).toBeTruthy();
    expect(saveOff()).toBe(false);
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

  test('a map that could not be kept can be given up, and then another can be drawn', async () => {
    const store = createFakeMapStore().as(USER);
    const maps = {
      ...store,
      create: async () => ({ ok: false, error: 'network' }) as const,
    } as unknown as MapRepository;
    const { pending } = await drawing(makeDossier(), { maps });
    fireEvent.click(draw());
    await answerFirst(pending, { ok: true, value: mapOf() });
    await screen.findByRole('button', { name: 'Reintentar guardar el mapa' });
    press('Descartar el mapa');
    expect(screen.queryByRole('button', { name: 'Reintentar guardar el mapa' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(draw().getAttribute('aria-disabled')).toBeNull();
    fireEvent.click(draw());
    await waitFor(() => expect(pending).toHaveLength(2));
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

  test.each([
    [
      'out_of_budget',
      'monthly',
      mapWriterErrorMessage({ ok: false, error: 'out_of_budget', scope: 'monthly' }),
    ],
    ['invalid_draft', undefined, mapWriterErrorMessage({ ok: false, error: 'invalid_draft' })],
    ['network', undefined, mapWriterErrorMessage({ ok: false, error: 'network' })],
  ] as const)(
    'a failure (%s) is told in an alert and the place can be tried again',
    async (error, scope, message) => {
      const { pending } = await drawing();
      fireEvent.click(draw());
      await answerFirst(pending, {
        ok: false,
        error,
        ...(scope ? { scope } : {}),
      } as WriterResult<GeneratedMap>);
      expect((await screen.findByRole('alert')).textContent).toBe(message);
      expect(draw().textContent).toBe('Generar mapa');
      expect(draw().getAttribute('aria-disabled')).toBeNull();
      expect(location.pathname).toBe(pathOf(location.pathname.split('/')[3] as string));
      fireEvent.click(draw());
      await waitFor(() => expect(pending).toHaveLength(2));
      expect(screen.queryByRole('alert')).toBeNull();
    },
  );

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

  test('a place whose name is cleared is offered by its position', async () => {
    await openWith(withPlaces());
    await ready();
    showSection('Lugares');
    typeIn('Lugar 2: La sala', 'Nombre', '');
    showSection('Encuentros');
    const select = within(encounter()).getByLabelText('Lugar') as HTMLSelectElement;
    expect([...select.options].map((option) => option.textContent)).toEqual([
      'Sin lugar',
      'El pozo',
      'Lugar 2',
    ]);
  });

  test('the old texts stay, with their new names', async () => {
    await openWith(makeDossier());
    await ready();
    showSection('Encuentros');
    expect(within(encounter()).queryByLabelText('Notas de lugar')).toBeNull();
    expect(
      (within(encounter()).getByLabelText('Notas de enemigos') as HTMLInputElement).value,
    ).toBe('3 ratas gigantes');
    expect(within(encounter()).queryByLabelText('Rivales')).toBeNull();
  });

  test('without places the select says where to add them', async () => {
    await openWith(makeDossier({ places: [] }));
    await ready();
    showSection('Encuentros');
    expect(within(encounter()).getByText(/Añade lugares en la sección Lugares/)).toBeTruthy();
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
      { monsterId: 'goblin', count: 2 },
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

  test('a thirteenth kind of enemy is refused with a word', async () => {
    const twelve = Array.from({ length: 12 }, (_, at) => ({ monsterId: `m-${at}`, count: 1 }));
    await openWith(
      makeDossier({
        encounters: [{ ...makeDossier().encounters[0]!, foeList: twelve }],
      }),
    );
    await ready();
    showSection('Encuentros');
    await within(encounter()).findByRole('combobox', { name: 'Buscar enemigo del bestiario' });
    pickFoe('gob');
    expect(screen.getByRole('status').textContent).toBe(
      'Ya hay 12 tipos de enemigo: quita alguno para añadir otro.',
    );
    expect(within(encounter()).queryByText('Goblin')).toBeNull();
    expect(within(encounter()).getByText('m-0')).toBeTruthy();
  });

  test('an empty search says no monster is called that', async () => {
    await openWith(makeDossier());
    await ready();
    showSection('Encuentros');
    await within(encounter()).findByRole('combobox', { name: 'Buscar enemigo del bestiario' });
    fireEvent.input(search(), { target: { value: 'zzzz' } });
    expect(within(encounter()).getByText('Ningún monstruo se llama así.')).toBeTruthy();
    fireEvent.input(search(), { target: { value: 'g' } });
    expect(within(encounter()).getByText(/^\d+ resultados?\.$/)).toBeTruthy();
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
    const many = (count: number) =>
      Array.from({ length: count }, (_, n) => ({
        ...makeDossier().npcs[0]!,
        id: id(700 + n),
        name: `Persona ${n + 1}`,
      }));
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

    test('says when there is nobody and nothing to tick', async () => {
      await openScenes(makeDossier({ npcs: [], treasures: [] }));
      expect(inScene().getByText('Aún no hay PNJ en el dosier.')).toBeTruthy();
      expect(inScene().getByText(/^Aún no hay tesoros/)).toBeTruthy();
    });

    test('names what has no name', async () => {
      await openScenes(makeDossier());
      showSection('PNJ');
      typeIn('PNJ 1: Marta', 'Nombre', '');
      showSection('Tesoros');
      typeIn('Tesoro 1: Pico de plata', 'Nombre', '');
      showSection('Escenas');
      expect(check('PNJ sin nombre')).toBeTruthy();
      expect(check('Tesoro sin nombre')).toBeTruthy();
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

    test('cancelling a new person gives the focus back', async () => {
      await openScenes(makeDossier());
      fireEvent.click(inScene().getByRole('button', { name: 'Nuevo PNJ' }));
      fireEvent.click(inScene().getByRole('button', { name: 'Cancelar' }));
      await waitFor(() =>
        expect(document.activeElement).toBe(inScene().getByRole('button', { name: 'Nuevo PNJ' })),
      );
    });

    test('a scene with twelve people takes no more, but lets them go', async () => {
      const npcs = many(13);
      const scenes = [
        { ...makeDossier().scenes[0]!, npcIds: npcs.slice(0, 12).map((npc) => npc.id) },
      ];
      await openScenes(makeDossier({ npcs, scenes }));
      expect(check('Persona 13').disabled).toBe(true);
      expect(check('Persona 1').disabled).toBe(false);
      expect(inScene().getByText(/Esta escena ya tiene 12/)).toBeTruthy();
      expect(inScene().queryByRole('button', { name: 'Nuevo PNJ' })).toBeNull();
      fireEvent.click(check('Persona 1'));
      expect(check('Persona 13').disabled).toBe(false);
      expect(inScene().getByRole('button', { name: 'Nuevo PNJ' })).toBeTruthy();
    });

    test('a dossier with forty people offers no new one', async () => {
      await openScenes(makeDossier({ npcs: many(40) }));
      expect(inScene().queryByRole('button', { name: 'Nuevo PNJ' })).toBeNull();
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

      test('opens the place in its own section when it left from there', async () => {
        await back(SALA);
        await waitFor(() => expect(document.activeElement).toBe(mapBox(SALA)));
        expect(section('Lugares').open).toBe(true);
        expect(section('Escenas').open).toBe(false);
      });

      test('does it once: what is opened later stays open', async () => {
        await back(SALA);
        await waitFor(() => expect(section('Lugares').open).toBe(true));
        showSection('Escenas');
        typeIn('Escena 1: La entrada', 'Título', 'Otra');
        expect(section('Escenas').open).toBe(true);
        expect(section('Lugares').open).toBe(false);
      });

      test.each([
        ['a place that is gone', id(999)],
        ['a place that is no longer in that scene', `${SCENE}-${LOFT}`],
      ])('%s opens nothing', async (_name, key) => {
        await back(key);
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

      test('cancelling a new one gives the focus back', async () => {
        await openScene([]);
        fireEvent.click(list().getByRole('button', { name: 'Añadir encuentro aquí' }));
        fireEvent.click(list().getByRole('button', { name: 'Cancelar' }));
        await waitFor(() =>
          expect(document.activeElement).toBe(
            list().getByRole('button', { name: 'Añadir encuentro aquí' }),
          ),
        );
      });

      test('a dossier with forty takes no more', async () => {
        await openScene(Array.from({ length: 40 }, (_, n) => encounter(n, { placeId: null })));
        expect(list().getByText('El dosier ya tiene 40 encuentros: no caben más.')).toBeTruthy();
        expect(list().queryByRole('button', { name: 'Añadir encuentro aquí' })).toBeNull();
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

    test('cancelling the new place gives the focus back to its button', async () => {
      await openWith(withPlaces());
      await ready();
      showSection('Escenas');
      fireEvent.click(inScene().getByRole('button', { name: 'Crear lugar nuevo' }));
      fireEvent.click(inScene().getByRole('button', { name: 'Cancelar' }));
      await waitFor(() =>
        expect(document.activeElement).toBe(
          inScene().getByRole('button', { name: 'Crear lugar nuevo' }),
        ),
      );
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

    test('several places fold, and the one just added is open', async () => {
      await openWith(
        makeDossier({
          places: withPlaces().places,
          scenes: [{ ...makeDossier().scenes[0]!, placeIds: [POZO, SALA] }],
        }),
      );
      await ready();
      showSection('Escenas');
      const folds = scene().querySelectorAll('details.dossier-scene-place');
      expect([...folds].map((fold) => fold.querySelector('summary')!.textContent)).toEqual([
        'El pozo',
        'La sala',
      ]);
      expect([...folds].map((fold) => (fold as HTMLDetailsElement).open)).toEqual([false, false]);
      fireEvent.click(inScene().getByRole('button', { name: 'Quitar La sala de la escena' }));
      fireEvent.change(inScene().getByLabelText('Elegir un lugar'), { target: { value: SALA } });
      fireEvent.click(inScene().getByRole('button', { name: 'Añadir a la escena' }));
      const again = scene().querySelectorAll('details.dossier-scene-place');
      expect([...again].map((fold) => (fold as HTMLDetailsElement).open)).toEqual([false, true]);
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

    test('a place nothing points at says so', async () => {
      await openWith(makeDossier());
      await ready();
      showSection('Lugares');
      expect(
        within(card('Lugar 1: El pozo')).getByText(
          'Ninguna escena ni encuentro usa este lugar todavía.',
        ),
      ).toBeTruthy();
    });

    test('a scene with twelve places lets no more in and says why', async () => {
      const places = Array.from({ length: 13 }, (_, at) => ({
        id: id(400 + at),
        name: `Sala ${at + 1}`,
        description: '',
        secret: '',
        mapId: null,
      }));
      await openWith(
        makeDossier({
          places,
          scenes: [
            {
              ...makeDossier().scenes[0]!,
              placeIds: places.slice(0, 12).map((place) => place.id),
            },
          ],
        }),
      );
      await ready();
      showSection('Escenas');
      const picker = inScene().getByLabelText('Elegir un lugar') as HTMLSelectElement;
      expect(picker.disabled).toBe(true);
      expect(inScene().getByText(/ya tiene 12 lugares/)).toBeTruthy();
      expect(inScene().queryByRole('button', { name: 'Crear lugar nuevo' })).toBeNull();
      fireEvent.click(inScene().getByRole('button', { name: 'Añadir a la escena' }));
      expect(inScene().getAllByRole('button', { name: /de la escena$/ })).toHaveLength(12);
      fireEvent.click(inScene().getByRole('button', { name: 'Quitar Sala 1 de la escena' }));
      expect(picker.disabled).toBe(false);
    });

    test('a dossier with forty places cannot take another from the scene', async () => {
      const places = Array.from({ length: 40 }, (_, at) => ({
        id: id(500 + at),
        name: `Sala ${at + 1}`,
        description: '',
        secret: '',
        mapId: null,
      }));
      await openWith(makeDossier({ places }));
      await ready();
      showSection('Escenas');
      expect(inScene().getByText(/ya tiene 40 lugares/)).toBeTruthy();
      expect(inScene().queryByRole('button', { name: 'Crear lugar nuevo' })).toBeNull();
    });

    test('without places there is nothing to pick, only to create', async () => {
      await openWith(makeDossier({ places: [] }));
      await ready();
      showSection('Escenas');
      expect(inScene().queryByLabelText('Elegir un lugar')).toBeNull();
      expect(inScene().getByRole('button', { name: 'Crear lugar nuevo' })).toBeTruthy();
    });

    test('a place with a missing name keeps its number in the scene', async () => {
      await openWith(withPozoLinked());
      await ready();
      showSection('Escenas');
      fireEvent.input(placeCard('Lugar de la escena: El pozo').getByLabelText(/^Nombre/), {
        target: { value: '' },
      });
      expect(inScene().getByRole('group', { name: 'Lugar de la escena: Lugar 1' })).toBeTruthy();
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

  test('the enemies show a loading note, not their ids, until the bestiary is open', async () => {
    const book = await createFakeCompendium().monsters();
    let release: () => void = () => {};
    let calls = 0;
    const compendium = createFakeCompendium({
      monsters: () =>
        ++calls === 1
          ? Promise.resolve(book)
          : new Promise((resolve) => (release = () => resolve(book))),
    });
    const seated = await seat();
    await seated.dossiers.save(
      seated.id,
      makeDossier({
        encounters: [
          { ...makeDossier().encounters[0]!, foeList: [{ monsterId: 'goblin', count: 2 }] },
        ],
      }),
      NO_DOSSIER_VERSION,
    );
    await open(seated, seated.dossiers, { compendium });
    await ready();
    showSection('Encuentros');
    expect(within(encounter()).getByText('Abriendo el bestiario…')).toBeTruthy();
    expect(within(encounter()).queryByText('goblin')).toBeNull();
    expect(
      within(encounter()).queryByText('Aún no hay enemigos elegidos del bestiario.'),
    ).toBeNull();
    await act(async () => release());
    expect(await within(encounter()).findByText('Goblin')).toBeTruthy();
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

    test('one nothing points at goes without asking', async () => {
      await openWith(withPlaces());
      await ready();
      showSection('Lugares');
      press('Quitar Lugar 2: La sala');
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(screen.queryByRole('group', { name: 'Lugar 2: La sala' })).toBeNull();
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

    test('removing every link that was made on opening leaves no draft, as it equals what is stored', async () => {
      await openWith(legacy());
      await ready();
      showSection('Encuentros');
      fireEvent.click(
        await within(encounter()).findByRole('button', { name: 'Quitar Goblin de los enemigos' }),
      );
      await settle();
      expect(saveOff()).toBe(true);
      expect(screen.queryByText('Tienes cambios sin guardar.')).toBeNull();
      expect(draftKeys()).toEqual([]);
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

    test('one that was linked or has nothing to link says nothing', async () => {
      await openWith(makeDossier());
      await ready();
      expect(screen.queryByText(/Hemos enlazado/)).toBeNull();
      expect(screen.queryByText(/No hemos enlazado/)).toBeNull();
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

    test('says only that it was saved when nothing was dropped', async () => {
      await openWith(makeDossier());
      await ready();
      type('Título', 'Otro');
      press('Guardar');
      expect((await screen.findByRole('status')).textContent).toBe('Dosier guardado.');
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

    test('is not told while there is room', async () => {
      await openWith(makeDossier());
      await ready();
      expect(screen.queryByText(/te queda poco margen/)).toBeNull();
    });
  });
});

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

    test('waits for the answer: the button is off and a second click asks nothing', async () => {
      let release: (reply: unknown) => void = () => {};
      const goToMap = vi.fn(
        () =>
          new Promise((resolve) => {
            release = resolve;
          }),
      );
      await show(linkedTo(MAP), await library('Cripta'), { board: { goToMap } as never });
      await linkedName('Cripta');
      fireEvent.click(go());
      await waitFor(() => expect(go().textContent).toBe('Yendo…'));
      expect((go() as HTMLButtonElement).disabled).toBe(true);
      fireEvent.click(go());
      expect(goToMap).toHaveBeenCalledTimes(1);
      await act(async () => release({ ok: true, value: { boardId: 'b1', created: true } }));
      await waitFor(() => expect(go().textContent).toBe('Ir a este lugar'));
      expect((go() as HTMLButtonElement).disabled).toBe(false);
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

    test('is not offered for a place with no map or whose map is gone', async () => {
      await show(linkedTo(null), await library('Cripta'));
      expect(box().queryByRole('button', { name: /^Ir a este lugar/ })).toBeNull();
      cleanup();
      await show(linkedTo(MAP), await library());
      await box().findByText(MISSING);
      expect(box().queryByRole('button', { name: /^Ir a este lugar/ })).toBeNull();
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

  test('a map of another account is just as missing', async () => {
    const store = createFakeMapStore();
    await store.as('user-ben@example.com').create({ id: MAP, name: 'De Ben', map: blankMap(8, 8) });
    await show(linkedTo(MAP), store.as(USER));
    expect(await box().findByText(MISSING)).toBeTruthy();
    expect(box().queryByRole('alert')).toBeNull();
    expect(screen.queryByText('De Ben')).toBeNull();
  });

  test('says there is no picture when the map cannot be read', async () => {
    const maps = await library('Cripta');
    const unreadable: MapRepository = {
      ...maps,
      get: async () => ({ ok: false, error: 'invalid' }),
    };
    await show(linkedTo(MAP), unreadable);
    expect(await box().findByText('Sin vista previa')).toBeTruthy();
    expect(await linkedName('Cripta')).toBeTruthy();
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

  test('the map that is linked is the one marked in the list', async () => {
    await show(linkedTo(MAP), await library('Cripta', 'Mina vieja'));
    fireEvent.click(await box().findByRole('button', { name: `Cambiar mapa para ${PLACE}` }));
    fireEvent.focus(box().getByRole('combobox'));
    expect(
      box()
        .getAllByRole('option', { hidden: true })
        .map((item) => [item.textContent?.slice(0, 5), item.getAttribute('aria-selected')]),
    ).toStrictEqual([
      ['Cript', 'true'],
      ['Mina ', 'false'],
    ]);
  });

  test('a link made by a pick is saved with the dossier', async () => {
    const seated = await show(linkedTo(null), await library('Cripta'));
    fireEvent.click(await box().findByRole('button', { name: `Elegir mapa para ${PLACE}` }));
    pickMap(/Cripta/);
    press('Guardar');
    await screen.findByText('Dosier guardado.');
    expect((await saved(seated))?.dossier?.places[0]?.mapId).toBe(MAP);
  });

  test('cancelling the pick closes the list and gives the focus back', async () => {
    await show(linkedTo(null), await library('Cripta'));
    const choose = await box().findByRole('button', { name: `Elegir mapa para ${PLACE}` });
    fireEvent.click(choose);
    fireEvent.click(box().getByRole('button', { name: 'Cancelar' }));
    expect(box().queryByRole('combobox')).toBeNull();
    expect(choose.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(choose);
    fireEvent.click(choose);
    fireEvent.click(choose);
    expect(box().queryByRole('combobox')).toBeNull();
  });

  test('with an empty library it says so instead of an empty list', async () => {
    await show(linkedTo(null), await library());
    fireEvent.click(await box().findByRole('button', { name: `Elegir mapa para ${PLACE}` }));
    expect(
      box().getByText('Tu mapoteca está vacía: genera un mapa o dibuja uno antes.'),
    ).toBeTruthy();
    expect(box().queryByRole('combobox')).toBeNull();
  });

  test('replaces a map that is gone with another one', async () => {
    await show(linkedTo(OTHER), await library('Cripta'));
    fireEvent.click(await box().findByRole('button', { name: `Elegir otro para ${PLACE}` }));
    pickMap(/Cripta/);
    expect(await linkedName('Cripta')).toBeTruthy();
    expect(box().queryByRole('alert')).toBeNull();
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

  test('unlinking closes an open list', async () => {
    await show(linkedTo(MAP), await library('Cripta'));
    fireEvent.click(await box().findByRole('button', { name: `Cambiar mapa para ${PLACE}` }));
    fireEvent.click(box().getByRole('button', { name: `Quitar el mapa de ${PLACE}` }));
    expect(box().queryByRole('combobox')).toBeNull();
  });

  test('a map that is gone can be unlinked too', async () => {
    await show(linkedTo(MAP), await library());
    fireEvent.click(await box().findByRole('button', { name: `Quitar el mapa de ${PLACE}` }));
    expect(box().queryByRole('alert')).toBeNull();
    expect(box().getByText('Este lugar aún no tiene mapa.')).toBeTruthy();
  });

  test('while the library is being read, a place that has a map only offers to unlink it', async () => {
    let release: () => void = () => {};
    const maps = await library('Cripta');
    const slow: MapRepository = {
      ...maps,
      outline: () => new Promise((resolve) => (release = () => resolve(maps.outline()))),
    };
    await show(linkedTo(MAP), slow);
    expect(box().getByText('Abriendo tu mapoteca…')).toBeTruthy();
    expect(buttons()).toStrictEqual(['Quitar mapa']);
    expect(box().queryByText('Este lugar aún no tiene mapa.')).toBeNull();
    expect(box().queryByRole('alert')).toBeNull();
    await act(async () => release());
    expect(await linkedName('Cripta')).toBeTruthy();
    expect(box().queryByText('Abriendo tu mapoteca…')).toBeNull();
  });

  test('while the library is being read, a place with no map can already be drawn', async () => {
    const maps = await library('Cripta');
    const slow: MapRepository = { ...maps, outline: () => new Promise(() => {}) };
    await show(linkedTo(null), slow);
    expect(box().getByText('Este lugar aún no tiene mapa.')).toBeTruthy();
    expect(buttons()).toStrictEqual(['Generar mapa']);
  });

  test.each([
    ['says why', async () => ({ ok: false, error: 'network' }) as const],
    ['says it is unknown', () => Promise.reject(new Error('boom'))],
  ])('a library that cannot be read %s, and reading it again works', async (_name, failing) => {
    const maps = await library('Cripta');
    let broken = true;
    const flaky = {
      ...maps,
      outline: () =>
        broken ? (failing() as ReturnType<MapRepository['outline']>) : maps.outline(),
    } as MapRepository;
    await show(linkedTo(MAP), flaky);
    const alert = await box().findByRole('alert');
    expect(alert.textContent).toBe(mapErrorMessage(_name === 'says why' ? 'network' : 'unknown'));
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

  test('has a bar of chips for a narrow screen, each with its name, count and state', async () => {
    await openWith(makeDossier());
    await ready();
    expect(chips().getAllByRole('button')).toHaveLength(7);
    expect(chips().getByRole('button', { name: 'Escenas (1): 1 aviso' }).textContent).toContain(
      'Escenas 1',
    );
    expect(
      chips().getByRole('button', { name: 'Datos generales: Completa' }).textContent,
    ).toContain('General');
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

  test('says when everything is in order and offers no next one', async () => {
    await openWith(makeLinkedDossier());
    await ready();
    expect(side().getByText('Todo en orden')).toBeTruthy();
    expect(side().queryByRole('button', { name: 'Ir al siguiente pendiente' })).toBeNull();
    expect(side().getByRole('button', { name: /^Secretos/ }).textContent).toContain('1 secreto');
  });

  test('a section is empty until something is added to it', async () => {
    await openWith(emptyDossier());
    await ready();
    expect(side().getByRole('button', { name: /^Escenas/ }).textContent).toContain('○ Vacía');
    expect(side().getByText('Aún no hay escenas')).toBeTruthy();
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

  test('opening one by hand folds the others, and folding the open one leaves none open', async () => {
    await openWith(makeDossier());
    await ready();
    showSection('Escenas');
    showSection('PNJ');
    await waitFor(() => expect(section('Escenas').open).toBe(false));
    expect(section('PNJ').open).toBe(true);
    const npcs = section('PNJ');
    npcs.open = false;
    fireEvent(npcs, new Event('toggle'));
    await waitFor(() =>
      expect(side().getByRole('button', { name: /^PNJ/ }).getAttribute('aria-current')).toBeNull(),
    );
  });

  test('a late fold of a section that is no longer the open one changes nothing', async () => {
    await openWith(makeDossier());
    await ready();
    showSection('Escenas');
    showSection('PNJ');
    const scenes = section('Escenas');
    fireEvent(scenes, new Event('toggle'));
    expect(section('PNJ').open).toBe(true);
  });

  test('the general data takes the focus on its title', async () => {
    await openWith(makeDossier());
    await ready();
    showSection('PNJ');
    fireEvent.click(side().getByRole('button', { name: /^Datos generales/ }));
    await waitFor(() => expect(document.activeElement).toBe(field('Título')));
    expect(
      side()
        .getByRole('button', { name: /^Datos generales/ })
        .getAttribute('aria-current'),
    ).toBe('true');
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

  test('«next» takes the place of one that was fixed', async () => {
    await openWith(makeDossier());
    await ready();
    type('Premisa', '');
    const next = () =>
      fireEvent.click(side().getByRole('button', { name: 'Ir al siguiente pendiente' }));
    next();
    type('Premisa', 'Algo pasa.');
    next();
    await waitFor(() => expect(section('Escenas').open).toBe(true));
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

  test('opening one shuts the other, and its own button shuts it', async () => {
    await openWith(two());
    await ready();
    showSection('Escenas');
    const [first, second] = heads('Escenas');
    fireEvent.click(first!);
    expect(opened('Escenas')).toEqual([true, false]);
    expect(first!.getAttribute('aria-controls')).toBe(
      section('Escenas').querySelector('fieldset')!.closest('div')!.id,
    );
    fireEvent.click(second!);
    expect(opened('Escenas')).toEqual([false, true]);
    fireEvent.click(second!);
    expect(opened('Escenas')).toEqual([false, false]);
  });

  test('each list keeps its own open card', async () => {
    await openWith(makeDossier());
    await ready();
    showSection('Escenas');
    showSection('PNJ');
    fireEvent.click(heads('Escenas')[0]!);
    fireEvent.click(heads('PNJ')[0]!);
    expect(opened('Escenas')).toEqual([true]);
    expect(opened('PNJ')).toEqual([true]);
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

  test('the shut card of a place says where it is used, and a map of its own', async () => {
    await openWith(makeLinkedDossier());
    await ready();
    showSection('Lugares');
    expect(heads('Lugares')[0]!.textContent).toContain(
      'Mapa: sí · Aparece en: Escena 1, Encuentro 1',
    );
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

describe('what is told before saving', () => {
  const NOT_BLANK = 'Este campo no puede quedarse en blanco: escribe algo.';
  const bar = () => within(document.querySelector('.dossier-bar') as HTMLElement);
  const pressOnce = () => fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
  const panel = () => screen.queryByRole('region', { name: /Se puede guardar/ });
  const saves = (seated: Seat) =>
    seated.dossierStore.calls.filter((call) => call.startsWith('save')).length;

  test('a required field shows its problem once it is left, and not before', async () => {
    await openWith(makeDossier());
    await ready();
    type('Título', '');
    expect(screen.queryByText(NOT_BLANK)).toBeNull();
    fireEvent.blur(field('Título'));
    expect(screen.getByText(NOT_BLANK).id).toBe('dossier-title-error');
    expect(field('Título').getAttribute('aria-invalid')).toBe('true');
    expect(field('Título').getAttribute('aria-describedby')).toBe(
      'dossier-title-hint dossier-title-error',
    );
    type('Título', 'Otro');
    expect(screen.queryByText(NOT_BLANK)).toBeNull();
    expect(field('Título').getAttribute('aria-invalid')).toBeNull();
  });

  test('the field of an item says it too, and a field that is optional never does', async () => {
    await openWith(makeDossier());
    await ready();
    typeIn('PNJ 1: Marta', 'Nombre', '');
    typeIn('PNJ 1', 'Papel', '');
    fireEvent.blur(itemField('PNJ 1', 'Papel'));
    expect(within(card('PNJ 1')).queryByText(NOT_BLANK)).toBeNull();
    fireEvent.blur(itemField('PNJ 1', 'Nombre'));
    expect(within(card('PNJ 1')).getByText(NOT_BLANK)).toBeTruthy();
  });

  test('the bar counts what blocks saving and what only warns, and goes to the first that blocks', async () => {
    await openWith(makeDossier());
    await ready();
    expect(bar().getByText(/4 avisos/)).toBeTruthy();
    expect(bar().queryByText(/obligatorio/)).toBeNull();
    type('Título', '');
    typeIn('PNJ 1: Marta', 'Nombre', '');
    expect(bar().getByText(/Faltan 2 datos obligatorios/)).toBeTruthy();
    fireEvent.click(bar().getByRole('button', { name: 'Ir al primero' }));
    await waitFor(() => expect(document.activeElement).toBe(field('Título')));
    type('Título', 'Otro');
    expect(bar().getByText(/Falta 1 dato obligatorio/)).toBeTruthy();
    fireEvent.click(bar().getByRole('button', { name: 'Ir al primero' }));
    await waitFor(() => expect(document.activeElement).toBe(itemField('PNJ 1', 'Nombre')));
  });

  test('with only warnings «go to the first» goes to the first of them, and with none it is not there', async () => {
    await openWith(makeDossier());
    await ready();
    fireEvent.click(bar().getByRole('button', { name: 'Ir al primero' }));
    await waitFor(() =>
      expect(document.activeElement).toBe(itemField('Escena 1: La entrada', 'Título')),
    );
    cleanup();
    await openWith(makeLinkedDossier());
    await ready();
    expect(bar().queryByRole('button', { name: 'Ir al primero' })).toBeNull();
  });

  test('a failed save shows every field that blocks it, not only the first', async () => {
    const seated = await openWith(makeDossier());
    await ready();
    type('Título', '');
    typeIn('PNJ 1: Marta', 'Nombre', '');
    pressOnce();
    expect(panel()).toBeNull();
    expect(screen.getAllByText(NOT_BLANK)).toHaveLength(2);
    expect(within(card('PNJ 1')).getByText(NOT_BLANK)).toBeTruthy();
    expect(saves(seated)).toBe(1);
  });

  test('warnings are listed before saving, and saving goes ahead only when the person says so', async () => {
    const seated = await openWith(makeDossier());
    await ready();
    type('Título', 'Otro');
    pressOnce();
    const listed = await screen.findByRole('region', { name: /Se puede guardar/ });
    expect(document.activeElement).toBe(within(listed).getByRole('heading'));
    expect(
      within(listed)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      'La escena 1, "La entrada", no tiene lugar',
      'El encuentro 1, "Ratas", no tiene lugar',
      'El lugar "El pozo" no tiene mapa',
      'El lugar "El pozo" no se usa en ninguna escena ni encuentro',
    ]);
    expect(saves(seated)).toBe(1);
    fireEvent.click(within(listed).getByRole('button', { name: 'Guardar igualmente' }));
    expect(await screen.findByText('Dosier guardado.')).toBeTruthy();
    expect(panel()).toBeNull();
    expect((await saved(seated))!.dossier!.title).toBe('Otro');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Guardar' }));
  });

  test('it does not tell again while the warnings are the same, and does when they change', async () => {
    const seated = await openWith(makeDossier());
    await ready();
    type('Título', 'Otro');
    pressOnce();
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar igualmente' }));
    await screen.findByText('Dosier guardado.');
    type('Título', 'Y otro');
    pressOnce();
    await waitFor(() => expect(saves(seated)).toBe(3));
    expect(panel()).toBeNull();
    fireEvent.change(within(card('Encuentro 1: Ratas')).getByLabelText('Lugar'), {
      target: { value: id(2) },
    });
    pressOnce();
    expect(await screen.findByRole('region', { name: /Se puede guardar/ })).toBeTruthy();
    expect(saves(seated)).toBe(3);
  });

  test('«Revisar» goes to the first warning without saving, and an edit closes the panel', async () => {
    const seated = await openWith(makeDossier());
    await ready();
    type('Título', 'Otro');
    pressOnce();
    fireEvent.click(await screen.findByRole('button', { name: 'Revisar' }));
    expect(panel()).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(itemField('Escena 1: La entrada', 'Título')),
    );
    pressOnce();
    await screen.findByRole('region', { name: /Se puede guardar/ });
    type('Título', 'Uno más');
    expect(panel()).toBeNull();
    expect(saves(seated)).toBe(1);
  });

  test('a long list of warnings is cut short and says how many are left', async () => {
    const many = Array.from({ length: 9 }, (_, n) => ({
      id: id(200 + n),
      title: `Escena ${n}`,
      summary: '',
      placeIds: [],
      npcIds: [],
      treasureIds: [],
    }));
    await openWith({ ...makeLinkedDossier(), scenes: many });
    await ready();
    type('Título', 'Otro');
    pressOnce();
    const listed = await screen.findByRole('region', { name: /Se puede guardar/ });
    const lines = within(listed).getAllByRole('listitem');
    expect(lines).toHaveLength(7);
    expect(lines[6]!.textContent).toBe('y 3 más');
  });

  test('an encounter without a place says so in its card, until it has one', async () => {
    await openWith(makeDossier());
    await ready();
    const NO_PLACE = /Este encuentro no tiene lugar/;
    expect(within(card('Encuentro 1: Ratas')).getByText(NO_PLACE)).toBeTruthy();
    fireEvent.change(within(card('Encuentro 1: Ratas')).getByLabelText('Lugar'), {
      target: { value: id(2) },
    });
    expect(within(card('Encuentro 1: Ratas')).queryByText(NO_PLACE)).toBeNull();
  });
});
