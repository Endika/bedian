import { useEffect } from 'preact/hooks';
import type { Seat } from '../../../application/campaign/CampaignSeats';
import { joinParty, newcomersOf } from '../../../application/table/newcomers';
import type { BoardToken } from '../../../domain/board/BoardToken';
import { useServices } from '../../services/ServicesProvider';

/** Once for each board and group of people missing. */
export function useNewcomers({
  active,
  boardId,
  seats,
  tokens,
  isGm,
  begun,
}: {
  active: boolean;
  boardId: string | undefined;
  seats: readonly Seat[];
  tokens: readonly BoardToken[];
  isGm: boolean;
  /** The board is on screen and the story has begun on it. */
  begun: boolean;
}): void {
  const { board } = useServices();
  const missing = active ? newcomersOf(seats, tokens, isGm, begun).join() : '';
  useEffect(() => {
    if (missing === '' || boardId === undefined) return;
    void joinParty(board, boardId);
  }, [board, boardId, missing]);
}
