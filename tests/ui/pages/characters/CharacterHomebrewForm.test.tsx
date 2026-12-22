import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { HomebrewItem } from '../../../../src/domain/character/Homebrew';
import { HomebrewForm } from '../../../../src/ui/pages/characters/sheet/HomebrewForm';
import { ServicesProvider } from '../../../../src/ui/services/ServicesProvider';
import { createFakeAccount } from '../../../fakes/fakeAccount';
import { sharedProfile } from '../../../fakes/fakeProfiles';
import { fighter, openSheet } from './sheetHarness';

afterEach(cleanup);

const profile = await sharedProfile();

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const type = (label: string, value: string) =>
  fireEvent.input(screen.getByLabelText(label), { target: { value } });
const pick = (label: string, option: string) => {
  const select = screen.getByLabelText(label) as HTMLSelectElement;
  const found = within(select).getByRole('option', { name: option }) as HTMLOptionElement;
  fireEvent.change(select, { target: { value: found.value } });
};
const add = () => click('Añadir este efecto');

function openForm(level = 1) {
  const onMake = vi.fn<(item: HomebrewItem) => void>();
  const onCancel = vi.fn();
  render(
    <ServicesProvider services={{} as never}>
      <HomebrewForm
        profile={profile}
        level={level}
        madeBy="Ane"
        origin={{ kind: 'earlier' }}
        onMake={onMake}
        onCancel={onCancel}
      />
    </ServicesProvider>,
  );
  return { onMake, onCancel, made: () => onMake.mock.calls[0]?.[0] };
}

const start = (base = 'Cimitarra') => {
  type('Nombre de la creación', 'Colmillo');
  type('Buscar el objeto del que parte', base);
  pick('De qué objeto parte', base);
};

describe('the form', () => {
  test('makes a weapon against a type of creature', () => {
    const { made } = openForm();
    start();
    pick('Añadir un efecto', 'Mejor ataque y daño');
    add();
    pick('Añadir un efecto', 'Daño extra');
    pick('Contra quién', 'Dragón');
    add();
    expect(screen.getByText('Cabe en las reglas')).toBeTruthy();
    type('A cambio de qué', 'Pesa mucho');
    type('Para qué se creó', 'Para vengar');
    click('Crear');
    expect(made()).toMatchObject({
      name: 'Colmillo',
      baseItemId: 'scimitar',
      cost: 'Pesa mucho',
      purpose: 'Para vengar',
      madeBy: 'Ane',
      uses: { kind: 'always' },
      offRules: false,
      effects: [
        { kind: 'attack', bonus: 1 },
        {
          kind: 'damage',
          dice: '1d6',
          damageTypeId: null,
          against: { kind: 'type', creatureTypeId: 'dragon' },
        },
      ],
    });
    expect(made()?.madeOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(made()?.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  test('says what is missing, and makes nothing until it is there', () => {
    const { onMake } = openForm();
    expect(screen.queryByText('Ponle un nombre.')).toBeNull();
    click('Crear');
    expect(document.activeElement).toBe(screen.getByRole('alert'));
    expect(screen.getByRole('alert').textContent).toContain('Ponle un nombre.');
    expect(onMake).not.toHaveBeenCalled();
    start();
    expect(screen.getByRole('alert').textContent).toBe('Añade al menos un efecto.');
  });

  test('warns of what breaks the game and still makes it, marked', () => {
    const { made } = openForm();
    start();
    pick('Añadir un efecto', 'Mejor ataque y daño');
    pick('Cuánto suma', '+3');
    add();
    expect(screen.getByText('Rompe el juego')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Crear' })).toBeNull();
    click('Crear fuera de reglas');
    expect(made()?.offRules).toBe(true);
  });

  test('makes something with uses that is not a weapon', () => {
    const { made } = openForm();
    start('Naipes');
    const kinds = within(screen.getByLabelText('Añadir un efecto')).getAllByRole('option');
    expect(kinds.map(({ textContent }) => textContent)).not.toContain('Mejor ataque y daño');
    pick('Añadir un efecto', 'Escribirlo con mis palabras');
    const button = screen.getByRole('button', { name: 'Añadir este efecto' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    type('Qué hace, con tus palabras', ' Sabes si hay pelea. ');
    add();
    expect(screen.getByText('Lo valora el máster')).toBeTruthy();
    expect(screen.queryByLabelText('Usos que tiene')).toBeNull();
    pick('Cuántas veces se usa', 'Un número de usos');
    type('Usos que tiene', '3');
    pick('Cuando se gasta', 'Se puede recargar');
    type('Quién lo creó', 'Bren');
    click('Crear');
    expect(made()).toMatchObject({
      baseItemId: 'playing-cards',
      madeBy: 'Bren',
      effects: [{ kind: 'words', text: 'Sabes si hay pelea.' }],
      uses: { kind: 'charges', maximum: 3, left: 3, whenSpent: 'recharge' },
    });
  });

  test('offers every other effect with its own fields', () => {
    const { made } = openForm(20);
    start();
    const button = () =>
      screen.getByRole('button', { name: 'Añadir este efecto' }) as HTMLButtonElement;
    pick('Añadir un efecto', 'Curar');
    pick('Cuánto cura', '1d8');
    add();
    pick('Añadir un efecto', 'Mejor clase de armadura');
    pick('Cuánto suma', '+2');
    add();
    pick('Añadir un efecto', 'Resistencia a un daño');
    expect(button().disabled).toBe(true);
    pick('Resistencia a', 'Fuego');
    add();
    pick('Añadir un efecto', 'Ventaja en una tirada');
    expect(button().disabled).toBe(true);
    pick('En qué tirada', 'Ventaja en las salvaciones de Destreza');
    add();
    pick('Añadir un efecto', 'Daño extra');
    pick('Cuánto daño', '1d4');
    pick('Tipo de daño', 'Frío');
    add();
    pick('Añadir un efecto', 'Daño extra');
    pick('Contra quién', 'Otra cosa…');
    expect(button().disabled).toBe(true);
    type('Escribe contra quién', ' goblins ');
    add();
    expect(screen.queryByLabelText('Añadir un efecto')).toBeNull();
    expect(screen.getByText('Ya no caben más efectos.')).toBeTruthy();
    click('Quitar: Cura 1d8 puntos de golpe');
    expect(document.activeElement?.textContent).toBe('Qué hace');
    expect(screen.getByLabelText('Añadir un efecto')).toBeTruthy();
    click('Crear fuera de reglas');
    expect(made()?.effects).toEqual([
      { kind: 'armor-class', bonus: 2 },
      { kind: 'resistance', damageTypeId: 'fire' },
      { kind: 'advantage', on: { kind: 'save', abilityId: 'dex' } },
      { kind: 'damage', dice: '1d4', damageTypeId: 'cold', against: null },
      {
        kind: 'damage',
        dice: '1d6',
        damageTypeId: null,
        against: { kind: 'words', text: 'goblins' },
      },
    ]);
  });

  test('keeps the item it is made from when something else is searched, and lets it go', () => {
    openForm();
    start();
    type('Buscar el objeto del que parte', 'Naipes');
    const base = screen.getByLabelText('De qué objeto parte') as HTMLSelectElement;
    expect(base.selectedOptions[0]?.textContent).toBe('Cimitarra');
    fireEvent.change(base, { target: { value: '' } });
    click('Crear');
    expect(screen.getByRole('alert').textContent).toContain('Elige de qué objeto parte.');
  });
});

describe('a spell', () => {
  test('is made from one of the rules, with what a spell does and no uses of its own', () => {
    const { made } = openForm(9);
    start();
    pick('Añadir un efecto', 'Mejor ataque y daño');
    add();
    pick('Qué es', 'Un conjuro');
    expect(screen.queryByText('+1 al ataque y al daño')).toBeNull();
    expect(
      (screen.getByLabelText('Buscar el conjuro del que parte') as HTMLInputElement).value,
    ).toBe('');
    expect(
      within(screen.getByLabelText('De qué conjuro parte')).queryByRole('option', {
        name: 'Cimitarra',
      }),
    ).toBeNull();
    expect(screen.queryByLabelText('De qué objeto parte')).toBeNull();
    expect(screen.queryByLabelText('Cuántas veces se usa')).toBeNull();
    expect(screen.getByText(/^Se lanza como el conjuro del que parte/)).toBeTruthy();
    click('Crear');
    expect(screen.getByRole('alert').textContent).toContain('Elige de qué conjuro parte.');
    type('Buscar el conjuro del que parte', 'bola de fuego');
    pick('De qué conjuro parte', 'Bola de fuego (nivel 3)');
    const kinds = within(screen.getByLabelText('Añadir un efecto')).getAllByRole('option');
    expect(kinds.map(({ textContent }) => textContent)).toEqual([
      'Elige qué hace',
      'Daño extra',
      'Curar',
      'Escribirlo con mis palabras',
    ]);
    pick('Añadir un efecto', 'Daño extra');
    pick('Tipo de daño', 'El mismo del conjuro');
    add();
    expect(screen.getByText(/^Vale como un conjuro de nivel 4/)).toBeTruthy();
    click('Crear');
    expect(made()).toMatchObject({
      name: 'Colmillo',
      baseItemId: 'fireball',
      baseKind: 'spell',
      uses: { kind: 'always' },
      effects: [{ kind: 'damage', dice: '1d6', damageTypeId: null, against: null }],
    });
  });

  test('can go back to an item, which starts over', () => {
    openForm();
    expect(
      [...(screen.getByLabelText('Qué es') as HTMLSelectElement).options].map((o) => o.text),
    ).toEqual(['Un objeto', 'Un conjuro']);
    pick('Qué es', 'Un conjuro');
    pick('Qué es', 'Un objeto');
    expect((screen.getByLabelText('De qué objeto parte') as HTMLSelectElement).value).toBe('');
    expect(screen.getByLabelText('Cuántas veces se usa')).toBeTruthy();
  });
});

describe('from the sheet', () => {
  test('what is made goes to the sheet, by the person whose it is', async () => {
    await openSheet(fighter(0));
    click('Crear algo nuevo');
    expect(screen.queryByRole('button', { name: 'Crear algo nuevo' })).toBeNull();
    expect((screen.getByLabelText('Quién lo creó') as HTMLInputElement).value).toBe('ana');
    start();
    pick('Añadir un efecto', 'Mejor ataque y daño');
    add();
    click('Crear');
    const status = screen.getByText('Has creado Colmillo.');
    expect(document.activeElement).toBe(status);
    expect(screen.getByRole('heading', { level: 4, name: 'Colmillo' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Crear algo nuevo' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Deshacer' })).toBeNull();
  });

  test('it can be left without making anything, and asks who made it when the name is not known', async () => {
    await openSheet(fighter(0), { account: createFakeAccount({ failWith: 'network' }) });
    click('Crear algo nuevo');
    expect((screen.getByLabelText('Quién lo creó') as HTMLInputElement).value).toBe('');
    click('Cancelar');
    expect(document.activeElement).toBe(screen.getByText('No se ha creado nada.'));
    expect(screen.queryByRole('group', { name: 'Crear algo nuevo' })).toBeNull();
  });
});
