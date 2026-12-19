// Generated from src/server/combat/standing.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { DEATH_SAVE_LIMIT } from '../../domain/board/tokenConditions.ts';
import type { Vital, VitalStatus } from '../../domain/mechanics/CombatPolicy.ts';

/**
 * How a token stands. A character at 0 hit points is dying until it is stable or has failed three death
 * saves, which is dead; anything else at 0 is down. A token that counts no hit points is up.
 */
export function statusOf(token: BoardToken): VitalStatus {
  const hp = token.hpCurrent;
  if (token.characterId !== null && token.deathSaves.failures >= DEATH_SAVE_LIMIT) return 'dead';
  if (hp === null || hp > 0) return 'up';
  if (token.characterId === null) return 'down';
  return token.deathSaves.stable ? 'stable' : 'dying';
}

/** The token as the combat rules read its life; the temporary hit points of a character are on its sheet, not on the token. */
export const vitalOf = (token: BoardToken, temporaryHitPoints = 0): Vital => ({
  hitPoints: token.hpCurrent ?? 0,
  temporaryHitPoints,
  deathSuccesses: token.deathSaves.successes,
  deathFailures: token.deathSaves.failures,
  status: statusOf(token),
});

export const isUp = (token: BoardToken): boolean => statusOf(token) === 'up';

/** A character that is at 0 hit points and has not been stabilised: the only creature that rolls death saves. */
export const isDying = (token: BoardToken): token is BoardToken & { characterId: string } =>
  statusOf(token) === 'dying';
