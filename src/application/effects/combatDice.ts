import { mainDie } from '../dice/dieScene';
import { isOpen, type RollMessage, type RollResult } from '../dice/RollMessage';
import { mayReadSecret } from '../dice/tableLog';
import type { GameEvent } from '../gamelog/GameEvent';
import { readable } from './scenes';

const SIDES = 20;

/** What the line of an attack tells of its die: whose it is and the number it landed on. */
export type DieClaim = { tokenId: string; natural: number };

/** An attack line that names a roll: whether it came while the person was looking, and the die it allows, if any. */
export type AttackClaim = { fresh: boolean; die: DieClaim | null };

/** What the lines this viewer may read say of the rolls of a fight. */
export type Claims = {
  attacks: ReadonlyMap<string, AttackClaim>;
  /** The rolls of damage, which are a number in the chat and never a die. */
  damage: ReadonlySet<string>;
};

/**
 * The rolls that the lines of attack name. A line shows a die only when it names who attacks and says
 * the number the d20 landed on: the same line that tells the chat, and no other.
 */
export function claimsOf(
  events: readonly GameEvent[],
  fresh: ReadonlySet<number>,
  truth: boolean,
): Claims {
  const attacks = new Map<string, AttackClaim>();
  const damage = new Set<string>();
  for (const { content, seq } of readable(events, truth)) {
    if (content.kind !== 'combat_roll' || content.what !== 'attack') continue;
    const { who, natural } = content;
    attacks.set(content.rollId, {
      fresh: fresh.has(seq),
      die: who !== null && natural !== undefined ? { tokenId: who.tokenId, natural } : null,
    });
    if (content.damage) damage.add(content.damage.rollId);
  }
  return { attacks, damage };
}

/** Whether the roll came out the way the line says: a d20, or the better of two, on that number. */
export function showsNatural(result: RollResult, natural: number): boolean {
  const main = mainDie(result.dice);
  return main?.sides === SIDES && main.value === natural;
}

/** Whether a fight is on, going by its lines: the newest marker of the combat is not the end of it. */
export function fightOn(events: readonly GameEvent[]): boolean {
  const markers = events
    .map(({ content }) => content)
    .filter((content) => content.kind === 'combat');
  const marker = markers.at(-1);
  return marker?.kind === 'combat' && marker.step !== 'end';
}

/** What to do with a roll that has just been listed: throw its die as the line says, leave it to the log, wait for its line, or throw it as any other. */
export type Fate =
  | { kind: 'die'; die: DieClaim }
  | { kind: 'log' }
  | { kind: 'wait' }
  | { kind: 'free' };

export type Standing = {
  userId: string;
  isGm: boolean;
  /** There is a fight at the table, so a roll of the master may be one of its attacks whose line is yet to come. */
  fighting: boolean;
  /** The line did not come in time. */
  expired: boolean;
  /** Another scene waits to be told, so this one goes without a die. */
  crowded: boolean;
};

const log = (): Fate => ({ kind: 'log' });

/**
 * The die of an attack belongs to its line, not to whoever signs the roll: it is thrown only when
 * this person may read a line that came while they looked, names who attacks and agrees with the roll.
 * A roll of damage is never thrown, and a sealed one only for who may read it.
 */
export function fateOf(roll: RollMessage, claims: Claims, now: Standing): Fate {
  const claim = claims.attacks.get(roll.id);
  if (claim !== undefined) {
    const { die } = claim;
    if (!claim.fresh || die === null || now.crowded) return log();
    const readable = isOpen(roll)
      ? showsNatural(roll.result, die.natural)
      : mayReadSecret(roll, now.userId, now.isGm);
    return readable ? { kind: 'die', die } : log();
  }
  if (claims.damage.has(roll.id)) return log();
  if (now.fighting && !now.expired) return { kind: 'wait' };
  return roll.actorId === now.userId ? log() : { kind: 'free' };
}
