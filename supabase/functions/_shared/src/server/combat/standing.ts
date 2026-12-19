// Generated from src/server/combat/standing.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { statusOf } from '../../domain/board/vitalStatus.ts';
import type { Vital } from '../../domain/mechanics/CombatPolicy.ts';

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
