// Generated from src/domain/board/monsterCategory.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { SIZE_CATEGORIES, type SizeCategory } from './GridMap.ts';

/** The first of its sizes; the person may change it when the monster has two. */
export function categoryOfMonster(monster: { sizes: readonly string[] }): SizeCategory {
  const first = monster.sizes[0];
  return SIZE_CATEGORIES.find((category) => category === first) ?? 'medium';
}
