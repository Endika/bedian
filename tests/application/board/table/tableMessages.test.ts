import { describe, expect, test } from 'vitest';
import {
  ALREADY_BACK_MESSAGE,
  doorMessage,
  droppedMessage,
  GM_KEYBOARD_HELP,
  gmSelectedMessage,
  movedMessage,
  NO_TOKEN_TO_PICK_MESSAGE,
  PICK_FIRST_MESSAGE,
  PLACING_CANCELLED_MESSAGE,
  placedMessage,
  placingCellMessage,
  placingMessage,
  selectedMessage,
  UNDO_STALE_MESSAGE,
  undoneMessage,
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

describe('what the table says of placing a piece', () => {
  test('names the piece and the keys', () => {
    expect(placedMessage('Orco')).toBe('La ficha «Orco» entra en el tablero.');
    expect(placingMessage('Orco')).toBe(
      'Colocando «Orco»: elige la casilla con las flechas o con un toque, Intro la coloca y Escape lo deja.',
    );
    expect(PLACING_CANCELLED_MESSAGE).toBe('Has dejado de colocar la ficha.');
  });
});

describe('what the game master hears of the keyboard', () => {
  test('picking a token says where it stands and the keys', () => {
    expect(gmSelectedMessage({ label: 'Orco', x: 4, y: 0 })).toBe(
      'Ficha de Orco, columna 5, fila 1. Mueve con las flechas, M abre su menú, Intro pasa a la siguiente y Escape la suelta.',
    );
  });

  test('has its own help and its own words for no token', () => {
    expect(GM_KEYBOARD_HELP).toBe(
      'Con el teclado: Intro elige una ficha y, otra vez, pasa a la siguiente (con Mayús, a la anterior), las flechas la mueven una casilla, M abre su menú, P abre o cierra la puerta de al lado y Escape suelta la ficha.',
    );
    expect(NO_TOKEN_TO_PICK_MESSAGE).toBe('No hay ninguna ficha a la vista en este tablero.');
    expect(PICK_FIRST_MESSAGE).toBe(
      'Elige antes una ficha con Intro: la puerta es la que tenga al lado.',
    );
  });
});

describe('what the table says of undoing a move', () => {
  test('names the token, and says when it is already back', () => {
    expect(undoneMessage('Orco')).toBe('Movimiento deshecho: Orco vuelve a su casilla.');
    expect(ALREADY_BACK_MESSAGE).toBe('Esa ficha ya está en la casilla de la que salió.');
  });
});

describe('what the table says of placing and undoing', () => {
  test('the cell where the piece would land, counted from one', () => {
    expect(placingCellMessage({ x: 0, y: 0 })).toBe('Columna 1, fila 1.');
    expect(placingCellMessage({ x: 4, y: 7 })).toBe('Columna 5, fila 8.');
  });

  test('a move that cannot be undone because the board changed', () => {
    expect(UNDO_STALE_MESSAGE).toBe('Ya no se puede deshacer: la mesa ha cambiado.');
  });
});
