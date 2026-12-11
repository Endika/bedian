import { expect, test } from 'vitest';
import {
  burned,
  experienceMissing,
  hitPointsAnnouncement,
} from '../../../../src/application/character/sheet/messages';

test('the hit points are said out, with the temporary ones only when there are any', () => {
  expect(hitPointsAnnouncement(7, 12, 0)).toBe('Puntos de golpe: 7 de 12.');
  expect(hitPointsAnnouncement(7, 12, 3)).toBe('Puntos de golpe: 7 de 12. Temporales: 3.');
});

test('what is missing to level up agrees with the number', () => {
  expect(experienceMissing(1)).toBe('falta 1 PX');
  expect(experienceMissing(2)).toBe('faltan 2 PX');
  expect(experienceMissing(1300)).toBe(`faltan ${(1300).toLocaleString('es')} PX`);
});

test('the deletion is told with the name of the scroll', () => {
  expect(burned('Aldara')).toBe('Pergamino quemado: Aldara.');
});
