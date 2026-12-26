import { damagePhrase } from '../gamelog/combatLabels';

export const SAVED_WORD = 'Supera';

export function damageName(id: string): string {
  const phrase = damagePhrase(id);
  return phrase.startsWith('de ') ? phrase.slice(3) : phrase;
}
