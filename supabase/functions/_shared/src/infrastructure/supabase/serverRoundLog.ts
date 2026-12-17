// Generated from src/infrastructure/supabase/serverRoundLog.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { TurnLine } from '../../server/ai/gmPorts.ts';
import { isRecord } from '../../server/record.ts';
import type { RoundLog } from '../../server/turn/turnPorts.ts';
import { UNNAMED_AUTHOR } from './serverSceneSource.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

const EVENT_COLUMNS = 'seq, actor_kind, actor_user_id, actor_seat_id, kind, body';

type EventRow = {
  seq: number;
  actor_kind: 'person' | 'ai_gm' | 'companion';
  actor_user_id: string | null;
  actor_seat_id: string | null;
  kind: string;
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

/** The last lines a step reads: a few dozen are the scene as it stands, and older ones do not change what happens next. */
export const ROUND_LINES = 30;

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
  if (!isRecord(row.body)) return null;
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
  return null;
}

export function createServerRoundLog(api: ServerRoundApi): RoundLog {
  return {
    async recent({ campaignId, upTo, withGm }) {
      const rows = (
        await rowsOf(
          api
            .from('game_events')
            .select(EVENT_COLUMNS)
            .eq('campaign_id', campaignId)
            .in('visibility', withGm ? ['all', 'gm'] : ['all'])
            .lte('seq', upTo ?? NO_LIMIT)
            .order('seq', { ascending: false })
            .limit(ROUND_LINES),
        )
      ).reverse();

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
              return isRecord(data) && typeof data.name === 'string'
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
