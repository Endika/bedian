export type SessionError =
  | 'forbidden'
  | 'not_ready'
  | 'not_found'
  | 'invalid'
  | 'unavailable'
  | 'bridge_down'
  | 'network'
  | 'unknown';

export type SessionResult<T> = { ok: true; value: T } | { ok: false; error: SessionError };

/** Where the summaries of a session stand: `none` while it is open, `pending` from the moment it closes, `empty` when nothing was said. */
export type SummaryState = 'none' | 'pending' | 'ready' | 'failed' | 'empty';

/** Why the last try to write the summaries failed, as the server says it. */
export type SummaryReason =
  'out_of_budget' | 'unavailable' | 'timeout' | 'invalid_reply' | 'not_configured' | 'too_long';

/** A stretch of play the game master opened, and closed unless it is still going on. */
export type GameSession = {
  id: string;
  /** Counts from 1 in each campaign. */
  number: number;
  startedAt: string;
  endedAt: string | null;
  /** The summary for the group, once it is written. The one for the game master is asked for by name. */
  summary: string | null;
  summaryState: SummaryState;
  /** Why the summaries failed; only with `failed`. */
  summaryReason: SummaryReason | null;
  /** Whether a person wrote the summaries: the server never writes over them. */
  summaryByHand: boolean;
};

/** What starting or closing did: nothing changed when the table was already as asked, and a close with none open has no session. */
export type SessionChange = { changed: boolean; session: GameSession | null };

/** What asking for the summaries came to: the state they were left in, or why nothing was done. */
export type SummaryStatus = 'ready' | 'empty' | 'failed' | 'busy' | 'by_hand' | 'settled' | 'open';

/** The two summaries of a session as a person writes them. */
export type SummaryTexts = { summary: string; summaryGm: string };

/** The sessions of a table. Playing outside one is normal: the record keeps growing, and its lines belong to none. */
export type SessionGateway = {
  /** The sessions the person may read, oldest first. */
  list(campaignId: string): Promise<SessionResult<readonly GameSession[]>>;
  /** Opens a session; with one already open it answers that one and changes nothing. Only the game master of the table may. */
  start(campaignId: string): Promise<SessionResult<SessionChange>>;
  /** Closes the open session; with none open it changes nothing. A combat that is on stays as it is. Only the game master of the table may. */
  end(campaignId: string): Promise<SessionResult<SessionChange>>;
  /**
   * Closes the session of a table the AI runs when nobody has played for hours. The session it answers, if any, is a closed one whose
   * summaries nobody has asked for yet. Only the game master of the table may.
   */
  closeIdle(campaignId: string): Promise<SessionResult<SessionChange>>;
  /**
   * Asks the server to write both summaries of a closed session. A failed one is tried again only with `retry`.
   * That the model failed is not an error of the call: the session says `failed` and why. Only the game master may.
   */
  summarise(
    campaignId: string,
    number: number,
    retry: boolean,
  ): Promise<SessionResult<SummaryStatus>>;
  /** The summary for the game master of a session, or null if there is none yet. Only the game master may. */
  gmSummary(campaignId: string, number: number): Promise<SessionResult<string | null>>;
  /** Writes both summaries of a closed session by hand, at any time; from then on the server never writes over them. Only the game master may. */
  editSummary(
    campaignId: string,
    number: number,
    texts: SummaryTexts,
  ): Promise<SessionResult<GameSession>>;
};
