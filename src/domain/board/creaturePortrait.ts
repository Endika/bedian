/** The prefix of the stock portrait name that stands for the illustration of a monster. */
export const CREATURE_STOCK = 'creature:';

export const creatureStockName = (monsterId: string): string => `${CREATURE_STOCK}${monsterId}`;
