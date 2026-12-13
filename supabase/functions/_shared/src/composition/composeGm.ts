// Generated from src/composition/composeGm.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { GameMasterAI } from '../application/ai/GameMasterAI.ts';
import { GM_TOOLS, validateToolCall } from '../application/ai/gmTools.ts';
import { spokeEvents, validateNarration } from '../application/ai/narration.ts';
import type { PriceTable } from '../domain/ai/CostLedger.ts';
import { srdMovement } from '../domain/mechanics/srd/srdMovement.ts';
import { srdVision } from '../domain/mechanics/srd/srdVision.ts';
import { cryptoRng } from '../infrastructure/random/cryptoRng.ts';
import {
  createServerBoardStore,
  createServerRoles,
  type ServerBoardApi,
} from '../infrastructure/supabase/serverBoardStore.ts';
import {
  createServerMembership,
  createServerRollStore,
  createServerSettings,
  type ServerRollsApi,
} from '../infrastructure/supabase/serverRollStore.ts';
import { DEFAULT_LIMITS } from '../server/ai/budget.ts';
import { createGmHttpHandler } from '../server/ai/gmHttp.ts';
import { createGmTurnHandler, DEFAULT_TURN_LIMITS } from '../server/ai/gmTurnHandler.ts';
import type { AiLedgerStore } from '../server/ai/ports.ts';
import { type AuthApi, createAuthenticator } from '../server/auth.ts';
import { createMoveHandler } from '../server/board/moveHandler.ts';
import { createRollHandler } from '../server/dice/rollHandler.ts';

export type GmCompositionDeps = {
  /** A service-role client: it bypasses row level security, so only a server host may hold it. */
  admin: ServerBoardApi & ServerRollsApi;
  gm: GameMasterAI;
  ledger: AiLedgerStore;
  prices: PriceTable;
  log(code: string): void;
  /** The Auth API as the person with this JWT sees it. */
  authApiFor(jwt: string): AuthApi;
  allowedOrigin: string;
};

// Stryker disable next-line ArrayDeclaration: equivalent, a scene with no speakers is a placeholder and a mutant that adds one names an id no model or test can say
const NO_SPEAKERS: readonly string[] = [];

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
  // The scene is empty until the context builder (D5) supplies it.
  const turn = createGmTurnHandler({
    gm: deps.gm,
    tools: GM_TOOLS,
    validateNarration,
    spokeEvents,
    validateToolCall,
    scenes: { load: async () => ({ blocks: [], speakerIds: NO_SPEAKERS }) },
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
  return createGmHttpHandler({
    allowedOrigin: deps.allowedOrigin,
    authenticate: (jwt) => createAuthenticator(deps.authApiFor(jwt))(jwt),
    turn,
  });
}
