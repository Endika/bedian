import { draftDossier } from '../application/ai/dossierDraft';
import type { GameMasterAI } from '../application/ai/GameMasterAI';
import { GM_TOOLS, validateToolCall } from '../application/ai/gmTools';
import { spokeEvents, validateNarration } from '../application/ai/narration';
import type { PriceTable } from '../domain/ai/CostLedger';
import { DRAFT_ACTION } from '../domain/campaign/dossier/draftRequest';
import { srdMovement } from '../domain/mechanics/srd/srdMovement';
import { srdVision } from '../domain/mechanics/srd/srdVision';
import { cryptoRng } from '../infrastructure/random/cryptoRng';
import {
  createServerBoardStore,
  createServerRoles,
  type ServerBoardApi,
} from '../infrastructure/supabase/serverBoardStore';
import {
  createServerCampaignTables,
  type ServerCampaignApi,
} from '../infrastructure/supabase/serverCampaignTable';
import {
  createServerMembership,
  createServerRollStore,
  createServerSettings,
  type ServerRollsApi,
} from '../infrastructure/supabase/serverRollStore';
import { DEFAULT_LIMITS } from '../server/ai/budget';
import { createDossierHandler } from '../server/ai/dossierHandler';
import type { CreatureSource, TextModelPort } from '../server/ai/dossierPorts';
import { createGmHttpHandler } from '../server/ai/gmHttp';
import type { SceneSource } from '../server/ai/gmPorts';
import { createGmTurnHandler, DEFAULT_TURN_LIMITS } from '../server/ai/gmTurnHandler';
import type { AiLedgerStore, SpendReserver } from '../server/ai/ports';
import { type AuthApi, createAuthenticator } from '../server/auth';
import { createMoveHandler } from '../server/board/moveHandler';
import { createRollHandler } from '../server/dice/rollHandler';
import { isRecord } from '../server/record';

export type GmCompositionDeps = {
  /** A service-role client: it bypasses row level security, so only a server host may hold it. */
  admin: ServerBoardApi & ServerRollsApi & ServerCampaignApi;
  gm: GameMasterAI;
  /** The same model for the jobs that need no tools: it writes the dossier of a campaign. */
  text: TextModelPort;
  /** The creatures a dossier may name, by rule profile. */
  creatures: CreatureSource;
  /** What the model reads each turn and who may speak. */
  scenes: SceneSource;
  ledger: AiLedgerStore;
  /** Books the spend of a dossier before it is made; the turn still goes through `ledger`. */
  reserver: SpendReserver;
  prices: PriceTable;
  log(code: string): void;
  /** The Auth API as the person with this JWT sees it. */
  authApiFor(jwt: string): AuthApi;
  allowedOrigin: string;
};

const SRD = { movement: srdMovement, vision: srdVision };

// The only rule profile there is plays by the SRD; a profile with house movement or sight adds its case here.
const profileOf = (profileId: string) => (profileId === 'srd-5.2' ? SRD : null);

export function movementFor(profileId: string) {
  const profile = profileOf(profileId);
  return profile === null ? null : profile.movement;
}

export function visionFor(profileId: string) {
  const profile = profileOf(profileId);
  return profile === null ? null : profile.vision;
}

/**
 * The game master's turn, wired the same way wherever it is served: the `gm` function and the local
 * bridge differ only in the model, the ledger and who holds the clients.
 */
export function composeGm(deps: GmCompositionDeps): (request: Request) => Promise<Response> {
  const { admin } = deps;
  const boards = createServerBoardStore(admin);
  const roles = createServerRoles(admin);
  const turn = createGmTurnHandler({
    gm: deps.gm,
    tools: GM_TOOLS,
    validateNarration,
    spokeEvents,
    validateToolCall,
    scenes: deps.scenes,
    boards,
    roles,
    ledger: deps.ledger,
    clock: { now: () => new Date() },
    budget: DEFAULT_LIMITS,
    limits: DEFAULT_TURN_LIMITS,
    prices: deps.prices,
    log: deps.log,
    move: createMoveHandler({ store: boards, roles, movementFor, visionFor }),
    roll: createRollHandler({
      store: createServerRollStore(admin),
      membership: createServerMembership(admin),
      settings: createServerSettings(admin),
      rng: cryptoRng((array) => crypto.getRandomValues(array)),
      sha256: async (data) => new Uint8Array(await crypto.subtle.digest('SHA-256', data)),
      newId: () => crypto.randomUUID(),
    }),
    movementFor,
    newId: () => crypto.randomUUID(),
  });
  const dossier = createDossierHandler({
    model: deps.text,
    roles,
    creatures: deps.creatures,
    tables: createServerCampaignTables(admin),
    draft: (model, input) => draftDossier({ model, newId: () => crypto.randomUUID() }, input),
    reserver: deps.reserver,
    clock: { now: () => new Date() },
    budget: DEFAULT_LIMITS,
    prices: deps.prices,
    log: deps.log,
  });
  return createGmHttpHandler({
    allowedOrigin: deps.allowedOrigin,
    authenticate: (jwt) => createAuthenticator(deps.authApiFor(jwt))(jwt),
    turn: (userId, body) =>
      isRecord(body) && body.action === DRAFT_ACTION ? dossier(userId, body) : turn(userId, body),
  });
}
