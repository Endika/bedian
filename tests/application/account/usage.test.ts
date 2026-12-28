import { expect, test } from 'vitest';
import { allowanceText, storageUse } from '../../../src/application/account/usage';

test('the pictures are told in megabytes and in number', () => {
  expect(storageUse([])).toStrictEqual({ bytes: 0, text: '0 MB de 100 MB · 0 de 300 imágenes' });
  expect(storageUse([{ bytes: 600_000 }, { bytes: 11_745_678 }])).toStrictEqual({
    bytes: 12_345_678,
    text: '12,3 MB de 100 MB · 2 de 300 imágenes',
  });
});

test('what is spent of the AI comes with the hour it renews at, where the person is', () => {
  const spent = { spentPercent: 35, renewsAt: '2026-12-29T00:00:00.000Z', monthSpent: false };
  expect(allowanceText(spent, 'Europe/Madrid')).toBe(
    'Has gastado un 35 % · se renueva a las 01:00',
  );
  expect(allowanceText({ ...spent, spentPercent: 100 }, 'UTC')).toBe(
    'Has gastado todo lo de hoy · se renueva a las 00:00',
  );
});
