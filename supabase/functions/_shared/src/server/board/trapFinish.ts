// Generated from src/server/board/trapFinish.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Sha256 } from '../../domain/dice/commitment.ts';
import type { EffectReply } from '../combat/effectHandler.ts';
import type { EffectRequest } from '../combat/effectPlan.ts';
import type { EventActor } from '../gamelog/ports.ts';
import type { LoadedBoard, TrapState, TrapStates } from './ports.ts';
import { trapEffect } from './trapPlay.ts';

/** What a token of the party meets as it walks of the zones that go off or warn when somebody goes into them. */
export type TrapDeps = {
  states: TrapStates;
  /** Who signs what a trap writes in a campaign. */
  authorOf(campaignId: string): Promise<EventActor>;
  /** Works out and writes `request` as `actor`, once under `key`. */
  effect(
    campaignId: string,
    actor: EventActor,
    key: string,
    request: EffectRequest,
  ): Promise<EffectReply>;
  sha256: Sha256;
};

/** The effect of a trap that is still to be written: whose it is, and the key it is written under. */
export type Pending = { zoneId: string; tokenId: string | null; key: string };

export const pendingOf = ({ zoneId, pendingTokenId, pendingKey }: TrapState): Pending[] =>
  pendingKey === null ? [] : [{ zoneId, tokenId: pendingTokenId, key: pendingKey }];

/** The errors of an effect that trying again does not mend: the trap is let go, with nothing more to do. */
const FINAL_EFFECT_ERRORS: readonly string[] = [
  'token_not_found',
  'invalid_target',
  'unknown_condition',
  'invalid_save',
  'no_change',
];

export type TrapFinisher = (board: LoadedBoard, pending: readonly Pending[]) => Promise<void>;

/**
 * Finishes the effects of the traps that went off and were not worked out, one after the other: each is written once
 * under its key and then let go. A trap whose zone no longer says what it does, or whose token is gone, has nothing
 * to finish and is let go as well. What fails to be written is left for the next move of the party, or the game master.
 */
export function createTrapFinisher({ states, authorOf, effect }: TrapDeps): TrapFinisher {
  return async (board, pending) => {
    const actor = await authorOf(board.campaignId);
    for (const { zoneId, tokenId, key } of pending) {
      const zone = board.map.zones.find(({ id }) => id === zoneId);
      const done =
        !zone?.trap || tokenId === null
          ? true
          : await effect(board.campaignId, actor, key, trapEffect(tokenId, zone, zone.trap))
              .then((reply) => reply.ok || FINAL_EFFECT_ERRORS.includes(reply.error))
              .catch(() => undefined);
      if (!done) continue;
      await states.settle(board.id, zoneId, key).catch(() => undefined);
    }
  };
}
