import type { Trap } from './GridMap';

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
