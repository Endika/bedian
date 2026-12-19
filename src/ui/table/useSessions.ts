import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { askEvery, isNoticeOf } from '../../application/table/noticeRules';
import type { GameSession, SessionGateway } from '../../application/table/SessionGateway';
import { openSession, sessionErrorMessage } from '../../application/table/sessions';
import { useLiveRefresh } from '../board/useLiveRefresh';
import { useRefreshWhileVisible } from '../board/useRefreshWhileVisible';
import { useServices } from '../services/ServicesProvider';

const REFRESH_MS = 5000;

export type SessionsView = {
  /** False until the sessions have been read once; a table whose server does not have them never loads. */
  loaded: boolean;
  /** The session that is going on, if there is one. */
  open: GameSession | null;
  /** True while starting or closing is on its way. */
  busy: boolean;
  /** Starts a session; says what went wrong in plain words, or null when it went well. Asked while a call is on its way, it is that call. */
  start(): Promise<string | null>;
  /** Closes the session that is going on, with the same answer as `start`. */
  end(): Promise<string | null>;
};

/**
 * The sessions of a table as the person reads them, asked for again as soon as the table says they
 * changed, and every few seconds while the page is on screen when it does not.
 */
export function useSessions(campaignId: string): SessionsView {
  const { sessions } = useServices();
  const [open, setOpen] = useState<GameSession | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const flight = useRef<Promise<string | null> | null>(null);
  const reads = useRef(0);

  const look = useCallback(async () => {
    reads.current += 1;
    const ticket = reads.current;
    const read = await sessions.list(campaignId);
    // A later look has been asked for: only the newest answer counts.
    if (!read.ok || ticket !== reads.current) return;
    setOpen(openSession(read.value));
    setLoaded(true);
  }, [sessions, campaignId]);

  useEffect(() => {
    look();
  }, [look]);
  const link = useLiveRefresh(campaignId, isNoticeOf('sessions'), look);
  useRefreshWhileVisible(look, askEvery(link, REFRESH_MS));

  const change = (run: () => ReturnType<SessionGateway['start']>): Promise<string | null> => {
    // A second call while one is on its way is the same call: it waits for it and gets its answer.
    flight.current ??= (async () => {
      setBusy(true);
      const done = await run();
      flight.current = null;
      setBusy(false);
      if (!done.ok) return sessionErrorMessage(done.error);
      await look();
      return null;
    })();
    return flight.current;
  };

  return {
    loaded,
    open,
    busy,
    start: () => change(() => sessions.start(campaignId)),
    end: () => change(() => sessions.end(campaignId)),
  };
}
