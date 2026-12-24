// Generated from src/server/gamelog/ports.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { MessageStyle } from '../../domain/gamelog/message.ts';

export type EventActor =
  { kind: 'person'; userId: string } | { kind: 'ai_gm' } | { kind: 'companion'; seatId: string };

export type EventVisibility = 'all' | 'gm' | 'person';

/** What each kind of event carries; the database checks the same shapes. */
export type EventBody =
  | { kind: 'message'; body: { style: MessageStyle; text: string; token_id?: string } }
  | { kind: 'narration'; body: { text: string; speaker?: string } }
  | { kind: 'speech'; body: { token_id: string; name: string; text: string } }
  /** The story wants to go to a place of the dossier that has no map, with these tokens of the story beside the party. */
  | { kind: 'map_wanted'; body: { place_id: string; companion_ids?: readonly string[] } }
  | { kind: 'session'; body: { step: 'start' | 'end'; number: number } }
  | {
      kind: 'roll';
      body:
        | {
            roll_id: string;
            spec: string;
            purpose: string;
            sealed: true;
            /** Who may read the result: the gms, or only the person who rolled. */
            hidden: 'gm' | 'self';
          }
        | {
            roll_id: string;
            spec: string;
            purpose: string;
            sealed: false;
            total: number;
            success: boolean | null;
          };
    }
  | { kind: 'roll_revealed'; body: { roll_id: string; total: number; success: boolean | null } };

export type NewGameEvent = EventBody & {
  campaignId: string;
  actor: EventActor;
  visibility: EventVisibility;
  /** Who a `person` event is for; null for the others. */
  audienceUserId: string | null;
  /** Writing the same key again in a campaign gives back the first event. */
  requestKey: string | null;
};

/** A row of `game_events` as the server answers with it: only the columns a reader needs. */
export type GameEventRow = {
  seq: number;
  actor_kind: 'person' | 'ai_gm' | 'companion';
  actor_user_id: string | null;
  actor_seat_id: string | null;
  kind: string;
  visibility: EventVisibility;
  body: unknown;
  created_at: string;
};

export type AppendFailure =
  'forbidden' | 'rate_limited' | 'daily_limit' | 'campaign_full' | 'unavailable';

export type AppendResult = { ok: true; event: GameEventRow } | { ok: false; error: AppendFailure };

export type GameEventStore = {
  append(event: NewGameEvent): Promise<AppendResult>;
};

export type SessionResumer = {
  /** Opens the next session of the table if somebody is taking the adventure up again after a while. */
  resume(campaignId: string): Promise<void>;
};
