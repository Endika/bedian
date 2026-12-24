import { cleanup, fireEvent, screen } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import { SAVED } from '../../../../src/application/character/sheet/messages';
import { FIGHTER_ID, fighter, openSheet } from './sheetHarness';

afterEach(cleanup);

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

test('the things of the story are kept, put down and saved with the sheet', async () => {
  const { repository } = await openSheet(
    fighter(0, { keepsakes: [{ name: 'Reloj de Maelis', quantity: 3 }] }),
  );
  expect(screen.getByText('Reloj de Maelis ×3')).toBeTruthy();
  const add = screen.getByRole('button', { name: 'Añadir a la bolsa' }) as HTMLButtonElement;
  const name = screen.getByLabelText('Algo de la historia que llevas') as HTMLInputElement;
  fireEvent.input(name, { target: { value: '  ' } });
  expect(add.disabled).toBe(true);
  fireEvent.input(name, { target: { value: ' Llave de bronce ' } });
  fireEvent.click(add);
  expect(name.value).toBe('');
  expect(screen.getByText('Llevas Llave de bronce.')).toBeTruthy();
  click('Soltar Reloj de Maelis');
  expect(screen.getByText('Has soltado Reloj de Maelis.')).toBeTruthy();
  expect(screen.queryByText('Reloj de Maelis ×3')).toBeNull();
  click('Guardar cambios');
  await screen.findByText(SAVED);
  const found = await repository.get(FIGHTER_ID);
  expect(found.ok && found.value?.character.keepsakes).toEqual([
    { name: 'Llave de bronce', quantity: 1 },
  ]);
});
