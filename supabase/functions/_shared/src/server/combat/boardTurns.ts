// Generated from src/server/combat/boardTurns.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { CombatTurns } from '../board/ports.ts';
import type { CombatStore } from './ports.ts';
import { isUp } from './standing.ts';

export type BoardTurnsDeps = {
  combats: CombatStore;
  /** How a rule profile plays a fight, or null for a profile this server does not know. */
  combatFor(profileId: string): CombatPolicy | null;
};

/**
 * Where a token stands in the combat of its board, for a move: what it has left to walk is what the rules give
 * its turn (speed, and as much again for each Dash) less what it has walked. A creature that is not on its feet
 * has none.
 */
export function createCombatTurns({ combats, combatFor }: BoardTurnsDeps): CombatTurns {
  return {
    async standing(board, token) {
      const combat = await combats.current(board.campaignId);
      if (!combat || combat.boardId !== board.id) return { kind: 'none' };
      const row = combat.combatants.find(({ tokenId }) => tokenId === token.id);
      if (!row) return { kind: 'outside' };
      if (row.position !== combat.position) return { kind: 'waiting' };
      const policy = combatFor(board.profileId);
      if (!policy) return { kind: 'unavailable' };
      const allowance = policy.allowance(
        { speedFeet: token.speedFeet, attacksPerAction: 1 },
        { conditions: token.conditions, exhaustion: token.exhaustion, dodging: row.dodging },
      );
      const walkable = allowance.movementFeet + row.dashes * allowance.dashFeet - row.movedFeet;
      return {
        kind: 'turn',
        combatId: combat.id,
        round: combat.round,
        position: combat.position,
        remainingFeet: isUp(token) ? Math.max(0, walkable) : 0,
        prone: token.conditions.includes('prone'),
      };
    },
  };
}
