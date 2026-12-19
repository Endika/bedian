import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { characterErrorMessage } from '../../../../src/application/character/messages';
import { PERSONALITY_PRIVACY } from '../../../../src/application/character/personality';
import {
  DELETE_BODY,
  DELETE_FAILED,
  DELETE_TITLE,
  RELOADED,
  SAVED,
  SHEET_LOAD_ERROR,
  UNSAVED,
} from '../../../../src/application/character/sheet/messages';
import type { RuleProfile } from '../../../../src/domain/rules/RuleProfile';
import { classLevels, makeCharacter } from '../../../domain/character/characterFixtures';
import { wizardInitiate } from '../../../domain/character/creationFixtures';
import { createFakeCharacterStore } from '../../../fakes/fakeCharacters';
import { createFakeProfiles, sharedProfile } from '../../../fakes/fakeProfiles';
import { renderApp } from '../../renderApp';
import {
  FIGHTER_ID,
  fighter,
  OTHER_ID,
  openAt,
  openSheet,
  signedIn,
  USER,
  WIZARD_ID,
  wizard,
} from './sheetHarness';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const headings = (level: number) =>
  screen.getAllByRole('heading', { level }).map((heading) => heading.textContent);
const input = (label: string | RegExp, value: string) =>
  fireEvent.input(screen.getByLabelText(label), { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const save = () => screen.getByRole('button', { name: 'Guardar cambios' }) as HTMLButtonElement;
const storedOf = async (repository: { get: (id: string) => Promise<unknown> }, id: string) => {
  const found = (await repository.get(id)) as {
    ok: true;
    value: { character: ReturnType<typeof fighter>; updatedAt: string };
  };
  return found.value;
};

describe('the sheet of a fighter', () => {
  test('one title, the identity line and the blocks in the order of the profile', async () => {
    await openSheet(fighter(0));
    expect(headings(1)).toStrictEqual(['Aldara']);
    expect(screen.getByText('Guerrera · Humana · Soldado · Nivel 1')).toBeTruthy();
    expect(headings(2)).toStrictEqual([
      'Características',
      'Combate',
      'Salvaciones',
      'Habilidades',
      'Rasgos',
      'Competencias',
      'Equipo',
      'Personalidad y notas',
    ]);
  });

  test('abilities, saves and skills', async () => {
    await openSheet(fighter(0));
    const abilities = screen.getByRole('region', { name: 'Características' });
    expect(
      within(abilities)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toStrictEqual([
      'Fuerza17Modificador +3',
      'Destreza14Modificador +2',
      'Constitución14Modificador +2',
      'Inteligencia8Modificador −1',
      'Sabiduría10Modificador +0',
      'Carisma12Modificador +1',
    ]);
    const saves = within(screen.getByRole('region', { name: 'Salvaciones' }));
    expect(saves.getByText('Fuerza').parentElement?.textContent).toBe(
      '●Fuerza (con competencia)+5',
    );
    expect(saves.getByText('Destreza').parentElement?.textContent).toBe('Destreza+2');
    const skills = within(screen.getByRole('region', { name: 'Habilidades' }));
    expect(skills.getByText(/Atletismo/).parentElement?.textContent).toBe(
      '●Atletismo (Fue) (con competencia)+5',
    );
    expect(skills.getByText(/Conocimiento arcano/).parentElement?.textContent).toBe(
      'Conocimiento arcano (Int)−1',
    );
    expect(skills.getByText(/Percepción pasiva/).textContent).toBe('Percepción pasiva 10');
  });

  test('combat', async () => {
    await openSheet(fighter(0));
    const combat = within(screen.getByRole('region', { name: 'Combate' }));
    expect(combat.getByText('Clase de armadura').parentElement?.textContent).toBe(
      'Clase de armadura12Sin armadura',
    );
    expect(combat.getByText('Iniciativa').parentElement?.textContent).toBe('Iniciativa+4');
    expect(combat.getByText('Velocidad').parentElement?.textContent).toBe('Velocidad9 m');
    expect(combat.getByText('Competencia').parentElement?.textContent).toBe('Competencia+2');
    expect(combat.getByText('Dado de golpe').parentElement?.textContent).toBe('Dado de golpe1d10');
    expect(combat.getByText('de 12')).toBeTruthy();
    expect(combat.queryByText(/^\+\d+ temporales$/)).toBeNull();
  });

  test('features, grouped by where they come from, unfold', async () => {
    await openSheet(fighter(0));
    const features = within(screen.getByRole('region', { name: 'Rasgos' }));
    expect(features.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toStrictEqual([
      'Guerrera',
      'Humana',
      'Soldado',
      'Dotes',
    ]);
    expect(features.getByText('Tomar aliento')).toBeTruthy();
  });

  test('training, equipment and coins', async () => {
    await openSheet(fighter(0, { coins: { gp: 15 } }));
    const training = within(screen.getByRole('region', { name: 'Competencias' }));
    expect(training.getByText('Armas').nextElementSibling?.textContent).toBe(
      'Armas sencillas, Armas marciales',
    );
    const gear = within(screen.getByRole('region', { name: 'Equipo' }));
    expect((gear.getByLabelText('Cantidad de Jabalina') as HTMLInputElement).value).toBe('8');
    expect((gear.getByLabelText('Pieza de oro (po)') as HTMLInputElement).value).toBe('15');
    expect(gear.getByText('Pieza de oro (po): 15')).toBeTruthy();
    expect(gear.getByRole('button', { name: 'Soltar Jabalina' })).toBeTruthy();
    expect(gear.getByRole('group', { name: 'Añadir al equipo' })).toBeTruthy();
    expect(gear.queryByLabelText('Equipado: Flechas')).toBeNull();
    expect(gear.getByLabelText('Equipado: Cota de malla')).toBeTruthy();
  });

  test('personality starts empty, with the privacy note', async () => {
    await openSheet(fighter(0));
    const block = within(screen.getByRole('region', { name: 'Personalidad y notas' }));
    expect(block.getByLabelText('Ideales')).toBeTruthy();
    expect(block.getByText(PERSONALITY_PRIVACY)).toBeTruthy();
  });

  test('there is no spells block for a fighter', async () => {
    await openSheet(fighter(0));
    expect(screen.queryByRole('region', { name: 'Conjuros' })).toBeNull();
  });
});

describe('the sheet of a wizard', () => {
  test('has the spells block with its slots, and the spells unfold', async () => {
    await openSheet(wizard(0));
    expect(headings(1)).toStrictEqual(['Merel']);
    expect(screen.getByText('Mague · Humane · Erudite · Nivel 1')).toBeTruthy();
    const spells = within(screen.getByRole('region', { name: 'Conjuros' }));
    expect(spells.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toStrictEqual([
      'Mague',
      'Iniciado en la magia',
    ]);
    expect(spells.getAllByRole('listitem').map((item) => item.textContent)).toStrictEqual([
      'Nivel 12',
    ]);
    expect(
      spells.getAllByText('Aptitud mágica').map((term) => term.nextElementSibling?.textContent),
    ).toStrictEqual(['Inteligencia', 'Inteligencia']);
    expect(spells.getAllByText('Libro de conjuros')).toHaveLength(1);
    expect(spells.getByText('Descarga de fuego')).toBeTruthy();
    expect(spells.getAllByText('Tiempo de lanzamiento').length).toBeGreaterThan(0);
    expect(spells.queryByText('Con esta armadura no puedes lanzar conjuros.')).toBeNull();
  });

  test('wearing armor it is not trained in stops spellcasting and says so', async () => {
    await openSheet(
      wizard(0, { equipment: [{ itemId: 'plate-armor', quantity: 1, equipped: true }] }),
    );
    expect(screen.getByText('Con esta armadura no puedes lanzar conjuros.')).toBeTruthy();
  });
});

describe('armor and print', () => {
  test('heavy armor says it is noisy, and light armor does not', async () => {
    await openSheet(
      fighter(0, { equipment: [{ itemId: 'plate-armor', quantity: 1, equipped: true }] }),
    );
    expect(
      screen.getByText('Tu armadura es ruidosa: tienes desventaja en las pruebas de Sigilo.'),
    ).toBeTruthy();
    cleanup();
    await openSheet(
      fighter(0, { equipment: [{ itemId: 'leather-armor', quantity: 1, equipped: true }] }),
    );
    expect(screen.queryByText(/Tu armadura es ruidosa/)).toBeNull();
  });

  test('what is worn is also written as text for the paper, and the checkbox reads without a gap', async () => {
    await openSheet(
      fighter(0, {
        equipment: [
          { itemId: 'chain-mail', quantity: 1, equipped: true },
          { itemId: 'plate-armor', quantity: 1, equipped: false },
        ],
      }),
    );
    const gear = within(screen.getByRole('region', { name: 'Equipo' }));
    expect(
      (gear.getByRole('checkbox', { name: 'Equipado: Cota de malla' }) as HTMLInputElement).checked,
    ).toBe(true);
    const printed = gear
      .getAllByText('Equipado')
      .filter((element) => element.classList.contains('print-only'));
    expect(printed).toHaveLength(1);
    expect(printed[0]?.closest('li')?.textContent).toContain('Cota de malla');
  });
});

describe('the spells of other sources', () => {
  test('a warlock shows its pact slots', async () => {
    await openSheet(
      makeCharacter({ id: OTHER_ID, name: 'Brisa', classes: [classLevels('warlock', 1)] }),
    );
    const slots = within(screen.getByRole('list', { name: 'Espacios de conjuro' }));
    expect(slots.getAllByRole('listitem').map((item) => item.textContent)).toStrictEqual([
      'Pacto, nivel 11',
    ]);
  });

  test('spells from a feat alone show no slots', async () => {
    await openSheet(
      fighter(0, {
        backgroundId: 'sage',
        originFeats: { background: wizardInitiate, species: null },
      }),
    );
    const spells = within(screen.getByRole('region', { name: 'Conjuros' }));
    expect(spells.queryByRole('list', { name: 'Espacios de conjuro' })).toBeNull();
    expect(spells.getByRole('heading', { level: 3, name: 'Iniciado en la magia' })).toBeTruthy();
  });

  test('a species with no ability chosen lists its spells without figures', async () => {
    await openSheet(
      makeCharacter({
        id: OTHER_ID,
        name: 'Brisa',
        classes: [classLevels('wizard', 1)],
        speciesId: 'tiefling',
        speciesChoices: { 'fiendish-legacy': 'fiendish-legacy-abyssal' },
      }),
    );
    const spells = within(screen.getByRole('region', { name: 'Conjuros' }));
    expect(spells.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toStrictEqual([
      'Maga',
      'Tiefling',
    ]);
    expect(spells.getAllByText('CD de salvación')).toHaveLength(1);
    expect(spells.getByText('Rociada venenosa')).toBeTruthy();
  });
});

describe('editing the hit points', () => {
  test('the buttons change them at once, and the live region says so', async () => {
    await openSheet(fighter(0, { hitPoints: { current: 7, temporary: 3 } }));
    const combat = within(screen.getByRole('region', { name: 'Combate' }));
    expect(combat.getByText('+3 temporales')).toBeTruthy();
    expect(combat.getByRole('status').textContent).toBe('Puntos de golpe: 7 de 12. Temporales: 3.');
    click('Quitar 5 puntos de golpe');
    expect(combat.getByRole('status').textContent).toBe('Puntos de golpe: 5 de 12.');
    expect(screen.queryByText(/^\+\d+ temporales$/)).toBeNull();
    click('Sumar 5 puntos de golpe');
    click('Sumar 1 punto de golpe');
    click('Sumar 1 punto de golpe');
    expect(combat.getByRole('status').textContent).toBe('Puntos de golpe: 12 de 12.');
    click('Quitar 1 punto de golpe');
    expect((screen.getByLabelText('Puntos de golpe actuales') as HTMLInputElement).value).toBe(
      '11',
    );
  });

  test('typing a number sets it, a word is not taken, and leaving puts the held value back', async () => {
    await openSheet(fighter(0, { hitPoints: { current: 7, temporary: 0 } }));
    const current = screen.getByLabelText('Puntos de golpe actuales') as HTMLInputElement;
    input('Puntos de golpe actuales', '9');
    expect(screen.getByRole('region', { name: 'Combate' }).textContent).toContain('9de 12');
    input('Puntos de golpe actuales', 'abc');
    expect(current.value).toBe('abc');
    expect(screen.getByRole('region', { name: 'Combate' }).textContent).toContain('9de 12');
    fireEvent.blur(current);
    expect(current.value).toBe('9');
    input('Puntos de golpe temporales', '4');
    expect(screen.getByText('+4 temporales')).toBeTruthy();
  });

  test('saving writes them, says so, and the button rests again', async () => {
    const { repository } = await openSheet(fighter(0, { hitPoints: { current: 7, temporary: 0 } }));
    expect(save().disabled).toBe(true);
    click('Quitar 5 puntos de golpe');
    expect(screen.getByText(UNSAVED)).toBeTruthy();
    expect(save().disabled).toBe(false);
    fireEvent.click(save());
    await screen.findByText(SAVED);
    expect(screen.queryByText(UNSAVED)).toBeNull();
    expect(save().disabled).toBe(true);
    expect((await storedOf(repository, FIGHTER_ID)).character.hitPoints).toStrictEqual({
      current: 2,
      temporary: 0,
    });
    click('Sumar 1 punto de golpe');
    expect(screen.queryByText(SAVED)).toBeNull();
    fireEvent.click(save());
    await screen.findByText(SAVED);
    expect((await storedOf(repository, FIGHTER_ID)).character.hitPoints.current).toBe(3);
  });

  test('while it saves the button says so', async () => {
    const store = createFakeCharacterStore();
    const repository = store.as(USER);
    await repository.create(fighter(0), 'srd-5.2');
    let release: () => void = () => undefined;
    const slow = {
      ...repository,
      update: (...args: Parameters<typeof repository.update>) =>
        new Promise<Awaited<ReturnType<typeof repository.update>>>((resolve) => {
          release = () => resolve(repository.update(...args));
        }),
    };
    renderApp(`/bedian/personajes/${FIGHTER_ID}`, { auth: await signedIn(), characters: slow });
    await screen.findByRole('heading', { level: 1, name: 'Aldara' });
    click('Quitar 1 punto de golpe');
    fireEvent.click(save());
    const saving = await screen.findByRole('button', { name: 'Guardando…' });
    expect((saving as HTMLButtonElement).disabled).toBe(true);
    release();
    await screen.findByText(SAVED);
  });
});

describe('editing the rest', () => {
  test('the name is changed from its fold, and saved trimmed', async () => {
    const { repository } = await openSheet(fighter(0));
    input('Nombre del personaje', '  Zoe  ');
    expect(headings(1)).toStrictEqual(['  Zoe  ']);
    fireEvent.click(save());
    await screen.findByText(SAVED);
    expect(headings(1)).toStrictEqual(['Zoe']);
    expect((await storedOf(repository, FIGHTER_ID)).character.name).toBe('Zoe');
  });

  test('an empty name, or a very long one, cannot be saved', async () => {
    await openSheet(fighter(0));
    input('Nombre del personaje', '   ');
    expect(save().disabled).toBe(true);
    expect(
      screen.getByText(/nombre/i, { selector: '.field-error, [role="alert"], .form-error' }),
    ).toBeTruthy();
    input('Nombre del personaje', 'x'.repeat(61));
    expect(save().disabled).toBe(true);
    input('Nombre del personaje', 'Zoe');
    expect(save().disabled).toBe(false);
  });

  test('a personality that is too long cannot be saved', async () => {
    await openSheet(fighter(0));
    input('Ideales', 'x'.repeat(601));
    expect(save().disabled).toBe(true);
    expect(screen.getAllByRole('alert').length).toBe(1);
    input('Ideales', 'Justicia');
    expect(save().disabled).toBe(false);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('personality is saved, and prints as text', async () => {
    const { repository, view } = await openSheet(fighter(0));
    input('Ideales', 'Justicia');
    input('Vínculos', 'Mi hermana');
    fireEvent.click(save());
    await screen.findByText(SAVED);
    expect((await storedOf(repository, FIGHTER_ID)).character.personality).toStrictEqual({
      traits: '',
      ideals: 'Justicia',
      bonds: 'Mi hermana',
      flaws: '',
      relationships: '',
    });
    const printed = [...view.container.querySelectorAll('.print-only')].map((n) => n.textContent);
    expect(printed).toContain('IdealesJusticia');
    expect(printed).toContain('VínculosMi hermana');
    expect(printed.some((text) => text?.startsWith('Defectos'))).toBe(false);
  });

  test('quantities, equipment and coins', async () => {
    const { repository } = await openSheet(
      fighter(0, {
        equipment: [
          { itemId: 'chain-mail', quantity: 1, equipped: true },
          { itemId: 'plate-armor', quantity: 1, equipped: false },
          { itemId: 'javelin', quantity: 8, equipped: false },
        ],
      }),
    );
    input('Cantidad de Jabalina', '3');
    input('Pieza de oro (po)', '40');
    fireEvent.click(screen.getByLabelText('Equipado: Armadura de placas'));
    expect((screen.getByLabelText('Equipado: Cota de malla') as HTMLInputElement).checked).toBe(
      false,
    );
    fireEvent.click(save());
    await screen.findByText(SAVED);
    const { character } = await storedOf(repository, FIGHTER_ID);
    expect(character.equipment).toStrictEqual([
      { itemId: 'chain-mail', quantity: 1, equipped: false },
      { itemId: 'plate-armor', quantity: 1, equipped: true },
      { itemId: 'javelin', quantity: 3, equipped: false },
    ]);
    expect(character.coins).toStrictEqual({ gp: 40 });
  });

  test('a quantity of zero is never taken while typing', async () => {
    await openSheet(
      fighter(0, { equipment: [{ itemId: 'javelin', quantity: 8, equipped: false }] }),
    );
    const field = screen.getByLabelText('Cantidad de Jabalina') as HTMLInputElement;
    input('Cantidad de Jabalina', '0');
    expect(screen.queryByText(UNSAVED)).toBeNull();
    fireEvent.blur(field);
    expect(field.value).toBe('8');
    expect(screen.queryByText(UNSAVED)).toBeNull();
  });

  test('a number above its maximum shows the maximum at once', async () => {
    await openSheet(
      fighter(0, { equipment: [{ itemId: 'javelin', quantity: 8, equipped: false }] }),
    );
    input('Cantidad de Jabalina', '99999');
    expect((screen.getByLabelText('Cantidad de Jabalina') as HTMLInputElement).value).toBe('9999');
    input('Pieza de oro (po)', '1234567');
    expect((screen.getByLabelText('Pieza de oro (po)') as HTMLInputElement).value).toBe('999999');
    input('Puntos de golpe actuales', '99');
    expect((screen.getByLabelText('Puntos de golpe actuales') as HTMLInputElement).value).toBe(
      '12',
    );
    input('Puntos de golpe temporales', '5000');
    expect((screen.getByLabelText('Puntos de golpe temporales') as HTMLInputElement).value).toBe(
      '999',
    );
  });

  test('an item is put down with its own button, and taken back', async () => {
    const { repository } = await openSheet(
      fighter(0, {
        equipment: [
          { itemId: 'chain-mail', quantity: 1, equipped: true },
          { itemId: 'javelin', quantity: 8, equipped: false },
          { itemId: 'plate-armor', quantity: 1, equipped: false },
        ],
      }),
    );
    click('Soltar Jabalina');
    expect(screen.queryByLabelText('Cantidad de Jabalina')).toBeNull();
    expect(screen.getByText('Has soltado Jabalina.', { exact: false })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Deshacer' })).toBeTruthy();
    click('Deshacer');
    expect((screen.getByLabelText('Cantidad de Jabalina') as HTMLInputElement).value).toBe('8');
    expect(screen.getByText('Has recuperado Jabalina.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Deshacer' })).toBeNull();
    expect(screen.queryByText(UNSAVED)).toBeNull();
    click('Soltar Jabalina');
    fireEvent.click(save());
    await screen.findByText(SAVED);
    const { character } = await storedOf(repository, FIGHTER_ID);
    expect(character.equipment.map(({ itemId }) => itemId)).toStrictEqual([
      'chain-mail',
      'plate-armor',
    ]);
  });

  test('a pack is opened beside it, says what came out, and is saved like any change', async () => {
    const { repository } = await openSheet(
      fighter(0, {
        equipment: [
          { itemId: 'priests-pack', quantity: 2, equipped: false },
          { itemId: 'rations', quantity: 1, equipped: false },
          { itemId: 'javelin', quantity: 8, equipped: false },
        ],
      }),
    );
    expect(screen.queryByRole('button', { name: 'Abrir Jabalina' })).toBeNull();
    click('Abrir Paquete de sacerdote');
    expect(
      screen.getByText(
        'Has abierto Paquete de sacerdote: 1 × Mochila, 1 × Manta, 1 × Agua bendita, 1 × Lámpara, 7 × Raciones, 1 × Túnica, 1 × Yesquero.',
      ),
    ).toBeTruthy();
    expect(
      (screen.getByLabelText('Cantidad de Paquete de sacerdote') as HTMLInputElement).value,
    ).toBe('1');
    expect((screen.getByLabelText('Cantidad de Raciones') as HTMLInputElement).value).toBe('8');
    click('Abrir Paquete de sacerdote');
    expect(screen.queryByLabelText('Cantidad de Paquete de sacerdote')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Abrir Paquete de sacerdote' })).toBeNull();
    expect(document.activeElement?.getAttribute('role')).toBe('status');
    expect((screen.getByLabelText('Cantidad de Raciones') as HTMLInputElement).value).toBe('15');
    fireEvent.click(save());
    await screen.findByText(SAVED);
    const { character } = await storedOf(repository, FIGHTER_ID);
    expect(character.equipment.find(({ itemId }) => itemId === 'rations')?.quantity).toBe(15);
    expect(character.equipment.some(({ itemId }) => itemId === 'priests-pack')).toBe(false);
  });

  test('a pack that does not fit stays closed and says why', async () => {
    await openSheet(
      fighter(0, {
        equipment: [
          { itemId: 'priests-pack', quantity: 1, equipped: false },
          { itemId: 'rations', quantity: 9999, equipped: false },
        ],
      }),
    );
    click('Abrir Paquete de sacerdote');
    expect(
      screen.getByText(
        'No se puede abrir Paquete de sacerdote: tendrías más de 9999 de Raciones, el máximo de una pila.',
      ),
    ).toBeTruthy();
    expect(screen.getByLabelText('Cantidad de Paquete de sacerdote')).toBeTruthy();
    expect(screen.queryByText(UNSAVED)).toBeNull();
  });

  test('an item of the catalogue is found by its Spanish name and added', async () => {
    const { repository } = await openSheet(fighter(0));
    const add = screen.getByRole('button', { name: 'Añadir al equipo' }) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    input('Buscar un objeto', 'cuerda');
    const select = screen.getByLabelText('Objeto') as HTMLSelectElement;
    expect([...select.options].map((option) => option.textContent)).toContain('Cuerda');
    fireEvent.change(select, { target: { value: 'rope' } });
    expect(add.disabled).toBe(false);
    input('Cantidad que añades', '2');
    fireEvent.click(add);
    expect(screen.getByText('Has añadido 2 × Cuerda al equipo.')).toBeTruthy();
    expect((screen.getByLabelText('Cantidad de Cuerda') as HTMLInputElement).value).toBe('2');
    expect(add.disabled).toBe(true);
    fireEvent.click(save());
    await screen.findByText(SAVED);
    const { character } = await storedOf(repository, FIGHTER_ID);
    expect(character.equipment).toContainEqual({ itemId: 'rope', quantity: 2, equipped: false });
  });

  test('adding what the character already holds grows the stack', async () => {
    await openSheet(fighter(0, { equipment: [{ itemId: 'rope', quantity: 1, equipped: false }] }));
    input('Buscar un objeto', 'cuerda');
    fireEvent.change(screen.getByLabelText('Objeto'), { target: { value: 'rope' } });
    fireEvent.click(screen.getByRole('button', { name: 'Añadir al equipo' }));
    expect((screen.getByLabelText('Cantidad de Cuerda') as HTMLInputElement).value).toBe('2');
  });

  test('a search with no match says so', async () => {
    await openSheet(fighter(0));
    expect(screen.getByText(/^Mostrando 30 de \d+\.$/)).toBeTruthy();
    input('Buscar un objeto', 'zzzz');
    expect(screen.getByText('Nada con ese nombre en el catálogo.')).toBeTruthy();
  });
});

describe('notes', () => {
  test('are written under the personality, saved and printed', async () => {
    const { repository } = await openSheet(fighter(0));
    const block = within(screen.getByRole('region', { name: 'Personalidad y notas' }));
    expect(block.getByText(PERSONALITY_PRIVACY)).toBeTruthy();
    expect(block.queryByRole('heading', { name: 'Notas' })).toBeNull();
    input('Notas', 'Debo una vuelta al posadero.');
    expect(block.getByRole('heading', { level: 3, name: 'Notas' })).toBeTruthy();
    expect(block.getByText('Debo una vuelta al posadero.', { selector: 'p' })).toBeTruthy();
    fireEvent.click(save());
    await screen.findByText(SAVED);
    expect((await storedOf(repository, FIGHTER_ID)).character.notes).toBe(
      'Debo una vuelta al posadero.',
    );
  });

  test('that are too long keep the sheet from being saved, in the voice of the game', async () => {
    await openSheet(fighter(0));
    input('Notas', 'x'.repeat(4001));
    expect(screen.getByRole('alert').textContent).toBe(
      'El cuaderno se desborda: acorta tus notas.',
    );
    expect(save().disabled).toBe(true);
  });
});

describe('experience and the next level', () => {
  test('below the next level it says what is missing', async () => {
    await openSheet(fighter(100));
    expect(screen.getByText('Experiencia:', { exact: false }).textContent).toBe(
      'Experiencia: 100 de 300 PX',
    );
    expect(screen.getByText('Te faltan 200 PX para subir de nivel.')).toBeTruthy();
    cleanup();
    await openSheet(fighter(299));
    expect(screen.getByText('Te falta 1 PX para subir de nivel.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Subir de nivel' })).toBeNull();
  });

  test('gaining experience makes the level reachable, once saved', async () => {
    const { repository } = await openSheet(fighter(100));
    const add = screen.getByRole('button', { name: 'Añadir experiencia' }) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    input('Experiencia ganada', '0');
    expect(add.disabled).toBe(true);
    input('Experiencia ganada', 'x');
    expect(add.disabled).toBe(true);
    input('Experiencia ganada', '200');
    expect(add.disabled).toBe(false);
    fireEvent.click(add);
    expect((screen.getByLabelText('Experiencia ganada') as HTMLInputElement).value).toBe('');
    expect(screen.getByText('Experiencia:', { exact: false }).textContent).toBe(
      'Experiencia: 300 de 300 PX',
    );
    expect(screen.getByText('Guarda los cambios para poder subir de nivel.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Subir de nivel' })).toBeNull();
    fireEvent.click(save());
    await screen.findByText(SAVED);
    expect(screen.getByRole('link', { name: 'Subir de nivel' }).getAttribute('href')).toBe(
      `/bedian/personajes/${FIGHTER_ID}/subir`,
    );
    expect((await storedOf(repository, FIGHTER_ID)).character.xp).toBe(300);
  });

  test('at the last level there is nothing more to climb', async () => {
    await openSheet(
      fighter(355000, {
        classes: [
          {
            classId: 'fighter',
            subclassId: 'champion',
            level: 20,
            hitPointRolls: Array(19).fill(6),
          },
        ],
      }),
    );
    expect(
      screen.getByText('Has llegado al nivel máximo: no hay más peldaños que subir.'),
    ).toBeTruthy();
    expect(screen.getByText('Experiencia:', { exact: false }).textContent).toBe(
      'Experiencia: 355.000 PX',
    );
  });
});

describe('a change made elsewhere meanwhile', () => {
  test('is a conflict, with the way to reload the sheet as it is now', async () => {
    const { store } = await openSheet(fighter(0, { hitPoints: { current: 7, temporary: 0 } }));
    const other = store.as(USER);
    const stored = await storedOf(other, FIGHTER_ID);
    await other.update({ ...stored.character, name: 'Nueva' }, stored.updatedAt);
    click('Quitar 1 punto de golpe');
    fireEvent.click(save());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(`${characterErrorMessage('conflict')}Recargar la ficha`);
    fireEvent.click(within(alert).getByRole('button', { name: 'Recargar la ficha' }));
    const title = await screen.findByRole('heading', { level: 1, name: 'Nueva' });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(save().disabled).toBe(true);
    await waitFor(() => expect(document.activeElement).toBe(title));
    expect(screen.getByText(RELOADED).getAttribute('role')).toBe('status');
  });

  test('any other failure is told without a reload', async () => {
    const store = createFakeCharacterStore();
    const repository = store.as(USER);
    await repository.create(fighter(0), 'srd-5.2');
    const failing = {
      ...repository,
      update: async () => ({ ok: false, error: 'network' }) as const,
    };
    renderApp(`/bedian/personajes/${FIGHTER_ID}`, { auth: await signedIn(), characters: failing });
    await screen.findByRole('heading', { level: 1, name: 'Aldara' });
    click('Quitar 1 punto de golpe');
    fireEvent.click(save());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(characterErrorMessage('network'));
    expect(within(alert).queryByRole('button')).toBeNull();
    click('Quitar 1 punto de golpe');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('what cannot be opened', () => {
  const notFound = characterErrorMessage('not_found');

  test('a character that is not there', async () => {
    await openAt(`/personajes/${OTHER_ID}`, []);
    expect((await screen.findByRole('alert')).textContent).toContain(notFound);
    expect(screen.getByRole('link', { name: 'Volver a tus personajes' }).getAttribute('href')).toBe(
      '/bedian/personajes',
    );
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    expect(headings(1)).toStrictEqual(['Personaje']);
  });

  test('a malformed id is not found, not a crash', async () => {
    await openAt('/personajes/no-es-un-id', [fighter(0)]);
    expect((await screen.findByRole('alert')).textContent).toContain(notFound);
  });

  test('a character of someone else is not found either', async () => {
    const store = createFakeCharacterStore();
    await store.as('someone-else').create(fighter(0), 'srd-5.2');
    renderApp(`/bedian/personajes/${FIGHTER_ID}`, {
      auth: await signedIn(),
      characters: store.as(USER),
    });
    expect((await screen.findByRole('alert')).textContent).toContain(notFound);
  });

  test('damaged data says the ink has run', async () => {
    const store = createFakeCharacterStore();
    await store.as(USER).create(fighter(0), 'srd-5.2');
    store.overwrite(FIGHTER_ID, { nonsense: true });
    renderApp(`/bedian/personajes/${FIGHTER_ID}`, {
      auth: await signedIn(),
      characters: store.as(USER),
    });
    expect((await screen.findByRole('alert')).textContent).toContain(
      characterErrorMessage('invalid'),
    );
  });

  test('a schema version this app does not know is the same', async () => {
    const store = createFakeCharacterStore();
    await store.as(USER).create(fighter(0), 'srd-5.2');
    const { character } = await storedOf(store.as(USER), FIGHTER_ID);
    store.overwrite(FIGHTER_ID, JSON.parse(JSON.stringify(character)), 2);
    renderApp(`/bedian/personajes/${FIGHTER_ID}`, {
      auth: await signedIn(),
      characters: store.as(USER),
    });
    expect((await screen.findByRole('alert')).textContent).toContain(
      characterErrorMessage('invalid'),
    );
  });

  test('a character the profile cannot work out any more', async () => {
    const profile = await sharedProfile();
    const without: RuleProfile = {
      ...profile,
      classes: profile.classes.filter(({ id }) => id !== 'fighter'),
    };
    await openAt(`/personajes/${FIGHTER_ID}`, [fighter(0)], {
      profiles: createFakeProfiles(without),
    });
    expect((await screen.findByRole('alert')).textContent).toContain(
      characterErrorMessage('invalid'),
    );
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });

  test('a network failure offers to try again, and the second try opens it', async () => {
    const store = createFakeCharacterStore();
    await store.as(USER).create(fighter(0), 'srd-5.2');
    const repository = store.as(USER);
    let down = true;
    const flaky = {
      ...repository,
      get: async (id: string) =>
        down ? ({ ok: false, error: 'network' } as const) : repository.get(id),
    };
    renderApp(`/bedian/personajes/${FIGHTER_ID}`, { auth: await signedIn(), characters: flaky });
    expect((await screen.findByRole('alert')).textContent).toContain(
      characterErrorMessage('network'),
    );
    down = false;
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await screen.findByRole('heading', { level: 1, name: 'Aldara' });
  });

  test('the rules failing to load is told with a retry', async () => {
    const profiles = createFakeProfiles();
    profiles.failNext();
    await openAt(`/personajes/${FIGHTER_ID}`, [fighter(0)], { profiles });
    expect((await screen.findByRole('alert')).textContent).toContain(SHEET_LOAD_ERROR);
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await screen.findByRole('heading', { level: 1, name: 'Aldara' });
  });

  test('without a session the door is closed', async () => {
    renderApp(`/bedian/personajes/${FIGHTER_ID}`);
    expect(await screen.findByText(/La puerta está cerrada/)).toBeTruthy();
    expect(screen.getByRole('main').textContent).toContain('para abrir tu personaje.');
  });
});

describe('deleting', () => {
  test('asks first, keeps it on cancel, and burns it on confirm', async () => {
    const { store } = await openSheet(wizard(0));
    click('Borrar el personaje');
    const dialog = screen.getByRole('alertdialog', { name: DELETE_TITLE });
    expect(within(dialog).getByText(DELETE_BODY)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Conservarlo' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(store.calls.some((call) => call.startsWith('delete'))).toBe(false);
    click('Borrar el personaje');
    fireEvent.click(screen.getByRole('button', { name: 'Borrar para siempre' }));
    await waitFor(() => expect(location.pathname).toBe('/bedian/personajes'));
    expect(store.calls).toContain(`delete:${USER}:${WIZARD_ID}`);
    await screen.findByText(/El archivo está vacío/);
  });

  test('a failure stays in the dialog', async () => {
    const store = createFakeCharacterStore();
    const repository = store.as(USER);
    await repository.create(fighter(0), 'srd-5.2');
    const failing = {
      ...repository,
      delete: async () => ({ ok: false, error: 'network' }) as const,
    };
    renderApp(`/bedian/personajes/${FIGHTER_ID}`, { auth: await signedIn(), characters: failing });
    await screen.findByRole('heading', { level: 1, name: 'Aldara' });
    click('Borrar el personaje');
    fireEvent.click(screen.getByRole('button', { name: 'Borrar para siempre' }));
    expect((await screen.findByRole('alert')).textContent).toBe(DELETE_FAILED);
    expect(location.pathname).toBe(`/bedian/personajes/${FIGHTER_ID}`);
    expect(
      (screen.getByRole('button', { name: 'Borrar para siempre' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });
});

describe('printing', () => {
  test('the button prints, and what only serves the screen is marked', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const { view } = await openSheet(fighter(0));
    click('Imprimir la ficha');
    expect(print).toHaveBeenCalledTimes(1);
    const hidden = [...view.container.querySelectorAll('.no-print')];
    expect(
      hidden.some((node) =>
        node.contains(screen.getByRole('button', { name: 'Imprimir la ficha' })),
      ),
    ).toBe(true);
    expect(
      hidden.some((node) =>
        node.contains(screen.getByRole('button', { name: 'Quitar 1 punto de golpe' })),
      ),
    ).toBe(true);
    expect(
      hidden.some((node) => node.contains(screen.getByLabelText('Cantidad de Jabalina'))),
    ).toBe(true);
    const shown = [...view.container.querySelectorAll('.print-only')].map(
      (node) => node.textContent,
    );
    expect(shown).toContain('×8');
  });
});
