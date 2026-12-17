import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { PublishedNarration } from '../../application/ai/proposals';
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
import {
  narrationLines,
  speechEvents,
  speechMessages,
} from '../../application/board/table/spokenLines';
import { askEvery, isNoticeOf } from '../../application/table/noticeRules';
import { useGameLog } from '../chat/useGameLog';
import { useServices } from '../services/ServicesProvider';
import { useLiveRefresh } from './useLiveRefresh';
import { useRefreshWhileVisible } from './useRefreshWhileVisible';

const REFRESH_MS = 5000;

/** What is said at the table, as the people at it read it: the published narrations, null until read. */
function useNarrations(campaignId: string): readonly PublishedNarration[] | null {
  const { copilot } = useServices();
  const [narrations, setNarrations] = useState<readonly PublishedNarration[] | null>(null);
  const load = useCallback(async () => {
    const published = await copilot.narrations(campaignId);
    if (published.ok) setNarrations(published.value);
  }, [copilot, campaignId]);
  useEffect(() => {
    load();
  }, [load]);
  const link = useLiveRefresh(campaignId, isNoticeOf('narrations'), load);
  useRefreshWhileVisible(load, askEvery(link, REFRESH_MS));
  return narrations;
}

type Source = 'narrations' | 'events';

/**
 * The bubbles over the tokens of the board: what the game master published for a token to say, and
 * what people say in character in the chat, for a few seconds each and only over tokens the viewer sees.
 * What was said before the board opened is read but never shown.
 */
export function useSpeechBubbles<Token extends Voice>(
  campaignId: string,
  tokens: readonly Token[],
) {
  const narrations = useNarrations(campaignId);
  const { events, loaded } = useGameLog(campaignId);
  const [book, setBook] = useState<Book>(EMPTY_BOOK);
  const opened = useRef<Record<Source, boolean>>({ narrations: false, events: false });
  const latest = useRef(tokens);
  latest.current = tokens;

  const take = useCallback((source: Source, lines: readonly Utterance[]) => {
    const first = !opened.current[source];
    opened.current[source] = true;
    setBook((held) => (first ? know(held, lines) : hear(held, lines, latest.current, Date.now())));
  }, []);
  useEffect(() => {
    if (narrations !== null) take('narrations', narrationLines(narrations));
  }, [narrations, take]);
  useEffect(() => {
    if (loaded) take('events', [...speechMessages(events), ...speechEvents(events)]);
  }, [events, loaded, take]);

  useEffect(() => {
    const wait = untilNext(book, Date.now());
    if (wait === null) return;
    const timer = setTimeout(() => setBook((held) => advance(held, Date.now())), wait);
    return () => clearTimeout(timer);
  }, [book]);

  return visibleBubbles(book, tokens);
}
