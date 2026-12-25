// Generated from src/domain/mechanics/checkBonuses.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { DerivedStats } from '../character/DerivedStats.ts';

/** What a character adds to each check it can make: by the id of a skill, by that of an ability and, as `save-` and an ability, to a saving throw. A `death` saving throw takes none. */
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
