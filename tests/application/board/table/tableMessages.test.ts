import { describe, expect, test } from 'vitest';
import {
  doorMessage,
  droppedMessage,
  movedMessage,
  selectedMessage,
} from '../../../../src/application/board/table/tableMessages';

describe('what the table says', () => {
  test('a move says the feet walked', () => {
    expect(movedMessage(15, null)).toBe('Te mueves 15 pies.');
    expect(movedMessage(10, 'Remedios')).toBe('Remedios se mueve 10 pies.');
  });

  test('a door says its new state', () => {
    expect(doorMessage('open')).toBe('Puerta abierta.');
    expect(doorMessage('closed')).toBe('Puerta cerrada.');
  });

  test('selecting a token names it and says the keys', () => {
    expect(selectedMessage('Aldara')).toBe(
      'Ficha de Aldara elegida. Mueve con las flechas, P para la puerta, Escape para soltar.',
    );
    expect(droppedMessage('Aldara')).toBe('Has soltado la ficha de Aldara.');
  });
});
