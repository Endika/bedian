import { VERDICT_WORDS } from '../../gamelog/combatLabels';
import { damageName } from '../effectWords';
import type { Verdict } from '../scenes';
import type { Kind } from './Plan';

/** The types of damage that have a colour and a name of their own; the weapons are told apart by their shape. */
const ELEMENTS: ReadonlySet<string | undefined> = new Set([
  'acid',
  'cold',
  'fire',
  'force',
  'lightning',
  'necrotic',
  'poison',
  'psychic',
  'radiant',
  'thunder',
]);

export function kindOf(damageTypeId: string | undefined): Kind {
  if (!ELEMENTS.has(damageTypeId)) return { tint: null, typeName: null };
  const id = damageTypeId as string;
  return { tint: id, typeName: damageName(id) };
}

/** A hit is told by its number; a hit with no number, a crit and a miss are told in words. */
export function wordsOf(verdict: Verdict | null, amount: number | null): string | null {
  if (verdict === null || (verdict === 'hit' && amount !== null)) return null;
  return VERDICT_WORDS[verdict];
}
