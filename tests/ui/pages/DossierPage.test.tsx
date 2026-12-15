import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { UNCONFIGURED_MESSAGE } from '../../../src/application/auth/messages';
import {
  type DossierRepository,
  NO_DOSSIER_VERSION,
} from '../../../src/application/campaign/dossier/DossierRepository';
import { dossierErrorMessage } from '../../../src/application/campaign/dossier/dossierMessages';
import { catalog } from '../../../src/content/catalog';
import type { Dossier } from '../../../src/domain/campaign/dossier/Dossier';
import type { CatalogEntry } from '../../../src/domain/catalog/CatalogEntry';
import { id, makeDossier } from '../../domain/campaign/dossier/dossierFixtures';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';
import { createFakeDossierStore } from '../../fakes/fakeDossiers';
import { renderApp } from '../renderApp';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

const USER = 'user-ana@example.com';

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

async function open(seated: Seat, dossiers: DossierRepository = seated.dossiers) {
  renderApp(pathOf(seated.id), { auth: seated.auth, campaigns: seated.campaigns, dossiers });
}

async function openWith(dossier: Dossier | null) {
  const seated = await seat();
  if (dossier) await seated.dossiers.save(seated.id, dossier, NO_DOSSIER_VERSION);
  await open(seated);
  return seated;
}

const general = () => within(document.querySelector('.dossier-general') as HTMLElement);
const ready = () => screen.findByText('Datos generales');
const field = (name: string | RegExp) => general().getByLabelText(name) as HTMLInputElement;
const type = (name: string | RegExp, value: string) =>
  fireEvent.input(field(name), { target: { value } });
const itemField = (group: string, name: string) =>
  within(screen.getByRole('group', { name: group })).getByLabelText(name) as HTMLInputElement;
const typeIn = (group: string, name: string, value: string) =>
  fireEvent.input(itemField(group, name), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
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
  test('offers three ways, the last one not yet', async () => {
    await openWith(null);
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Aún no hay dosier' }),
    ).toBeTruthy();
    const ai = screen.getByRole('button', { name: 'Que lo prepare la IA' }) as HTMLButtonElement;
    expect(ai.disabled).toBe(true);
    expect(ai.getAttribute('aria-describedby')).toBeTruthy();
    expect(screen.getAllByText('Próximamente')).toHaveLength(1);
    for (const name of ['Escribirlo a mano', 'Preparar desde el catálogo']) {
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
    const [, second] = catalog as [CatalogEntry, CatalogEntry, CatalogEntry];
    fireEvent.click(await screen.findByRole('button', { name: 'Preparar desde el catálogo' }));
    fireEvent.click(screen.getByRole('button', { name: `Cargar el dosier de ${second.title}` }));
    expect(screen.queryByRole('heading', { name: 'Aún no hay dosier' })).toBeNull();
    expect(field('Título').value).toBe(second.dossier.title);
    expect(document.activeElement).toBe(field('Título'));
    expect(screen.getByText('Tienes cambios sin guardar.')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe(
      `Se ha cargado el dosier de ${second.title}: revísalo y guarda cuando quieras.`,
    );
    expect(await saved(seated)).toBeNull();

    press('Guardar');
    await screen.findByText('Dosier guardado.');
    expect(await saved(seated)).toEqual({ dossier: second.dossier, version: 1 });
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
    expect(screen.getByRole('group', { name: 'Escena 1: Otra' })).toBeTruthy();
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
    expect(screen.getByRole('group', { name: 'Tesoro 1' })).toBeTruthy();
  });
});

describe('items', () => {
  test('adding one puts focus on its first field and says so', async () => {
    await openWith(makeDossier());
    await ready();
    showSection('Encuentros');
    press('Añadir un encuentro');
    const group = screen.getByRole('group', { name: 'Encuentro 2' });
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
        })),
      });
    const order = () =>
      screen
        .getAllByRole('group', { name: /^Escena/ })
        .map((group) => group.querySelector('legend')!.textContent);

    test('moves one up and down, keeping focus on the button that moved it', async () => {
      await openWith(three());
      await ready();
      showSection('Escenas');
      press('Subir Escena 2: Dos');
      expect(order()).toEqual(['Escena 1: Dos', 'Escena 2: Uno', 'Escena 3: Tres']);
      expect(screen.getByRole('status').textContent).toBe('Dos pasa al puesto 1 de 3.');
      press('Bajar Escena 1: Dos');
      expect(order()).toEqual(['Escena 1: Uno', 'Escena 2: Dos', 'Escena 3: Tres']);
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
      expect(order()).toEqual(['Escena 1: Dos', 'Escena 2: Tres', 'Escena 3: Uno']);
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Subir Escena 3: Uno' }),
      );
    });

    test('the first cannot go up and the last cannot go down', async () => {
      await openWith(three());
      await ready();
      showSection('Escenas');
      const up = screen.getByRole('button', { name: 'Subir Escena 1: Uno' }) as HTMLButtonElement;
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
      { id: id(30), title: 'Uno', summary: '' },
      { id: id(31), title: 'Dos', summary: '' },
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
      screen
        .getAllByRole('group', { name: /^Escena \d/ })
        .map((group) => group.textContent?.slice(0, 13)),
    ).toEqual(['Escena 1: Uno', 'Escena 2: Dos']);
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
    expect(screen.getAllByRole('group', { name: /^Escena \d/ })).toHaveLength(30);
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
    await waitFor(() => expect(observed).toHaveLength(2));
    const root = document.documentElement;
    expect(root.style.getPropertyValue('--dossier-header-h')).toBe('0px');
    expect(root.style.getPropertyValue('--dossier-bar-h')).toBe('0px');
    expect(observed.map((element) => element.className)).toEqual(['shell-header', 'dossier-bar']);
    Object.defineProperty(observed[1], 'offsetHeight', { value: 96 });
    act(() => measure());
    expect(root.style.getPropertyValue('--dossier-bar-h')).toBe('96px');
    cleanup();
    await waitFor(() => expect(disconnected).toBe(true));
    expect(root.style.getPropertyValue('--dossier-bar-h')).toBe('');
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
