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
export const droppedMessage = (label: string): string => `Has soltado la ficha de ${label}.`;

/** What the keyboard does at the table, for whoever cannot see the canvas. */
export const KEYBOARD_HELP =
  'Con el teclado: Enter elige tu ficha, las flechas la mueven una casilla, P abre o cierra la puerta de al lado y Escape suelta la ficha.';
