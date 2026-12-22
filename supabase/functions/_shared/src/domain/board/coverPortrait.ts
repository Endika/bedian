// Generated from src/domain/board/coverPortrait.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { ILLUSTRATED_CREATURES } from '../../content/creatures/images.ts';
import { PEOPLE_PORTRAITS } from '../../content/people/portraits.ts';
import { STOCK_PORTRAITS } from '../character/defaultPortrait.ts';
import { CREATURE_STOCK } from './creaturePortrait.ts';

const COVER_PORTRAITS: ReadonlySet<unknown> = new Set<string>([
  ...PEOPLE_PORTRAITS.map(({ id }) => id),
  ...STOCK_PORTRAITS,
  ...ILLUSTRATED_CREATURES.map((monsterId) => `${CREATURE_STOCK}${monsterId}`),
]);

/** Whether `value` is the name of a stock portrait that a disguise may show: a person, an adventurer or a creature. */
export const isCoverPortrait = (value: unknown): value is string => COVER_PORTRAITS.has(value);
