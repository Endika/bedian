import { type BoardTown, QUIET_TOWN } from '../../application/ambient/chatter';
import type {
  ExportedTown,
  TownError,
  TownGateway,
  TownResult,
} from '../../application/ambient/TownGateway';
import { parseTown, type Town } from '../../domain/ambient/Town';
import { fields, isObject, list, nullable, reader, string } from '../../domain/shared/schema';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

export type TownRow = { campaign_id: string; place_id: string; data: unknown };

export type SupabaseTownsApi = {
  from(table: 'place_townsfolk'): {
    select(columns: 'data'): {
      eq(
        column: 'campaign_id',
        value: string,
      ): Reply<{ data: unknown }[]> & {
        eq(column: 'place_id', value: string): { maybeSingle(): Reply<{ data: unknown }> };
      };
    };
    select(columns: 'campaign_id, place_id, data'): Reply<TownRow[]>;
    upsert(row: { campaign_id: string; place_id: string; data: Town }): Reply<unknown>;
  };
  rpc(fn: 'board_town', args: { p_board: string }): Reply<unknown>;
};

const readBoardTown = reader<BoardTown>(
  fields({
    people: list(fields({ id: string, portrait: nullable(string), lines: list(string) })),
    talks: list(list(fields({ who: string, text: string }))),
  }),
);

function errorOf(error: unknown): TownError {
  if (error instanceof TypeError) return 'network';
  const code = isObject(error) ? error.code : undefined;
  if (code === '42501') return 'forbidden';
  return code === '23514' ? 'invalid' : 'unknown';
}

async function answer<T, V>(
  asked: () => Reply<T>,
  read: (data: T | null) => V,
): Promise<TownResult<V>> {
  try {
    const { data, error } = await asked();
    return error ? { ok: false, error: errorOf(error) } : { ok: true, value: read(data) };
  } catch (error) {
    return { ok: false, error: errorOf(error) };
  }
}

/** The people of the places in the database, whose policies let in only the game master of the campaign. */
export function createSupabaseTowns(api: SupabaseTownsApi): TownGateway {
  const table = () => api.from('place_townsfolk');
  return {
    load: (campaignId, placeId) =>
      answer(
        () =>
          table()
            .select('data')
            .eq('campaign_id', campaignId)
            .eq('place_id', placeId)
            .maybeSingle(),
        (row) => parseTown(row?.data),
      ),
    save: (campaignId, placeId, town) =>
      answer(
        () => table().upsert({ campaign_id: campaignId, place_id: placeId, data: town }),
        () => null,
      ),
    everybody: (campaignId) =>
      answer(
        () => table().select('data').eq('campaign_id', campaignId),
        (rows) => rows?.flatMap((row) => parseTown(row.data)?.people ?? []) ?? [],
      ),
    onBoard: (boardId) =>
      answer(
        () => api.rpc('board_town', { p_board: boardId }),
        (data) => readBoardTown(data) ?? QUIET_TOWN,
      ),
    exportMine: () =>
      answer(
        () => table().select('campaign_id, place_id, data'),
        (all) =>
          (all ?? []).map(
            (row): ExportedTown => ({
              campaignId: row.campaign_id,
              placeId: row.place_id,
              town: row.data,
            }),
          ),
      ),
  };
}
