import { describe, expect, test } from 'vitest';
import {
  ALREADY_BACK_MESSAGE,
  activatedMessage,
  chosenMessage,
  copiedMessage,
  cutDoneMessage,
  cutFailedMessage,
  cutMessage,
  doorMessage,
  droppedMessage,
  GM_KEYBOARD_HELP,
  gmSelectedMessage,
  movedMessage,
  NO_GROUP_BOARD_MESSAGE,
  NO_ROOM_MESSAGE,
  NO_TOKEN_TO_PICK_MESSAGE,
  NOTHING_CHOSEN_MESSAGE,
  NOTHING_COPIED_MESSAGE,
  PASTING_CANCELLED_MESSAGE,
  PICK_FIRST_MESSAGE,
  PLACING_CANCELLED_MESSAGE,
  pastedMessage,
  pastingCellMessage,
  pastingMessage,
  placedMessage,
  placingCellMessage,
  placingMessage,
  REVEAL_UNSUPPORTED_MESSAGE,
  revealMessage,
  selectedMessage,
  tooManyChosenMessage,
  UNDO_STALE_MESSAGE,
  undoneMessage,
  WHOLE_BOARD_MESSAGE,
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

  test('finding a secret door says what was done, and when it stays locked', () => {
    expect(revealMessage(false, 'closed')).toBe('Has descubierto la puerta secreta.');
    expect(revealMessage(false, 'open')).toBe('Has descubierto la puerta secreta.');
    expect(revealMessage(true, 'open')).toBe('Has descubierto y abierto la puerta secreta.');
    expect(revealMessage(true, 'locked')).toBe(
      'Has descubierto la puerta secreta, pero está cerrada con llave y sigue cerrada.',
    );
    expect(REVEAL_UNSUPPORTED_MESSAGE).toMatch(/servidor/);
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
      'Con el teclado: Intro elige una ficha y, otra vez, pasa a la siguiente (con Mayús, a la anterior), las flechas la mueven una casilla, M abre su menú, P abre o cierra la puerta de al lado (o descubre una secreta), y Escape suelta la ficha. Para varias fichas: S suma o quita al grupo la ficha elegida, y con el ratón Mayús y clic o Mayús y un recuadro; Ctrl y C copia el grupo, Ctrl y X lo corta y Ctrl y V lo pega: las flechas mueven las fichas pegadas, Intro las pega y Escape lo deja; Escape también suelta el grupo.',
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

describe('what the table says of groups of tokens', () => {
  test('counts the tokens chosen, copied and cut, in the singular and the plural', () => {
    expect(chosenMessage(0)).toBe('Ninguna ficha elegida.');
    expect(chosenMessage(1)).toBe('Elegida 1 ficha.');
    expect(chosenMessage(3)).toBe('Elegidas 3 fichas.');
    expect(copiedMessage(1)).toBe('Copiada 1 ficha.');
    expect(copiedMessage(3)).toBe('Copiadas 3 fichas.');
    expect(cutMessage(1)).toBe('Cortada 1 ficha: se quitará del tablero cuando la pegues.');
    expect(cutMessage(3)).toBe('Cortadas 3 fichas: se quitarán del tablero cuando las pegues.');
  });

  test('says the keys of pasting', () => {
    expect(pastingMessage(1)).toBe(
      'Pegando 1 ficha: elige la casilla con las flechas o con un toque, Intro las pega y Escape lo deja.',
    );
    expect(pastingMessage(4)).toContain('Pegando 4 fichas:');
  });

  test('says what was pasted and warns of the tokens that were moved', () => {
    expect(pastedMessage(1, 0)).toBe('Pegada 1 ficha.');
    expect(pastedMessage(3, 0)).toBe('Pegadas 3 fichas.');
    expect(pastedMessage(3, 1)).toBe(
      'Pegadas 3 fichas. Una no cabía donde tocaba y se ha puesto en la casilla libre más cercana.',
    );
    expect(pastedMessage(3, 2)).toBe(
      'Pegadas 3 fichas. 2 no cabían donde tocaba y se han puesto en la casilla libre más cercana.',
    );
  });

  test('says where the paste would land and how many tokens do not fit where they are wanted', () => {
    expect(pastingCellMessage({ x: 2, y: 4 }, 0)).toBe('Columna 3, fila 5.');
    expect(pastingCellMessage({ x: 2, y: 4 }, 1)).toBe(
      'Columna 3, fila 5. Una no cabe donde toca y irá a la casilla libre más cercana.',
    );
    expect(pastingCellMessage({ x: 0, y: 0 }, 3)).toBe(
      'Columna 1, fila 1. 3 no caben donde toca y irán a la casilla libre más cercana.',
    );
  });

  test('tells the game master with no board for the group what to do', () => {
    expect(NO_GROUP_BOARD_MESSAGE).toBe(
      'El grupo no tiene mesa: elige un tablero y pulsa «Llevar al grupo aquí».',
    );
  });

  test('says how taking a cut off its board went', () => {
    expect(cutDoneMessage(1)).toBe('Se ha quitado del tablero de origen.');
    expect(cutDoneMessage(2)).toBe('Se han quitado del tablero de origen.');
    expect(cutFailedMessage(1, 3, 'Algo falló.')).toBe(
      'No se han podido quitar todas del tablero de origen (1 de 3): quita las que sobran a mano. Algo falló.',
    );
  });

  test('says why nothing was done', () => {
    expect(tooManyChosenMessage(45, 40)).toBe(
      'Se pueden copiar hasta 40 fichas de una vez y has elegido 45.',
    );
    expect(NOTHING_CHOSEN_MESSAGE).toContain('Elige antes alguna ficha');
    expect(NOTHING_COPIED_MESSAGE).toContain('No hay fichas copiadas');
    expect(WHOLE_BOARD_MESSAGE).toContain('como Máster');
    expect(NO_ROOM_MESSAGE).toContain('No queda sitio');
    expect(PASTING_CANCELLED_MESSAGE).toBe('Has dejado de pegar las fichas.');
  });

  test('says the board the group plays on', () => {
    expect(activatedMessage('La cripta')).toBe(
      'El grupo juega ahora en «La cripta»: lo verá en cuanto se refresque la mesa.',
    );
  });
});
