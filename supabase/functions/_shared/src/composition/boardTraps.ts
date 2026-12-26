// Generated from src/composition/boardTraps.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  createServerBoardStore,
  type ServerBoardApi,
} from '../infrastructure/supabase/serverBoardStore.ts';
import {
  createServerTrapAuthors,
  createServerTrapStates,
  type ServerTrapApi,
} from '../infrastructure/supabase/serverTrapStates.ts';
import { createFoundReader, type FoundReader } from '../server/board/aiFound.ts';
import { createRoomsReader, type RoomsReader } from '../server/board/aiRooms.ts';
import type { TrapDeps } from '../server/board/trapFinish.ts';
import { createEffectCore, type EffectDeps } from '../server/combat/effectHandler.ts';

export function composeFoundReader(admin: ServerBoardApi & ServerTrapApi): FoundReader {
  return createFoundReader({
    store: createServerBoardStore(admin),
    traps: createServerTrapStates(admin),
  });
}

/** For the AI game master only. */
export const composeRoomsReader = (admin: ServerBoardApi): RoomsReader =>
  createRoomsReader(createServerBoardStore(admin));

export function composeTraps(api: ServerTrapApi, effects: EffectDeps): TrapDeps {
  const effect = createEffectCore(effects);
  return {
    states: createServerTrapStates(api),
    authorOf: createServerTrapAuthors(api),
    effect: async (campaignId, actor, key, request) => {
      const campaign = await effects.combats.campaignOf(campaignId);
      return campaign
        ? effect(actor, campaign, campaignId, key, request)
        : { ok: false, error: 'unavailable' };
    },
    sha256: effects.sha256,
  };
}
