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
  createServerLastingEffects,
  type ServerLastingApi,
} from '../infrastructure/supabase/serverLastingEffects.ts';
import {
  createServerPartyVitals,
  type ServerVitalsApi,
} from '../infrastructure/supabase/serverPartyVitals.ts';
import type { CompanionProfiles } from '../server/ai/companionDraftPorts.ts';
import { withSheetHitPoints } from '../server/board/sheetHitPoints.ts';
import { withCurses } from '../server/combat/curses.ts';
import { type CombatReader, createCombatReader } from '../server/combat/sceneReader.ts';
import { createViewHandler } from '../server/combat/viewHandler.ts';
import { combatFor, combatStatsFor, maxHitPointsFor } from './ruleProfiles.ts';

export type CombatReadsApi = ServerBoardApi &
  ServerCampaignAccessApi &
  ServerCombatApi &
  ServerFightersApi &
  ServerConcentrationApi &
  ServerLastingApi &
  ServerVitalsApi;

export function combatReads(admin: CombatReadsApi, profiles: CompanionProfiles) {
  return {
    combats: createServerCombatStore(admin),
    // Hit points come from the sheets, as the table reads them.
    combatBoards: withSheetHitPoints(
      createServerBoardStore(admin),
      createServerPartyVitals(admin, profiles, maxHitPointsFor),
    ),
    fighters: withCurses(
      createServerFighters(admin, profiles, combatStatsFor),
      createServerLastingEffects(admin),
    ),
  };
}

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
