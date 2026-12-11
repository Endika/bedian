import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { hitPointSeed } from '../../../../src/application/character/levelUp/rollSeed';
import { characterErrorMessage } from '../../../../src/application/character/messages';
import { RELOADED } from '../../../../src/application/character/sheet/messages';
import { rollHitPoints } from '../../../../src/domain/character/levelUp';
import { seededRng } from '../../../../src/domain/shared/seededRng';
import { classLevels } from '../../../domain/character/characterFixtures';
import { clericCharacter } from '../../../domain/character/creationFixtures';
import { createFakeCharacterStore } from '../../../fakes/fakeCharacters';
import { renderApp } from '../../renderApp';
import { FIGHTER_ID, fighter, openAt, signedIn, USER, WIZARD_ID, wizard } from './sheetHarness';

const forced = vi.hoisted(() => ({ issues: null as null | readonly object[] }));

vi.mock('../../../../src/application/character/levelUp/plan', async (importOriginal) => {
  const real =
    await importOriginal<typeof import('../../../../src/application/character/levelUp/plan')>();
  return {
    ...real,
    previewLevelUp: (...args: Parameters<typeof real.previewLevelUp>) =>
      forced.issues === null ? real.previewLevelUp(...args) : { ok: false, issues: forced.issues },
  };
});

afterEach(() => {
  cleanup();
  forced.issues = null;
});

const path = (id: string) => `/personajes/${id}/subir`;
const step = () => screen.getByRole('heading', { level: 2 }).textContent;
const next = () => {
  const button = screen.getByRole('button', { name: /^Siguiente/ }) as HTMLButtonElement;
  expect(button.disabled).toBe(false);
  fireEvent.click(button);
};
const radio = (name: string | RegExp) => fireEvent.click(screen.getByRole('radio', { name }));
const check = (name: string | RegExp) => fireEvent.click(screen.getByRole('checkbox', { name }));
const loaded = async (name: string | RegExp) => screen.findByRole('radio', { name });
const counter = (text: string) => screen.getByText(text);
const pointsOf = (name: string) =>
  screen.getByText(`Puntos en ${name}:`).parentElement?.textContent;
const rolledText = () => document.querySelector('.sheet-roll')?.textContent;
const aria = (name: string) => screen.getByRole('button', { name }).getAttribute('aria-disabled');
const stored = async (
  repository: { get: (id: string) => Promise<unknown> },
  id: string,
): Promise<ReturnType<typeof fighter>> =>
  ((await repository.get(id)) as { value: { character: ReturnType<typeof fighter> } }).value
    .character;

describe('a fighter going to level two', () => {
  test('picks the class and the hit points, reviews, and saves', async () => {
    const { repository } = await openAt(path(FIGHTER_ID), [fighter(300)]);
    await loaded(/^Guerrera/);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Subir de nivel');
    expect(screen.getByText('Elige cómo crece Aldara en este nivel.')).toBeTruthy();
    expect(screen.getByText('Paso 1')).toBeTruthy();
    expect(step()).toBe('Clase');
    expect(
      screen.getAllByRole('radio').map((option) => option.closest('label')?.textContent),
    ).toStrictEqual([
      'BárbaraClase nuevaEmpiezas esta clase en el nivel 1.',
      'GuerreraPasa al nivel 2 de la clase.',
      'PícaraClase nuevaEmpiezas esta clase en el nivel 1.',
    ]);
    expect(screen.getByRole('link', { name: 'Cancelar' }).getAttribute('href')).toBe(
      `/bedian/personajes/${FIGHTER_ID}`,
    );
    expect(screen.queryByRole('button', { name: /^Siguiente/ })).toBeNull();
    radio(/^Guerrera/);
    expect(screen.getByText('Paso 1 de 3')).toBeTruthy();
    next();
    expect(step()).toBe('Puntos de golpe');
    expect(document.activeElement?.textContent).toBe('Puntos de golpe');
    expect(screen.getByText('Aún no has elegido.')).toBeTruthy();
    expect((screen.getByRole('button', { name: /^Siguiente/ }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Valor fijo: 6' }));
    expect(screen.getByText('Has elegido el valor fijo: 6.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Valor fijo: 6' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    next();
    expect(step()).toBe('Revisión');
    expect(screen.getByText('Nivel').nextElementSibling?.textContent).toBe('1 → 2');
    expect(screen.getByText('Puntos de golpe máximos').nextElementSibling?.textContent).toBe(
      '12 → 20',
    );
    expect(screen.queryByRole('button', { name: /^Siguiente/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Subir de nivel' }));
    await screen.findByRole('heading', { level: 1, name: 'Aldara' });
    expect(location.pathname).toBe(`/bedian/personajes/${FIGHTER_ID}`);
    expect(screen.getByText('Guerrera · Humana · Soldado · Nivel 2')).toBeTruthy();
    const character = await stored(repository, FIGHTER_ID);
    expect(character.classes).toStrictEqual([
      { classId: 'fighter', subclassId: null, level: 2, hitPointRolls: [6] },
    ]);
  });

  test('can go back, and what was chosen stays', async () => {
    await openAt(path(FIGHTER_ID), [fighter(300)]);
    await loaded(/^Guerrera/);
    radio(/^Guerrera/);
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Valor fijo: 6' }));
    fireEvent.click(screen.getByRole('button', { name: 'Atrás' }));
    expect(step()).toBe('Clase');
    expect((screen.getByRole('radio', { name: /^Guerrera/ }) as HTMLInputElement).checked).toBe(
      true,
    );
    radio(/^Guerrera/);
    next();
    expect(screen.getByText('Has elegido el valor fijo: 6.')).toBeTruthy();
  });

  test('a roll shows the die, seeded by the character and the level, and cannot be thrown again', async () => {
    const { repository } = await openAt(path(FIGHTER_ID), [fighter(300)]);
    await loaded(/^Guerrera/);
    radio(/^Guerrera/);
    next();
    const roll = screen.getByRole('button', { name: 'Tirar el d10' });
    roll.focus();
    fireEvent.click(roll);
    const rolled = (rollHitPoints(10, seededRng(hitPointSeed(FIGHTER_ID, 2))) as { value: number })
      .value;
    expect(rolledText()).toBe(`${rolled} Has sacado un ${rolled} en el d10.`);
    expect(document.activeElement).toBe(roll);
    fireEvent.click(roll);
    expect(rolledText()).toBe(`${rolled} Has sacado un ${rolled} en el d10.`);
    expect(aria('Tirar el d10')).toBe('true');
    expect(aria('Valor fijo: 6')).toBe('true');
    expect(screen.getByRole('button', { name: 'Valor fijo: 6' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Valor fijo: 6' }));
    expect(rolledText()).toContain(`Has sacado un ${rolled}`);
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Subir de nivel' }));
    await screen.findByRole('heading', { level: 1, name: 'Aldara' });
    expect((await stored(repository, FIGHTER_ID)).classes[0]?.hitPointRolls).toStrictEqual([
      rolled,
    ]);
  });

  test('the same die comes up after switching class and back, and after opening the page again', async () => {
    const wanted = (rollHitPoints(10, seededRng(hitPointSeed(FIGHTER_ID, 2))) as { value: number })
      .value;
    const rollOnce = () => {
      fireEvent.click(screen.getByRole('button', { name: 'Tirar el d10' }));
      return rolledText();
    };
    const { store, repository } = await openAt(path(FIGHTER_ID), [fighter(300)]);
    await loaded(/^Guerrera/);
    radio(/^Guerrera/);
    next();
    const first = rollOnce();
    expect(first).toBe(`${wanted} Has sacado un ${wanted} en el d10.`);
    fireEvent.click(screen.getByRole('button', { name: 'Atrás' }));
    radio(/^Bárbara/);
    radio(/^Guerrera/);
    next();
    expect(screen.getByText('Aún no has elegido.')).toBeTruthy();
    expect(rollOnce()).toBe(first);
    cleanup();
    await openAt(path(FIGHTER_ID), [], { characters: repository });
    await loaded(/^Guerrera/);
    radio(/^Guerrera/);
    next();
    expect(rollOnce()).toBe(first);
    expect(store).toBeTruthy();
  });
});

describe('only what the class allows', () => {
  test('a character that meets no requirement for another class can only go on with its own', async () => {
    const weak = fighter(300, {
      baseAbilityScores: { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 },
    });
    await openAt(path(FIGHTER_ID), [weak]);
    await loaded(/^Guerrera/);
    expect(screen.getAllByRole('radio')).toHaveLength(1);
    expect(screen.queryByText('Clase nueva')).toBeNull();
  });

  test('another class is offered when its requirements are met, with its training', async () => {
    const { repository } = await openAt(path(FIGHTER_ID), [fighter(300)]);
    await loaded(/^Pícara/);
    radio(/^Pícara/);
    expect(screen.getByText('Paso 1 de 5')).toBeTruthy();
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Valor fijo: 5' }));
    next();
    expect(step()).toBe('Elecciones');
    next_disabled();
    check('Sigilo');
    expect(counter('Elegidos: 1 de 2')).toBeTruthy();
    check('Acrobacias');
    next_disabled();
    const language = screen
      .getAllByRole('group')
      .find((group) => group.querySelector('legend')?.textContent === 'Jerga de ladrones');
    expect(language).toBeTruthy();
    fireEvent.click(within(language as HTMLElement).getAllByRole('checkbox')[0] as HTMLElement);
    next_disabled();
    check('Atletismo');
    next();
    expect(step()).toBe('Maestrías');
    for (const weapon of ['Daga', 'Estoque']) check(new RegExp(`^${weapon}`));
    next();
    expect(step()).toBe('Revisión');
    fireEvent.click(screen.getByRole('button', { name: 'Subir de nivel' }));
    await screen.findByRole('heading', { level: 1, name: 'Aldara' });
    const character = await stored(repository, FIGHTER_ID);
    expect(character.classes.map(({ classId, level }) => [classId, level])).toStrictEqual([
      ['fighter', 1],
      ['rogue', 1],
    ]);
  });
});

function next_disabled() {
  expect((screen.getByRole('button', { name: /^Siguiente/ }) as HTMLButtonElement).disabled).toBe(
    true,
  );
}

describe('a wizard going to level two', () => {
  test('picks the scholar skill and the spells', async () => {
    const { repository } = await openAt(path(WIZARD_ID), [wizard(300)]);
    await loaded(/^Mague/);
    radio(/^Mague/);
    expect(screen.getByText('Paso 1 de 5')).toBeTruthy();
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Valor fijo: 4' }));
    next();
    expect(step()).toBe('Elecciones');
    next_disabled();
    check('Historia');
    next();
    expect(step()).toBe('Conjuros');
    expect(counter('Trucos elegidos: 3 de 3')).toBeTruthy();
    expect(counter('Conjuros anotados: 6 de 8')).toBeTruthy();
    expect(counter('Conjuros preparados: 4 de 5')).toBeTruthy();
    next_disabled();
    const book = screen.getByRole('group', { name: 'Libro de conjuros' });
    const free = within(book)
      .getAllByRole('checkbox')
      .filter((box) => !(box as HTMLInputElement).disabled && !(box as HTMLInputElement).checked);
    fireEvent.click(free[0] as HTMLElement);
    fireEvent.click(free[1] as HTMLElement);
    expect(counter('Conjuros anotados: 8 de 8')).toBeTruthy();
    const prepared = screen.getByRole('group', { name: 'Conjuros preparados' });
    const open = within(prepared)
      .getAllByRole('checkbox')
      .filter((box) => !(box as HTMLInputElement).disabled && !(box as HTMLInputElement).checked);
    fireEvent.click(open[0] as HTMLElement);
    expect(counter('Conjuros preparados: 5 de 5')).toBeTruthy();
    next();
    expect(step()).toBe('Revisión');
    fireEvent.click(screen.getByRole('button', { name: 'Subir de nivel' }));
    await screen.findByRole('heading', { level: 1, name: 'Merel' });
    const character = await stored(repository, WIZARD_ID);
    expect(character.spells.byClass.wizard?.spellbookIds).toHaveLength(8);
    expect(character.spells.byClass.wizard?.preparedIds).toHaveLength(5);
    expect(character.classes[0]?.level).toBe(2);
  });

  test('taking back a spell added to the book also takes it out of the prepared ones', async () => {
    await openAt(path(WIZARD_ID), [wizard(300)]);
    await loaded(/^Mague/);
    radio(/^Mague/);
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Valor fijo: 4' }));
    next();
    check('Historia');
    next();
    const open = (group: string) =>
      within(screen.getByRole('group', { name: group }))
        .getAllByRole('checkbox')
        .filter((box) => !(box as HTMLInputElement).disabled && !(box as HTMLInputElement).checked);
    const added = open('Libro de conjuros')[0] as HTMLInputElement;
    fireEvent.click(added);
    fireEvent.click(
      open('Conjuros preparados').find(
        (box) => (box as HTMLInputElement).value === added.value,
      ) as HTMLElement,
    );
    expect(counter('Conjuros preparados: 5 de 5')).toBeTruthy();
    fireEvent.click(added);
    expect(counter('Conjuros anotados: 6 de 8')).toBeTruthy();
    expect(counter('Conjuros preparados: 4 de 5')).toBeTruthy();
  });
});

describe('the later levels', () => {
  const fighterTwo = fighter(900, {
    classes: [classLevels('fighter', 2)],
  });

  test('level three asks for the subclass', async () => {
    const { repository } = await openAt(path(FIGHTER_ID), [fighterTwo]);
    await loaded(/^Guerrera/);
    radio(/^Guerrera/);
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Valor fijo: 6' }));
    next();
    expect(step()).toBe('Subclase');
    next_disabled();
    expect(screen.getByText('Rasgos de Campeona', { exact: false })).toBeTruthy();
    radio(/^Campeón|^Campeona|^Campeone/);
    next();
    expect(step()).toBe('Revisión');
    fireEvent.click(screen.getByRole('button', { name: 'Subir de nivel' }));
    await screen.findByRole('heading', { level: 1, name: 'Aldara' });
    expect((await stored(repository, FIGHTER_ID)).classes[0]?.subclassId).toBe('champion');
  });

  test('level four asks for a feat, with its score increases, and the weapons to master', async () => {
    const three = fighter(2700, {
      classes: [{ ...classLevels('fighter', 3), subclassId: 'champion' }],
    });
    const { repository } = await openAt(path(FIGHTER_ID), [three]);
    await loaded(/^Guerrera/);
    radio(/^Guerrera/);
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Valor fijo: 6' }));
    next();
    expect(step()).toBe('Elecciones');
    next_disabled();
    radio(/^Mejora de característica/);
    expect(screen.getByText('Puntos repartidos: 0 de 2')).toBeTruthy();
    next_disabled();
    fireEvent.click(screen.getByRole('button', { name: 'Sumar un punto a Fuerza' }));
    expect(pointsOf('Fuerza')).toBe('Puntos en Fuerza: 1');
    fireEvent.click(screen.getByRole('button', { name: 'Sumar un punto a Destreza' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sumar un punto a Constitución' }));
    expect(screen.getByText('Puntos repartidos: 2 de 2')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar un punto de Destreza' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sumar un punto a Fuerza' }));
    expect(pointsOf('Fuerza')).toBe('Puntos en Fuerza: 2');
    next();
    expect(step()).toBe('Maestrías');
    next_disabled();
    expect(counter('Armas elegidas: 3 de 4')).toBeTruthy();
    const open = within(screen.getByRole('group', { name: 'Maestría con armas' }))
      .getAllByRole('checkbox')
      .filter((box) => !(box as HTMLInputElement).checked);
    fireEvent.click(open[0] as HTMLElement);
    expect(counter('Armas elegidas: 4 de 4')).toBeTruthy();
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Subir de nivel' }));
    await screen.findByRole('heading', { level: 1, name: 'Aldara' });
    const character = await stored(repository, FIGHTER_ID);
    expect(character.classes[0]?.level).toBe(4);
    expect(
      character.feats.map(({ featId, abilityIncreases }) => [featId, abilityIncreases]),
    ).toStrictEqual([
      ['archery', {}],
      ['ability-score-improvement', { str: 2 }],
    ]);
  });
});

describe('when it is not the time', () => {
  test('without the experience it says how much is missing', async () => {
    await openAt(path(FIGHTER_ID), [fighter(100)]);
    expect(
      await screen.findByText('Aún no toca: te faltan 200 PX para subir de nivel.'),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Volver a la ficha' }).getAttribute('href')).toBe(
      `/bedian/personajes/${FIGHTER_ID}`,
    );
  });

  test('a single missing point agrees in number', async () => {
    await openAt(path(FIGHTER_ID), [fighter(299)]);
    expect(await screen.findByText('Aún no toca: te falta 1 PX para subir de nivel.')).toBeTruthy();
  });

  test('at the last level there is nothing to climb', async () => {
    await openAt(path(FIGHTER_ID), [
      fighter(355000, { classes: [{ ...classLevels('fighter', 20), subclassId: 'champion' }] }),
    ]);
    expect(
      await screen.findByText('Has llegado al nivel máximo: no hay más peldaños que subir.'),
    ).toBeTruthy();
  });

  test('a character that is not there is not found', async () => {
    await openAt(path(FIGHTER_ID), []);
    expect((await screen.findByRole('alert')).textContent).toContain(
      characterErrorMessage('not_found'),
    );
  });

  test('without a session the door is closed', async () => {
    renderApp(`/bedian${path(FIGHTER_ID)}`);
    expect(await screen.findByText(/La puerta está cerrada/)).toBeTruthy();
  });
});

describe('when saving fails', () => {
  test('a change made elsewhere meanwhile is a conflict, with the way to reload', async () => {
    const { store } = await openAt(path(FIGHTER_ID), [fighter(300)]);
    await loaded(/^Guerrera/);
    radio(/^Guerrera/);
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Valor fijo: 6' }));
    next();
    const other = store.as(USER);
    const found = (await other.get(FIGHTER_ID)) as {
      value: { character: ReturnType<typeof fighter>; updatedAt: string };
    };
    await other.update({ ...found.value.character, name: 'Nueva' }, found.value.updatedAt);
    fireEvent.click(screen.getByRole('button', { name: 'Subir de nivel' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(`${characterErrorMessage('conflict')}Recargar la ficha`);
    fireEvent.click(within(alert).getByRole('button', { name: 'Recargar la ficha' }));
    await screen.findByText('Elige cómo crece Nueva en este nivel.');
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 })),
    );
    expect(
      screen
        .getAllByRole('status')
        .map((region) => region.textContent)
        .includes(RELOADED),
    ).toBe(true);
  });

  test('another failure is told, and the button can be pressed again', async () => {
    const store = createFakeCharacterStore();
    const repository = store.as(USER);
    await repository.create(fighter(300), 'srd-5.2');
    let down = true;
    const flaky = {
      ...repository,
      update: async (...args: Parameters<typeof repository.update>) =>
        down ? ({ ok: false, error: 'network' } as const) : repository.update(...args),
    };
    renderApp(`/bedian${path(FIGHTER_ID)}`, { auth: await signedIn(), characters: flaky });
    await loaded(/^Guerrera/);
    radio(/^Guerrera/);
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Valor fijo: 6' }));
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Subir de nivel' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(characterErrorMessage('network'));
    expect(within(alert).queryByRole('button')).toBeNull();
    down = false;
    expect(
      (screen.getByRole('button', { name: 'Subir de nivel' }) as HTMLButtonElement).disabled,
    ).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Subir de nivel' }));
    await waitFor(() => expect(location.pathname).toBe(`/bedian/personajes/${FIGHTER_ID}`));
  });
});

function fillGroup(name: string) {
  const group = screen.getByRole('group', { name });
  const [, held, total] = /(\d+) de (\d+)/.exec(
    group.querySelector('.wz-count')?.textContent ?? '',
  ) as RegExpExecArray;
  const open = within(group)
    .getAllByRole('checkbox')
    .filter((box) => !(box as HTMLInputElement).disabled && !(box as HTMLInputElement).checked);
  for (const box of open.slice(0, Number(total) - Number(held))) fireEvent.click(box);
}

const hit = (fixed: number) => {
  next();
  fireEvent.click(screen.getByRole('button', { name: `Valor fijo: ${fixed}` }));
  next();
};

describe('what the rules refuse in the review', () => {
  test('is listed in the voice of the game, with the button closed and no numbers to promise', async () => {
    forced.issues = [{ code: 'ability-score-above-maximum', subject: 'str', severity: 'error' }];
    await openAt(path(FIGHTER_ID), [fighter(300)]);
    await loaded(/^Guerrera/);
    radio(/^Guerrera/);
    hit(6);
    expect(step()).toBe('Revisión');
    expect(screen.getByRole('heading', { level: 3, name: 'Antes de subir de nivel' })).toBeTruthy();
    expect(
      screen.getByText(
        'Ni los dioses pasan de 20: «Fuerza» se pasaría del máximo. Elige otro reparto.',
      ),
    ).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Subir de nivel' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(screen.queryByText('Nivel')).toBeNull();
  });
});

describe('the spells of a subclass', () => {
  test('a cleric of the life domain is not offered the spells the domain already gives', async () => {
    const cleric = clericCharacter({
      id: FIGHTER_ID,
      classes: [classLevels('cleric', 2)],
      xp: 900,
    });
    const { repository } = await openAt(path(FIGHTER_ID), [cleric]);
    await loaded(/^Clérig/);
    radio(/^Clérig/);
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Valor fijo: 5' }));
    next();
    expect(step()).toBe('Subclase');
    radio(/^Dominio de la vida/);
    next();
    expect(step()).toBe('Conjuros');
    const prepared = within(screen.getByRole('group', { name: 'Conjuros preparados' }));
    const names = prepared.getAllByRole('checkbox').map((box) => box.closest('label')?.textContent);
    expect(names.some((name) => name?.startsWith('Escudo de fe'))).toBe(true);
    for (const given of ['Auxilio', 'Bendición', 'Curar heridas', 'Restablecimiento menor']) {
      expect(names.some((name) => name?.startsWith(given))).toBe(false);
    }
    expect(screen.getByText(/^Conjuros preparados: 2 de \d+$/)).toBeTruthy();
    fillGroup('Conjuros preparados');
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Subir de nivel' }));
    await screen.findByRole('heading', { level: 1, name: 'Aldara' });
    const saved = await stored(repository, FIGHTER_ID);
    expect(saved.spells.byClass.cleric?.preparedIds).toHaveLength(6);
    expect(saved.spells.byClass.cleric?.preparedIds).not.toContain('bless');
    expect(saved.spells.byClass.cleric?.preparedIds).not.toContain('cure-wounds');
  });
});

describe('opening a new class', () => {
  test('a wizard becomes a cleric, picking its order and its spells', async () => {
    const { repository } = await openAt(path(WIZARD_ID), [wizard(300)]);
    await loaded(/^Clérig/);
    radio(/^Clérig/);
    expect(screen.getByText('Paso 1 de 5')).toBeTruthy();
    hit(5);
    expect(step()).toBe('Elecciones');
    next_disabled();
    check(/^Protector/);
    next();
    expect(step()).toBe('Conjuros');
    expect(screen.queryByRole('group', { name: 'Libro de conjuros' })).toBeNull();
    expect(
      screen.getByRole('group', { name: 'Conjuros preparados' }).querySelector('.wz-hint')
        ?.textContent,
    ).toBe('Los conjuros que tienes listos.');
    next_disabled();
    fillGroup('Trucos');
    fillGroup('Conjuros preparados');
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Subir de nivel' }));
    await screen.findByRole('heading', { level: 1, name: 'Merel' });
    const character = await stored(repository, WIZARD_ID);
    expect(character.classes.map(({ classId }) => classId)).toStrictEqual(['wizard', 'cleric']);
    expect(character.spells.byClass.cleric?.cantripIds).toHaveLength(3);
    expect(character.spells.byClass.cleric?.preparedIds).toHaveLength(4);
    expect(character.classFeatureChoices['cleric-divine-order']).toStrictEqual({
      order: ['protector'],
    });
  });

  test('a fighter becomes a bard, with a skill and an instrument to learn', async () => {
    const strong = fighter(300, {
      baseAbilityScores: { str: 15, dex: 15, con: 15, int: 15, wis: 15, cha: 15 },
    });
    const { repository } = await openAt(path(FIGHTER_ID), [strong]);
    await loaded(/^Bardo|^Barda|^Barde/);
    radio(/^Bard/);
    expect(screen.getByText('Paso 1 de 5')).toBeTruthy();
    hit(5);
    expect(step()).toBe('Elecciones');
    expect(
      screen.getByRole('group', { name: /^Habilidades de/ }).querySelector('.wz-hint')?.textContent,
    ).toBe('Al abrir esta clase, elige 1.');
    expect(
      screen
        .getByRole('group', { name: 'Herramientas de la clase nueva' })
        .querySelector('.wz-hint')?.textContent,
    ).toBe('Al abrir esta clase, elige 1.');
    next_disabled();
    fillGroup('Habilidades de Barda');
    next_disabled();
    fillGroup('Herramientas de la clase nueva');
    next();
    expect(step()).toBe('Conjuros');
    fillGroup('Trucos');
    fillGroup('Conjuros preparados');
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Subir de nivel' }));
    await screen.findByRole('heading', { level: 1, name: 'Aldara' });
    const character = await stored(repository, FIGHTER_ID);
    expect(character.classes.map(({ classId }) => classId)).toStrictEqual(['fighter', 'bard']);
  });

  test('a paladin has no cantrips to pick', async () => {
    const strong = fighter(300, {
      baseAbilityScores: { str: 15, dex: 15, con: 15, int: 15, wis: 15, cha: 15 },
    });
    await openAt(path(FIGHTER_ID), [strong]);
    await loaded(/^Paladina/);
    radio(/^Paladina/);
    hit(6);
    expect(step()).toBe('Maestrías');
    fillGroup('Maestría con armas');
    next();
    expect(step()).toBe('Conjuros');
    expect(screen.queryByRole('group', { name: 'Trucos' })).toBeNull();
    fillGroup('Conjuros preparados');
    next();
    expect(step()).toBe('Revisión');
  });

  test('a barbarian has nothing to pick but its weapons', async () => {
    const strong = fighter(300, {
      baseAbilityScores: { str: 15, dex: 15, con: 15, int: 15, wis: 15, cha: 15 },
    });
    await openAt(path(FIGHTER_ID), [strong]);
    await loaded(/^Bárbara/);
    radio(/^Bárbara/);
    expect(screen.getByText('Paso 1 de 4')).toBeTruthy();
    hit(7);
    expect(step()).toBe('Maestrías');
  });
});

describe('feats at level four', () => {
  const four = () =>
    fighter(2700, { classes: [{ ...classLevels('fighter', 3), subclassId: 'champion' }] });
  const toFeats = async (character = four()) => {
    const opened = await openAt(path(FIGHTER_ID), [character]);
    await loaded(/^Guerrera/);
    radio(/^Guerrera/);
    hit(6);
    return opened;
  };

  test('a feat that raises no score needs no increases', async () => {
    await toFeats();
    next_disabled();
    radio(/^Combate con armas a dos manos/);
    expect(screen.queryByRole('group', { name: /^Reparto de puntos: / })).toBeNull();
    next();
    expect(step()).toBe('Maestrías');
  });

  test('a feat of a single point says so', async () => {
    await toFeats();
    radio(/^Apresador/);
    expect(
      screen.getByText(
        'Reparte 1 punto, como mucho 1 en cada característica. Ninguna puede pasar de 20.',
      ),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sumar un punto a Constitución' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sumar un punto a Fuerza' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sumar un punto a Destreza' }));
    expect(pointsOf('Destreza')).toBe('Puntos en Destreza: 0');
    expect(screen.getByText('Puntos repartidos: 1 de 1')).toBeTruthy();
  });

  test('a score takes no point past twenty, and the counter says how many are left', async () => {
    await toFeats(
      fighter(2700, {
        classes: [{ ...classLevels('fighter', 3), subclassId: 'champion' }],
        baseAbilityScores: { str: 17, dex: 14, con: 14, int: 8, wis: 10, cha: 12 },
      }),
    );
    radio(/^Mejora de característica/);
    expect(screen.getByText('(ahora 19)')).toBeTruthy();
    expect(aria('Sumar un punto a Fuerza')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Sumar un punto a Fuerza' }));
    expect(pointsOf('Fuerza')).toBe('Puntos en Fuerza: 1');
    expect(aria('Sumar un punto a Fuerza')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Sumar un punto a Fuerza' }));
    expect(pointsOf('Fuerza')).toBe('Puntos en Fuerza: 1');
    expect(screen.getByText('Puntos repartidos: 1 de 2')).toBeTruthy();
    expect(aria('Quitar un punto de Fuerza')).toBe('false');
    expect(aria('Quitar un punto de Destreza')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Sumar un punto a Destreza' }));
    expect(aria('Sumar un punto a Constitución')).toBe('true');
    next();
    fillGroup('Maestría con armas');
    next();
    expect(step()).toBe('Revisión');
    expect(screen.queryByRole('heading', { name: 'Antes de subir de nivel' })).toBeNull();
    expect(
      (screen.getByRole('button', { name: 'Subir de nivel' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  test('a score already at twenty takes none at all', async () => {
    await toFeats(
      fighter(2700, {
        classes: [{ ...classLevels('fighter', 3), subclassId: 'champion' }],
        baseAbilityScores: { str: 20, dex: 14, con: 14, int: 8, wis: 10, cha: 12 },
      }),
    );
    radio(/^Mejora de característica/);
    fireEvent.click(screen.getByRole('button', { name: 'Sumar un punto a Fuerza' }));
    expect(pointsOf('Fuerza')).toBe('Puntos en Fuerza: 0');
    expect(screen.getByText('Puntos repartidos: 0 de 2')).toBeTruthy();
  });

  test('the counter is the only live region of the increases', async () => {
    await toFeats();
    radio(/^Mejora de característica/);
    const group = screen.getByRole('group', {
      name: 'Reparto de puntos: Mejora de característica',
    });
    expect(within(group).getAllByRole('status')).toHaveLength(1);
  });
});
