// Generated from src/server/combat/boardTurns.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { ByProfile } from '../ByProfile.ts';
import type { CombatTurns } from '../board/ports.ts';
import type { CombatStore } from './ports.ts';
import { isUp } from './standing.ts';

export type BoardTurnsDeps = {
  combats: CombatStore;
  combatFor: ByProfile<CombatPolicy>;
};

/** Speed again per Dash, less what was walked; none for a creature not on its feet. */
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
