// Generated from src/domain/dice/checkSpec.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
const FLAT = /[+-]\d+(?![\dd%])/gi;
const BARE_CHECK = /^[12]?d20(?:k[hl]1)?(?:[+-]\d+)?(?:[<>=].*)?$/i;

/** Whether a notation is the d20 of a check or a saving throw, with or without advantage, and at most a flat bonus. */
export const isBareCheck = (notation: string): boolean => BARE_CHECK.test(notation);

/** The notation of a check with the bonus of the sheet in the place of any flat one it came with: `1d20+9+1d4>=15` with 3 is `1d20+1d4+3>=15`. */
export function withCheckBonus(notation: string, bonus: number): string {
  const [body] = notation.split(/[<>=]/, 1) as [string];
  const added = bonus === 0 ? '' : `${bonus > 0 ? '+' : ''}${bonus}`;
  return `${body.replace(FLAT, '')}${added}${notation.slice(body.length)}`;
}
