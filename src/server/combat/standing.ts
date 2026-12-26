import type { BoardToken } from '../../domain/board/BoardToken';
import { SURRENDERED } from '../../domain/board/tokenConditions';
import { statusOf } from '../../domain/board/vitalStatus';
import type { Vital } from '../../domain/mechanics/CombatPolicy';

/** A character's temporary hit points are on its sheet, not the token. */
export const vitalOf = (token: BoardToken, temporaryHitPoints = 0): Vital => ({
  hitPoints: token.hpCurrent ?? 0,
  temporaryHitPoints,
  deathSuccesses: token.deathSaves.successes,
  deathFailures: token.deathSaves.failures,
  status: statusOf(token),
});

/** A surrendered foe cannot fight. */
export const isUp = (token: BoardToken): boolean =>
  statusOf(token) === 'up' && !(token.side === 'foe' && token.conditions.includes(SURRENDERED));

/** The only creature that rolls death saves. */
export const isDying = (token: BoardToken): token is BoardToken & { characterId: string } =>
  statusOf(token) === 'dying';
