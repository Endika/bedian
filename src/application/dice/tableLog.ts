import { TABLE_LOG_LIMIT } from './DiceGateway';
import type { RollMessage } from './RollMessage';

/** A roll only its roller may know about: someone else's `self` roll is not part of the table's log. */
const belongsInLog = (roll: RollMessage, userId: string) =>
  roll.visibility !== 'self' || roll.actorId === userId;

/**
 * The log of a table, newest first: what this person already holds and what the server just
 * listed. The listed row wins, so a roll a gm revealed replaces its sealed card.
 */
export function mergeTableLog(
  held: readonly RollMessage[],
  listed: readonly RollMessage[],
  userId: string,
): RollMessage[] {
  const byId = new Map<string, RollMessage>();
  for (const roll of [...held, ...listed]) {
    if (belongsInLog(roll, userId)) byId.set(roll.id, roll);
  }
  return [...byId.values()]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, TABLE_LOG_LIMIT);
}

/** Whether this person may read the secret of a sealed roll: a gm reads gm rolls, a roller their own self rolls. */
export const mayReadSecret = (roll: RollMessage, userId: string, isGm: boolean) =>
  roll.result === null && (roll.visibility === 'gm' ? isGm : roll.actorId === userId);

/**
 * The rolls of others that this screen has not listed before, oldest first: the ones to throw (or
 * to log, when they cannot be thrown). Rolls made with real dice have no die to throw, and a person
 * sees their own rolls as they make them.
 */
export function unseenRolls(
  seen: ReadonlySet<string>,
  listed: readonly RollMessage[],
  userId: string,
): RollMessage[] {
  return listed
    .filter((roll) => !seen.has(roll.id) && roll.actorId !== userId && roll.source !== 'physical')
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
}
