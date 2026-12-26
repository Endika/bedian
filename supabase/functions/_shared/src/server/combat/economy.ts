// Generated from src/server/combat/economy.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { TurnAllowance } from '../../domain/mechanics/CombatPolicy.ts';
import type { Economy } from './actBody.ts';
import type { CombatantRow, SpentChange } from './ports.ts';

/** The Attack action allows several attacks; bonus action and reaction are one each. */
export function leftOf(
  economy: Economy | 'none',
  row: CombatantRow,
  allowance: TurnAllowance,
): 'ok' | 'cannot_act' | 'nothing_left' {
  if (!(economy === 'reaction' ? allowance.canReact : allowance.canAct)) return 'cannot_act';
  const free = {
    action: row.attacksMade > 0 ? row.attacksMade < allowance.attacksPerAction : !row.actionUsed,
    bonus: !row.bonusUsed,
    reaction: !row.reactionUsed,
    none: true,
  }[economy];
  return free ? 'ok' : 'nothing_left';
}

export const spentOn = (economy: Economy | 'none', tokenId: string): SpentChange =>
  ({
    action: { tokenId, attacksMade: 1, actionUsed: true },
    bonus: { tokenId, bonusUsed: true },
    reaction: { tokenId, reactionUsed: true },
    none: { tokenId },
  })[economy];

export const spentWhole = (economy: Economy, tokenId: string): SpentChange =>
  ({
    action: { tokenId, actionUsed: true },
    bonus: { tokenId, bonusUsed: true },
    reaction: { tokenId, reactionUsed: true },
  })[economy];
