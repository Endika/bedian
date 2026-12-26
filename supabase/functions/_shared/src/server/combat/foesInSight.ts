// Generated from src/server/combat/foesInSight.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { isUp } from './standing.ts';

const HELPLESS: readonly string[] = [
  'incapacitated',
  'paralyzed',
  'petrified',
  'stunned',
  'unconscious',
];

/** These take a foe out of the fight, like a prisoner or a sleeper. */
const OUT_OF_THE_FIGHT: readonly string[] = [...HELPLESS, 'grappled', 'restrained'];

export const isHelpless = ({ conditions }: BoardToken): boolean =>
  conditions.some((id) => HELPLESS.includes(id));

export const isFoeInSight = (token: BoardToken): boolean =>
  token.side === 'foe' &&
  token.copyOf === null &&
  token.visibleToParty &&
  !token.hidden &&
  isUp(token) &&
  !token.conditions.some((id) => OUT_OF_THE_FIGHT.includes(id));

/** Those not in `named` fight too: nobody watches a fight from three steps away. */
export const foesInSight = (
  tokens: readonly BoardToken[],
  named: readonly (string | null)[],
): string[] =>
  tokens.filter((token) => isFoeInSight(token) && !named.includes(token.id)).map(({ id }) => id);
