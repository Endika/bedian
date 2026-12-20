import { describe, expect, test } from 'vitest';
import {
  ROUTE_FULL_MESSAGE,
  routeCountText,
  routeDroppedMessage,
  routeMarkedMessage,
  routeStartMessage,
} from '../../../../src/application/board/table/routeMessages';

describe('what the table says while a route is marked', () => {
  test('starts by naming the token and the keys', () => {
    const text = routeStartMessage('Guardia');
    expect(text).toContain('«Guardia»');
    for (const key of ['flechas', 'Espacio', 'Intro', 'Retroceso', 'Escape']) {
      expect(text).toContain(key);
    }
  });

  test('says the point, its place counted from one, and how long the route is', () => {
    expect(routeMarkedMessage(1, { x: 0, y: 0 })).toBe(
      'Punto 1: columna 1, fila 1. La ruta tiene 1 punto.',
    );
    expect(routeMarkedMessage(3, { x: 4, y: 6 })).toBe(
      'Punto 3: columna 5, fila 7. La ruta tiene 3 puntos.',
    );
  });

  test('says what is left when the last point goes', () => {
    expect(routeDroppedMessage(2)).toBe('Quitado el último punto. La ruta tiene 2 puntos.');
    expect(routeDroppedMessage(1)).toBe('Quitado el último punto. La ruta tiene 1 punto.');
    expect(routeDroppedMessage(0)).toBe('Ruta vacía.');
  });

  test('counts the points out of the most there can be', () => {
    expect(routeCountText(0)).toBe('0 de 20 puntos');
    expect(routeCountText(7)).toBe('7 de 20 puntos');
    expect(ROUTE_FULL_MESSAGE).toContain('20');
  });
});
