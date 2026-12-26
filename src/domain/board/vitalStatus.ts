import type { VitalStatus } from '../mechanics/CombatPolicy';
import type { BoardToken } from './BoardToken';
import { DEATH_SAVE_LIMIT } from './tokenConditions';

/**
 * A character at 0 hit points is dying until stable, or dead after three failed death saves;
 * anything else at 0 is down. A token that counts no hit points is up.
 */
export function statusOf(token: BoardToken): VitalStatus {
  const hp = token.hpCurrent;
  if (token.characterId !== null && token.deathSaves.failures >= DEATH_SAVE_LIMIT) return 'dead';
  if (hp === null || hp > 0) return 'up';
  if (token.characterId === null) return 'down';
  return token.deathSaves.stable ? 'stable' : 'dying';
}

/** A dying one still rolls its death saves in the combat. */
export const canFight = (token: BoardToken): boolean => !['down', 'dead'].includes(statusOf(token));
