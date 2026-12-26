// Generated from src/server/combat/healing.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { SheetChange, TokenChange } from './ports.ts';
import { vitalOf } from './standing.ts';

export type Healed = {
  change: TokenChange;
  sheet: SheetChange | null;
  gained: number;
};

/** A downed character wakes and stops rolling death saves. */
export function healed(policy: CombatPolicy, token: BoardToken, amount: number): Healed {
  const before = vitalOf(token);
  const { hitPoints } = policy.onHeal(before, amount, token.hpMax as number);
  const wakes = before.status !== 'up' && token.characterId !== null && hitPoints > 0;
  return {
    change: {
      id: token.id,
      hpCurrent: hitPoints,
      ...(wakes
        ? {
            deathSuccesses: 0,
            deathFailures: 0,
            stable: false,
            conditions: token.conditions.filter((id) => id !== 'unconscious'),
          }
        : {}),
    },
    sheet:
      token.characterId === null ? null : { characterId: token.characterId, current: hitPoints },
    gained: hitPoints - before.hitPoints,
  };
}
