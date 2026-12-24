// Generated from src/server/ai/arrivals.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { arrivalSide } from '../../domain/board/passages.ts';
import type { BoardStore, PartyLocator } from '../board/ports.ts';
import { isRealParty } from '../board/transferHandler.ts';
import type { ArrivalPort } from './mapDraftPorts.ts';

/** No board has this id, so that looking for the party leaves none out. */
const NO_BOARD = '00000000-0000-0000-0000-000000000000';

/** Reads the side from the board that holds the party and was touched last, as the trip that follows does. */
export const createArrivals = (
  parties: PartyLocator,
  store: Pick<BoardStore, 'load'>,
): ArrivalPort => ({
  async sideFor(campaignId) {
    const [here] = await parties.holdingParty(campaignId, NO_BOARD);
    const board = here === undefined ? null : await store.load(here);
    const lead = board?.tokens.find(isRealParty);
    return board && lead ? arrivalSide(board.map, lead) : null;
  },
});
