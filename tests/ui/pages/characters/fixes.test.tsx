import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { WizardIssue } from '../../../../src/application/character/wizard/validate';
import type { WizardAction } from '../../../../src/application/character/wizard/WizardAction';
import { IssueList } from '../../../../src/ui/pages/characters/IssueList';
import { profile } from '../../../application/character/wizard/wizardHarness';
import { show } from './stepHelpers';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

const SOLDIER: WizardAction[] = [
  { type: 'select-class', classId: 'fighter' },
  { type: 'select-species', speciesId: 'human' },
  { type: 'select-background', backgroundId: 'soldier' },
];

const optionsOf = (select: HTMLElement) =>
  [...(select as HTMLSelectElement).options].map(({ value, disabled }) => [value, disabled]);

describe('the increase of the background', () => {
  test('an ability chosen in one select cannot be chosen in the other', async () => {
    await show([...SOLDIER, { type: 'use-suggested-scores' }], 'abilities');
    const plusTwo = screen.getByLabelText('+2 a');
    const plusOne = screen.getByLabelText('+1 a');
    expect(optionsOf(plusTwo)).toEqual([
      ['', false],
      ['str', false],
      ['dex', false],
      ['con', false],
    ]);
    fireEvent.change(plusTwo, { target: { value: 'str' } });
    expect(optionsOf(plusOne)).toEqual([
      ['', false],
      ['str', true],
      ['dex', false],
      ['con', false],
    ]);
    fireEvent.change(plusOne, { target: { value: 'con' } });
    expect(optionsOf(plusTwo)).toEqual([
      ['', false],
      ['str', false],
      ['dex', false],
      ['con', true],
    ]);
    expect((plusTwo as HTMLSelectElement).value).toBe('str');
  });

  test('the hint lists the abilities of the background', async () => {
    await show(SOLDIER, 'abilities');
    expect(screen.getByText('Tu trasfondo mejora Fuerza, Destreza y Constitución.')).toBeTruthy();
  });
});

describe('skilled', () => {
  test('marks the skills the character has already, and only those', async () => {
    await show(
      [
        ...SOLDIER,
        { type: 'set-species-choice', choiceId: 'versatile', optionId: 'skilled' },
        { type: 'set-species-choice', choiceId: 'skillful', optionId: 'stealth' },
        { type: 'toggle', field: 'skillIds', id: 'insight' },
      ],
      'proficiencies',
    );
    const group = screen.getByRole('group', { name: /^Competencias de tu especie/ });
    const label = (name: string) =>
      (
        within(group)
          .getByRole('checkbox', { name: new RegExp(`^${name}`) })
          .closest('label') as HTMLElement
      ).textContent;
    expect(label('Atletismo')).toBe('AtletismoYa la tienes');
    expect(label('Intimidación')).toBe('IntimidaciónYa la tienes');
    expect(label('Sigilo')).toBe('SigiloYa la tienes');
    expect(label('Perspicacia')).toBe('PerspicaciaYa la tienes');
    expect(label('Acrobacias')).toBe('Acrobacias');
  });
});

describe('names of lists and legends of spells', () => {
  const sage: WizardAction[] = [
    { type: 'select-class', classId: 'fighter' },
    { type: 'select-species', speciesId: 'human' },
    { type: 'select-background', backgroundId: 'sage' },
    { type: 'set-gender', gender: 'feminine' },
    { type: 'set-species-choice', choiceId: 'versatile', optionId: 'magic-initiate' },
    { type: 'set-feat-field', source: 'species', field: 'listClassId', value: 'wizard' },
    { type: 'set-feat-field', source: 'background', field: 'abilityId', value: 'int' },
  ];

  test('the list of a feat is named by the class, not by the gender of the character', async () => {
    await show(sage, 'proficiencies');
    expect(screen.getByText('Lista de conjuros: Mago')).toBeTruthy();
    const lists = screen.getByRole('group', { name: 'Lista de conjuros de tu especie' });
    expect(
      within(lists)
        .getAllByRole('radio')
        .map((radio) => radio.closest('label')?.textContent),
    ).toEqual(['Clérigo', 'Druida', 'Mago']);
  });

  test('two Magic Initiate say where each comes from', async () => {
    await show(sage, 'spells');
    for (const source of ['de tu trasfondo', 'de tu especie']) {
      expect(
        screen.getByRole('group', { name: `Trucos de «Iniciado en la magia» ${source}` }),
      ).toBeTruthy();
      expect(
        screen.getByRole('group', { name: `Conjuro de «Iniciado en la magia» ${source}` }),
      ).toBeTruthy();
    }
  });
});

describe('the list of problems', () => {
  test('errors come before warnings, each group in its order', () => {
    const issues: WizardIssue[] = [
      { code: 'skill-redundant', subject: 'arcana', severity: 'warning' },
      { code: 'no-class', subject: 'class', severity: 'error' },
      { code: 'language-redundant', subject: 'elvish', severity: 'warning' },
      { code: 'unknown-species', subject: 'species', severity: 'error' },
    ];
    render(
      <IssueList
        id="x"
        heading="Hay problemas"
        issues={issues}
        profile={profile}
        steps={['class', 'origin', 'proficiencies', 'identity']}
        gender={null}
      />,
    );
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'El cartel de reclutamiento sigue vacío: elige una clase.',
      'La cuna sigue vacía: elige una especie.',
      'Aviso: Ya dominas «Conocimiento arcano»: elige otra para no desperdiciar la elección.',
      'Aviso: Ya conoces «Elfo»: elige otro idioma para no gastar la elección.',
    ]);
  });
});

describe('a select that cannot be left empty', () => {
  test('the empty choice is offered until there is an item, and then it goes', async () => {
    await show(
      [
        ...SOLDIER,
        { type: 'set-package', which: 'class', id: 'a' },
        { type: 'set-package', which: 'background', id: 'a' },
      ],
      'equipment',
    );
    const select = screen.getByLabelText('Tu elección de «Juegos»') as HTMLSelectElement;
    expect([...select.options].map(({ value }) => value)[0]).toBe('');
    expect(select.options[0]?.textContent).toBe('Elige un objeto');
    fireEvent.change(select, { target: { value: 'dice' } });
    const after = screen.getByLabelText('Tu elección de «Juegos»') as HTMLSelectElement;
    expect([...after.options].map(({ value }) => value)).not.toContain('');
    expect(after.value).toBe('dice');
  });
});

describe('the notice of what was cleared', () => {
  test('the same status is there from the start and only changes its text', async () => {
    await show([...SOLDIER, { type: 'toggle', field: 'skillIds', id: 'insight' }], 'class');
    const quiet = screen
      .getAllByRole('status')
      .find(
        (node) => node.classList.contains('visually-hidden') && node.textContent === '',
      ) as HTMLElement;
    expect(quiet).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /^Mag/ }));
    expect(quiet.isConnected).toBe(true);
    expect(quiet.className).toBe('panel');
    expect(quiet.textContent).toBe('Al cambiar de clase se han quitado: habilidades.');
  });
});
