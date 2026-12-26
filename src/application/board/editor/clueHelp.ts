import type { ClueSense } from '../../../domain/board/GridMap';
import { type DistanceUnit, distanceText } from '../../../domain/campaign/distanceUnit';
import { counted } from '../../shared/plural';

export const CLUE_SENSE_HELP: Readonly<Record<ClueSense, string>> = {
  sight: 'Hay que ver el sitio: con luz suficiente y sin muros ni puertas cerradas en medio.',
  sound:
    'Se oye con luz o sin ella; un muro o una puerta cerrada lo apagan, y quien no oye no lo nota.',
  smell: 'Se huele con luz o sin ella; un muro o una puerta cerrada lo apagan.',
};

/** In a straight line; a reach shorter than a cell is the zone itself. */
export function clueReachText(feet: number, cellFeet: number, unit: DistanceUnit): string {
  const cells = Math.floor(feet / cellFeet);
  const far = distanceText(feet, unit);
  if (cells === 0) return `Se nota solo desde la propia zona (${far}).`;
  return `Se nota hasta ${counted(cells, 'casilla', 'casillas')} de la zona, en línea recta (${far}).`;
}
