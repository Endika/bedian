import { SIZE_CATEGORIES, type SizeCategory } from './GridMap';

/** The first of its sizes; the person may change it when the monster has two. */
export function categoryOfMonster(monster: { sizes: readonly string[] }): SizeCategory {
  const first = monster.sizes[0];
  return SIZE_CATEGORIES.find((category) => category === first) ?? 'medium';
}
