// Generated from src/server/combat/reactors.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { allegianceOf, type BoardToken } from '../../domain/board/BoardToken.ts';
import type { CombatPolicy, Departure } from '../../domain/mechanics/CombatPolicy.ts';
import type { CombatantRow, Fighter, FighterAttack } from './ports.ts';
import { isUp } from './standing.ts';

/** Whether `other` is a creature that could react to `walker` walking: on its feet, hostile, and a creature and not scenery or a copy. */
export const mayReactTo = (walker: BoardToken, other: BoardToken): boolean =>
  other.copyOf === null &&
  other.side !== 'ambient' &&
  allegianceOf(other.side) !== allegianceOf(walker.side) &&
  isUp(other);

type Reaching = FighterAttack & { reachFeet: number };

/** The attack a creature makes when it reacts: the first of its melee attacks, which is what its reach is. */
export const reactionAttack = (fighter: Fighter): Reaching | undefined =>
  fighter.attacks?.find((attack): attack is Reaching => attack.reachFeet !== null);

/** A walk that goes from the edge of a reach to a foot beyond it, which every creature that may react to a walk is asked about. */
const leaving = (reachFeet: number): Departure => ({
  feetBefore: reachFeet,
  feetAfter: reachFeet + 1,
  disengaged: false,
  walking: true,
});

/** A creature that would attack whoever walks out of its reach, and how far it reaches. */
export type Threat = { tokenId: string; reachFeet: number };

/**
 * The creatures that could attack `walker` when it walks out of their reach, whenever it did: the rules of the
 * profile say who may react to a walk, so they are asked about one that leaves, and the path decides the rest.
 * What a creature that did not see the walker would do is not known here, and is left to the walk itself.
 */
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
