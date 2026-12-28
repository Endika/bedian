// Generated from src/server/board/trapFinish.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Sha256 } from '../../domain/dice/commitment.ts';
import type { EffectReply } from '../combat/effectHandler.ts';
import type { EffectRequest, EffectResult } from '../combat/effectPlan.ts';
import type { EventActor } from '../gamelog/ports.ts';
import type { LoadedBoard, TrapState, TrapStates } from './ports.ts';
import { trapEffect } from './trapPlay.ts';

export type TrapDeps = {
  states: TrapStates;
  authorOf(campaignId: string): Promise<EventActor>;
  /** Once under `key`. */
  effect(
    campaignId: string,
    actor: EventActor,
    key: string,
    request: EffectRequest,
  ): Promise<EffectReply>;
  sha256: Sha256;
};

export type Pending = { zoneId: string; tokenId: string | null; key: string };

export const pendingOf = ({ zoneId, pendingTokenId, pendingKey }: TrapState): Pending[] =>
  pendingKey === null ? [] : [{ zoneId, tokenId: pendingTokenId, key: pendingKey }];

/** Errors a retry does not mend: the trap is let go. */
const FINAL_EFFECT_ERRORS: readonly string[] = [
  'token_not_found',
  'invalid_target',
  'unknown_condition',
  'invalid_save',
  'no_change',
];

/** What each effect did, by its key. */
export type TrapFinisher = (
  board: LoadedBoard,
  pending: readonly Pending[],
) => Promise<ReadonlyMap<string, EffectResult>>;

/** A failed write waits for the next party move or the game master. */
export function createTrapFinisher({ states, authorOf, effect }: TrapDeps): TrapFinisher {
  return async (board, pending) => {
    const did = new Map<string, EffectResult>();
    if (pending.length === 0) return did;
    const actor = await authorOf(board.campaignId);
    for (const { zoneId, tokenId, key } of pending) {
      const zone = board.map.zones.find(({ id }) => id === zoneId);
      if (zone?.trap && tokenId !== null) {
        const request = trapEffect(board.map, tokenId, zone, zone.trap);
        const reply = await effect(board.campaignId, actor, key, request).catch(() => undefined);
        if (reply?.ok) did.set(key, reply.result);
        else if (!reply || !FINAL_EFFECT_ERRORS.includes(reply.error)) continue;
      }
      await states.settle(board.id, zoneId, key).catch(() => undefined);
    }
    return did;
  };
}
