/** What the table says aloud, and shows, of a move or a door that the server accepted. */
/** `mover` names the token when it is not the person's own, as when the game master moves it. */
export const movedMessage = (cost: number, mover: string | null): string =>
  mover === null ? `Te mueves ${cost} pies.` : `${mover} se mueve ${cost} pies.`;

export const doorMessage = (state: 'open' | 'closed'): string =>
  state === 'open' ? 'Puerta abierta.' : 'Puerta cerrada.';

export const NO_ROUTE_MESSAGE = 'No hay camino hasta ahí.';
export const FAR_DOOR_MESSAGE = 'Acércate a la puerta.';
export const NO_DOOR_MESSAGE = 'No tienes ninguna puerta al lado.';
export const WHICH_DOOR_MESSAGE =
  'Hay varias puertas a tu lado: pulsa la flecha hacia la que quieras.';
export const NO_TOKEN_MESSAGE = 'No tienes ninguna ficha que mover en este tablero.';

export const selectedMessage = (label: string): string =>
  `Ficha de ${label} elegida. Mueve con las flechas, P para la puerta, Escape para soltar.`;
export const NO_TOKEN_TO_PICK_MESSAGE = 'No hay ninguna ficha a la vista en este tablero.';
export const PICK_FIRST_MESSAGE =
  'Elige antes una ficha con Intro: la puerta es la que tenga al lado.';

/** What the game master hears on picking any token: where it stands and the keys. */
export const gmSelectedMessage = (token: { label: string; x: number; y: number }): string =>
  `Ficha de ${token.label}, columna ${token.x + 1}, fila ${token.y + 1}. Mueve con las flechas, M abre su menú, Intro pasa a la siguiente y Escape la suelta.`;

export const droppedMessage = (label: string): string => `Has soltado la ficha de ${label}.`;

/** What the keyboard does at the table, for whoever cannot see the canvas. */
export const KEYBOARD_HELP =
  'Con el teclado: Intro elige tu ficha, las flechas la mueven una casilla, P abre o cierra la puerta de al lado y Escape suelta la ficha.';

export const placedMessage = (label: string): string => `La ficha «${label}» entra en el tablero.`;
export const placingMessage = (label: string): string =>
  `Colocando «${label}»: elige la casilla con las flechas o con un toque, Intro la coloca y Escape lo deja.`;
export const PLACING_CANCELLED_MESSAGE = 'Has dejado de colocar la ficha.';

/** What the keyboard does at the table for the game master, who may pick any token. */
export const GM_KEYBOARD_HELP =
  'Con el teclado: Intro elige una ficha y, otra vez, pasa a la siguiente (con Mayús, a la anterior), las flechas la mueven una casilla, M abre su menú, P abre o cierra la puerta de al lado y Escape suelta la ficha.';

export const undoneMessage = (label: string): string =>
  `Movimiento deshecho: ${label} vuelve a su casilla.`;
export const ALREADY_BACK_MESSAGE = 'Esa ficha ya está en la casilla de la que salió.';

export const UNDO_STALE_MESSAGE = 'Ya no se puede deshacer: la mesa ha cambiado.';

/** Where the piece being placed would land, for those who cannot see it. */
export const placingCellMessage = (cell: { x: number; y: number }): string =>
  `Columna ${cell.x + 1}, fila ${cell.y + 1}.`;
