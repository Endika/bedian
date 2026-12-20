import { damagePhrase } from '../gamelog/combatLabels';

/** What a saving throw that is passed is called in words. */
export const SAVED_WORD = 'Supera';

/** What a type of damage is called on its own: «fuego», «frío», «ácido». */
export function damageName(id: string): string {
  const phrase = damagePhrase(id);
  return phrase.startsWith('de ') ? phrase.slice(3) : phrase;
}
