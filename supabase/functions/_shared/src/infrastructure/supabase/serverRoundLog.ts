// Generated from src/infrastructure/supabase/serverRoundLog.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { awardText } from '../../application/gamelog/awardText.ts';
import { COMBAT_BODIES, type CombatContent } from '../../application/gamelog/combatEvents.ts';
import { called, combatSpeech } from '../../application/gamelog/combatLines.ts';
import { awardLine } from '../../application/gamelog/GameEvent.ts';
import { isObject, type Parser, readOrNull } from '../../domain/shared/schema.ts';
import type { TurnLine } from '../../server/ai/gmPorts.ts';
import type { RoundLog } from '../../server/turn/turnPorts.ts';
import { UNNAMED_AUTHOR } from './serverSceneSource.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

const EVENT_COLUMNS = 'seq, actor_kind, actor_user_id, actor_seat_id, kind, visibility, body';

type EventRow = {
  seq: number;
  actor_kind: 'person' | 'ai_gm' | 'companion';
  actor_user_id: string | null;
  actor_seat_id: string | null;
  kind: string;
  visibility: 'all' | 'gm';
  body: unknown;
};

/**
 * The slice of a service-role Supabase client that reads the record for a step. It bypasses row
 * level security, so it must only ever be built inside a server host, never in the browser bundle.
 */
export type ServerRoundApi = {
  from(table: 'game_events'): {
    select(columns: typeof EVENT_COLUMNS): {
      eq(
        column: 'campaign_id',
        value: string,
      ): {
        in(
          column: 'visibility',
          values: readonly string[],
        ): {
          lte(
            column: 'seq',
            value: number,
          ): {
            order(
              column: 'seq',
              options: { ascending: false },
            ): { limit(count: number): Reply<EventRow[]> };
          };
        };
      };
    };
  };
  from(table: 'profiles'): {
    select(columns: 'id, display_name'): {
      in(column: 'id', values: readonly string[]): Reply<{ id: string; display_name: string }[]>;
    };
  };
  from(table: 'seat_characters'): {
    select(columns: 'seat_id, characters!inner(data)'): {
      in(
        column: 'seat_id',
        values: readonly string[],
      ): {
        eq(
          column: 'principal',
          value: true,
        ): Reply<{ seat_id: string; characters: { data: unknown } }[]>;
      };
    };
  };
};

/** The last lines a step reads whole: the scene as it stands. A round of six creatures in a combat takes about 25. */
export const ROUND_LINES = 30;

/**
 * How far back a step looks for what was said and told, which is all it keeps of the older lines: a promise or a gift
 * matters long after the rolls around it do not. The budget of the context then keeps the newest that fit.
 */
export const RECORD_LINES = 240;

const TOLD: ReadonlySet<string> = new Set(['message', 'narration', 'speech']);

const NO_TWIN = '';

/** Who speaks the lines of a combat that are no one's: the order, the rounds, the end. */
const COMBAT_AUTHOR = 'Combate';

/** Who speaks the lines of the game master. */
export const GM_AUTHOR = 'Máster';

const NO_LIMIT = Number.MAX_SAFE_INTEGER;

const failed = (): never => {
  throw new Error('round lookup failed');
};

async function rowsOf<T>(reply: Reply<T[]>): Promise<T[]> {
  const { data, error } = await reply;
  return error || data === null ? failed() : data;
}

const textOf = (body: Record<string, unknown>): string | null =>
  typeof body.text === 'string' ? body.text : null;

/** What a line of the record says to the model, or null for one that is no part of the scene. */
function lineOf(row: EventRow, nameOf: (row: EventRow) => string): TurnLine | null {
  if (!isObject(row.body)) return null;
  const { body } = row;
  const text = textOf(body);
  if (row.kind === 'message' && text !== null) {
    return {
      author: nameOf(row),
      text: body.style === 'ooc' ? `(fuera de personaje) ${text}` : text,
    };
  }
  if (row.kind === 'narration' && text !== null) {
    return { author: typeof body.speaker === 'string' ? body.speaker : GM_AUTHOR, text };
  }
  if (row.kind === 'speech' && text !== null && typeof body.name === 'string') {
    return { author: body.name, text };
  }
  if (row.kind === 'roll' && typeof body.spec === 'string' && typeof body.purpose === 'string') {
    const result = typeof body.total === 'number' ? `: ${body.total}` : '';
    return { author: nameOf(row), text: `tira ${body.spec} (${body.purpose})${result}` };
  }
  if (row.kind === 'award') {
    const award = readOrNull(awardLine, body);
    return award === null ? null : { author: GM_AUTHOR, text: awardText(award) };
  }
  const combat = Object.hasOwn(COMBAT_BODIES, row.kind)
    ? readOrNull(COMBAT_BODIES[row.kind] as Parser<CombatContent>, body)
    : null;
  if (combat !== null && combat.kind !== 'combat_area') {
    const { subject, text: said } = combatSpeech(combat);
    return { author: subject === undefined ? COMBAT_AUTHOR : called(subject), text: said };
  }
  return null;
}

/**
 * The lines of the record without the twin that is for someone else: where the server wrote two versions of a line
 * (they share a `twin`), the game master reads the one of its own and the party the one it is told.
 */
function oneOfEachTwin(rows: readonly EventRow[]): EventRow[] {
  // A line with no twin has the empty one, which no game master line claims.
  const twinOf = ({ body }: EventRow): string =>
    isObject(body) && typeof body.twin === 'string' ? body.twin : NO_TWIN;
  const mastered = new Set<string>();
  for (const row of rows) {
    if (row.visibility === 'gm') mastered.add(twinOf(row));
  }
  mastered.delete(NO_TWIN);
  return rows.filter((row) => row.visibility === 'gm' || !mastered.has(twinOf(row)));
}

export function createServerRoundLog(api: ServerRoundApi): RoundLog {
  return {
    async recent({ campaignId, upTo, withGm }) {
      const fetched = (
        await rowsOf(
          api
            .from('game_events')
            .select(EVENT_COLUMNS)
            .eq('campaign_id', campaignId)
            .in('visibility', withGm ? ['all', 'gm'] : ['all'])
            .lte('seq', upTo ?? NO_LIMIT)
            .order('seq', { ascending: false })
            .limit(RECORD_LINES),
        )
      ).reverse();
      const record = oneOfEachTwin(fetched);
      const rows = record.filter(
        ({ kind }, index) => index >= record.length - ROUND_LINES || TOLD.has(kind),
      );

      const users = new Set(rows.flatMap((row) => (row.actor_user_id ? [row.actor_user_id] : [])));
      const seats = new Set(rows.flatMap((row) => (row.actor_seat_id ? [row.actor_seat_id] : [])));
      const people = new Map(
        users.size === 0
          ? []
          : (
              await rowsOf(
                api
                  .from('profiles')
                  .select('id, display_name')
                  .in('id', [...users]),
              )
            ).map((profile) => [profile.id, profile.display_name] as const),
      );
      const companions = new Map(
        seats.size === 0
          ? []
          : (
              await rowsOf(
                api
                  .from('seat_characters')
                  .select('seat_id, characters!inner(data)')
                  .in('seat_id', [...seats])
                  .eq('principal', true),
              )
            ).flatMap(({ seat_id, characters }) => {
              const data = characters.data;
              return isObject(data) && typeof data.name === 'string'
                ? [[seat_id, data.name] as const]
                : [];
            }),
      );
      const nameOf = (row: EventRow): string => {
        if (row.actor_kind === 'ai_gm') return GM_AUTHOR;
        const known =
          row.actor_kind === 'companion'
            ? companions.get(row.actor_seat_id as string)
            : people.get(row.actor_user_id as string);
        return known ?? UNNAMED_AUTHOR;
      };
      return rows.flatMap((row) => {
        const line = lineOf(row, nameOf);
        return line === null ? [] : [line];
      });
    },
  };
}
