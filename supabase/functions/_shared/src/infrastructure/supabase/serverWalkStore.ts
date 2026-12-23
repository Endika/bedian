// Generated from src/infrastructure/supabase/serverWalkStore.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from '../../domain/board/edges.ts';
import { integer, list, nullable, readOrNull, shape } from '../../domain/shared/schema.ts';
import type { WalkStore } from '../../server/board/ports.ts';
import {
  done,
  type Reply,
  type SightArgs,
  sightArgs,
  type VersionArgs,
  versionArgs,
  written,
} from './boardReply.ts';

const WALK_COLUMNS = 'token_id, home_x, home_y, last_x, last_y, route, leg';

type WalkRow = {
  token_id: string;
  home_x: number;
  home_y: number;
  last_x: number;
  last_y: number;
  route: unknown;
  leg: number;
};

/** The route a patrol follows as the database keeps it, or null for none, or for what is not a route. */
const readRoute = (raw: unknown): Cell[] | null =>
  readOrNull(nullable(list(shape({ x: integer, y: integer }))), raw);

/**
 * The slice of a service-role Supabase client it uses. It bypasses row level security, so it must
 * only ever be built inside an Edge Function, never in the browser bundle.
 */
export type ServerWalkApi = {
  from(table: 'token_walks'): {
    select(columns: typeof WALK_COLUMNS): {
      eq(column: 'board_id', value: string): Reply<WalkRow[]>;
    };
  };
  rpc(
    fn: 'board_apply_walks' | 'board_apply_walks_again',
    args: VersionArgs &
      SightArgs & {
        p_moves: readonly { id: string; x: number; y: number }[];
        p_places: readonly {
          id: string;
          home_x: number;
          home_y: number;
          last_x: number;
          last_y: number;
          leg: number;
        }[];
      },
  ): Reply<number>;
  rpc(
    fn: 'board_set_route',
    args: {
      p_board_id: string;
      p_token_id: string;
      p_route: readonly Cell[] | null;
    },
  ): Reply<unknown>;
};

export function createServerWalkStore(api: ServerWalkApi): WalkStore {
  return {
    async memories(boardId) {
      const { data, error } = await api
        .from('token_walks')
        .select(WALK_COLUMNS)
        .eq('board_id', boardId);
      if (error || data === null) throw new Error('walks lookup failed');
      return data.map((row) => ({
        tokenId: row.token_id,
        home: { x: row.home_x, y: row.home_y },
        last: { x: row.last_x, y: row.last_y },
        route: readRoute(row.route),
        leg: row.leg,
      }));
    },

    async apply(boardId, version, walk, sight, again) {
      return written(
        await api.rpc(again ? 'board_apply_walks_again' : 'board_apply_walks', {
          ...versionArgs(boardId, version),
          p_moves: walk.moves.map(({ tokenId, to }) => ({ id: tokenId, x: to.x, y: to.y })),
          p_places: walk.places.map(({ tokenId, home, last, leg }) => ({
            id: tokenId,
            home_x: home.x,
            home_y: home.y,
            last_x: last.x,
            last_y: last.y,
            leg,
          })),
          ...sightArgs(sight),
        }),
      );
    },

    async setRoute(boardId, tokenId, route) {
      return done(
        await api.rpc('board_set_route', {
          p_board_id: boardId,
          p_token_id: tokenId,
          p_route: route === null ? null : route.map(({ x, y }) => ({ x, y })),
        }),
      );
    },
  };
}
