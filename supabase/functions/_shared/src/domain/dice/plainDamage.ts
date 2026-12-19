// Generated from src/domain/dice/plainDamage.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { parseDiceSpec } from './parseDiceSpec.ts';

/** The most characters a damage roll may have. */
export const MAX_DAMAGE_LENGTH = 40;

/** Whether the text is a number as it stands, such as the 1 of a bite that does 1 piercing, and rolls nothing. */
export const isFixedDamage = (text: string): boolean => /^\d+$/.test(text);

/** Plain damage: a number, or dice and constants such as `2d6+3`, with nothing to compare, keep or hit on. */
export function isPlainDamage(text: string): boolean {
  if (text.length > MAX_DAMAGE_LENGTH) return false;
  if (isFixedDamage(text)) return true;
  try {
    const { terms, comparison } = parseDiceSpec(text);
    return (
      comparison === null &&
      terms.every((term) => term.kind === 'constant' || (term.keep === null && term.hit === null))
    );
  } catch {
    return false;
  }
}
