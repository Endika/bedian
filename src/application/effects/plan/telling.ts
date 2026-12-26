import { VERDICT_WORDS } from '../../gamelog/combatLabels';
import { damageName } from '../effectWords';
import type { Verdict } from '../scenes';
import type { Kind } from './Plan';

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

/** A hit is its number; without one, a crit or a miss, words. */
export function wordsOf(verdict: Verdict | null, amount: number | null): string | null {
  if (verdict === null || (verdict === 'hit' && amount !== null)) return null;
  return VERDICT_WORDS[verdict];
}
