// Generated from src/content/people/coverPortraits.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { creatureStockName } from '../../domain/board/creaturePortrait.ts';
import { PEOPLE_PORTRAITS } from '../../domain/board/peoplePortraits.ts';
import { STOCK_PORTRAITS } from '../../domain/character/defaultPortrait.ts';
import { ILLUSTRATED_CREATURES, OTHER_ANIMALS } from '../creatures/images.ts';

/** The names of the stock portraits a disguise may show. */
export const COVER_PORTRAITS: ReadonlySet<string> = new Set([
  ...PEOPLE_PORTRAITS.map(({ id }) => id),
  ...STOCK_PORTRAITS,
  ...[...ILLUSTRATED_CREATURES, ...OTHER_ANIMALS].map(creatureStockName),
]);
