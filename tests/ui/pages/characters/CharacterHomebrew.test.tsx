import { cleanup, fireEvent, screen, within } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import { SAVED } from '../../../../src/application/character/sheet/messages';
import { homebrew } from '../../../domain/character/homebrewFixtures';
import { FIGHTER_ID, fighter, openSheet } from './sheetHarness';

afterEach(cleanup);

const cards = homebrew({
  id: 'cards',
  name: 'Baraja de la viuda',
  baseItemId: 'playing-cards',
  effects: [{ kind: 'words', text: 'Sabes si en la próxima escena hay pelea.' }],
  cost: 'con una pifia, la carta miente.',
  uses: { kind: 'charges', maximum: 2, left: 2, whenSpent: 'recharge' },
  offRules: true,
});

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

test('each homebrew item shows what it does, at what cost, and its story', async () => {
  await openSheet(fighter(0, { homebrew: [homebrew(), cards] }));
  const gear = within(screen.getByRole('region', { name: 'Equipo' }));
  expect(gear.getByRole('heading', { level: 3, name: 'Creaciones' })).toBeTruthy();
  const [first, second] = gear
    .getAllByRole('heading', { level: 4 })
    .map((heading) => within(heading.closest('li') as HTMLElement));
  expect(first?.getByText('+1d6 de daño contra criaturas de tipo dragón')).toBeTruthy();
  expect(first?.queryByText('Fuera de reglas')).toBeNull();
  expect(first?.queryByText('A cambio:', { exact: false })).toBeNull();
  expect(first?.getByText('Lo creó Ane').nextElementSibling?.textContent).toBe(
    'Viene de partidas anteriores a Bedian.',
  );
  expect(second?.getByText('Naipes')).toBeTruthy();
  expect(second?.getByText('Fuera de reglas')).toBeTruthy();
  expect(second?.getByText('A cambio: con una pifia, la carta miente.')).toBeTruthy();
  expect(second?.getByText('Cargas: 2 de 2. Se puede recargar.')).toBeTruthy();
  expect(second?.queryByRole('checkbox')).toBeNull();
});

test('a spell says how it is cast and is never worn', async () => {
  const spell = homebrew({ name: 'Bola de hielo', baseItemId: 'shield', baseKind: 'spell' });
  await openSheet(fighter(0, { homebrew: [spell] }));
  const gear = within(screen.getByRole('region', { name: 'Equipo' }));
  expect(gear.getByText(/^Abjuración de nivel 1\. Se lanza como Escudo: /)).toBeTruthy();
  expect(screen.queryByLabelText('Equipado: Bola de hielo')).toBeNull();
});

test('putting one away is saved with the sheet', async () => {
  const { repository } = await openSheet(fighter(0, { homebrew: [homebrew()] }));
  const box = screen.getByLabelText('Equipado: Cimitarra de escamas') as HTMLInputElement;
  expect(box.checked).toBe(true);
  fireEvent.click(box);
  expect(box.checked).toBe(false);
  click('Guardar cambios');
  await screen.findByText(SAVED);
  const found = await repository.get(FIGHTER_ID);
  expect(found.ok && found.value?.character.homebrew).toEqual([homebrew({ equipped: false })]);
});

test('a use is spent and recovered, and the last thing done can be undone', async () => {
  await openSheet(fighter(0, { homebrew: [cards] }));
  expect(screen.queryByRole('button', { name: 'Recargar Baraja de la viuda' })).toBeNull();
  click('Gastar un uso de Baraja de la viuda');
  expect(screen.getByText('Cargas: 1 de 2. Se puede recargar.')).toBeTruthy();
  const status = screen.getByText('Has gastado un uso de Baraja de la viuda.', { exact: false });
  expect(document.activeElement).toBe(status);
  click('Gastar un uso de Baraja de la viuda');
  expect(screen.getByText('Gastado hasta que se recargue.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Gastar un uso de Baraja de la viuda' })).toBeNull();
  click('Recargar Baraja de la viuda');
  expect(status.textContent).toContain('Has recargado Baraja de la viuda.');
  expect(screen.getByText('Cargas: 2 de 2. Se puede recargar.')).toBeTruthy();
  click('Deshacer');
  expect(screen.getByText('Gastado hasta que se recargue.')).toBeTruthy();
  expect(status.textContent).toBe('Baraja de la viuda vuelve a estar como antes.');
});

test('the last one put down can still be taken back', async () => {
  await openSheet(fighter(0, { homebrew: [cards] }));
  click('Soltar Baraja de la viuda');
  expect(screen.queryByRole('heading', { name: 'Baraja de la viuda' })).toBeNull();
  expect(screen.getByText('Has soltado Baraja de la viuda.', { exact: false })).toBeTruthy();
  click('Deshacer');
  expect(screen.getByRole('heading', { name: 'Baraja de la viuda' })).toBeTruthy();
});

describe('an item that heals', () => {
  const potion = homebrew({
    id: 'potion',
    name: 'Caldo de la abuela',
    effects: [{ kind: 'healing', dice: '1d4+3' }],
    uses: { kind: 'charges', maximum: 3, left: 3, whenSpent: 'gone' },
  });
  const points = () => document.querySelector('.sheet-hp-figure strong')?.textContent;
  const most = () =>
    Number(document.querySelector('.sheet-hp-max')?.textContent?.replace('de ', ''));
  const openAt = (current: number) =>
    openSheet(fighter(0, { homebrew: [potion], hitPoints: { current, temporary: 0 } }), {
      random: { seed: () => 1, characterId: () => 'x' },
    });
  const HEAL = 'Curarme con Caldo de la abuela';

  test('gives its points back for a use, and both can be undone', async () => {
    await openAt(1);
    click(HEAL);
    const healed = Number(points()) - 1;
    expect(healed).toBeGreaterThanOrEqual(4);
    expect(healed).toBeLessThanOrEqual(7);
    expect(
      screen.getByText(`Caldo de la abuela te cura ${healed} puntos de golpe.`, { exact: false }),
    ).toBeTruthy();
    expect(screen.getByText('Cargas: 2 de 3. Al gastarse, desaparece.')).toBeTruthy();
    click('Deshacer');
    expect(points()).toBe('1');
    expect(screen.getByText('Cargas: 3 de 3. Al gastarse, desaparece.')).toBeTruthy();
  });

  test('never beyond the maximum, and then it spends nothing', async () => {
    await openAt(1);
    const maximum = most();
    cleanup();
    await openAt(maximum - 1);
    click(HEAL);
    expect(points()).toBe(String(maximum));
    expect(
      screen.getByText('Caldo de la abuela te cura 1 punto de golpe.', { exact: false }),
    ).toBeTruthy();
    click(HEAL);
    const said = screen.getByText('Ya tienes todos tus puntos de golpe: no se ha gastado nada.');
    expect(document.activeElement).toBe(said);
    expect(screen.queryByRole('button', { name: 'Deshacer' })).toBeNull();
    expect(screen.getByText('Cargas: 2 de 3. Al gastarse, desaparece.')).toBeTruthy();
  });
});
