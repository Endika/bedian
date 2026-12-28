// Generated from src/infrastructure/supabase/serverBoardCreator.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { encodeFog } from '../../application/board/fogCodec.ts';
import {
  boolean,
  integer,
  readOrNull,
  shape,
  string,
  withOptional,
} from '../../domain/shared/schema.ts';
import type { BoardCreator, CreateResult } from '../../server/board/ports.ts';
import { type MapArgs, mapArgs, type Reply } from './boardReply.ts';
import { type TokenWrite, toTokenRow } from './tokenRow.ts';

const CREATE_FAILURES = new Map<string | undefined, 'limit' | 'not_found'>([
  ['54000', 'limit'],
  ['23503', 'not_found'],
]);

const createdBoard = withOptional(shape({ id: string, version: integer }), { reused: boolean });

/** Bypasses RLS: only build it inside an Edge Function, never in the browser bundle. */
export type ServerBoardCreatorApi = {
  rpc(
    fn: 'board_create_once',
    args: MapArgs & {
      p_campaign_id: string;
      p_name: string;
      p_background_asset_id: string | null;
      p_tokens: readonly TokenWrite[];
      p_explored: string;
      p_source_map_id: string;
    },
  ): Reply<unknown>;
};

export function createServerBoardCreator(api: ServerBoardCreatorApi): BoardCreator {
  return {
    async create({
      campaignId,
      name,
      whole,
      shown,
      tokens,
      explored,
      sourceMapId,
    }): Promise<CreateResult> {
      const { data, error } = await api.rpc('board_create_once', {
        p_campaign_id: campaignId,
        p_name: name,
        ...mapArgs(whole, shown),
        p_background_asset_id: whole.background?.assetId ?? null,
        p_tokens: tokens.map(toTokenRow),
        p_explored: encodeFog(explored),
        p_source_map_id: sourceMapId,
      });
      const created = error ? null : readOrNull(createdBoard, data);
      if (!created) return { ok: false, error: CREATE_FAILURES.get(error?.code) ?? 'unavailable' };
      const { id: boardId, ...made } = created;
      return { ok: true, boardId, ...made };
    },
  };
}
