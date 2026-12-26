import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import {
  advance,
  type Book,
  EMPTY_BOOK,
  hear,
  know,
  type Utterance,
  untilNext,
  type Voice,
  visibleBubbles,
} from '../../application/board/table/speechBubbles';
import { speechEvents, speechMessages } from '../../application/board/table/spokenLines';
import { useGameLog } from '../chat/useGameLog';

/** What was said before the board opened is never shown; only tokens the viewer sees speak. */
export function useSpeechBubbles<Token extends Voice>(
  campaignId: string,
  tokens: readonly Token[],
  /** Townsfolk talk, which the chat does not have. */
  passing: Utterance | null,
) {
  const { events, loaded } = useGameLog(campaignId);
  const [book, setBook] = useState<Book>(EMPTY_BOOK);
  const opened = useRef(false);
  const latest = useRef(tokens);
  latest.current = tokens;

  const take = useCallback((lines: readonly Utterance[]) => {
    const first = !opened.current;
    opened.current = true;
    setBook((held) => (first ? know(held, lines) : hear(held, lines, latest.current, Date.now())));
  }, []);
  useEffect(() => {
    if (loaded) take([...speechMessages(events), ...speechEvents(events)]);
  }, [events, loaded, take]);

  useEffect(() => {
    if (passing) setBook((held) => hear(held, [passing], latest.current, Date.now()));
  }, [passing]);

  useEffect(() => {
    const wait = untilNext(book, Date.now());
    if (wait === null) return;
    const timer = setTimeout(() => setBook((held) => advance(held, Date.now())), wait);
    return () => clearTimeout(timer);
  }, [book]);

  return visibleBubbles(book, tokens);
}
