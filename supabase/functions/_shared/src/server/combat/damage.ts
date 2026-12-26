// Generated from src/server/combat/damage.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { DEATH_SAVE_LIMIT, RAGING } from '../../domain/board/tokenConditions.ts';
import { statusOf } from '../../domain/board/vitalStatus.ts';
import { RELENTLESS_ENDURANCE } from '../../domain/character/ClassFeatures.ts';
import type { CombatPolicy, Defences, VitalStatus } from '../../domain/mechanics/CombatPolicy.ts';
import type { Fighter, SheetChange, TokenChange } from './ports.ts';
import { vitalOf } from './standing.ts';

/** What a creature is left in after the damage, which only a creature that was up falls to. */
export type Fall = 'down' | 'dying' | 'dead';

export type Hurt = {
  token: TokenChange;
  /** The sheet that holds the hit points, for the token of a character. */
  sheet: SheetChange | null;
  fell: Fall | null;
  /** Whether a character that was on its feet is now unconscious. */
  fainted: boolean;
  /** Set when it would have dropped and its species kept it at 1. */
  endured?: true;
};

const FALLS: Readonly<Partial<Record<VitalStatus, Fall>>> = {
  down: 'down',
  dying: 'dying',
  dead: 'dead',
};

/**
 * What `amount` of damage does to a token that counts hit points: temporary points first, then the rest, and for a
 * character the death saves it fails or the death it dies of. Hit points are kept on the sheet for a character and
 * on the token for any other creature, and the token of a character keeps a copy. A character that drops from its feet
 * is unconscious, unless it endures and is left at 1; a creature that was already at 0 falls no further, but a character
 * still fails a death save.
 */
export function hurt(
  policy: CombatPolicy,
  token: BoardToken,
  amount: number,
  options: { crit: boolean; temporaryHitPoints: number; endures?: boolean | undefined },
): Hurt {
  const before = vitalOf(token, options.temporaryHitPoints);
  const isCharacter = token.characterId !== null;
  const after = policy.onDamage(before, amount, {
    crit: options.crit,
    isCharacter,
    maxHitPoints: token.hpMax as number,
  });
  const wasUp = statusOf(token) === 'up';
  const fell = wasUp || after.status === 'dead' ? (FALLS[after.status] ?? null) : null;
  if (options.endures && fell === 'dying') {
    return {
      token: { id: token.id, hpCurrent: 1, blows: [amount] },
      sheet: {
        characterId: token.characterId as string,
        current: 1,
        temporary: 0,
        use: { counterId: RELENTLESS_ENDURANCE, max: 1 },
      },
      fell: null,
      fainted: false,
      endured: true,
    };
  }
  const change: TokenChange = { id: token.id, hpCurrent: after.hitPoints, blows: [amount] };
  if (!isCharacter) return { token: change, sheet: null, fell, fainted: false };
  const fainted =
    wasUp &&
    (after.status === 'dying' || after.status === 'dead') &&
    !token.conditions.includes('unconscious');
  return {
    token: {
      ...change,
      ...(after.status === 'up'
        ? {}
        : {
            deathSuccesses: after.deathSuccesses,
            deathFailures: after.status === 'dead' ? DEATH_SAVE_LIMIT : after.deathFailures,
            stable: after.status === 'stable',
          }),
      ...(fainted
        ? { conditions: [...token.conditions.filter((id) => id !== RAGING), 'unconscious'] }
        : {}),
    },
    sheet: {
      characterId: token.characterId as string,
      current: after.hitPoints,
      temporary: after.temporaryHitPoints,
    },
    fell,
    fainted,
  };
}

const NO_DEFENCES: Defences = { immunities: [], resistances: [], vulnerabilities: [] };

/** What `fighter` loses of `total` damage of a type once its defences have told. */
export const lostBy = (
  policy: CombatPolicy,
  { defences = NO_DEFENCES }: Fighter,
  damageTypeId: string,
  total: number,
): number => policy.afterDefences(total, damageTypeId, defences);

/** What `amount` of damage does to the token of `fighter`, or null when it does none or the token counts no hit points. */
export const harmTo = (
  policy: CombatPolicy,
  token: BoardToken,
  { temporaryHitPoints = 0, endures }: Fighter,
  amount: number,
  crit = false,
): Hurt | null =>
  amount > 0 && token.hpCurrent !== null
    ? hurt(policy, token, amount, { crit, temporaryHitPoints, endures })
    : null;
