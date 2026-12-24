import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { askEvery, isNoticeOf } from '../../application/table/noticeRules';
import type {
  GameSession,
  SessionChange,
  SessionGateway,
  SummaryTexts,
} from '../../application/table/SessionGateway';
import { lastClosed, openSession, sessionErrorMessage } from '../../application/table/sessions';
import { useLiveRefresh } from '../board/useLiveRefresh';
import { useRefreshWhileVisible } from '../board/useRefreshWhileVisible';
import { useServices } from '../services/ServicesProvider';

const REFRESH_MS = 5000;

/** The summary for the game master of a session as it was read, or what went wrong in plain words. */
export type GmSummaryRead = { ok: true; text: string | null } | { ok: false; message: string };

export type SessionsView = {
  /** Every session the person may read, oldest first. */
  sessions: readonly GameSession[];
  /** False until the sessions have been read once; a table whose server does not have them never loads. */
  loaded: boolean;
  /** The session that is going on, if there is one. */
  open: GameSession | null;
  /** The session that closed last, whose summaries are the ones to see to. */
  closed: GameSession | null;
  /** True while starting or closing is on its way. */
  busy: boolean;
  /** The number of the session whose summaries this page is waiting for, if any. */
  summarising: number | null;
  /** Starts a session; says what went wrong in plain words, or null when it went well. Asked while a call is on its way, it is that call. */
  start(): Promise<string | null>;
  /** Closes the session that is going on, with the same answer as `start`, and asks the server for its summaries. */
  end(): Promise<string | null>;
  /** Asks the server for the summaries of a closed session, again after a failure with `retry`. */
  summarise(number: number, retry: boolean): Promise<string | null>;
  /** Reads the summary for the game master of a session. */
  readGm(number: number): Promise<GmSummaryRead>;
  /** Writes both summaries by hand. */
  write(number: number, texts: SummaryTexts): Promise<string | null>;
};

/**
 * The sessions of a table as the person reads them, asked for again as soon as the table says they
 * changed, and every few seconds while the page is on screen when it does not. With `tidies`, a session
 * nobody closed is closed before the first reading and its summaries are asked for.
 */
export function useSessions(campaignId: string, tidies: boolean): SessionsView {
  const { sessions } = useServices();
  const [all, setAll] = useState<readonly GameSession[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [summarising, setSummarising] = useState<number | null>(null);
  const flight = useRef<Promise<string | null> | null>(null);
  const reads = useRef(0);

  const look = useCallback(async () => {
    reads.current += 1;
    const ticket = reads.current;
    const read = await sessions.list(campaignId);
    // A later look has been asked for: only the newest answer counts.
    if (!read.ok || ticket !== reads.current) return;
    setAll(read.value);
    setLoaded(true);
  }, [sessions, campaignId]);

  const link = useLiveRefresh(campaignId, isNoticeOf('sessions'), look);
  useRefreshWhileVisible(look, askEvery(link, REFRESH_MS));

  const summarise = useCallback(
    async (number: number, retry: boolean): Promise<string | null> => {
      setSummarising(number);
      const done = await sessions.summarise(campaignId, number, retry);
      setSummarising(null);
      await look();
      return done.ok ? null : sessionErrorMessage(done.error);
    },
    [sessions, campaignId, look],
  );

  useEffect(() => {
    async function open() {
      const left = tidies ? await sessions.closeIdle(campaignId) : null;
      await look();
      if (left?.ok && left.value.session) await summarise(left.value.session.number, false);
    }
    void open();
  }, [sessions, campaignId, tidies, look, summarise]);

  const change = (
    run: () => ReturnType<SessionGateway['start']>,
    then: (change: SessionChange) => void = () => {},
  ): Promise<string | null> => {
    // A second call while one is on its way is the same call: it waits for it and gets its answer.
    flight.current ??= (async () => {
      setBusy(true);
      const done = await run();
      flight.current = null;
      setBusy(false);
      if (!done.ok) return sessionErrorMessage(done.error);
      await look();
      then(done.value);
      return null;
    })();
    return flight.current;
  };

  return {
    sessions: all,
    loaded,
    open: openSession(all),
    closed: lastClosed(all),
    busy,
    summarising,
    start: () => change(() => sessions.start(campaignId)),
    // The summaries are asked for once, as the session closes; failing is not failing to close.
    end: () =>
      change(
        () => sessions.end(campaignId),
        ({ changed, session }) => {
          if (changed && session) void summarise(session.number, false);
        },
      ),
    summarise,
    readGm: async (number) => {
      const read = await sessions.gmSummary(campaignId, number);
      return read.ok
        ? { ok: true, text: read.value }
        : { ok: false, message: sessionErrorMessage(read.error) };
    },
    write: async (number, texts) => {
      const done = await sessions.editSummary(campaignId, number, texts);
      if (!done.ok) return sessionErrorMessage(done.error);
      await look();
      return null;
    },
  };
}
