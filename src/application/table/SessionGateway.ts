export type SessionError =
  'forbidden' | 'not_found' | 'invalid' | 'unavailable' | 'bridge_down' | 'network' | 'unknown';

export type SessionResult<T> = { ok: true; value: T } | { ok: false; error: SessionError };

/** `none` while open, `pending` once closed, `empty` when nothing was said. */
export type SummaryState = 'none' | 'pending' | 'ready' | 'failed' | 'empty';

export type SummaryReason =
  'out_of_budget' | 'unavailable' | 'timeout' | 'invalid_reply' | 'not_configured' | 'too_long';

export type GameSession = {
  id: string;
  /** From 1 in each campaign. */
  number: number;
  startedAt: string;
  endedAt: string | null;
  /** The group's; the game master's is asked for by name. */
  summary: string | null;
  summaryState: SummaryState;
  /** Only with `failed`. */
  summaryReason: SummaryReason | null;
  /** The server never writes over a person's. */
  summaryByHand: boolean;
};

/** `session` is null on a close with none open. */
export type SessionChange = { changed: boolean; session: GameSession | null };

export type SummaryStatus = 'ready' | 'empty' | 'failed' | 'busy' | 'by_hand' | 'settled' | 'open';

export type SummaryTexts = { summary: string; summaryGm: string };

/** Playing outside a session is normal: those lines belong to none. */
export type SessionGateway = {
  /** Oldest first. */
  list(campaignId: string): Promise<SessionResult<readonly GameSession[]>>;
  /** With one already open it answers that one. Game master only. */
  start(campaignId: string): Promise<SessionResult<SessionChange>>;
  /** A running combat stays. Game master only. */
  end(campaignId: string): Promise<SessionResult<SessionChange>>;
  /** For an AI-run table idle for hours. Game master only. */
  closeIdle(campaignId: string): Promise<SessionResult<SessionChange>>;
  /** A model failure is not a call error: the session says `failed`. Game master only. */
  summarise(
    campaignId: string,
    number: number,
    retry: boolean,
  ): Promise<SessionResult<SummaryStatus>>;
  /** Null if there is none yet. Game master only. */
  gmSummary(campaignId: string, number: number): Promise<SessionResult<string | null>>;
  /** The server never writes over them afterwards. Game master only. */
  editSummary(
    campaignId: string,
    number: number,
    texts: SummaryTexts,
  ): Promise<SessionResult<GameSession>>;
};
