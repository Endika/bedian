import { observing } from '../_runtime/observing.ts';
import { connect } from '../_runtime/project.ts';
import { directSpell } from '../_shared/src/application/character/directSpell.ts';
import type { CombatRoute } from '../_shared/src/application/shared/functionRoutes.ts';
import { composeTraps } from '../_shared/src/composition/boardTraps.ts';
import { composeConcentration } from '../_shared/src/composition/concentration.ts';
import { composeTurnFlow } from '../_shared/src/composition/turnFlow.ts';
import type { Sha256 } from '../_shared/src/domain/dice/commitment.ts';
import { srdCombatStats } from '../_shared/src/domain/mechanics/srd/combatStats.ts';
import { srdMaxHitPoints } from '../_shared/src/domain/mechanics/srd/sheetHitPoints.ts';
import { srdCombat } from '../_shared/src/domain/mechanics/srd/srdCombat.ts';
import { srdVision } from '../_shared/src/domain/mechanics/srd/srdVision.ts';
import { createSrdTableProfileSource } from '../_shared/src/infrastructure/character/srdProfileSource.ts';
import { createSrdRuleProfiles } from '../_shared/src/infrastructure/character/srdRuleProfiles.ts';
import { cryptoRng } from '../_shared/src/infrastructure/random/cryptoRng.ts';
import {
  createServerAwardStore,
  type ServerAwardApi,
} from '../_shared/src/infrastructure/supabase/serverAwardStore.ts';
import {
  createServerBoardStore,
  type ServerBoardApi,
} from '../_shared/src/infrastructure/supabase/serverBoardStore.ts';
import type { ServerCampaignAccessApi } from '../_shared/src/infrastructure/supabase/serverCampaignAccess.ts';
import {
  createServerRoles,
  createServerSeatHolders,
} from '../_shared/src/infrastructure/supabase/serverCampaignAccess.ts';
import {
  createServerCastSeats,
  createServerCombatStore,
  type ServerCombatApi,
} from '../_shared/src/infrastructure/supabase/serverCombatStore.ts';
import type { ServerConcentrationApi } from '../_shared/src/infrastructure/supabase/serverConcentrations.ts';
import { createServerConditions } from '../_shared/src/infrastructure/supabase/serverConditions.ts';
import {
  createServerFighters,
  type ServerFightersApi,
} from '../_shared/src/infrastructure/supabase/serverFighters.ts';
import {
  createServerLastingEffects,
  type ServerLastingApi,
} from '../_shared/src/infrastructure/supabase/serverLastingEffects.ts';
import {
  createServerPartyVitals,
  type ServerVitalsApi,
} from '../_shared/src/infrastructure/supabase/serverPartyVitals.ts';
import {
  createServerMembership,
  createServerRollSecrets,
  createServerRollStore,
  createServerSettings,
  type ServerRollsApi,
} from '../_shared/src/infrastructure/supabase/serverRollStore.ts';
import type { ServerTrapApi } from '../_shared/src/infrastructure/supabase/serverTrapStates.ts';
import { createLanded } from '../_shared/src/server/board/setOff.ts';
import { withSheetHitPoints } from '../_shared/src/server/board/sheetHitPoints.ts';
import { createActHandler } from '../_shared/src/server/combat/actHandler.ts';
import { createCasters } from '../_shared/src/server/combat/casters.ts';
import { createCombatRoller, silentRollEvents } from '../_shared/src/server/combat/combatRoller.ts';
import { withCurses } from '../_shared/src/server/combat/curses.ts';
import { createEndHandler } from '../_shared/src/server/combat/endHandler.ts';
import { createEndTurnHandler } from '../_shared/src/server/combat/endTurnHandler.ts';
import { createHoldHandler } from '../_shared/src/server/combat/holdHandler.ts';
import { createStartHandler } from '../_shared/src/server/combat/startHandler.ts';
import { createViewHandler } from '../_shared/src/server/combat/viewHandler.ts';
import { createRollHandler } from '../_shared/src/server/dice/rollHandler.ts';
import { createEndpoint } from '../_shared/src/server/endpoint.ts';

const project = connect('combat');
const admin = project.admin<
  ServerAwardApi &
    ServerBoardApi &
    ServerCampaignAccessApi &
    ServerCombatApi &
    ServerFightersApi &
    ServerConcentrationApi &
    ServerLastingApi &
    ServerRollsApi &
    ServerTrapApi &
    ServerVitalsApi
>();

const profiles = createSrdRuleProfiles(createSrdTableProfileSource());
const vitals = createServerPartyVitals(admin, profiles, (profileId) =>
  profileId === 'srd-5.2' ? srdMaxHitPoints : null,
);
const boards = withSheetHitPoints(createServerBoardStore(admin), vitals);
const roles = createServerRoles(admin);
const fighters = withCurses(
  createServerFighters(admin, profiles, (profileId) =>
    profileId === 'srd-5.2' ? srdCombatStats : null,
  ),
  createServerLastingEffects(admin),
);
const sha256: Sha256 = async (data) => new Uint8Array(await crypto.subtle.digest('SHA-256', data));

// The only rule profile there is plays by the SRD; a profile with house rules adds its case here.
const combatFor = (profileId: string) => (profileId === 'srd-5.2' ? srdCombat : null);
const visionFor = (profileId: string) => (profileId === 'srd-5.2' ? srdVision : null);

const roller = createCombatRoller({
  roll: createRollHandler({
    store: createServerRollStore(admin),
    membership: createServerMembership(admin),
    settings: createServerSettings(admin),
    events: silentRollEvents,
    rng: cryptoRng((array) => crypto.getRandomValues(array)),
    sha256,
    newId: () => crypto.randomUUID(),
  }),
  secrets: createServerRollSecrets(admin),
});
const { log, onFault } = observing('combat');
const { combats, concentrations, store } = composeConcentration(admin, {
  store: boards,
  combats: createServerCombatStore(admin),
  fighters,
  roller,
  sha256,
  log,
  onLost: () => {},
});
const flow = composeTurnFlow(admin, { store, combats, fighters, roller, sha256 });
const casters = createCasters({
  sheets: createServerAwardStore(admin),
  profiles,
  concentrations,
  readSpell: directSpell,
});
const fighting = { store, combats, fighters, casters, roller, combatFor, visionFor, sha256 };
const traps = composeTraps(admin, { ...fighting, conditions: createServerConditions(profiles) });

Deno.serve(
  createEndpoint<CombatRoute>({
    allowedOrigin: project.allowedOrigin,
    onFault,
    maxBodyBytes: 4096,
    authenticate: project.authenticate,
    handlers: {
      start: createStartHandler({
        store,
        roles,
        combats,
        fighters,
        seats: createServerCastSeats(admin),
        combatFor,
        roller,
        flow,
        rng: cryptoRng((array) => crypto.getRandomValues(array)),
        sha256,
      }),
      act: createActHandler({
        ...fighting,
        roles,
        flow,
        landed: createLanded({ store, visionFor, traps }),
      }),
      'end-turn': createEndTurnHandler({ roles, combats, flow, combatFor, sha256 }),
      end: createEndHandler({ roles, combats, combatFor }),
      hold: createHoldHandler({ store, roles, combats }),
      view: createViewHandler({
        store,
        roles,
        seats: createServerSeatHolders(admin),
        combats,
        fighters,
        combatFor,
      }),
    },
  }),
);
