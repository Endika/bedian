import { cleanup, fireEvent, screen, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { itemsOfReference } from '../../../../src/application/character/wizard/catalogue';
import { saveDraft } from '../../../../src/application/character/wizard/draftStorage';
import type { WizardAction } from '../../../../src/application/character/wizard/reducer';
import { validateDraft } from '../../../../src/application/character/wizard/validate';
import { fighterActions, play, profile } from '../../../application/character/wizard/wizardHarness';
import { createFakeAuth } from '../../../fakes/fakeAuth';
import { createFakeCharacterStore } from '../../../fakes/fakeCharacters';
import { renderApp } from '../../renderApp';
import { show, touchEverything } from './stepHelpers';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

const HUMAN: WizardAction[] = [
  { type: 'select-species', speciesId: 'human' },
  { type: 'select-background', backgroundId: 'soldier' },
];

describe('origin feats', () => {
  test('a human who is skilled picks skills and tools, up to the count of the feat', async () => {
    const actions: WizardAction[] = [
      { type: 'select-class', classId: 'fighter' },
      ...HUMAN,
      { type: 'set-species-choice', choiceId: 'versatile', optionId: 'skilled' },
    ];
    await show(actions, 'proficiencies');
    const group = screen.getByRole('group', { name: /^Competencias/ });
    expect(group.textContent).toContain('Competencias elegidas: 0 de 3');
    const boxes = within(group).getAllByRole('checkbox') as HTMLInputElement[];
    for (const box of boxes.slice(0, 3)) fireEvent.click(box);
    expect(group.textContent).toContain('Competencias elegidas: 3 de 3');
    expect(boxes.filter((box) => box.disabled).length).toBe(boxes.length - 3);
  });

  test('a human with Magic Initiate picks the list and the spells come after it', async () => {
    const actions: WizardAction[] = [
      { type: 'select-class', classId: 'fighter' },
      ...HUMAN,
      { type: 'set-species-choice', choiceId: 'versatile', optionId: 'magic-initiate' },
    ];
    await show(actions, 'spells');
    expect(screen.getByText(/Elige primero la lista de conjuros/)).toBeTruthy();
    cleanup();
    await show(actions, 'proficiencies');
    touchEverything();
    expect(screen.getByRole('group', { name: /^Lista de conjuros/ })).toBeTruthy();
    expect(screen.getByRole('group', { name: /^Aptitud mágica/ })).toBeTruthy();
    expect(screen.getByText(/se eligen en el paso de conjuros/)).toBeTruthy();
  });

  test('an elf or a tiefling with spells chooses the ability to cast them', async () => {
    await show(
      [
        { type: 'select-class', classId: 'fighter' },
        { type: 'select-species', speciesId: 'tiefling' },
        { type: 'select-background', backgroundId: 'soldier' },
      ],
      'origin',
    );
    const group = screen.getByRole('group', { name: 'Aptitud mágica de tu especie' });
    const radios = within(group).getAllByRole('radio') as HTMLInputElement[];
    fireEvent.click(radios[1] as HTMLInputElement);
    expect(radios[1]?.checked).toBe(true);
  });
});

describe('steps before the rest of the character is chosen', () => {
  test('proficiencies wait for a class, and spells for the species and background', async () => {
    await show([], 'proficiencies');
    expect(screen.getByText(/Elige primero una clase/)).toBeTruthy();
    cleanup();
    await show([{ type: 'select-class', classId: 'fighter' }], 'proficiencies');
    expect(screen.getByRole('group', { name: 'Habilidades de clase' })).toBeTruthy();
    cleanup();
    await show([{ type: 'select-class', classId: 'wizard' }], 'spells');
    expect(screen.getByRole('heading', { level: 2, name: /^6\. Conjuros/ })).toBeTruthy();
  });
});

describe('a feat of tools only', () => {
  test('it offers no skills', async () => {
    const toolsOnly = {
      ...profile,
      feats: profile.feats.map((feat) =>
        feat.id === 'skilled' && feat.choices?.kind === 'proficiencies'
          ? { ...feat, choices: { ...feat.choices, skills: false } }
          : feat,
      ),
    };
    await show(
      [
        { type: 'select-class', classId: 'fighter' },
        ...HUMAN,
        { type: 'set-species-choice', choiceId: 'versatile', optionId: 'skilled' },
      ],
      'proficiencies',
      toolsOnly,
    );
    const group = screen.getByRole('group', { name: /^Competencias/ });
    expect(within(group).queryByRole('checkbox', { name: /Sigilo/ })).toBeNull();
    expect(within(group).getAllByRole('checkbox').length).toBeGreaterThan(0);
  });
});

describe('point buy', () => {
  test('lowering a score gives the points back', async () => {
    await show(
      [
        { type: 'select-class', classId: 'fighter' },
        { type: 'set-method', method: 'point-buy' },
      ],
      'abilities',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Subir Fuerza' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bajar Fuerza' }));
    expect(screen.getByLabelText('Fuerza base').textContent).toBe('8');
  });
});

describe('the shop', () => {
  test('the search narrows what can be bought', async () => {
    await show(fighterActions, 'equipment');
    const search = screen.getByLabelText('Buscar objeto') as HTMLInputElement;
    fireEvent.input(search, { target: { value: 'zzzz-nothing' } });
    expect(screen.queryAllByRole('button', { name: /^Comprar / })).toHaveLength(0);
    fireEvent.input(search, { target: { value: 'cuerda' } });
    expect(screen.getAllByRole('button', { name: /^Comprar / }).length).toBeGreaterThan(0);
  });

  test('without class and background there are no packages to show', async () => {
    await show([], 'equipment');
    expect(screen.getByText(/Elige una clase y un trasfondo/)).toBeTruthy();
  });
});

describe('the last step', () => {
  test('a problem leads to the step that puts it right', async () => {
    await show([{ type: 'select-class', classId: 'fighter' }], 'identity');
    fireEvent.click(screen.getAllByRole('button', { name: /^Ir a «Origen»/ })[0] as HTMLElement);
    expect(screen.getByRole('heading', { level: 2, name: /^2\. Origen/ })).toBeTruthy();
  });

  test('a step that is no longer there falls back to the first one', async () => {
    saveDraft(localStorage, { ...play(fighterActions), step: 'spells' }, 'user-ana@example.com');
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    renderApp('/bedian/personajes/nuevo', { auth });
    expect(await screen.findByRole('heading', { level: 2, name: /^1\. Clase/ })).toBeTruthy();
  });

  test('the summary names the expertise of a rogue', async () => {
    const actions: WizardAction[] = [
      { type: 'select-class', classId: 'rogue' },
      ...HUMAN,
      { type: 'toggle', field: 'skillIds', id: 'stealth' },
      { type: 'toggle', field: 'skillIds', id: 'acrobatics' },
      { type: 'toggle', field: 'expertiseSkillIds', id: 'stealth' },
      { type: 'set-name', name: 'Brisa' },
      { type: 'set-gender', gender: 'feminine' },
    ];
    await show(actions, 'identity');
    expect(document.querySelector('.wz-sheet')?.textContent).toContain('Sigilo (pericia)');
  });

  test('saving twice at once creates the character once', async () => {
    saveDraft(localStorage, { ...play(fighterActions), step: 'identity' }, 'user-ana@example.com');
    const store = createFakeCharacterStore();
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    renderApp('/bedian/personajes/nuevo', { auth, characters: store.as('ana') });
    const button = await screen.findByRole('button', { name: 'Guardar personaje' });
    fireEvent.click(button);
    fireEvent.click(button);
    await screen.findByRole('heading', { level: 1, name: 'Personaje guardado' });
    expect(store.calls.filter((call) => call.startsWith('create:'))).toHaveLength(1);
  });
});

describe('validation of the free text', () => {
  test('a name or a personality that is too long is a problem', () => {
    const state = play(fighterActions).draft;
    const codes = (draft: typeof state) => validateDraft(draft, profile).map(({ code }) => code);
    expect(codes({ ...state, name: 'x'.repeat(61) })).toEqual(['name-too-long']);
    expect(
      codes({ ...state, personality: { ...state.personality, flaws: 'y'.repeat(601) } }),
    ).toEqual(['personality-too-long']);
    expect(codes({ ...state, name: 'x'.repeat(60) })).toEqual([]);
  });
});

describe('items by reference', () => {
  test('an item, or every item of a category', () => {
    expect(itemsOfReference(profile, { itemId: 'dice' }).map(({ id }) => id)).toEqual(['dice']);
    expect(itemsOfReference(profile, { categoryId: 'gaming-sets' }).map(({ id }) => id)).toContain(
      'dice',
    );
  });
});
