// Generated from src/domain/mechanics/checkBonuses.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { DerivedStats } from '../character/DerivedStats.ts';

export const checkBonuses = ({
  skills,
  abilities,
  savingThrows,
}: Pick<DerivedStats, 'skills' | 'abilities' | 'savingThrows'>): ReadonlyMap<string, number> =>
  new Map([
    ...skills.map(({ skillId, bonus }) => [skillId, bonus] as const),
    ...abilities.map(({ id, modifier }) => [id, modifier] as const),
    ...savingThrows.map(({ abilityId, bonus }) => [`save-${abilityId}`, bonus] as const),
    ['death', 0],
  ]);
