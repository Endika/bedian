// Generated from src/server/combat/reactors.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { allegianceOf, type BoardToken } from '../../domain/board/BoardToken.ts';
import type { CombatPolicy, Departure } from '../../domain/mechanics/CombatPolicy.ts';
import type { CombatantRow, Fighter, FighterAttack } from './ports.ts';
import { isUp } from './standing.ts';

export const mayReactTo = (walker: BoardToken, other: BoardToken): boolean =>
  other.copyOf === null &&
  other.side !== 'ambient' &&
  allegianceOf(other.side) !== allegianceOf(walker.side) &&
  isUp(other);

type Reaching = FighterAttack & { reachFeet: number };

/** The first melee attack, which sets its reach. */
export const reactionAttack = (fighter: Fighter): Reaching | undefined =>
  fighter.attacks?.find((attack): attack is Reaching => attack.reachFeet !== null);

/** From the edge of a reach to a foot beyond it. */
const leaving = (reachFeet: number): Departure => ({
  feetBefore: reachFeet,
  feetAfter: reachFeet + 1,
  disengaged: false,
  walking: true,
});

export type Threat = { tokenId: string; reachFeet: number };

/** Whether the creature saw the walker is left to the walk itself. */
export function threatsTo(
  walker: BoardToken,
  walkerRow: CombatantRow,
  others: readonly { token: BoardToken; row: CombatantRow; fighter: Fighter }[],
  policy: CombatPolicy,
): Threat[] {
  if (walkerRow.disengaged) return [];
  return others.flatMap(({ token, row, fighter }) => {
    const attack = reactionAttack(fighter);
    if (!attack || !mayReactTo(walker, token)) return [];
    const reacts = policy.provokes(leaving(attack.reachFeet), {
      reachFeet: attack.reachFeet,
      allowance: policy.allowance(
        { speedFeet: token.speedFeet, attacksPerAction: fighter.attacksPerAction },
        { conditions: token.conditions, exhaustion: token.exhaustion, dodging: row.dodging },
      ),
      reactionUsed: row.reactionUsed,
      holding: row.holdReaction,
      seesMover: true,
    });
    return reacts ? [{ tokenId: token.id, reachFeet: attack.reachFeet }] : [];
  });
}
