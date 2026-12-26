import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { ViewAnswer } from '../../application/board/BoardGateway';
import { boardFailureMessage } from '../../application/board/boardMessages';
import { newestView } from '../../application/board/table/newestView';
import { viewRequestFor } from '../../application/board/table/viewRequest';
import { useServices } from '../services/ServicesProvider';

export type BoardView = {
  /** Kept while a later request fails. */
  view: ViewAnswer | null;
  /** Null once one has worked. */
  error: string | null;
  reload(): Promise<void>;
};

/** A late answer (older request, other viewer, board left) never replaces a newer view; a new viewer keeps the old one until its own arrives. */
export function useBoardView(boardId: string, viewer: string): BoardView {
  const { board } = useServices();
  const [view, setView] = useState<ViewAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Moves on when the board changes or the page is left, so earlier requests are ignored. */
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
