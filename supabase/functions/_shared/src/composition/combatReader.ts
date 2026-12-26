// Generated from src/composition/combatReader.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  createServerBoardStore,
  type ServerBoardApi,
} from '../infrastructure/supabase/serverBoardStore.ts';
import {
  createServerRoles,
  createServerSeatHolders,
  type ServerCampaignAccessApi,
} from '../infrastructure/supabase/serverCampaignAccess.ts';
import {
  createServerCombatStore,
  type ServerCombatApi,
} from '../infrastructure/supabase/serverCombatStore.ts';
import type { ServerConcentrationApi } from '../infrastructure/supabase/serverConcentrations.ts';
import {
  createServerFighters,
  type ServerFightersApi,
} from '../infrastructure/supabase/serverFighters.ts';
import {
  createServerPartyVitals,
  type ServerVitalsApi,
} from '../infrastructure/supabase/serverPartyVitals.ts';
import type { CompanionProfiles } from '../server/ai/companionDraftPorts.ts';
import { withSheetHitPoints } from '../server/board/sheetHitPoints.ts';
import { type CombatReader, createCombatReader } from '../server/combat/sceneReader.ts';
import { createViewHandler } from '../server/combat/viewHandler.ts';
import { combatFor, combatStatsFor, maxHitPointsFor } from './ruleProfiles.ts';

export type CombatReadsApi = ServerBoardApi &
  ServerCampaignAccessApi &
  ServerCombatApi &
  ServerFightersApi &
  ServerConcentrationApi &
  ServerVitalsApi;

/** What every reader of a combat shares: its store, the board with the hit points of the sheets, and the fighters. */
export function combatReads(admin: CombatReadsApi, profiles: CompanionProfiles) {
  return {
    combats: createServerCombatStore(admin),
    // The combat reads hit points as the table does, from the sheets of the characters.
    combatBoards: withSheetHitPoints(
      createServerBoardStore(admin),
      createServerPartyVitals(admin, profiles, maxHitPointsFor),
    ),
    fighters: createServerFighters(admin, profiles, combatStatsFor),
  };
}

/** What the game master and the companions read of a combat, from the same view of it as the table's own. */
export function composeCombatReader(
  admin: CombatReadsApi,
  profiles: CompanionProfiles,
): CombatReader {
  const { combats, combatBoards, fighters } = combatReads(admin, profiles);
  return createCombatReader({
    view: createViewHandler({
      store: combatBoards,
      roles: createServerRoles(admin),
      seats: createServerSeatHolders(admin),
      combats,
      fighters,
      combatFor,
    }),
    store: combatBoards,
    combats,
    fighters,
    combatFor,
  });
}
