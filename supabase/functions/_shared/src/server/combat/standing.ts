// Generated from src/server/combat/standing.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { SURRENDERED } from '../../domain/board/tokenConditions.ts';
import { statusOf } from '../../domain/board/vitalStatus.ts';
import type { Vital } from '../../domain/mechanics/CombatPolicy.ts';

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
