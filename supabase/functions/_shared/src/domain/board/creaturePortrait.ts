// Generated from src/domain/board/creaturePortrait.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { ILLUSTRATED_CREATURES } from '../../content/creatures/images.ts';

const ILLUSTRATED: ReadonlySet<string | null | undefined> = new Set(ILLUSTRATED_CREATURES);

/** The prefix of the stock portrait name that stands for the illustration of a monster. */
export const CREATURE_STOCK = 'creature:';

/** Whether an SRD monster has an illustration. */
export const hasIllustration = (monsterId: string | null | undefined): monsterId is string =>
  ILLUSTRATED.has(monsterId);

/** The stock portrait name of the illustration of a monster, or null when it has none. */
export const creatureStockName = (monsterId: string | null | undefined): string | null =>
  hasIllustration(monsterId) ? `${CREATURE_STOCK}${monsterId}` : null;
