// Generated from src/domain/board/vitalStatus.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { VitalStatus } from '../mechanics/CombatPolicy.ts';
import type { BoardToken } from './BoardToken.ts';
import { DEATH_SAVE_LIMIT } from './tokenConditions.ts';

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

/** Whether a token may take part in a combat that starts: one that is dying still rolls its death saves in it. */
export const canFight = (token: BoardToken): boolean => !['down', 'dead'].includes(statusOf(token));
