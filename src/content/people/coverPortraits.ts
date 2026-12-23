import { creatureStockName } from '../../domain/board/creaturePortrait';
import { STOCK_PORTRAITS } from '../../domain/character/defaultPortrait';
import { ILLUSTRATED_CREATURES } from '../creatures/images';
import { PEOPLE_PORTRAITS } from './portraits';

/** The names of the stock portraits a disguise may show. */
export const COVER_PORTRAITS: ReadonlySet<string> = new Set([
  ...PEOPLE_PORTRAITS.map(({ id }) => id),
  ...STOCK_PORTRAITS,
  ...ILLUSTRATED_CREATURES.map(creatureStockName),
]);
