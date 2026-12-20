import type { AreaShape } from '../../domain/board/areaCells';
import type { Cell } from '../../domain/board/edges';
import { type DistanceUnit, distanceUnitName } from '../../domain/campaign/distanceUnit';

export const AREA_SHAPE_LABELS: Readonly<Record<AreaShape, string>> = {
  sphere: 'Esfera',
  cone: 'Cono',
  line: 'Línea',
  cube: 'Cubo',
};

export const NO_AREA = 'Sin zona';
export const AREA_FIELD = 'Zona';
export const AREA_PLACE = 'Elegir en el tablero';
export const AREA_REPLACE = 'Cambiar en el tablero';
export const AREA_TICK = 'Marcar a quienes están en la zona';
export const NO_AREA_PLACED = 'Elige en el tablero dónde cae la zona.';
export const AREA_CANCELLED_MESSAGE = 'Zona sin cambios.';
export const AREA_SAME_MESSAGE = 'Elige una casilla distinta del origen.';
export const AREA_OUTSIDE_MESSAGE = 'Esa casilla queda fuera del tablero.';
export const AREA_CONFIRM = 'Elegir esta casilla';
export const AREA_CHANGE_ORIGIN = 'Cambiar el origen';
export const AREA_NOBODY = 'En la zona no hay ninguna criatura que elegir.';

export const areaReachLabel = (unit: DistanceUnit): string =>
  `Alcance de la zona (en ${distanceUnitName(unit)})`;

export const cellText = ({ x, y }: Cell): string => `columna ${x + 1}, fila ${y + 1}`;

export const areaPlacedText = (shape: AreaShape, center: Cell, aim: Cell | null): string =>
  aim === null
    ? `${AREA_SHAPE_LABELS[shape]} en ${cellText(center)}.`
    : `${AREA_SHAPE_LABELS[shape]} desde ${cellText(center)} hacia ${cellText(aim)}.`;

export const areaCoverText = (count: number): string =>
  count === 1 ? 'La zona cubre 1 casilla.' : `La zona cubre ${count} casillas.`;

export const areaTickedText = (count: number): string =>
  count === 1 ? 'Marcada 1 criatura de la zona.' : `Marcadas ${count} criaturas de la zona.`;

export const areaHiddenText = (names: readonly string[]): string =>
  names.length === 1
    ? `En la zona hay una criatura oculta: ${names[0]}.`
    : `En la zona hay criaturas ocultas: ${names.join(', ')}.`;

const NEEDS = {
  origin: 'Elige la casilla del centro de la zona',
  aimOrigin: 'Elige la casilla de la que sale la zona',
  aim: 'Elige hacia dónde apunta la zona',
} as const;

const AREA_KEYS_HINT =
  'Pulsa una casilla o mueve el cursor con las flechas. Espacio o Intro la eligen y Escape vuelve al formulario.';

export const areaStepText = (stage: 'origin' | 'aim', aimed: boolean): string =>
  stage === 'aim' ? NEEDS.aim : aimed ? NEEDS.aimOrigin : NEEDS.origin;

export const areaStartMessage = (stage: 'origin' | 'aim', aimed: boolean): string =>
  `${areaStepText(stage, aimed)}. ${AREA_KEYS_HINT}`;
