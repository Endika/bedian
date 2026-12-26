// Generated from src/server/combat/damage.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { DEATH_SAVE_LIMIT, RAGING } from '../../domain/board/tokenConditions.ts';
import { statusOf } from '../../domain/board/vitalStatus.ts';
import { RELENTLESS_ENDURANCE } from '../../domain/character/ClassFeatures.ts';
import type { CombatPolicy, Defences, VitalStatus } from '../../domain/mechanics/CombatPolicy.ts';
import type { Fighter, SheetChange, TokenChange } from './ports.ts';
import { vitalOf } from './standing.ts';

/** Only a creature that was up falls. */
export type Fall = 'down' | 'dying' | 'dead';

export type Hurt = {
  token: TokenChange;
  sheet: SheetChange | null;
  fell: Fall | null;
  fainted: boolean;
  /** It would have dropped, but its species kept it at 1. */
  endured?: true;
};

const FALLS: Readonly<Partial<Record<VitalStatus, Fall>>> = {
  down: 'down',
  dying: 'dying',
  dead: 'dead',
};

/** A character falls unconscious unless it endures; damage at 0 costs a death save. */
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

/** After defences. */
export const lostBy = (
  policy: CombatPolicy,
  { defences = NO_DEFENCES }: Fighter,
  damageTypeId: string,
  total: number,
): number => policy.afterDefences(total, damageTypeId, defences);

/** Null when it does none or the token counts no hit points. */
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
