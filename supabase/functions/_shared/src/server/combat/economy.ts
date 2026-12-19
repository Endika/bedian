// Generated from src/server/combat/economy.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { TurnAllowance } from '../../domain/mechanics/CombatPolicy.ts';
import type { Economy } from './actBody.ts';
import type { CombatantRow, SpentChange } from './ports.ts';

/**
 * Whether a creature may spend what it asks of its turn. The action is spent by the first attack of the Attack
 * action, and a creature goes on attacking with it until it has made the attacks the action allows; an action
 * spent on anything else leaves no attack. The bonus action and the reaction are one each.
 */
export function leftOf(
  economy: Economy,
  row: CombatantRow,
  allowance: TurnAllowance,
  /** Whether it takes the whole action, as anything but the attacks of the Attack action does. */
  whole = false,
): 'ok' | 'cannot_act' | 'nothing_left' {
  if (!(economy === 'reaction' ? allowance.canReact : allowance.canAct)) return 'cannot_act';
  const free = {
    action:
      row.attacksMade > 0 && !whole
        ? row.attacksMade < allowance.attacksPerAction
        : !row.actionUsed,
    bonus: !row.bonusUsed,
    reaction: !row.reactionUsed,
  }[economy];
  return free ? 'ok' : 'nothing_left';
}

/** What an attack made with the action, the bonus action or the reaction takes from the turn. */
export const spentOn = (economy: Economy, tokenId: string): SpentChange =>
  ({
    action: { tokenId, attacksMade: 1, actionUsed: true },
    bonus: { tokenId, bonusUsed: true },
    reaction: { tokenId, reactionUsed: true },
  })[economy];

/** What taking the whole action, the bonus action or the reaction for something other than an attack takes from the turn. */
export const spentWhole = (economy: Economy, tokenId: string): SpentChange =>
  ({
    action: { tokenId, actionUsed: true },
    bonus: { tokenId, bonusUsed: true },
    reaction: { tokenId, reactionUsed: true },
  })[economy];
