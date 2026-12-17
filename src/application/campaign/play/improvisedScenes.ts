import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import type { BoardSummary } from '../../board/BoardGateway';

/**
 * The boards of the campaign that no scene of the dossier takes the group to: those not made from the map
 * of one of its places. They are the scenes made up at the table, such as a particular battle, which the
 * dossier never hears of.
 */
export function improvisedBoards(
  boards: readonly BoardSummary[],
  dossier: Dossier,
): BoardSummary[] {
  const planned = new Set(dossier.places.flatMap((place) => (place.mapId ? [place.mapId] : [])));
  return boards.filter((board) => !board.sourceMapId || !planned.has(board.sourceMapId));
}
