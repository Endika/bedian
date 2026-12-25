import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { characterErrorMessage } from '../../../../src/application/character/messages';
import { PERSONALITY_PRIVACY } from '../../../../src/application/character/personality';
import {
  DELETE_BODY,
  DELETE_TITLE,
  RELOADED,
  SAVED,
  UNSAVED,
} from '../../../../src/application/character/sheet/messages';
import { classLevels, makeCharacter } from '../../../domain/character/characterFixtures';
import { createFakeCharacterStore } from '../../../fakes/fakeCharacters';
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

  test('personality starts empty, with the privacy note', async () => {
    await openSheet(fighter(0));
    const block = within(screen.getByRole('region', { name: 'Personalidad y notas' }));
    expect(block.getByLabelText('Ideales')).toBeTruthy();
    expect(block.getByText(PERSONALITY_PRIVACY)).toBeTruthy();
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
      'Nivel 12 de 2−+',
      'Recuperación arcana1 de 1−+',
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
});

describe('the spells of other sources', () => {
  test('a warlock shows its pact slots', async () => {
    await openSheet(
      makeCharacter({ id: OTHER_ID, name: 'Brisa', classes: [classLevels('warlock', 1)] }),
    );
    const slots = within(screen.getByRole('list', { name: 'Espacios de conjuro' }));
    const item = slots.getByRole('listitem');
    expect(item.textContent).toContain('Pacto, nivel 11 de 1');
    const spend = slots.getByRole('button', { name: 'Gastar un espacio: Pacto, nivel 1' });
    const recover = slots.getByRole('button', { name: 'Recuperar un espacio: Pacto, nivel 1' });
    expect(recover).toHaveProperty('disabled', true);
    fireEvent.click(spend);
    expect(item.textContent).toContain('Pacto, nivel 10 de 1');
    expect(spend).toHaveProperty('disabled', true);
    fireEvent.click(recover);
    expect(item.textContent).toContain('Pacto, nivel 11 de 1');
  });
});

describe('the spells cast without a slot', () => {
  test('are counted apart from the slots, and are always prepared', async () => {
    await openSheet(
      makeCharacter({ id: OTHER_ID, name: 'Brisa', classes: [classLevels('ranger', 1)] }),
    );
    const uses = within(screen.getByRole('list', { name: 'Otros usos' }));
    const item = uses.getByRole('listitem');
    expect(item.textContent).toContain('Marca del cazador sin espacio2 de 2');
    fireEvent.click(
      uses.getByRole('button', { name: 'Gastar un uso: Marca del cazador sin espacio' }),
    );
    expect(item.textContent).toContain('1 de 2');
    expect(screen.getByRole('heading', { name: 'Siempre preparados' })).toBeTruthy();
    expect(screen.queryByText(/siempre que quieras/)).toBeNull();
  });

  test('are counted with the sorcery points and what gives magic back', async () => {
    await openSheet(
      makeCharacter({ id: OTHER_ID, name: 'Brisa', classes: [classLevels('sorcerer', 5)] }),
    );
    const uses = within(screen.getByRole('list', { name: 'Otros usos' }));
    expect(uses.getAllByRole('listitem').map(({ textContent }) => textContent)).toStrictEqual([
      expect.stringContaining('Puntos de hechicería5 de 5'),
      expect.stringContaining('Recuperación mágica1 de 1'),
    ]);
  });

  test('are only named when they are cast at will', async () => {
    await openSheet(
      makeCharacter({
        id: OTHER_ID,
        name: 'Brisa',
        classes: [classLevels('warlock', 1)],
        classFeatureChoices: {
          'warlock-eldritch-invocations': { invocations: ['armor-of-shadows'] },
        },
      }),
    );
    expect(
      screen.getByText('Sin gastar espacio, siempre que quieras: Armadura de mago.'),
    ).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Otros usos' })).toBeNull();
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
