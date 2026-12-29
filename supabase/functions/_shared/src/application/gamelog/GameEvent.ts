// Generated from src/application/gamelog/GameEvent.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { GM_DOINGS, type GmDoing } from '../../domain/campaign/gmDoing.ts';
import { GM_MODES, type GmMode } from '../../domain/campaign/tableSettings.ts';
import { isMessageStyle, type MessageStyle } from '../../domain/gamelog/message.ts';
import type { Share } from '../../domain/mechanics/NeedsPolicy.ts';
import {
  boolean,
  dictionary,
  filled,
  integer,
  isObject,
  list,
  literal,
  Mismatch,
  nullable,
  type Parser,
  readOrNull,
  shape,
  string,
} from '../../domain/shared/schema.ts';
import type { AwardContent } from './awardText.ts';
import { COMBAT_BODIES, type CombatContent } from './combatEvents.ts';
import { bounded, uuid } from './readers.ts';

export type GameActor =
  { kind: 'person'; userId: string } | { kind: 'ai_gm' } | { kind: 'companion'; seatId: string };

export type SessionStep = 'start' | 'end';

export type RestWhat = 'long' | 'short' | 'sleepless' | 'spent';

export type RestedPerson = {
  name: string;
  /** Null when it gained none. */
  hp: number | null;
  exhaustion: { from: number; to: number } | null;
  /** Only woken from stable, nothing else. */
  wakes: boolean;
  die: number | null;
  /** Share of the need it had. */
  food?: Share;
  water?: Share;
  save?: { total: number; dc: number };
  sleepSave?: { total: number; dc: number };
  /** Of hunger, thirst or lack of sleep. */
  dies?: true;
};

/** Only for a table that counts food and water. */
export type RestNeeds = { rations: number; foodHere: boolean; waterNear: boolean };

export type EventVisibility = 'all' | 'gm' | 'person';

type Open = { total: number; success: boolean | null };

export type EventContent =
  | { kind: 'message'; style: MessageStyle; text: string; tokenId?: string }
  | { kind: 'narration'; text: string; speaker: string | null }
  | {
      kind: 'roll';
      rollId: string;
      spec: string;
      purpose: string;
      sealed: true;
      /** Gms only, or only the roller. */
      hidden: 'gm' | 'self';
    }
  | { kind: 'speech'; tokenId: string; name: string; text: string }
  | ({ kind: 'roll'; rollId: string; spec: string; purpose: string; sealed: false } & Open)
  | ({ kind: 'roll_revealed'; rollId: string } & Open)
  | { kind: 'session'; step: SessionStep; number: number }
  /** Written by the database when the mode changes. */
  | { kind: 'gm_mode'; mode: GmMode }
  /** The AI game master gave up without an answer. */
  | ({ kind: 'gm_lost' } & GmLost)
  | {
      kind: 'rest';
      what: RestWhat;
      /** For a journey, the first day it closed. */
      day: number;
      /** Only when more than one. */
      days?: number;
      who: RestedPerson[];
      /** Whether something stopped it. */
      interrupted: boolean;
      needs?: RestNeeds;
    }
  | ({ kind: 'award' } & AwardContent)
  /** Only the game master reads it. */
  | { kind: 'map_wanted'; placeId: string; companionIds: readonly string[] }
  | CombatContent;

export type GmLost = {
  reason: 'unavailable' | 'timeout' | 'invalid_reply' | 'out_of_budget';
  doing?: GmDoing;
};

export type GameEvent = {
  /** Later events have larger numbers. */
  seq: number;
  actor: GameActor;
  visibility: EventVisibility;
  createdAt: string;
  content: EventContent;
};

export const EVENT_COLUMNS =
  'seq, actor_kind, actor_user_id, actor_seat_id, kind, visibility, body, created_at';

const style: Parser<MessageStyle> = (value) => {
  if (!isMessageStyle(value)) throw new Mismatch();
  return value;
};

const verdict = nullable(boolean);

const anything: Parser<unknown> = (value) => value;

const unsealed: Parser<false> = (value) => {
  if (value !== false) throw new Mismatch();
  return value;
};

const sealedRoll = shape({
  roll_id: string,
  spec: string,
  purpose: string,
  sealed: anything,
  hidden: literal<'gm' | 'self'>('gm', 'self'),
});

const openRoll = shape({
  roll_id: string,
  spec: string,
  purpose: string,
  sealed: unsealed,
  total: integer,
  success: verdict,
});

const revealedRoll = shape({ roll_id: string, total: integer, success: verdict });

const message = shape({ style, text: string });

const narration = shape({ text: string, speaker: nullable(string) });

const spokenMessage = shape({ style, text: string, token_id: uuid });

const speech = shape({ token_id: uuid, name: bounded(1, 80), text: bounded(1, 400) });

const bareNarration = shape({ text: string });

const sessionLine = shape({ step: literal<SessionStep>('start', 'end'), number: integer });

const gmModeLine = shape({ mode: literal<GmMode>(...GM_MODES) });

export const awardLine: Parser<AwardContent> = shape({
  who: list(bounded(1, 80)),
  of: literal<AwardContent['of']>('coins', 'item', 'xp', 'spell', 'free-spell', 'slots', 'sorcery'),
  what: string,
  amount: integer,
});

const mapWanted = filled(
  { companion_ids: [] },
  shape({ place_id: uuid, companion_ids: list(uuid) }),
);

const optionalOf =
  <T>(parse: Parser<T>): Parser<T | null> =>
  (value) =>
    value === undefined ? null : parse(value);

const exhaustionChange = shape({ from: integer, to: integer });

/** An object whose fields are read one by one, so that what is not one is a mismatch before any is. */
const fields: Parser<Record<string, unknown>> = dictionary<unknown>((field) => field);

const share = literal<Share>('all', 'half', 'little', 'none');

const saveRoll = shape({ total: integer, dc: integer });

/** Absent when the line does not say it. */
const presentOf = <T, K extends string>(
  value: Record<string, unknown>,
  key: K,
  parse: Parser<T>,
): { [P in K]?: T } =>
  value[key] === undefined ? {} : ({ [key]: parse(value[key]) } as { [P in K]?: T });

const restedPerson: Parser<RestedPerson> = (value) => {
  const person = fields(value);
  return {
    name: bounded(1, 80)(person.name),
    hp: optionalOf(integer)(person.hp),
    exhaustion: optionalOf(exhaustionChange)(person.exhaustion),
    wakes: person.wakes === true,
    die: optionalOf(integer)(person.die),
    ...presentOf(person, 'food', share),
    ...presentOf(person, 'water', share),
    ...presentOf(person, 'save', saveRoll),
    ...(person.sleep_save === undefined ? {} : { sleepSave: saveRoll(person.sleep_save) }),
    ...(person.dies === true ? { dies: true as const } : {}),
  };
};

const restNeeds = (value: unknown): RestNeeds => {
  const needs = fields(value);
  return {
    rations: integer(needs.rations),
    foodHere: needs.food_here === true,
    waterNear: needs.water_near === true,
  };
};

const restLine = (value: unknown) => {
  const line = fields(value);
  return {
    what: literal<RestWhat>('long', 'short', 'sleepless', 'spent')(line.what),
    day: integer(line.day),
    ...presentOf(line, 'days', integer),
    who: list(restedPerson)(line.who),
    interrupted: line.interrupted === true,
    ...presentOf(line, 'needs', restNeeds),
  };
};

const lossReason = literal<GmLost['reason']>(
  'unavailable',
  'timeout',
  'invalid_reply',
  'out_of_budget',
);

const gmLost: Parser<GmLost> = (value) => {
  const lost = fields(value);
  return {
    reason: lossReason(lost.reason),
    ...presentOf(lost, 'doing', literal<GmDoing>(...GM_DOINGS)),
  };
};

const BODIES: Readonly<Record<string, Parser<EventContent>>> = {
  ...COMBAT_BODIES,
  message: (value) => {
    if (!isObject(value) || !Object.hasOwn(value, 'token_id'))
      return { kind: 'message', ...message(value) };
    const { token_id: tokenId, ...rest } = spokenMessage(value);
    return { kind: 'message', ...rest, tokenId };
  },
  narration: (value) =>
    isObject(value) && !Object.hasOwn(value, 'speaker')
      ? { kind: 'narration', ...bareNarration(value), speaker: null }
      : { kind: 'narration', ...narration(value) },
  speech: (value) => {
    const { token_id: tokenId, name, text } = speech(value);
    return { kind: 'speech', tokenId, name, text };
  },
  roll: (value) => {
    if (isObject(value) && value.sealed === true) {
      const { roll_id: rollId, spec, purpose, hidden } = sealedRoll(value);
      return { kind: 'roll', rollId, spec, purpose, sealed: true, hidden };
    }
    const { roll_id: rollId, ...rest } = openRoll(value);
    return { kind: 'roll', rollId, ...rest };
  },
  session: (value) => ({ kind: 'session', ...sessionLine(value) }),
  gm_mode: (value) => ({ kind: 'gm_mode', ...gmModeLine(value) }),
  gm_lost: (value) => ({ kind: 'gm_lost', ...gmLost(value) }),
  award: (value) => ({ kind: 'award', ...awardLine(value) }),
  map_wanted: (value) => {
    const { place_id: placeId, companion_ids: companionIds } = mapWanted(value);
    return { kind: 'map_wanted', placeId, companionIds };
  },
  rest: (value) => ({ kind: 'rest', ...restLine(value) }),
  roll_revealed: (value) => {
    const { roll_id: rollId, ...rest } = revealedRoll(value);
    return { kind: 'roll_revealed', rollId, ...rest };
  },
};

const envelope = shape({
  seq: integer,
  actor_kind: literal('person', 'ai_gm', 'companion'),
  actor_user_id: nullable(string),
  actor_seat_id: nullable(string),
  kind: string,
  visibility: literal<EventVisibility>('all', 'gm', 'person'),
  body: anything,
  created_at: string,
});

type Envelope = ReturnType<typeof envelope>;

const actorOf = (row: Envelope): GameActor => {
  if (row.actor_kind === 'ai_gm') return { kind: 'ai_gm' };
  if (row.actor_kind === 'person' && row.actor_user_id !== null) {
    return { kind: 'person', userId: row.actor_user_id };
  }
  if (row.actor_kind === 'companion' && row.actor_seat_id !== null) {
    return { kind: 'companion', seatId: row.actor_seat_id };
  }
  throw new Mismatch();
};

type Read = { seq: number; event?: GameEvent };

const seqOf: Parser<number> = (value) => integer(fields(value).seq);

const unknownKind: Parser<never> = () => {
  throw new Mismatch();
};

/** An unknown kind is a mismatch. */
const eventOf: Parser<GameEvent> = (value) => {
  const row = envelope(value);
  const body = (Object.hasOwn(BODIES, row.kind) ? BODIES[row.kind] : undefined) ?? unknownKind;
  return {
    seq: row.seq,
    actor: actorOf(row),
    visibility: row.visibility,
    createdAt: row.created_at,
    content: body(row.body),
  };
};

/**
 * An unreadable row has no event but its number counts, so it never hides the rest. Only a row
 * without number is unreadable.
 */
const rowOf: Parser<Read> = (value) => {
  const seq = seqOf(value);
  try {
    return { seq, event: eventOf(value) };
  } catch {
    return { seq };
  }
};

/** Null if unreadable or unknown. */
export const gameEventFromRow = (value: unknown): GameEvent | null =>
  readOrNull(rowOf, value)?.event ?? null;

export const EVENT_PAGE_SIZE = 50;

/** More are picked up by the next look. */
export const NEWER_LIMIT = 200;

/** `first` and `last` are row numbers. */
export type EventRows = {
  /** Unknown kinds are left out but still count for numbers. */
  events: readonly GameEvent[];
  count: number;
  first: number | null;
  last: number | null;
};

/** Null if not a list of numbered rows. */
export function readRows(rows: unknown): EventRows | null {
  if (!Array.isArray(rows)) return null;
  const reads = rows.map((row) => readOrNull(rowOf, row));
  if (reads.some((read) => read === null)) return null;
  const all = reads as Read[];
  return {
    events: all.flatMap((read) => (read.event ? [read.event] : [])),
    count: all.length,
    first: all[0]?.seq ?? null,
    last: all.at(-1)?.seq ?? null,
  };
}

export type EventPage = {
  events: readonly GameEvent[];
  /** To pass as `before`; null when there are none. */
  older: number | null;
  /** Null when the record is empty. */
  newest: number | null;
};

export type NewEvents = { events: readonly GameEvent[]; newest: number };
