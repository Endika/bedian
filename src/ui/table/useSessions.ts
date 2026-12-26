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

/** `error` is in plain words. */
export type GmSummaryRead = { ok: true; text: string | null } | { ok: false; message: string };

export type SessionsView = {
  /** Oldest first. */
  sessions: readonly GameSession[];
  loaded: boolean;
  open: GameSession | null;
  /** The session that closed last, whose summaries are the ones to see to. */
  closed: GameSession | null;
  busy: boolean;
  /** A session number. */
  summarising: number | null;
  /** Resolves to an error in plain words, or null. A call while one is on its way is that same call. */
  start(): Promise<string | null>;
  /** Resolves like `start`, and asks the server for the summaries. */
  end(): Promise<string | null>;
  /** `retry` asks again after a failure. */
  summarise(number: number, retry: boolean): Promise<string | null>;
  readGm(number: number): Promise<GmSummaryRead>;
  write(number: number, texts: SummaryTexts): Promise<string | null>;
};

/** With `tidies`, a session nobody closed is closed before the first reading and its summaries are asked for. */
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
    // Only the newest look counts.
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
    // A second call while one is on its way waits for it and gets its answer.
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
    // The summaries are asked for once, as the session closes; failing them is not failing to close.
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
