import {
  createServerBoardStore,
  type ServerBoardApi,
} from '../infrastructure/supabase/serverBoardStore';
import {
  createServerRoles,
  createServerSeatHolders,
  type ServerCampaignAccessApi,
} from '../infrastructure/supabase/serverCampaignAccess';
import {
  createServerCombatStore,
  type ServerCombatApi,
} from '../infrastructure/supabase/serverCombatStore';
import type { ServerConcentrationApi } from '../infrastructure/supabase/serverConcentrations';
import {
  createServerFighters,
  type ServerFightersApi,
} from '../infrastructure/supabase/serverFighters';
import {
  createServerPartyVitals,
  type ServerVitalsApi,
} from '../infrastructure/supabase/serverPartyVitals';
import type { CompanionProfiles } from '../server/ai/companionDraftPorts';
import { withSheetHitPoints } from '../server/board/sheetHitPoints';
import { type CombatReader, createCombatReader } from '../server/combat/sceneReader';
import { createViewHandler } from '../server/combat/viewHandler';
import { combatFor, combatStatsFor, maxHitPointsFor } from './ruleProfiles';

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
