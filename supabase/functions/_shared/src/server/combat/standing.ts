// Generated from src/server/combat/standing.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { SURRENDERED } from '../../domain/board/tokenConditions.ts';
import { statusOf } from '../../domain/board/vitalStatus.ts';
import type { Vital } from '../../domain/mechanics/CombatPolicy.ts';

/** The token as the combat rules read its life; the temporary hit points of a character are on its sheet, not on the token. */
export const vitalOf = (token: BoardToken, temporaryHitPoints = 0): Vital => ({
  hitPoints: token.hpCurrent ?? 0,
  temporaryHitPoints,
  deathSuccesses: token.deathSaves.successes,
  deathFailures: token.deathSaves.failures,
  status: statusOf(token),
});

/** Whether a token may fight: on its feet, and no foe that has surrendered. */
export const isUp = (token: BoardToken): boolean =>
  statusOf(token) === 'up' && !(token.side === 'foe' && token.conditions.includes(SURRENDERED));

/** A character that is at 0 hit points and has not been stabilised: the only creature that rolls death saves. */
export const isDying = (token: BoardToken): token is BoardToken & { characterId: string } =>
  statusOf(token) === 'dying';
