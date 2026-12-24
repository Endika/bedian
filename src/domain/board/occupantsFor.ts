import type { Allegiance } from '../mechanics/MovementPolicy';
import { allegianceOf, type BoardToken } from './BoardToken';
import { statusOf } from './vitalStatus';

/** Players are not told the hit points of a foe, only that it is down. */
const isFallen = (token: BoardToken): boolean =>
  token.hpState === 'down' || statusOf(token) !== 'up';

/** The side each token takes when a creature of `mover` walks through it: a fallen one holds nobody back. */
export const occupantsFor = (
  tokens: readonly BoardToken[],
  mover: Allegiance,
): ReadonlyMap<string, Allegiance> =>
  new Map(tokens.map((token) => [token.id, isFallen(token) ? mover : allegianceOf(token.side)]));
