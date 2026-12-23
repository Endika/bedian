import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { CharacterStoreError } from '../../../../src/application/character/CharacterRepository';
import { characterErrorMessage } from '../../../../src/application/character/messages';
import { buildCharacter } from '../../../../src/application/character/wizard/build';
import {
  DRAFT_STORAGE_KEY,
  readDraft,
  saveDraft,
} from '../../../../src/application/character/wizard/draftStorage';
import type { Character } from '../../../../src/domain/character/Character';
import { fighterActions, play, profile } from '../../../application/character/wizard/wizardHarness';
import { createFakeAuth } from '../../../fakes/fakeAuth';
import { createFakeCharacterStore } from '../../../fakes/fakeCharacters';
import {
  createFakeProfiles,
  createFakeRandom,
  FAKE_CHARACTER_ID,
  FAKE_SEED,
} from '../../../fakes/fakeProfiles';
import { renderApp } from '../../renderApp';

const PATH = '/bedian/personajes/nuevo';

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function signedIn() {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  return auth;
}

async function openWizard(
  setup: Parameters<typeof renderApp>[1] = {},
  opening = /^1\. Clase/,
  path = PATH,
) {
  const auth = setup.auth ?? (await signedIn());
  const rendered = renderApp(path, { ...setup, auth });
  await screen.findByRole('heading', { level: 2, name: opening });
  return rendered;
}

const radio = (name: RegExp | string) => screen.getByRole('radio', { name });
const check = (name: RegExp | string) => fireEvent.click(radio(name));
const box = (name: RegExp | string) => fireEvent.click(screen.getByRole('checkbox', { name }));
const next = () => fireEvent.click(screen.getByRole('button', { name: /^Siguiente/ }));
const back = () => fireEvent.click(screen.getByRole('button', { name: 'Atrás' }));
const pick = (label: RegExp | string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const heading = () => screen.getByRole('heading', { level: 2, name: /^\d\. / }).textContent;

async function playFighter() {
  check(/^Femenino/);
  check(/^Guerrera/);
  next();
  check(/^Soldado/);
  check(/^Human[oae]/);
  pick('Diestro: habilidad', 'stealth');
  pick('Versátil: dote de origen', 'alert');
  box(/^Elfo/);
  box(/^Enano/);
  next();
  fireEvent.click(screen.getByRole('button', { name: /reparto recomendado/ }));
  pick('+2 a', 'str');
  pick('+1 a', 'con');
  next();
  box(/^Perspicacia/);
  box(/^Supervivencia/);
  pick('Herramienta de tu trasfondo', 'dice');
  check(/^Tiro con arco/);
  box(/^Espadón/);
  box(/^Hacha a dos manos/);
  box(/^Hacha de mano/);
  next();
  fireEvent.click(
    within(screen.getByRole('group', { name: 'Equipo de tu clase' })).getByRole('radio', {
      name: /^Opción A/,
    }),
  );
  fireEvent.click(
    within(screen.getByRole('group', { name: 'Equipo de tu trasfondo' })).getByRole('radio', {
      name: /^Opción A/,
    }),
  );
  pick(/^Tu elección de/, 'dice');
}

describe('access', () => {
  test('the rules are awaited, can fail, and are opened again on retry', async () => {
    const profiles = createFakeProfiles();
    profiles.failNext();
    renderApp(PATH, { auth: await signedIn(), profiles });
    expect((await screen.findByRole('alert')).textContent).toContain('cuervos mensajeros');
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await screen.findByRole('heading', { level: 2, name: /^1\. Clase/ });
    expect(profiles.calls).toBe(2);
  });
});

describe('the steps', () => {
  test('there is one h1, an ordered list of steps and the first one is current', async () => {
    await openWizard();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    const steps = within(screen.getByRole('navigation', { name: 'Pasos del asistente' }));
    expect(steps.getAllByRole('listitem')).toHaveLength(6);
    expect(steps.getByRole('button', { name: /^Clase/ }).getAttribute('aria-current')).toBe('step');
    expect(steps.getByRole('button', { name: /^Origen/ }).hasAttribute('aria-current')).toBe(false);
  });

  test('the class names take the gender chosen, and before it the masculine form', async () => {
    await openWizard();
    expect(radio(/^Guerrero/)).toBeTruthy();
    check(/^No binario u otro/);
    expect(radio(/^Guerrere/)).toBeTruthy();
    check(/^Femenino/);
    expect(radio(/^Guerrera/)).toBeTruthy();
  });

  test('the focus moves to the heading of the step, and going back keeps everything', async () => {
    await openWizard();
    check(/^Femenino/);
    check(/^Guerrera/);
    next();
    expect(heading()).toBe('2. Origen');
    expect(document.activeElement?.id).toBe('step-heading');
    check(/^Soldado/);
    back();
    expect(heading()).toBe('1. Clase');
    expect((radio(/^Guerrera/) as HTMLInputElement).checked).toBe(true);
    next();
    expect((radio(/^Soldado/) as HTMLInputElement).checked).toBe(true);
  });

  test('a visited step with problems is marked, and it can be reached from the indicator', async () => {
    await openWizard();
    next();
    fireEvent.click(
      within(screen.getByRole('navigation', { name: 'Pasos del asistente' })).getByRole('button', {
        name: /Clase/,
      }),
    );
    expect(heading()).toBe('1. Clase');
    expect(screen.getByRole('button', { name: /Origen\s*\(con cosas por revisar\)/ })).toBeTruthy();
  });

  test('the sheet panel opens and closes', async () => {
    await openWizard();
    const toggle = screen.getByRole('button', { name: 'Ver ficha' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(
      screen.getByRole('button', { name: 'Ocultar ficha' }).getAttribute('aria-expanded'),
    ).toBe('true');
    expect(screen.getByText('Sin nombre aún')).toBeTruthy();
  });
});

describe('the whole way', () => {
  test('a fighter is made and saved, then the draft is gone and the sheet page is shown', async () => {
    const store = createFakeCharacterStore();
    await openWizard({ characters: store.as('ana') });
    await playFighter();
    next();
    expect(heading()).toBe('6. Identidad y resumen');
    expect(screen.getByRole('button', { name: 'Guardar personaje' }).hasAttribute('disabled')).toBe(
      true,
    );
    fireEvent.input(screen.getByLabelText('Nombre del personaje'), { target: { value: 'Aldara' } });
    expect(
      (screen.getByRole('button', { name: 'Guardar personaje' }) as HTMLButtonElement).disabled,
    ).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Guardar personaje' }));
    await screen.findByRole('heading', { level: 1, name: 'Aldara' });
    expect(store.calls).toContain(`create:ana:${FAKE_CHARACTER_ID}`);
    expect(localStorage.getItem(DRAFT_STORAGE_KEY)).toBeNull();
    expect(location.pathname).toBe(`/bedian/personajes/${FAKE_CHARACTER_ID}`);
  });

  test('started from a seat it goes back to that table with the new character waiting', async () => {
    const campaign = 'a0000000-0000-4000-8000-000000000001';
    await openWizard({}, /^1\. Clase/, `${PATH}?campana=${campaign}`);
    await playFighter();
    next();
    fireEvent.input(screen.getByLabelText('Nombre del personaje'), { target: { value: 'Aldara' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar personaje' }));
    await waitFor(() =>
      expect(location.pathname + location.search).toBe(
        `/bedian/campanas/${campaign}?personaje=${FAKE_CHARACTER_ID}`,
      ),
    );
  });
});

describe('the draft', () => {
  test('it is kept in the browser and comes back after a reload', async () => {
    const auth = await signedIn();
    await openWizard({ auth });
    check(/^Femenino/);
    check(/^Guerrera/);
    next();
    cleanup();
    renderApp(PATH, { auth });
    await screen.findByRole('heading', { level: 2, name: /^2\. Origen/ });
    back();
    expect((radio(/^Guerrera/) as HTMLInputElement).checked).toBe(true);
  });

  test('a corrupt draft starts fresh with a friendly notice', async () => {
    localStorage.setItem(DRAFT_STORAGE_KEY, '{ not json');
    await openWizard();
    expect(screen.getByText(/borrador estaba emborronado/)).toBeTruthy();
    expect(heading()).toBe('1. Clase');
  });
});

describe('a change of class', () => {
  test('tells what it took away, in a status that goes when the step does', async () => {
    saveDraft(localStorage, { ...play(fighterActions), step: 'class' }, 'user-ana@example.com');
    await openWizard();
    expect(screen.queryByText(/Al cambiar de clase/)).toBeNull();
    check(/^Maga/);
    const notice = screen.getByText(
      'Al cambiar de clase se han quitado: habilidades, opciones de clase, maestrías con armas y paquete de equipo de la clase.',
    );
    expect(notice.getAttribute('role')).toBe('status');
    next();
    expect(screen.queryByText(/Al cambiar de clase/)).toBeNull();
  });
});

describe('saving', () => {
  const ERRORS: CharacterStoreError[] = ['conflict', 'too_many'];

  test.each(ERRORS)('a %s answer is shown in Spanish and nothing is lost', async (error) => {
    saveDraft(localStorage, { ...play(fighterActions), step: 'identity' }, 'user-ana@example.com');
    await openWizard(
      { characters: createFakeCharacterStore({ failWith: error }).as('ana') },
      /^6\. Identidad/,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Guardar personaje' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(
      error === 'conflict'
        ? 'Ese pergamino ya está en el archivo con otra letra: un personaje con este mismo identificador se guardó antes con otros datos. Puedes guardar este como un personaje nuevo.'
        : characterErrorMessage(error),
    );
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Guardar personaje' }) as HTMLButtonElement).disabled,
      ).toBe(false),
    );
    expect(readDraft(localStorage, 'user-ana@example.com').kind).toBe('found');
    expect(!!screen.queryByRole('button', { name: 'Guardar como personaje nuevo' })).toBe(
      error === 'conflict',
    );
  });

  test('a conflict can be saved as a new character, with a new id', async () => {
    const NEW_ID = '7a6f3d6e-6a0b-4a6e-9f55-0b6f1d6f3c11';
    const state = { ...play(fighterActions), step: 'identity' as const };
    saveDraft(localStorage, state, 'user-ana@example.com');
    const store = createFakeCharacterStore();
    const mine = store.as('ana');
    const other = buildCharacter({ ...state.draft, name: 'Otra' }, profile) as Character;
    expect((await mine.create(other, profile.id)).ok).toBe(true);
    await openWizard(
      { characters: mine, random: createFakeRandom(FAKE_SEED, NEW_ID) },
      /^6\. Identidad/,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Guardar personaje' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar como personaje nuevo' }));
    await screen.findByRole('heading', { level: 1, name: 'Aldara' });
    expect(store.calls.filter((call) => call.startsWith('create:'))).toEqual([
      `create:ana:${state.draft.characterId}`,
      `create:ana:${state.draft.characterId}`,
      `create:ana:${NEW_ID}`,
    ]);
    expect(location.pathname).toBe(`/bedian/personajes/${NEW_ID}`);
  });
});
