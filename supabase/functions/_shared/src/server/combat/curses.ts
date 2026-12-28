// Generated from src/server/combat/curses.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { CONCENTRATING } from '../../domain/board/tokenConditions.ts';
import type { KeptEffect, LastingStore } from './lastingEffects.ts';
import type { Curse, Fighters } from './ports.ts';

function curseOf({ effect }: KeptEffect): Curse | null {
  const { when, damage, reach } = effect;
  return when === 'hit' && damage !== null && 'targetIds' in reach
    ? { targetIds: reach.targetIds, damage }
    : null;
}

/** The fighters, each with the curse it keeps up. */
export const withCurses = (fighters: Fighters, effects: Pick<LastingStore, 'of'>): Fighters => ({
  async of(table, tokens) {
    const casters = tokens.filter(({ conditions }) => conditions.includes(CONCENTRATING));
    const [plain, kept] = await Promise.all([
      fighters.of(table, tokens),
      casters.length === 0 ? [] : effects.of(casters.map(({ id }) => id)),
    ]);
    const cursing = new Map(plain);
    for (const one of kept) {
      const fighter = plain.get(one.casterId);
      const curse = curseOf(one);
      if (fighter && curse) cursing.set(one.casterId, { ...fighter, curse });
    }
    return cursing;
  },
});
