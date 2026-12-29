// Generated from src/server/combat/lostHold.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { distanceFeet } from '../../domain/board/distance.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { LoadedBoard } from '../board/ports.ts';
import { effectLines } from './combatLog.ts';
import { ATTEMPTS, type Hit, type LastingDeps } from './lastingEffects.ts';
import type { Fighter } from './ports.ts';
import { mayReactTo, reactionAttack } from './reactors.ts';
import type { FlowContext, State } from './turnFlow.ts';
import { idsFromKey } from './uuidFromKey.ts';

export const GRAPPLED = 'grappled';
const ARM_FEET = 5;

/** Whether a rival that can act still has it within reach: nobody writes down who holds whom. */
function isHeld(
  policy: CombatPolicy,
  board: LoadedBoard,
  held: BoardToken,
  fighters: ReadonlyMap<string, Fighter>,
): boolean {
  return board.tokens.some((other) => {
    if (!mayReactTo(held, other)) return false;
    const fighter = fighters.get(other.id) as Fighter;
    const { canAct } = policy.allowance(
      // Stryker disable next-line ObjectLiteral: equivalent, whether it can act hangs on its conditions alone
      { speedFeet: other.speedFeet, attacksPerAction: 1 },
      // Stryker disable next-line BooleanLiteral: equivalent, who dodges can act
      { conditions: other.conditions, exhaustion: other.exhaustion, dodging: false },
    );
    const reach = Math.max(ARM_FEET, reactionAttack(fighter)?.reachFeet ?? 0);
    return canAct && distanceFeet(board.map, held, other) <= reach;
  });
}

/** As its turn begins, a creature that nobody holds any more is free. */
export function createLostHold({
  store,
  combats,
  fighters,
  sha256,
}: Pick<LastingDeps, 'store' | 'combats' | 'fighters' | 'sha256'>) {
  return async (ctx: FlowContext, combat: State['combat'], tokenId: string): Promise<Hit> => {
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const board = await store.load(combat.boardId);
      if (!board) return 'none';
      const held = board.tokens.find(({ id }) => id === tokenId);
      if (!held?.conditions.includes(GRAPPLED)) return 'none';
      if (isHeld(ctx.policy, board, held, await fighters.of(board, board.tokens))) return 'none';
      const ids = idsFromKey(sha256, `lost-hold:${combat.id}:${combat.round}:${tokenId}`);
      const requestKey = await ids();
      const effect = { what: 'condition_off', conditionId: GRAPPLED } as const;
      const applied = await combats.apply({
        combatId: combat.id,
        round: combat.round,
        position: combat.position,
        requestKey,
        boardId: board.id,
        boardVersion: board.version,
        tokens: [{ id: tokenId, conditions: held.conditions.filter((id) => id !== GRAPPLED) }],
        sheets: [],
        spent: [],
        events: await effectLines(ctx.actor, effect, held, null, ids),
      });
      if (applied.applied || applied.reason === 'replayed') return 'done';
      if (applied.reason === 'turn_moved') return 'moved';
    }
    return 'unavailable';
  };
}
