import { SIZE_CATEGORIES, type SizeCategory } from '../../../domain/board/GridMap';

/** The size a token of the monster starts with: its first size, which the person may change when the monster has two. */
export function categoryOfMonster(monster: { sizes: readonly string[] }): SizeCategory {
  const first = monster.sizes[0];
  return SIZE_CATEGORIES.find((category) => category === first) ?? 'medium';
}
