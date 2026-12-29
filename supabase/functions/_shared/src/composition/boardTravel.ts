// Generated from src/composition/boardTravel.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { createServerBestiary } from '../infrastructure/supabase/serverBestiary.ts';
import { createServerBoardCreator } from '../infrastructure/supabase/serverBoardCreator.ts';
import type { createServerBoardStore } from '../infrastructure/supabase/serverBoardStore.ts';
import {
  createServerProfiles,
  type createServerRoles,
} from '../infrastructure/supabase/serverCampaignAccess.ts';
import {
  createServerBoardActivator,
  createServerBoardSources,
  createServerPartyLocator,
} from '../infrastructure/supabase/serverCampaignBoards.ts';
import { createServerMapLibrary } from '../infrastructure/supabase/serverMapLibrary.ts';
import { createServerPlaceSource } from '../infrastructure/supabase/serverPlaceSource.ts';
import { createServerTownsfolk } from '../infrastructure/supabase/serverTownsfolk.ts';
import { createPlaceTravel } from '../server/ai/placeTravel.ts';
import { createBoardMaker } from '../server/board/createHandler.ts';
import { createGoToMapHandler } from '../server/board/goToMapHandler.ts';
import { createPlaceManyHandler } from '../server/board/placeManyHandler.ts';
import { createPlacePreparer } from '../server/board/preparePlace.ts';
import { createTransferHandler } from '../server/board/transferHandler.ts';
import type { GameEventStore } from '../server/gamelog/ports.ts';
import type { GmCompositionDeps } from './GmCompositionDeps.ts';
import { visionFor } from './ruleProfiles.ts';

type Shared = {
  boards: ReturnType<typeof createServerBoardStore>;
  roles: ReturnType<typeof createServerRoles>;
  newId(): string;
  gameEvents: GameEventStore;
};

/** A place's board is made and prepared the first time. */
export function composeTravel(
  { admin, profiles }: Pick<GmCompositionDeps, 'admin' | 'profiles'>,
  { boards, roles, newId, gameEvents }: Shared,
) {
  const placeMany = createPlaceManyHandler({
    store: boards,
    roles,
    // It only puts foes and story people on a board, which no seat holds.
    // Stryker disable next-line all: equivalent, with no token of a seat the roster is never asked
    roster: { castOf: async () => [] },
    bestiary: createServerBestiary(profiles),
    visionFor,
    ambientScripts: new Set(),
    newId,
  });
  const places = createServerPlaceSource(admin);
  const sources = createServerBoardSources(admin);
  const travel = createPlaceTravel({
    places,
    boards,
    async askForMap(campaignId, placeId, companionIds) {
      await gameEvents.append({
        campaignId,
        kind: 'map_wanted',
        body: {
          place_id: placeId,
          ...(companionIds.length > 0 && { companion_ids: companionIds }),
        },
        actor: { kind: 'ai_gm' },
        visibility: 'gm',
        audienceUserId: null,
        requestKey: null,
      });
    },
    prepare: createPlacePreparer({
      boards,
      // Stryker disable next-line ArrayDeclaration: equivalent, a board whose rules are unknown takes no tokens at all
      creaturesOf: async (profileId) => (await profiles.load(profileId))?.monsters ?? [],
      placeMany,
    }),
    goToMap: createGoToMapHandler({
      roles,
      sources,
      make: createBoardMaker({
        boards: createServerBoardCreator(admin),
        roles,
        library: createServerMapLibrary(admin),
        townsfolk: createServerTownsfolk(admin),
        profiles: createServerProfiles(admin),
        bestiary: createServerBestiary(profiles),
        visionFor,
        newId,
      }),
      activator: createServerBoardActivator(admin),
    }),
    transfer: createTransferHandler({
      store: boards,
      roles,
      parties: createServerPartyLocator(admin),
      visionFor,
      newId,
    }),
  });
  const boardOfPlace = async (campaignId: string, placeId: string): Promise<string | null> => {
    const mapId = (await places.find(campaignId, placeId))?.mapId;
    return mapId ? sources.newestFrom(campaignId, mapId) : null;
  };
  return { travel, boardOfPlace, placeMany };
}
