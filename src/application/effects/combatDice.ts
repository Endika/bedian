import { mainDie } from '../dice/dieScene';
import { isOpen, type RollMessage, type RollResult } from '../dice/RollMessage';
import { mayReadSecret } from '../dice/tableLog';
import type { GameEvent } from '../gamelog/GameEvent';
import { readable } from './scenes';

const SIDES = 20;

export type DieClaim = { tokenId: string; natural: number };

export type AttackClaim = { fresh: boolean; die: DieClaim | null };

export type Claims = {
  attacks: ReadonlyMap<string, AttackClaim>;
  /** Damage rolls are a number in the chat, never a die. */
  damage: ReadonlySet<string>;
};

/** A line shows a die only when it names the attacker and the d20 number. */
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

/** A d20, or the better of two. */
export function showsNatural(result: RollResult, natural: number): boolean {
  const main = mainDie(result.dice);
  return main?.sides === SIDES && main.value === natural;
}

/** The newest combat marker is not the end. */
export function fightOn(events: readonly GameEvent[]): boolean {
  const markers = events
    .map(({ content }) => content)
    .filter((content) => content.kind === 'combat');
  const marker = markers.at(-1);
  return marker?.kind === 'combat' && marker.step !== 'end';
}

export type Fate =
  { kind: 'die'; die: DieClaim } | { kind: 'log' } | { kind: 'wait' } | { kind: 'free' };

export type Standing = {
  userId: string;
  isGm: boolean;
  /** A master's roll may be an attack whose line is yet to come. */
  fighting: boolean;
  expired: boolean;
  /** Another scene waits, so this one goes without a die. */
  crowded: boolean;
};

const log = (): Fate => ({ kind: 'log' });

/**
 * An attack's die belongs to its line: thrown only for a readable, fresh line that names the
 * attacker and agrees. Damage is never thrown, a sealed roll only for who may read it.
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
