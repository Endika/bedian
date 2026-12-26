// Generated from src/domain/dice/checkSpec.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
const FLAT = /[+-]\d+(?![\dd%])/gi;
const BARE_CHECK = /^[12]?d20(?:k[hl]1)?(?:[+-]\d+)?(?:[<>=].*)?$/i;

export const isBareCheck = (notation: string): boolean => BARE_CHECK.test(notation);

/** Replaces any flat bonus: `1d20+9+1d4>=15` with 3 gives `1d20+1d4+3>=15`. */
export function withCheckBonus(notation: string, bonus: number): string {
  const [body] = notation.split(/[<>=]/, 1) as [string];
  const added = `${bonus > 0 ? '+' : ''}${bonus || ''}`;
  return `${body.replace(FLAT, '')}${added}${notation.slice(body.length)}`;
}
