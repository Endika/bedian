import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { describe, expect, test, vi } from 'vitest';
import {
  type DossierRepository,
  NO_DOSSIER_VERSION,
} from '../../../src/application/campaign/dossier/DossierRepository';
import { dossierErrorMessage } from '../../../src/application/campaign/dossier/dossierMessages';
import { catalog } from '../../../src/content/catalog';
import type { CatalogEntry } from '../../../src/domain/catalog/CatalogEntry';
import { renderApp } from '../renderApp';
import {
  card,
  field,
  itemField,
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
  section,
  showSection,
  type,
  typeIn,
} from './dossierPageHarness';

onTheDossierPage();

describe('access', () => {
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
});

describe('no dossier yet', () => {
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

  test('gives a person the face they wear on the board, and takes it away', async () => {
    await openWith(makeDossier());
    await ready();
    showSection('PNJ');
    card(/^PNJ 1/);
    const face = () => screen.getByLabelText('Retrato') as HTMLSelectElement;
    expect(face().value).toBe('');
    fireEvent.change(face(), { target: { value: 'gente-tabernera' } });
    expect(face().selectedOptions[0]?.textContent).toBe('Tabernera');
    fireEvent.change(face(), { target: { value: '' } });
    expect(face().value).toBe('');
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

  test('removing one puts focus on the add button and says so', async () => {
    await openWith(makeDossier());
    await ready();
    showSection('Escenas');
    press('Quitar Escena 1: La entrada');
    expect(screen.queryByRole('group', { name: /Escena 1/ })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Añadir una escena' }));
    expect(screen.getByRole('status').textContent).toBe('Se ha quitado la escena 1: La entrada.');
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

describe('limits in sight', () => {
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
});
