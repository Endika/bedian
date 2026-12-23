// Generated from src/content/people/coverPortraits.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { creatureStockName } from '../../domain/board/creaturePortrait.ts';
import { STOCK_PORTRAITS } from '../../domain/character/defaultPortrait.ts';
import { ILLUSTRATED_CREATURES } from '../creatures/images.ts';
import { PEOPLE_PORTRAITS } from './portraits.ts';

/** The names of the stock portraits a disguise may show. */
export const COVER_PORTRAITS: ReadonlySet<string> = new Set([
  ...PEOPLE_PORTRAITS.map(({ id }) => id),
  ...STOCK_PORTRAITS,
  ...ILLUSTRATED_CREATURES.map(creatureStockName),
]);
