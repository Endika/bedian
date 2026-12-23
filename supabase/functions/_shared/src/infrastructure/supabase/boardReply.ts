// Generated from src/infrastructure/supabase/boardReply.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { encodeFog } from '../../application/board/fogCodec.ts';
import { MAP_SCHEMA_VERSION, packMap, schemaVersionOf } from '../../application/board/mapCodec.ts';
import type { GridMap } from '../../domain/board/GridMap.ts';
import type { Sight, WriteFailure, WriteResult } from '../../server/board/ports.ts';

export type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

type Failures<Failure> = ReadonlyMap<string | undefined, Failure>;

export const WRITE_FAILURES: Failures<WriteFailure> = new Map([
  ['40001', 'stale'],
  ['P0002', 'not_found'],
]);

/** What a function that answers the new version of the board came to. */
export const versionOr =
  <Failure>(failures: Failures<Failure>) =>
  ({ data, error }: Awaited<Reply<number>>) =>
    error || typeof data !== 'number'
      ? ({ ok: false, error: failures.get(error?.code) ?? 'unavailable' } as const)
      : ({ ok: true, version: data } as const);

export const written: (reply: Awaited<Reply<number>>) => WriteResult = versionOr(WRITE_FAILURES);

/** What a function that answers nothing came to. */
export const done = ({ error }: Awaited<Reply<unknown>>) =>
  error
    ? ({ ok: false, error: error.code === 'P0002' ? 'not_found' : 'unavailable' } as const)
    : ({ ok: true } as const);

/** What the party sees of a board after a change, which is written with it. */
export const sightArgs = ({ explored, seen }: Sight) => ({
  p_explored: encodeFog(explored),
  p_seen: seen,
});
export type SightArgs = ReturnType<typeof sightArgs>;

/** Which version of a board a change was judged against. */
export const versionArgs = (boardId: string, version: number) => ({
  p_board_id: boardId,
  p_version: version,
});
export type VersionArgs = ReturnType<typeof versionArgs>;

/** Both copies of a map: the one the players read and the whole one. */
export const mapArgs = (whole: GridMap, shown: GridMap) => ({
  p_schema_version: schemaVersionOf(whole),
  p_snapshot: packMap(shown) as unknown,
  p_secret: packMap(whole) as unknown,
});
export type MapArgs = ReturnType<typeof mapArgs>;

/** The whole map when a change touched it, or null when it is as it was. */
export const secretOf = (whole: GridMap | null) => ({
  secret: whole && packMap(whole),
  schema: whole ? schemaVersionOf(whole) : MAP_SCHEMA_VERSION,
});
