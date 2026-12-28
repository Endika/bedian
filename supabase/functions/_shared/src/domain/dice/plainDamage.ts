// Generated from src/domain/dice/plainDamage.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { parseDiceSpec } from './parseDiceSpec.ts';

export const MAX_DAMAGE_LENGTH = 40;

/** Such as the 1 piercing of a bite, which rolls nothing. */
export const isFixedDamage = (text: string): boolean => /^\d+$/.test(text);

/** `1d8+3` and 2 gives `1d8+5`. */
export function plusDamage(damage: string, added: number): string {
  const [, dice, constant] = /(.*d\d+)?([+-]?\d+)?/.exec(damage) as RegExpExecArray;
  const total = Number(constant ?? 0) + added;
  if (dice === undefined) return String(total);
  return total === 0 ? dice : `${dice}+${total}`.replace('+-', '-');
}

/** A number, or dice and constants such as `2d6+3`, with nothing to compare, keep or hit on. */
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

/** The most that some dice can roll: `5d8` gives `40`, and a number itself. */
export const mostOf = (dice: string): string => {
  const [count, die = 1] = dice.split('d');
  return String(Number(count) * Number(die));
};
