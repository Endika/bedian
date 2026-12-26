import { cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, expect, test, vi } from 'vitest';
import { classLevels, makeCharacter } from '../../../domain/character/characterFixtures';
import { homebrew } from '../../../domain/character/homebrewFixtures';
import { FIGHTER_ID, fighter, OTHER_ID, openSheet, wizard } from './sheetHarness';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const printed = () => document.querySelector('.printed') as HTMLElement;
const texts = (selector: string) =>
  [...printed().querySelectorAll(selector)].map(({ textContent }) => textContent);
const box = (title: string) =>
  [...printed().querySelectorAll('section')].find((one) =>
    one.querySelector('h2')?.textContent?.startsWith(title),
  );

test('the button prints the copy for paper, and not the sheet of the screen', async () => {
  const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
  await openSheet(fighter(0));
  const button = screen.getByRole('button', { name: 'Imprimir la ficha' });
  fireEvent.click(button);
  expect(print).toHaveBeenCalledTimes(1);
  expect(button.closest('.no-print')).not.toBeNull();
  expect(printed().closest('.no-print')).toBeNull();
  expect(printed().hidden).toBe(true);
});

test('the head has the portrait, the figures and the abilities with their saves', async () => {
  const { container } = (await openSheet(fighter(0))).view;
  await waitFor(() => expect(printed().querySelector('img')).not.toBeNull());
  expect(printed().querySelector('img')?.src).toBe(
    (container.querySelector('.sheet-portrait-face img') as HTMLImageElement).src,
  );
  expect(texts('.printed-head p')).toStrictEqual(['Guerrera · Humana · Soldado', 'Nivel 1 · 0 PX']);
  expect(texts('.printed-figures span')).not.toContain('PG temporales');
  expect(texts('.printed-abilities li').slice(0, 2)).toStrictEqual([
    'Fuerza+317● Salvación +5',
    'Destreza+214Salvación +2',
  ]);
});

test('what is carried says what is worn, how many there are and the coins there are', async () => {
  await openSheet(
    fighter(0, {
      hitPoints: { current: 7, temporary: 4 },
      equipment: [
        { itemId: 'chain-mail', quantity: 1, equipped: true },
        { itemId: 'javelin', quantity: 8, equipped: false },
      ],
      keepsakes: [{ name: 'Llave oxidada', quantity: 2 }],
      coins: { gp: 5 },
      homebrew: [homebrew()],
    }),
  );
  expect(texts('.printed-figures li')).toContain('4PG temporales');
  const rows = [...(box('Equipo')?.querySelectorAll('li') ?? [])].map((row) => row.textContent);
  expect(rows).toStrictEqual(['●Cota de malla', 'Jabalina×8', 'Llave oxidada×2']);
  expect(box('Equipo')?.querySelector('p')?.textContent).toBe('Monedas: 5 po');
  expect(box('Creaciones')?.textContent).toContain('Cimitarra de escamas');
});

test('leaves out what there is nothing to say about', async () => {
  await openSheet(fighter(0, { coins: {}, personality: null, notes: '' }));
  expect(box('Equipo')?.querySelector('p')).toBeNull();
  for (const title of ['Creaciones', 'Personalidad', 'Conjuros'])
    expect(box(title)).toBeUndefined();
});

test('the traits come with their text, and what was written with its label', async () => {
  await openSheet(fighter(0, { id: FIGHTER_ID, notes: 'Debo una vuelta al posadero.' }));
  expect(box('Personalidad')?.textContent).toContain('NotasDebo una vuelta al posadero.');
  expect(texts('.printed-columns .named-text').every((text) => (text ?? '').length > 40)).toBe(
    true,
  );
});

test('the spells go in a table, with the slots to tick', async () => {
  await openSheet(wizard(0, { spentSlots: { 1: 1 } }));
  expect(texts('.printed-slots li')[0]).toBe('Nivel 1 ●○');
  expect(texts('.printed-spells tbody:first-of-type th')[0]).toBe('Trucos');
  expect(box('Conjuros')?.textContent).not.toContain('siempre que quieras');
});

test('names what is cast at will', async () => {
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
  expect(box('Conjuros')?.textContent).toContain('siempre que quieras: Armadura de mago.');
});
