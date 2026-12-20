import { moveError } from '../../domain/board/MoveError';
import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../auth/messages';
import type { BoardError, BoardFailure } from './BoardGateway';

const MESSAGES: Record<BoardError, string> = {
  invalid_request:
    'El pergamino ha llegado emborronado: no se ha entendido la orden. Inténtalo de nuevo.',
  board_not_found: 'Este tablero se ha esfumado, o no es de tu mesa: no lo encontramos.',
  campaign_not_found: 'Solo quien dirige la mesa puede poner un tablero en ella.',
  map_not_found: 'Ese mapa ya no está en tu biblioteca: elige otro.',
  too_many_boards:
    'La mesa ya tiene todos los tableros que admite: quita alguno antes de llevar otro.',
  out_of_bounds: 'Esa ficha no cabe ahí: se sale del mapa. Elige otra casilla.',
  cell_occupied: 'Esa casilla ya está ocupada: elige otra, o mueve antes la ficha que la ocupa.',
  cell_blocked: 'Ahí no se puede estar de pie: elige un suelo despejado, sin muros ni agua.',
  map_too_crowded:
    'Ese mapa lleva más fichas de las que caben en un tablero: quita algunas del mapa y vuelve a llevarlo a la mesa.',
  board_full:
    'El tablero está abarrotado y no caben más fichas: retira alguna antes de colocar otra.',
  no_party:
    'No hay fichas del grupo en ningún tablero de la mesa: coloca a los personajes antes de llevarlos.',
  nobody_to_gather:
    'Todo el grupo ya tiene ficha en algún tablero de la mesa: no queda nadie a quien traer.',
  no_room: 'No hay sitio en el mapa para todo el grupo: haz sitio o elige un mapa más grande.',
  token_not_found: 'Esa ficha ya no está sobre el tablero: recargando la mesa.',
  not_your_token: 'Esa ficha no es tuya: cada cual mueve la suya.',
  player_not_found: 'Esa persona no juega en esta mesa: no se puede ver lo que ve.',
  owner_not_player:
    'Esa persona no se sienta a esta mesa: solo quienes juegan en ella pueden llevar una ficha del grupo.',
  no_room_for_copies:
    'No hay sitio alrededor de la ficha para tantas copias: haz sitio o pide menos.',
  token_linked:
    'Esa ficha tiene copias, es una copia o lleva un disfraz: quita las copias o revélala antes de cambiarla.',
  character_not_cast:
    'Ese personaje ya no está asignado a ninguna plaza de la mesa: asígnalo de nuevo y colócalo.',
  character_on_board: 'Ese personaje ya está en el tablero: no hace falta colocarlo otra vez.',
  stale_version: 'Alguien ha movido la mesa: recargando el tablero.',
  move_blocked: 'Algo te cierra el paso: busca otro camino.',
  not_your_turn: 'No es tu turno: espera a que te toque para mover tu ficha.',
  turn_moved: 'El turno ha pasado mientras movías: no se ha movido nada.',
  cannot_act: 'Esa ficha no está en condiciones de hacer nada ahora mismo.',
  nothing_left: 'Ya has gastado tu acción en este turno.',
  conflict: 'La mesa ha cambiado mientras buscabas: inténtalo de nuevo.',
  rate_limited: 'Estás tirando los dados muy deprisa: espera un momento.',
  must_stand: 'Estás en el suelo: levántate antes de echar a andar.',
  too_far_from_door:
    'La puerta queda lejos: acércate con una de tus fichas para abrirla o cerrarla.',
  not_a_door: 'Ahí no hay puerta que valga: solo piedra, o lo que lo parece.',
  door_locked: 'La puerta está cerrada con llave: hará falta una ganzúa o una buena excusa.',
  forbidden: 'Eso solo puede hacerlo quien dirige la partida.',
  not_a_secret_door: 'Esa puerta ya no es secreta: la mesa ha cambiado.',
  in_combat: 'En un combate nadie se pasea: el ambiente se queda quieto hasta que acabe.',
  zone_not_found: 'Esa zona ya no está en el mapa: la mesa ha cambiado.',
  not_found: 'La mesa no conoce esa orden todavía: recarga la página dentro de unos minutos.',
  network: NETWORK_MESSAGE,
  unknown: UNKNOWN_MESSAGE,
};

/** What to tell the person when the table refused or could not be reached. */
export const boardErrorMessage = (error: BoardError): string => MESSAGES[error];

export function boardFailureMessage(failure: BoardFailure): string {
  return failure.error === 'move_refused'
    ? moveError(failure.reason, failure.step).message
    : boardErrorMessage(failure.error);
}
