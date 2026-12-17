export type GameLogError = 'network' | 'unknown';

export type GameLogResult<T> = { ok: true; value: T } | { ok: false; error: GameLogError };

/**
 * The record of a game: everything that happens at a table, appended in order by the server and
 * never rewritten. What a person may read is decided by the database, not by this port.
 */
export type GameLogGateway = {
  /** The events the person wrote or was addressed alone, as stored, for the export of their data. */
  exportMine(): Promise<GameLogResult<readonly object[]>>;
};
