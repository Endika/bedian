// Generated from src/server/combat/initiative.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { CombatRoll } from './combatRoller.ts';
import type { Controller } from './ports.ts';

/** `seatId` is set for a companion. */
export type Playing = { controller: Controller; seatId: string | null };

/** One creature, or identical ones the game master plays. */
export type Group = Playing & {
  /** First by id. */
  lead: BoardToken;
  tokens: BoardToken[];
  surprised: boolean;
};

/** A disguised one rolls alone, as its place among its kind would give it away. */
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

/** Positions from 1; on a tie the profile decides and `tiebreak` draws what it leaves to chance. */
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
