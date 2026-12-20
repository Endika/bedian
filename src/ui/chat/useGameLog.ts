import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { createListingWatch, keepNewest } from '../../application/effects/freshEvents';
import { mergeEvents } from '../../application/gamelog/chatLines';
import type { GameEvent } from '../../application/gamelog/GameEvent';
import type { MessageRequest } from '../../application/gamelog/GameLogGateway';
import { gameLogErrorMessage } from '../../application/gamelog/messages';
import { askEvery, isNoticeOf } from '../../application/table/noticeRules';
import { useLiveRefresh } from '../board/useLiveRefresh';
import { useRefreshWhileVisible } from '../board/useRefreshWhileVisible';
import { useServices } from '../services/ServicesProvider';

const REFRESH_MS = 5000;

export type GameLogView = {
  events: readonly GameEvent[];
  /** The newest events that arrived while the person was looking, never the history, a return to the page or the catching up after a lost connection. */
  fresh: readonly GameEvent[];
  loaded: boolean;
  error: string | null;
  /** Asks for the page before the oldest one held; null when there is none. */
  loadOlder: (() => Promise<void>) | null;
  /** Sends a message; true when the record has it. */
  /** Asks for what is new now, without waiting for the next look. */
  refresh: () => Promise<void>;
  say(request: Omit<MessageRequest, 'campaignId'>): Promise<boolean>;
  sendError: string | null;
};

/**
 * The record of a table as the person reads it: the newest page first, older ones on request, and
 * what is new asked for as soon as the table says there is something, and every few seconds while
 * the page is on screen when it does not.
 */
export function useGameLog(campaignId: string): GameLogView {
  const { gameLog } = useServices();
  const [events, setEvents] = useState<readonly GameEvent[]>([]);
  const [fresh, setFresh] = useState<readonly GameEvent[]>([]);
  const [watch] = useState(createListingWatch);
  const [older, setOlder] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const newest = useRef<number | null>(null);
  const looking = useRef(false);

  const first = useCallback(async () => {
    const page = await gameLog.latest(campaignId);
    if (!page.ok) {
      setError(gameLogErrorMessage(page.error));
      return;
    }
    setError(null);
    setEvents((held) => mergeEvents(held, page.value.events));
    setOlder(page.value.older);
    newest.current = page.value.newest ?? 0;
    setLoaded(true);
  }, [gameLog, campaignId]);

  const look = useCallback(async () => {
    if (looking.current) return;
    looking.current = true;
    try {
      if (newest.current === null) {
        await first();
        return;
      }
      const listing = watch.begin(document.hidden);
      const news = await gameLog.newer(campaignId, newest.current);
      if (!news.ok) {
        watch.fail(listing);
        return;
      }
      newest.current = Math.max(newest.current, news.value.newest);
      const lived = watch.end(listing, document.hidden, news.value.events.length);
      if (news.value.events.length > 0) {
        setEvents((held) => mergeEvents(held, news.value.events));
        if (lived) setFresh((held) => keepNewest(held, news.value.events));
      }
    } finally {
      looking.current = false;
    }
  }, [gameLog, campaignId, first, watch]);

  useEffect(() => {
    looking.current = true;
    first().finally(() => {
      looking.current = false;
    });
  }, [first]);
  const link = useLiveRefresh(campaignId, isNoticeOf('events'), look);
  useEffect(() => watch.link(link), [watch, link]);
  useEffect(() => {
    const hidden = () => {
      if (document.hidden) watch.hide();
    };
    document.addEventListener('visibilitychange', hidden);
    return () => document.removeEventListener('visibilitychange', hidden);
  }, [watch]);
  useRefreshWhileVisible(look, askEvery(link, REFRESH_MS));

  const loadOlder = async (before: number) => {
    const page = await gameLog.older(campaignId, before);
    if (!page.ok) {
      setError(gameLogErrorMessage(page.error));
      return;
    }
    setError(null);
    setEvents((held) => mergeEvents(held, page.value.events));
    setOlder(page.value.older);
  };

  const say = async (request: Omit<MessageRequest, 'campaignId'>) => {
    setSendError(null);
    const sent = await gameLog.say({ ...request, campaignId });
    if (!sent.ok) {
      setSendError(gameLogErrorMessage(sent.error));
      return false;
    }
    setEvents((held) => mergeEvents(held, [sent.value]));
    return true;
  };

  return {
    events,
    fresh,
    loaded,
    error,
    loadOlder: older === null ? null : () => loadOlder(older),
    refresh: look,
    say,
    sendError,
  };
}
