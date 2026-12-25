// Generated from src/server/combat/foesInSight.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { isUp } from './standing.ts';

/** A foe held by any of these is out of the fight until somebody says otherwise: a prisoner, or one asleep. */
const OUT_OF_THE_FIGHT: readonly string[] = [
  'grappled',
  'incapacitated',
  'paralyzed',
  'petrified',
  'restrained',
  'stunned',
  'unconscious',
];

/** Whether a token is a foe on its feet, free to fight, that the party sees. */
export const isFoeInSight = (token: BoardToken): boolean =>
  token.side === 'foe' &&
  token.copyOf === null &&
  token.visibleToParty &&
  !token.hidden &&
  isUp(token) &&
  !token.conditions.some((id) => OUT_OF_THE_FIGHT.includes(id));

/** The foes in sight that are not among `named`: nobody watches a fight from three steps away. */
export const foesInSight = (tokens: readonly BoardToken[], named: readonly string[]): string[] =>
  tokens.filter((token) => isFoeInSight(token) && !named.includes(token.id)).map(({ id }) => id);
