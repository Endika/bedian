import type { MessageStyle } from '../../domain/gamelog/message';
import type { EventPage, GameEvent, NewEvents } from './GameEvent';

export type GameLogError =
  | 'invalid_request'
  | 'not_member'
  | 'forbidden'
  | 'rate_limited'
  | 'daily_limit'
  | 'campaign_full'
  /** The record is not there yet: the web app is ahead of the database. */
  | 'not_ready'
  | 'network'
  | 'unknown';

export type GameLogResult<T> = { ok: true; value: T } | { ok: false; error: GameLogError };

export type MessageRequest = {
  campaignId: string;
  /** Made when the message is sent and reused in every retry: the same key never writes twice. */
  requestKey: string;
  style: MessageStyle;
  text: string;
  /** The party token that speaks; the server accepts one of the person's own, or any for the game master. */
  tokenId?: string;
};

/**
 * The record of a game: everything that happens at a table, appended in order by the server and
 * never rewritten. What a person may read is decided by the database, not by this port.
 */
export type GameLogGateway = {
  /** Writes what a person does, says or comments at the table. The server decides who they are. */
  say(request: MessageRequest): Promise<GameLogResult<GameEvent>>;
  /** The newest page of the record that the person may read. */
  latest(campaignId: string): Promise<GameLogResult<EventPage>>;
  /** The page before the event numbered `before`. */
  older(campaignId: string, before: number): Promise<GameLogResult<EventPage>>;
  /** What was written after the event numbered `after`, oldest first. */
  newer(campaignId: string, after: number): Promise<GameLogResult<NewEvents>>;
  /** The events the person wrote or was addressed alone, as stored, for the export of their data. */
  exportMine(): Promise<GameLogResult<readonly object[]>>;
  /** The sessions of the tables the person runs, with both summaries, as stored, for the export of their data. */
  exportSessions(): Promise<GameLogResult<readonly object[]>>;
  /** What the person's characters have spent of hit dice, as stored, for the export of their data. */
  exportWear(): Promise<GameLogResult<readonly object[]>>;
};
