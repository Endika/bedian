import { describe, expect, test } from 'vitest';
import {
  ALREADY_BACK_MESSAGE,
  activatedMessage,
  chosenMessage,
  copiedMessage,
  cutDoneMessage,
  cutFailedMessage,
  cutMessage,
  deleteBoardQuestion,
  deletedBoardMessage,
  doorMessage,
  droppedMessage,
  edgesDoneMessage,
  edgesMarkedMessage,
  edgesUndoneMessage,
  FOG_CLEARED_MESSAGE,
  FOG_HINT,
  FOG_LABELS,
  FOG_NONE_MESSAGE,
  FOG_NOTHING_MARKED_MESSAGE,
  FOG_OFF_MESSAGE,
  FOG_ON_MESSAGE,
  FOG_OUTDATED_MESSAGE,
  FOG_PARTIAL_MESSAGE,
  fogCursorMessage,
  fogDoneMessage,
  fogMarkedMessage,
  fogModeMessage,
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
  test('a move says the distance walked, in the unit of the table', () => {
    expect(movedMessage(15, null, 'ft')).toBe('Te mueves 15 pies.');
    expect(movedMessage(10, 'Remedios', 'ft')).toBe('Remedios se mueve 10 pies.');
    expect(movedMessage(15, null, 'm')).toBe('Te mueves 4,5 m.');
    expect(movedMessage(10, 'Remedios', 'm')).toBe('Remedios se mueve 3 m.');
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
      'Con el teclado: Intro elige una ficha y, otra vez, pasa a la siguiente (con Mayús, a la anterior), las flechas la mueven una casilla, M abre su menú, P abre o cierra la puerta de al lado (o descubre una secreta), y Escape suelta la ficha. Para varias fichas: S suma o quita al grupo la ficha elegida, y con el ratón Mayús y clic o Mayús y un recuadro; Ctrl y C copia el grupo, Ctrl y X lo corta y Ctrl y V lo pega: las flechas mueven las fichas pegadas, Intro las pega y Escape lo deja; Escape también suelta el grupo. Con el pincel de niebla: las flechas mueven el cursor, Espacio marca casillas, Intro las aplica y Escape las quita y, después, sale. Con el editor de paredes: las flechas mueven el cursor, Mayús y flecha marca un lado de su casilla, Intro lo aplica y Escape quita las marcas y, después, sale.',
    );
    expect(NO_TOKEN_TO_PICK_MESSAGE).toBe('No hay ninguna ficha a la vista en este tablero.');
    expect(PICK_FIRST_MESSAGE).toBe(
      'Elige antes una ficha con Intro: la puerta es la que tenga al lado.',
    );
  });
});

describe('what the table says of the fog brush', () => {
  test('names the modes and says what each does, and what stays seen', () => {
    expect(FOG_LABELS).toStrictEqual({ cover: 'Tapar', reveal: 'Revelar' });
    expect(FOG_HINT).toBe(
      'Tapar devuelve las casillas a sin explorar para el grupo. Revelar se las enseña como ya exploradas, sin enemigos ni trampas. Lo que una ficha del grupo ve ahora se sigue viendo aunque lo tapes.',
    );
    expect(fogModeMessage('cover')).toBe('Tapar: las casillas vuelven a ser desconocidas.');
    expect(fogModeMessage('reveal')).toBe('Revelar: las casillas pasan a explorarse.');
  });

  test('counts the cells in the singular and the plural', () => {
    expect(fogMarkedMessage(1)).toBe('1 casilla marcada. Intro las aplica.');
    expect(fogMarkedMessage(3)).toBe('3 casillas marcadas. Intro las aplica.');
    expect(fogDoneMessage('cover', 1)).toBe('Tapada 1 casilla para el grupo.');
    expect(fogDoneMessage('cover', 4)).toBe('Tapadas 4 casillas para el grupo.');
    expect(fogDoneMessage('reveal', 1)).toBe('Revelada 1 casilla al grupo.');
    expect(fogDoneMessage('reveal', 4)).toBe('Reveladas 4 casillas al grupo.');
  });

  test('says where the cursor is, counting from one', () => {
    expect(fogCursorMessage({ x: 0, y: 4 })).toBe('Columna 1, fila 5.');
  });

  test('says how the brush starts, stops and is refused', () => {
    expect(FOG_ON_MESSAGE).toContain('Espacio marca casillas');
    expect(FOG_OFF_MESSAGE).toBe('Pincel de niebla apagado.');
    expect(FOG_NONE_MESSAGE).toContain('no tiene niebla');
    expect(FOG_NOTHING_MARKED_MESSAGE).toBe(
      'No hay casillas marcadas: pinta sobre el tablero o marca alguna con Espacio.',
    );
    expect(FOG_CLEARED_MESSAGE).toBe('Marcas quitadas.');
    expect(FOG_OUTDATED_MESSAGE).toContain('aún no sabe pintar niebla');
    expect(FOG_PARTIAL_MESSAGE).toContain('repite el trazo');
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

describe('what the table asks and says of deleting a board', () => {
  const plain = { name: 'La cripta', active: false, hasSource: false };

  test('asks by name, with what is lost, what stays and that it cannot be undone', () => {
    expect(deleteBoardQuestion(plain, false)).toStrictEqual({
      buttonLabel: 'Borrar este tablero',
      title: '¿Borrar el tablero «La cripta»?',
      body: 'Se perderán sus fichas y su niebla. Se quedan el chat, los personajes y tus mapas. No se puede deshacer.',
      confirmLabel: 'Borrar el tablero',
      cancelLabel: 'Conservarlo',
    });
  });

  test('names the map it came from when there is one', () => {
    expect(deleteBoardQuestion({ ...plain, hasSource: true }, false).body).toBe(
      'Se perderán sus fichas y su niebla. Se quedan el chat, los personajes y el mapa del que salió. No se puede deshacer.',
    );
  });

  test('says the combat going on is lost', () => {
    expect(deleteBoardQuestion(plain, true).body).toBe(
      'Se perderán sus fichas y su niebla y el combate en curso. Se quedan el chat, los personajes y tus mapas. No se puede deshacer.',
    );
  });

  test('says the group will see none when it is the one they play on', () => {
    expect(deleteBoardQuestion({ ...plain, active: true }, false).body).toBe(
      'Se perderán sus fichas y su niebla. Se quedan el chat, los personajes y tus mapas. No se puede deshacer. El grupo no verá ningún tablero hasta que elijas otro.',
    );
  });

  test('tells afterwards what was done, and what the group sees if it was the active one', () => {
    expect(deletedBoardMessage('La cripta', false)).toBe('Has borrado el tablero «La cripta».');
    expect(deletedBoardMessage('La cripta', true)).toBe(
      'Has borrado el tablero «La cripta». El grupo no verá ningún tablero hasta que elijas otro.',
    );
  });
});

describe('what the table says of the wall editor', () => {
  test('counts the edges marked, done and undone, in the singular and the plural', () => {
    expect(edgesMarkedMessage(1)).toBe('1 tramo marcado. Intro los aplica.');
    expect(edgesMarkedMessage(3)).toBe('3 tramos marcados. Intro los aplica.');
    expect(edgesDoneMessage(1)).toBe('Cambiado 1 tramo del tablero.');
    expect(edgesDoneMessage(4)).toBe('Cambiados 4 tramos del tablero.');
    expect(edgesUndoneMessage(1)).toBe('Deshecho 1 tramo del tablero.');
    expect(edgesUndoneMessage(2)).toBe('Deshechos 2 tramos del tablero.');
  });
});
