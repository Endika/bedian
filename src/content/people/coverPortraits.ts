import { creatureStockName } from '../../domain/board/creaturePortrait';
import { PEOPLE_PORTRAITS } from '../../domain/board/peoplePortraits';
import { STOCK_PORTRAITS } from '../../domain/character/defaultPortrait';
import { ILLUSTRATED_CREATURES, OTHER_ANIMALS } from '../creatures/images';

/** The names of the stock portraits a disguise may show. */
export const COVER_PORTRAITS: ReadonlySet<string> = new Set([
  ...PEOPLE_PORTRAITS.map(({ id }) => id),
  ...STOCK_PORTRAITS,
  ...[...ILLUSTRATED_CREATURES, ...OTHER_ANIMALS].map(creatureStockName),
]);
