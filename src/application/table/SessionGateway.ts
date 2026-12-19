export type SessionError = 'forbidden' | 'not_ready' | 'network' | 'unknown';

export type SessionResult<T> = { ok: true; value: T } | { ok: false; error: SessionError };

/** A stretch of play the game master opened, and closed unless it is still going on. */
export type GameSession = {
  id: string;
  /** Counts from 1 in each campaign. */
  number: number;
  startedAt: string;
  endedAt: string | null;
};

/** What starting or closing did: nothing changed when the table was already as asked, and a close with none open has no session. */
export type SessionChange = { changed: boolean; session: GameSession | null };

/** The sessions of a table. Playing outside one is normal: the record keeps growing, and its lines belong to none. */
export type SessionGateway = {
  /** The sessions the person may read, oldest first. */
  list(campaignId: string): Promise<SessionResult<readonly GameSession[]>>;
  /** Opens a session; with one already open it answers that one and changes nothing. Only the game master of the table may. */
  start(campaignId: string): Promise<SessionResult<SessionChange>>;
  /** Closes the open session; with none open it changes nothing. A combat that is on stays as it is. Only the game master of the table may. */
  end(campaignId: string): Promise<SessionResult<SessionChange>>;
};
