// Generated from src/server/combat/initiative.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { CombatRoll } from './combatRoller.ts';
import type { Controller } from './ports.ts';

/** How a creature is played: by whom, and from which seat when a companion. */
export type Playing = { controller: Controller; seatId: string | null };

/** The creatures that roll initiative together: one, or several identical ones the game master plays. */
export type Group = Playing & {
  /** The first of them by id, which stands for the group. */
  lead: BoardToken;
  tokens: BoardToken[];
  surprised: boolean;
};

/**
 * Identical creatures (the same creature of the bestiary, on the same side, played by the game master, and
 * alike in being surprised or not) share one roll and one turn; everyone else is a group of one, and so is a
 * disguised creature, which its place among its own kind would give away. The groups come in the order of the
 * id of their first token, which is how the rolls are numbered.
 */
export function groupsOf(
  tokens: readonly BoardToken[],
  surprised: ReadonlySet<string>,
  playing: (token: BoardToken) => Playing,
): Group[] {
  const groups = new Map<string, Group>();
  for (const token of [...tokens].sort((a, b) => a.id.localeCompare(b.id))) {
    const { controller, seatId } = playing(token);
    const isSurprised = surprised.has(token.id);
    const identical = controller === 'gm' && token.monsterId !== null && token.cover === null;
    const key = identical ? `${token.monsterId}|${token.side}|${isSurprised}` : token.id;
    const group = groups.get(key);
    if (group) group.tokens.push(token);
    else {
      groups.set(key, { lead: token, tokens: [token], surprised: isSurprised, controller, seatId });
    }
  }
  return [...groups.values()];
}

export type RolledGroup = { group: Group; modifier: number; roll: CombatRoll };

/**
 * The order the rolls make: the slots from the highest, each with its position from 1 on. At a tie the rules of the
 * profile decide, and what they leave to chance is drawn by `tiebreak`.
 */
export function orderOf(
  policy: CombatPolicy,
  rolled: readonly RolledGroup[],
  tiebreak: () => number,
): { rolled: RolledGroup; position: number }[] {
  const entries = rolled.map((one) => ({
    rolled: one,
    ids: one.group.tokens.map(({ id }) => id),
    initiative: one.roll.total,
    modifier: one.modifier,
    side: one.group.lead.side === 'party' ? ('party' as const) : ('foe' as const),
    tiebreak: tiebreak(),
  }));
  return policy
    .order(entries)
    .map((entry, index) => ({ rolled: entry.rolled, position: index + 1 }));
}
