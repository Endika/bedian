import { SIZE_CATEGORIES, type SizeCategory } from '../../../domain/board/GridMap';
import { matchesTokens, normalizeText, searchTokens } from '../../compendium/normalize';

/** The part of a compendium monster the picker needs. */
export type PickableMonster = {
  id: string;
  name: string;
  summary: string;
  sizes: readonly string[];
};

export const PICKER_LIMIT = 40;

/** The monsters whose name has every word of the query, in the order given, cut at `limit`; `total` counts those before the cut. */
export function findMonsters<M extends PickableMonster>(
  monsters: readonly M[],
  query: string,
  limit = PICKER_LIMIT,
): { shown: M[]; total: number } {
  const tokens = searchTokens(query);
  const found = monsters.filter((monster) => matchesTokens(normalizeText(monster.name), tokens));
  return { shown: found.slice(0, limit), total: found.length };
}

/** The size a token of the monster starts with: its first size, which the person may change when the monster has two. */
export function categoryOfMonster(monster: Pick<PickableMonster, 'sizes'>): SizeCategory {
  const first = monster.sizes[0];
  return SIZE_CATEGORIES.find((category) => category === first) ?? 'medium';
}
