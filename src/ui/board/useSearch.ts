import { useRef, useState } from 'preact/hooks';
import { boardFailureMessage } from '../../application/board/boardMessages';
import { searchText } from '../../application/board/secrets/searchText';
import { type KeptKey, keptAfter, keyFor } from '../../application/combat/requestKeys';
import type { BoardToken } from '../../domain/board/BoardToken';
import { useServices } from '../services/ServicesProvider';
import { useTransient } from './useTransient';

/** How long the words of a search stay on screen; the screen reader has them already by then. */
const SAID_MS = 5000;

export type Search = {
  /** What the last search said, for a short while; empty when nothing was said. */
  said: string;
  /** Whether a search is on its way. */
  busy: boolean;
  /** Searches with the token: the roll is made by the server, and so is the answer to what was there. */
  search(token: BoardToken): void;
};

/**
 * A character looking on purpose for what the board hides. One search is on its way at a time. Asking again after
 * an answer that was not heard makes the same search, with the same roll; after any other answer it is a new one.
 */
export function useSearch(
  boardId: string,
  newKey: () => string = () => crypto.randomUUID(),
): Search {
  const { board } = useServices();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState({ text: '', seq: 0 });
  const kept = useRef<KeptKey | null>(null);
  return {
    said: useTransient(said.text, said.seq, SAID_MS),
    busy,
    search(token) {
      if (busy) return;
      const asked = keyFor(kept.current, token.id, newKey);
      kept.current = asked;
      setBusy(true);
      board.search({ boardId, tokenId: token.id, requestKey: asked.value }).then((reply) => {
        setBusy(false);
        kept.current = keptAfter(asked, reply);
        const text = reply.ok ? searchText(token.label, reply.value) : boardFailureMessage(reply);
        setSaid((now) => ({ text, seq: now.seq + 1 }));
      });
    },
  };
}
