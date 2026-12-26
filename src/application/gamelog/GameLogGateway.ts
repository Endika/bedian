import type { MessageStyle } from '../../domain/gamelog/message';
import type { EventPage, GameEvent, NewEvents } from './GameEvent';

export type GameLogError =
  | 'invalid_request'
  | 'not_member'
  | 'forbidden'
  | 'rate_limited'
  | 'daily_limit'
  | 'campaign_full'
  | 'network'
  | 'unknown';

export type GameLogResult<T> = { ok: true; value: T } | { ok: false; error: GameLogError };

export type MessageRequest = {
  campaignId: string;
  /** Reused on every retry: the same key never writes twice. */
  requestKey: string;
  style: MessageStyle;
  text: string;
  /** The person's own token, or any for the game master. */
  tokenId?: string;
};

/** Append-only; the database, not this port, decides what a person may read. */
export type GameLogGateway = {
  /** The server decides who they are. */
  say(request: MessageRequest): Promise<GameLogResult<GameEvent>>;
  latest(campaignId: string): Promise<GameLogResult<EventPage>>;
  /** Events numbered below `before`. */
  older(campaignId: string, before: number): Promise<GameLogResult<EventPage>>;
  /** Oldest first. */
  newer(campaignId: string, after: number): Promise<GameLogResult<NewEvents>>;
  exportMine(): Promise<GameLogResult<readonly object[]>>;
  exportSessions(): Promise<GameLogResult<readonly object[]>>;
  exportWear(): Promise<GameLogResult<readonly object[]>>;
};
