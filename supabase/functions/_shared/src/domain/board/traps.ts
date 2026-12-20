// Generated from src/domain/board/traps.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Trap } from './GridMap.ts';

/** Whether two traps do the same, as the same save, damage, condition and rearming; two zones without one agree. */
export const sameTrap = (a: Trap | undefined, b: Trap | undefined): boolean =>
  a === b ||
  (a !== undefined &&
    b !== undefined &&
    a.abilityId === b.abilityId &&
    a.dc === b.dc &&
    a.damage === b.damage &&
    a.damageTypeId === b.damageTypeId &&
    a.halfOnSuccess === b.halfOnSuccess &&
    a.conditionId === b.conditionId &&
    a.rearms === b.rearms);
