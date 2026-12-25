import {
  createServerBoardStore,
  type ServerBoardApi,
} from '../infrastructure/supabase/serverBoardStore';
import {
  createServerTrapAuthors,
  createServerTrapStates,
  type ServerTrapApi,
} from '../infrastructure/supabase/serverTrapStates';
import { createFoundReader, type FoundReader } from '../server/board/aiFound';
import { createRoomsReader, type RoomsReader } from '../server/board/aiRooms';
import type { TrapDeps } from '../server/board/trapFinish';
import { createEffectCore, type EffectDeps } from '../server/combat/effectHandler';

/** What an AI is told of what the party found on a board, wired the same way wherever the scenes are read. */
export function composeFoundReader(admin: ServerBoardApi & ServerTrapApi): FoundReader {
  return createFoundReader({
    store: createServerBoardStore(admin),
    traps: createServerTrapStates(admin),
  });
}

/** The names of the rooms of a board, for the game master of the AI alone. */
export const composeRoomsReader = (admin: ServerBoardApi): RoomsReader =>
  createRoomsReader(createServerBoardStore(admin));

/**
 * What a walk meets of the traps of a board, wired the same way wherever a token walks: the state of the traps in the
 * service-role client, who signs their lines, and the effect that goes off with them, written as a combat writes
 * whatever happens to a creature.
 */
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
