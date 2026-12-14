import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { ViewAnswer } from '../../application/board/BoardGateway';
import { boardFailureMessage } from '../../application/board/boardMessages';
import { newestView } from '../../application/board/table/newestView';
import { viewRequestFor } from '../../application/board/table/viewRequest';
import { useServices } from '../services/ServicesProvider';

export type BoardView = {
  /** The newest view received of the board, kept while a later request fails. */
  view: ViewAnswer | null;
  /** Why the last request failed, or null once one has worked. */
  error: string | null;
  reload(): Promise<void>;
};

/**
 * Loads a board as the table shows it, from `viewer`, and keeps the newest answer: one that comes back
 * late, from an older request, another viewer or a board the person has left, never replaces a newer
 * view. Changing the viewer keeps the view on screen until the new one arrives.
 */
export function useBoardView(boardId: string, viewer: string): BoardView {
  const { board } = useServices();
  const [view, setView] = useState<ViewAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Moves on when the board changes or the page is left, so that what was asked before is ignored. */
  const generation = useRef(0);

  const reload = useCallback(async () => {
    const asked = generation.current;
    const reply = await board.viewAs(viewRequestFor(boardId, viewer));
    if (asked !== generation.current) return;
    if (reply.ok) {
      setView((known) => newestView(known, reply.value));
      setError(null);
    } else {
      setError(boardFailureMessage(reply));
    }
  }, [board, boardId, viewer]);

  useEffect(() => {
    setView(null);
    setError(null);
  }, [boardId]);

  useEffect(() => {
    generation.current += 1;
    reload();
    return () => {
      generation.current += 1;
    };
  }, [reload]);

  return { view, error, reload };
}
