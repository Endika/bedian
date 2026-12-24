import { useEffect } from 'preact/hooks';
import type { Seat } from '../../../application/campaign/CampaignSeats';
import { joinParty, newcomersOf } from '../../../application/table/newcomers';
import type { BoardToken } from '../../../domain/board/BoardToken';
import { useServices } from '../../services/ServicesProvider';

/** Puts beside the party whoever took a seat once the adventure was going, once for each board and group of people missing. */
export function useNewcomers({
  active,
  boardId,
  seats,
  tokens,
  isGm,
}: {
  active: boolean;
  /** The board the table plays on. */
  boardId: string | undefined;
  seats: readonly Seat[];
  tokens: readonly BoardToken[];
  isGm: boolean;
}): void {
  const { board } = useServices();
  const missing = active ? newcomersOf(seats, tokens, isGm).join() : '';
  useEffect(() => {
    if (missing === '' || boardId === undefined) return;
    void joinParty(board, boardId);
  }, [board, boardId, missing]);
}
