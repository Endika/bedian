import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { describe, expect, test, vi } from 'vitest';
import {
  type DossierRepository,
  NO_DOSSIER_VERSION,
} from '../../../src/application/campaign/dossier/DossierRepository';
import { dossierErrorMessage } from '../../../src/application/campaign/dossier/dossierMessages';
import { id } from '../../domain/campaign/dossier/dossierFixtures';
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
