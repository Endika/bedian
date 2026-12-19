import type { BoardToken } from '../../domain/board/BoardToken';
import { statusOf } from '../../domain/board/vitalStatus';
import type { Vital } from '../../domain/mechanics/CombatPolicy';

/** The token as the combat rules read its life. */
export const vitalOf = (token: BoardToken): Vital => ({
  hitPoints: token.hpCurrent ?? 0,
  temporaryHitPoints: 0,
  deathSuccesses: token.deathSaves.successes,
  deathFailures: token.deathSaves.failures,
  status: statusOf(token),
});

export const isUp = (token: BoardToken): boolean => statusOf(token) === 'up';

/** A character that is at 0 hit points and has not been stabilised: the only creature that rolls death saves. */
export const isDying = (token: BoardToken): token is BoardToken & { characterId: string } =>
  statusOf(token) === 'dying';
