import type { DoorState } from '../../../domain/board/GridMap';
import { type DistanceUnit, distanceText } from '../../../domain/campaign/distanceUnit';
import { counted } from '../../shared/plural';

/** What the table says aloud, and shows, of a move or a door that the server accepted. */
/** `mover` names the token when it is not the person's own, as when the game master moves it. */
export const movedMessage = (cost: number, mover: string | null, unit: DistanceUnit): string =>
  mover === null
    ? `Te mueves ${distanceText(cost, unit)}.`
    : `${mover} se mueve ${distanceText(cost, unit)}.`;

/** What the table says of a token the game master put on a cell with a free move; `mover` names the token. */
export const placedFreelyMessage = (mover: string | null): string =>
  mover === null ? 'Te has colocado.' : `Has colocado a ${mover}.`;

export const FREE_MOVE_NOTE = 'Movimiento libre activado: las fichas atraviesan muros.';
export const FREE_MOVE_ON_TIP = 'Movimiento libre: activado · las fichas atraviesan muros';
export const FREE_MOVE_OFF_TIP =
  'Movimiento libre: desactivado · las fichas se mueven como las de los jugadores';

export const doorMessage = (state: DoorState): string =>
  state === 'open' ? 'Puerta abierta.' : 'Puerta cerrada.';

/** What the game master hears on finding a secret door, and on opening it as well when it was asked. */
export const revealMessage = (opened: boolean, state: DoorState): string => {
  if (!opened) return 'Has descubierto la puerta secreta.';
  return state === 'open'
    ? 'Has descubierto y abierto la puerta secreta.'
    : 'Has descubierto la puerta secreta, pero está cerrada con llave y sigue cerrada.';
};

/** A function that does not yet know how to reveal a door refuses the request as malformed. */
export const REVEAL_UNSUPPORTED_MESSAGE =
  'El servidor aún no sabe descubrir puertas secretas: vuelve a intentarlo en unos minutos.';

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
  'Con el teclado: Intro elige una ficha y, otra vez, pasa a la siguiente (con Mayús, a la anterior), las flechas la mueven una casilla, M abre su menú, P abre o cierra la puerta de al lado (o descubre una secreta), y Escape suelta la ficha. Para varias fichas: S suma o quita al grupo la ficha elegida, y con el ratón Mayús y clic o Mayús y un recuadro; Ctrl y C copia el grupo, Ctrl y X lo corta y Ctrl y V lo pega: las flechas mueven las fichas pegadas, Intro las pega y Escape lo deja; Escape también suelta el grupo. Con el pincel de niebla: las flechas mueven el cursor, Espacio marca casillas, Intro las aplica y Escape las quita y, después, sale. Con el editor de paredes: las flechas mueven el cursor, Mayús y flecha marca un lado de su casilla, Intro lo aplica y Escape quita las marcas y, después, sale.';

export const undoneMessage = (label: string): string =>
  `Movimiento deshecho: ${label} vuelve a su casilla.`;
export const ALREADY_BACK_MESSAGE = 'Esa ficha ya está en la casilla de la que salió.';

export const UNDO_STALE_MESSAGE = 'Ya no se puede deshacer: la mesa ha cambiado.';

/** Where the piece being placed would land, for those who cannot see it. */
export const placingCellMessage = (cell: { x: number; y: number }): string =>
  `Columna ${cell.x + 1}, fila ${cell.y + 1}.`;

/** Where the tokens being pasted would land, and how many of them do not fit where the formation has them. */
export const pastingCellMessage = (cell: { x: number; y: number }, moved: number): string => {
  const where = placingCellMessage(cell);
  if (moved === 0) return where;
  return isOne(moved)
    ? `${where} Una no cabe donde toca y irá a la casilla libre más cercana.`
    : `${where} ${moved} no caben donde toca y irán a la casilla libre más cercana.`;
};

export const NO_GROUP_BOARD_MESSAGE =
  'El grupo no tiene mesa: elige un tablero y pulsa «Llevar al grupo aquí».';

export const activatedMessage = (name: string): string =>
  `El grupo juega ahora en «${name}»: lo verá en cuanto se refresque la mesa.`;

/** What is asked of the game master before a board is deleted: what is lost, what stays, and what the group sees next. */
export type BoardDeletion = {
  buttonLabel: string;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
};

export const deleteBoardQuestion = (
  board: { name: string; active: boolean; hasSource: boolean },
  combatOn: boolean,
): BoardDeletion => {
  const lost = `Se perderán sus fichas y su niebla${combatOn ? ' y el combate en curso' : ''}.`;
  const kept = `Se quedan el chat, los personajes y ${board.hasSource ? 'el mapa del que salió' : 'tus mapas'}.`;
  const group = board.active ? ' El grupo no verá ningún tablero hasta que elijas otro.' : '';
  return {
    buttonLabel: 'Borrar este tablero',
    title: `¿Borrar el tablero «${board.name}»?`,
    body: `${lost} ${kept} No se puede deshacer.${group}`,
    confirmLabel: 'Borrar el tablero',
    cancelLabel: 'Conservarlo',
  };
};

export const deletedBoardMessage = (name: string, wasActive: boolean): string =>
  `Has borrado el tablero «${name}».${wasActive ? ' El grupo no verá ningún tablero hasta que elijas otro.' : ''}`;

const plurals = new Intl.PluralRules('es');
/** Whether a count above zero is one: the grammar says it, so no comparison is left to get wrong. */
const isOne = (count: number): boolean => plurals.select(count) === 'one';

const fichas = (count: number): string => counted(count, 'ficha', 'fichas');

export const chosenMessage = (count: number): string =>
  count === 0
    ? 'Ninguna ficha elegida.'
    : `${count === 1 ? 'Elegida' : 'Elegidas'} ${fichas(count)}.`;

export const NOTHING_CHOSEN_MESSAGE =
  'Elige antes alguna ficha: Mayús y clic, un recuadro con Mayús o el modo «Elegir fichas».';
export const NOTHING_COPIED_MESSAGE = 'No hay fichas copiadas: elige algunas y pulsa Copiar.';
export const WHOLE_BOARD_MESSAGE =
  'Para elegir, copiar o pegar fichas mira el tablero como Máster: desde otro punto de vista faltan fichas.';
export const PASTING_CANCELLED_MESSAGE = 'Has dejado de pegar las fichas.';
export const NO_ROOM_MESSAGE = 'No queda sitio en este tablero para pegar todas las fichas.';

export const tooManyChosenMessage = (count: number, most: number): string =>
  `Se pueden copiar hasta ${most} fichas de una vez y has elegido ${count}.`;

export const copiedMessage = (count: number): string =>
  `${count === 1 ? 'Copiada' : 'Copiadas'} ${fichas(count)}.`;

export const cutMessage = (count: number): string =>
  count === 1
    ? 'Cortada 1 ficha: se quitará del tablero cuando la pegues.'
    : `Cortadas ${count} fichas: se quitarán del tablero cuando las pegues.`;

export const pastingMessage = (count: number): string =>
  `Pegando ${fichas(count)}: elige la casilla con las flechas o con un toque, Intro las pega y Escape lo deja.`;

export const pastedMessage = (count: number, moved: number): string => {
  const base = `${count === 1 ? 'Pegada' : 'Pegadas'} ${fichas(count)}.`;
  if (moved === 0) return base;
  const where = 'en la casilla libre más cercana';
  return isOne(moved)
    ? `${base} Una no cabía donde tocaba y se ha puesto ${where}.`
    : `${base} ${moved} no cabían donde tocaba y se han puesto ${where}.`;
};

export const cutDoneMessage = (count: number): string =>
  count === 1 ? 'Se ha quitado del tablero de origen.' : 'Se han quitado del tablero de origen.';

export const cutFailedMessage = (removed: number, total: number, reason: string): string =>
  `No se han podido quitar todas del tablero de origen (${removed} de ${total}): quita las que sobran a mano. ${reason}`;

export const FOG_LABELS = { cover: 'Tapar', reveal: 'Revelar' } as const;

export const FOG_HINT =
  'Tapar devuelve las casillas a sin explorar para el grupo. Revelar se las enseña como ya exploradas, sin enemigos ni trampas. Lo que una ficha del grupo ve ahora se sigue viendo aunque lo tapes.';

export const FOG_ON_MESSAGE =
  'Pincel de niebla: arrastra por el tablero, o mueve el cursor con las flechas, Espacio marca casillas, Intro aplica y Escape sale.';
export const AMBIENT_DONE_MESSAGE =
  'El ambiente se ha puesto en marcha: cada cual ha dado sus pasos.';
export const AMBIENT_TIP = 'Mover el ambiente';
export const AMBIENT_COMBAT_TIP = 'En un combate el ambiente se queda quieto';
export const FOG_OFF_MESSAGE = 'Pincel de niebla apagado.';
export const FOG_NONE_MESSAGE =
  'Este tablero no tiene niebla: no hay nada que tapar ni que revelar.';
export const FOG_NOTHING_MARKED_MESSAGE =
  'No hay casillas marcadas: pinta sobre el tablero o marca alguna con Espacio.';
export const FOG_CLEARED_MESSAGE = 'Marcas quitadas.';
export const FOG_OUTDATED_MESSAGE =
  'La mesa aún no sabe pintar niebla: recarga la página dentro de unos minutos.';
export const FOG_PARTIAL_MESSAGE = 'Solo se ha aplicado una parte de la niebla: repite el trazo.';

const casillas = (count: number): string => counted(count, 'casilla', 'casillas');

export const fogMarkedMessage = (count: number): string =>
  `${casillas(count)} ${count === 1 ? 'marcada' : 'marcadas'}. Intro las aplica.`;

export const fogDoneMessage = (mode: 'cover' | 'reveal', count: number): string =>
  mode === 'cover'
    ? `${count === 1 ? 'Tapada' : 'Tapadas'} ${casillas(count)} para el grupo.`
    : `${count === 1 ? 'Revelada' : 'Reveladas'} ${casillas(count)} al grupo.`;

export const fogModeMessage = (mode: 'cover' | 'reveal'): string =>
  mode === 'cover'
    ? 'Tapar: las casillas vuelven a ser desconocidas.'
    : 'Revelar: las casillas pasan a explorarse.';

export const fogCursorMessage = (cell: { x: number; y: number }): string =>
  `Columna ${cell.x + 1}, fila ${cell.y + 1}.`;

const tramos = (count: number): string => counted(count, 'tramo', 'tramos');

export const EDGES_ON_MESSAGE =
  'Editar paredes: elige muro, puerta, ventana, puerta secreta o goma y arrastra sobre las líneas de la cuadrícula; al soltar se aplica. Con el teclado, las flechas mueven el cursor, Mayús y flecha marca un lado, Intro aplica y Escape sale.';
export const EDGES_OFF_MESSAGE = 'Editar paredes apagado.';
export const EDGES_NOT_WHOLE_MESSAGE =
  'Para editar paredes mira el tablero como máster, no como el grupo o un jugador: así no se pierden las puertas secretas.';
export const EDGES_NOTHING_MESSAGE = 'Ahí no hay nada que cambiar: ya está como lo has elegido.';
export const EDGES_NOTHING_MARKED_MESSAGE =
  'No hay tramos marcados: arrastra sobre las líneas del tablero o marca un lado con Mayús y flecha.';
export const EDGES_CLEARED_MESSAGE = 'Marcas quitadas.';
export const EDGES_UNSUPPORTED_MESSAGE =
  'La mesa aún no sabe editar paredes: recarga la página dentro de unos minutos.';
export const EDGES_OFF_MAP_MESSAGE = 'Ese tramo no está en el mapa: recarga la mesa.';

export const edgesMarkedMessage = (count: number): string =>
  `${tramos(count)} ${count === 1 ? 'marcado' : 'marcados'}. Intro los aplica.`;

export const edgesDoneMessage = (count: number): string =>
  `${count === 1 ? 'Cambiado' : 'Cambiados'} ${tramos(count)} del tablero.`;

export const edgesUndoneMessage = (count: number): string =>
  `${count === 1 ? 'Deshecho' : 'Deshechos'} ${tramos(count)} del tablero.`;

export const ORIGINAL_SAVED_MESSAGE = 'Guardado también en el mapa original.';
export const ORIGINAL_CONFLICT_MESSAGE =
  'El mapa original ha cambiado desde que lo llevaste a la mesa: ábrelo en el editor y aplica el cambio a mano.';
export const ORIGINAL_FAILED_MESSAGE =
  'No se ha podido guardar en el mapa original: inténtalo de nuevo.';

export const EDGES_HINT =
  'Arrastra sobre las líneas de la cuadrícula para poner un muro, una puerta, una ventana o una puerta secreta; la goma quita lo que haya. Al soltar, el cambio llega a todas las pantallas y la niebla y la luz se recalculan. Las puertas secretas las ves tú; el grupo ve un muro. Si el tablero viene de un mapa de tu biblioteca, aparece «Guardar también en el mapa original» para llevar allí los cambios: solo si lo pides, y nunca cambia una partida en curso.';
