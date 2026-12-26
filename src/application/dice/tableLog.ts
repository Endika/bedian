import { TABLE_LOG_LIMIT } from './DiceGateway';
import type { RollMessage } from './RollMessage';

/** Someone else's `self` roll is not part of the table's log. */
const belongsInLog = (roll: RollMessage, userId: string) =>
  roll.visibility !== 'self' || roll.actorId === userId;

/** Newest first. The listed row wins, so a revealed roll replaces its sealed card. */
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

/** A gm reads gm rolls, a roller their own self rolls. */
export const mayReadSecret = (roll: RollMessage, userId: string, isGm: boolean) =>
  roll.result === null && (roll.visibility === 'gm' ? isGm : roll.actorId === userId);

/** Oldest first. Real dice have no die to throw. */
export function unseenRolls(
  seen: ReadonlySet<string>,
  listed: readonly RollMessage[],
): RollMessage[] {
  return listed
    .filter((roll) => !seen.has(roll.id) && roll.source !== 'physical')
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
}
