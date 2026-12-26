import type { TurnState } from './TurnState';

export type TurnError = 'not_found' | 'unavailable' | 'bridge_down' | 'network' | 'unknown';

export type TurnResult<T> = { ok: true; value: T } | { ok: false; error: TurnError };

/** `ask`: whether to go on with no player character on its feet. */
export type AdvanceNext = 'run' | 'wait' | 'idle' | 'ask';

export type Advanced = { ran: 'gm' | 'proposal' | 'companion' | 'none'; next: AdvanceNext };

export type TurnGateway = {
  /** A table that never had one is with the players. */
  read(campaignId: string): Promise<TurnResult<TurnState>>;
  /** Any member may ask; the database lets one through at a time. `goOn` answers `ask`. */
  advance(campaignId: string, goOn?: boolean): Promise<TurnResult<Advanced>>;
  /** False if it is no longer that round. */
  endGmAnswer(campaignId: string, round: number): Promise<TurnResult<boolean>>;
  /** False if there is nothing to retry. */
  retry(campaignId: string): Promise<TurnResult<boolean>>;
};
