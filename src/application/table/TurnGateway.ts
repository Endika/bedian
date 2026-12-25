import type { TurnState } from './TurnState';

export type TurnError =
  'not_found' | 'unavailable' | 'bridge_down' | 'network' | 'not_ready' | 'unknown';

export type TurnResult<T> = { ok: true; value: T } | { ok: false; error: TurnError };

/**
 * What the caller does after a step: ask again at once, wait for a retry or a person, leave it, or `ask` the person
 * whether the combat goes on with no character of a player on its feet.
 */
export type AdvanceNext = 'run' | 'wait' | 'idle' | 'ask';

/** What one `advance` did: the game master's turn, the copilot's proposal, a companion's turn, or nothing. */
export type Advanced = { ran: 'gm' | 'proposal' | 'companion' | 'none'; next: AdvanceNext };

/** The round of a table: who it waits for, and the way to push it on. */
export type TurnGateway = {
  /** Where the round stands; a table that never had one is with the players. */
  read(campaignId: string): Promise<TurnResult<TurnState>>;
  /** Asks the server for the next step of the round. Any member may ask; the database lets one at a time through. `goOn` is the answer to `ask`. */
  advance(campaignId: string, goOn?: boolean): Promise<TurnResult<Advanced>>;
  /** The game master says they have answered, in the round they were answering; false if it is no longer that one. */
  endGmAnswer(campaignId: string, round: number): Promise<TurnResult<boolean>>;
  /** Anyone at the table asks again after the game master's answer failed; false if there is nothing to retry. */
  retry(campaignId: string): Promise<TurnResult<boolean>>;
};
