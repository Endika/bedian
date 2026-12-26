import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import type { BoardSummary } from '../../board/BoardGateway';

/**
 * Boards not made from any place's map, such as a particular battle: the dossier never hears of
 * them.
 */
export function improvisedBoards(
  boards: readonly BoardSummary[],
  dossier: Dossier,
): BoardSummary[] {
  const planned = new Set(dossier.places.map(({ mapId }) => mapId));
  return boards.filter((board) => !board.sourceMapId || !planned.has(board.sourceMapId));
}
