import { MAX_ROUTE_POINTS } from '../../../domain/ambient/patrolRoute';
import type { Cell } from '../../../domain/board/edges';
import { counted } from '../../shared/plural';

export const ROUTE_SAVED_MESSAGE = 'Ruta guardada: la patrulla la seguirá al ritmo de la mesa.';
export const ROUTE_CLEARED_MESSAGE = 'Ruta borrada: la patrulla se queda donde está.';
export const ROUTE_EMPTIED_MESSAGE = 'Ruta vacía: pulsa «Listo» para dejar a la patrulla sin ruta.';
export const ROUTE_CANCELLED_MESSAGE = 'Ruta sin cambios.';
export const ROUTE_FULL_MESSAGE = `La ruta ya tiene ${MAX_ROUTE_POINTS} puntos: quita alguno o pulsa «Listo».`;
export const ROUTE_SAME_MESSAGE = 'Ese punto ya es el último de la ruta.';
export const ROUTE_NONE_MESSAGE = 'No hay ningún punto que quitar.';

export const routeStartMessage = (label: string): string =>
  `Marcando la ruta de «${label}»: pulsa las casillas por donde pasa, o mueve el cursor con las flechas y marca con Espacio. Intro guarda, Retroceso quita el último y Escape sale.`;

const pointsWord = (count: number): string => counted(count, 'punto', 'puntos');

export const routeMarkedMessage = (count: number, cell: Cell): string =>
  `Punto ${count}: columna ${cell.x + 1}, fila ${cell.y + 1}. La ruta tiene ${pointsWord(count)}.`;

export const routeDroppedMessage = (count: number): string =>
  count === 0 ? 'Ruta vacía.' : `Quitado el último punto. La ruta tiene ${pointsWord(count)}.`;

export const routeCountText = (count: number): string => `${count} de ${MAX_ROUTE_POINTS} puntos`;
