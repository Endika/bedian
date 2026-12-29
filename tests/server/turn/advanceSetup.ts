import { GM_COMBAT_TOOLS, GM_TOOLS } from '../../../src/application/ai/gmTools';
import { spokeEvents, validateNarration } from '../../../src/application/ai/narration';
import { validateToolCall } from '../../../src/application/ai/validateToolCall';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { srdVision } from '../../../src/domain/mechanics/srd/srdVision';
import type { CompanionScene } from '../../../src/server/ai/companionPorts';
import { DEFAULT_COMPANION_LIMITS } from '../../../src/server/ai/companionTurnHandler';
import type {
  AiErrorCode,
  GameMasterAnswer,
  GmScene,
  RawToolCall,
} from '../../../src/server/ai/gmPorts';
import { DEFAULT_TURN_LIMITS } from '../../../src/server/ai/gmTurnHandler';
import type { NewAiCall } from '../../../src/server/ai/ports';
import { createMoveHandler } from '../../../src/server/board/moveHandler';
import { createPatchHandler } from '../../../src/server/board/patchHandler';
import { createRollHandler } from '../../../src/server/dice/rollHandler';
import {
  type AdvanceDeps,
  type AdvanceReply,
  createAdvanceHandler,
} from '../../../src/server/turn/advanceHandler';
import type { StepActor, TurnClaim, TurnPosition } from '../../../src/server/turn/turnPorts';
import { createFakeAiCombat } from '../../fakes/fakeAiCombat';
import { createFakeProposalStore } from '../../fakes/fakeProposalStore';
import { createFakeRollStore } from '../../fakes/fakeRollStore';
import { createFakeSearch } from '../../fakes/fakeSearch';
import { createFakeSpendReserver } from '../../fakes/fakeSpendReserver';
import { noBoardYet, noTravel } from '../../fakes/fakeTravel';
import { createFakeRoundLog, createFakeTurnStore } from '../../fakes/fakeTurnStore';
import { noConcentration, noLastingEffect } from '../../fakes/noConcentration';
import { noDoors } from '../../fakes/noDoors';
import { noGift } from '../../fakes/noGift';
import { noRest } from '../../fakes/noRest';
import { noRollEvents } from '../../fakes/rollEvents';
import { sequenceRng } from '../../fakes/sequenceRng';
import { board, T1, T2, table } from '../board/boardFixtures';

export const CAMPAIGN = board().campaignId;
export const OWNER = 'gm';
export const SEAT = 'd0000000-0000-4000-8000-000000000001';
export const LEASE = 'e0000000-0000-4000-8000-0000000000aa';
export const LAST_LINE = 'Abro la puerta de hierro con mucho cuidado, escuchando las ratas.';
export const NOW = Date.parse('2026-12-17T10:00:00.000Z');
const HAIKU = 'eu.anthropic.claude-haiku-4-5-20251001-v1:0';
const USAGE = {
  inputTokens: 1000,
  outputTokens: 100,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  model: HAIKU,
};

export const gmClaim = (gmMode: 'ia' | 'copiloto' = 'ia'): TurnClaim => ({
  step: 'gm',
  round: 3,
  leaseId: LEASE,
  attempt: 1,
  ownerId: OWNER,
  gmMode,
  answeringUpto: 17,
});
export const companionClaim: TurnClaim = {
  step: 'companion',
  round: 3,
  leaseId: LEASE,
  attempt: 1,
  ownerId: OWNER,
  gmMode: 'ia',
  seatId: SEAT,
};

export const position = (over: Partial<TurnPosition> = {}): TurnPosition => ({
  phase: 'companions',
  gmStep: null,
  retryAt: 0,
  busy: false,
  ...over,
});
export const players = position({ phase: 'players' });

type Step = { narration?: unknown; toolCalls?: RawToolCall[] } | { error: AiErrorCode };

export type Options = {
  claim?: TurnClaim | null;
  position?: TurnPosition | null;
  after?: TurnPosition | null;
  steps?: readonly Step[];
  board?: string | null;
  companion?: string | null;
  gmScene?: GmScene | null;
  companionScene?: CompanionScene | null;
  spent?: number;
  sceneThrows?: boolean;
  boardGone?: boolean;
  modelConfigured?: boolean;
  walkThrows?: boolean;
  progressThrows?: boolean;
};

export const say = (text: string) => [{ kind: 'narration', text }];
export const voice = (speakerId: string, text: string) => [{ kind: 'speech', speakerId, text }];
export const rollCall: RawToolCall = {
  id: 'r1',
  name: 'request_roll',
  arguments: { characterId: 'ch1', dice: '1d20+5>=15', reason: 'Stealth check' },
};

export const walk: RawToolCall = {
  id: 'm1',
  name: 'move_token',
  arguments: { tokenId: T1, x: 2, y: 1 },
};

export function setup(options: Options = {}) {
  const combat = createFakeAiCombat();
  const boards = table();
  const rolls = createFakeRollStore();
  rolls.addMember(CAMPAIGN, OWNER, 'gm');
  const turns = createFakeTurnStore({
    claim: options.claim === undefined ? gmClaim() : options.claim,
    position: options.position === undefined ? players : options.position,
    ...(options.after === undefined ? {} : { after: options.after }),
    progressThrows: options.progressThrows === true,
    ...(options.board === undefined ? {} : { board: options.board }),
    ...(options.companion === undefined ? {} : { companion: options.companion }),
  });
  for (const name of ['finish', 'fail'] as const) {
    const original = turns[name].bind(turns) as (...args: never[]) => Promise<TurnPosition | null>;
    turns[name] = (async (...args: never[]) => {
      order.push(name);
      return original(...args);
    }) as never;
  }
  const endTurn = combat.endTurn.bind(combat);
  combat.endTurn = async (...args) => {
    order.push('endTurn');
    return endTurn(...args);
  };
  const roundLog = createFakeRoundLog([{ author: 'Ana', text: LAST_LINE }]);
  const requests: unknown[] = [];
  const settled: NewAiCall[] = [];
  const reserved: (string | null)[] = [];
  const gmLoads: unknown[] = [];
  const companionLoads: unknown[] = [];
  const actors: StepActor[] = [];
  const order: string[] = [];
  const logs: string[] = [];
  /** What the step did to the scene and the townsfolk, in order. */
  const trace: string[] = [];
  const walked: string[] = [];
  const steps = options.steps ?? [];
  const spend = createFakeSpendReserver({
    dailySpent: options.spent ?? 0,
    monthlySpent: options.spent ?? 0,
  });
  const gmScene: GmScene | null =
    options.gmScene === undefined
      ? {
          blocks: [{ kind: 'scene', content: 'S', cacheable: false }],
          speakerIds: [T1, T2],
          gmMode: 'ia',
        }
      : options.gmScene;
  const companionScene: CompanionScene | null =
    options.companionScene === undefined
      ? {
          blocks: [{ kind: 'scene', content: 'C', cacheable: false }],
          tokenId: T1,
          characterId: 'ch1',
        }
      : options.companionScene;
  const common = {
    gm: {
      async takeTurn(request: unknown): Promise<GameMasterAnswer> {
        requests.push(request);
        const step = steps[requests.length - 1] ?? { narration: say('Fin.') };
        if ('error' in step) return { ok: false, error: step.error };
        return {
          ok: true,
          turn: { narration: step.narration ?? [], toolCalls: step.toolCalls ?? [], usage: USAGE },
        };
      },
    },
    tools: GM_TOOLS,
    validateNarration,
    spokeEvents,
    validateToolCall,
    boards,
    roles: boards,
    reserver: {
      async reserve(request: Parameters<typeof spend.reserve>[0]) {
        reserved.push(request.userId);
        return spend.reserve(request);
      },
      settle: spend.settle,
    },
    clock: { now: () => new Date(NOW) },
    budget: { dailyPerPersonMicrousd: 1_000_000, monthlyTotalMicrousd: 5_000_000 },
    log: (code: string) => logs.push(code),
    search: createFakeSearch(),
    touch: async () => ({ ok: true as const, trap: null }),
    move: createMoveHandler({
      store: boards,
      roles: boards,
      ...noDoors,
      movementFor: () => srdMovement,
      visionFor: () => srdVision,
    }),
    patch: createPatchHandler({ store: boards, roles: boards, visionFor: () => srdVision }),
    roll: createRollHandler({
      store: rolls,
      membership: rolls,
      settings: rolls,
      events: noRollEvents,
      rng: sequenceRng([14, 123456, 14, 123456]),
      sha256: webCryptoSha256,
      newId: () => 'e0000000-0000-4000-8000-000000000002',
    }),
    travel: noTravel,
    boardOfPlace: noBoardYet,
    rest: noRest,
    giveHomebrew: noGift,
    award: noGift,
    endConcentration: noConcentration,
    keepEffect: noLastingEffect,
    lostSpells: () => [],
    combat,
    sha256: webCryptoSha256,
    combatTools: GM_COMBAT_TOOLS,
    ...noDoors,
    movementFor: () => srdMovement,
    newId: () => 'e0000000-0000-4000-8000-000000000001',
  };
  const noted: [ownerId: string, campaignId: string][] = [];
  const scenes = {
    async load(request: unknown) {
      trace.push('scene');
      gmLoads.push(request);
      if (options.sceneThrows) throw new Error('the scene is unreadable');
      return gmScene;
    },
  };
  const proposals = createFakeProposalStore();
  const deps: AdvanceDeps<(typeof GM_TOOLS)[number]> = {
    roles: boards,
    turns,
    roundLog,
    scenes,
    companions: {
      async load(request) {
        companionLoads.push(request);
        return companionScene;
      },
    },
    boards: options.boardGone ? { ...boards, load: async () => null } : boards,
    combat,
    async walkAmbient(boardId) {
      trace.push('walk');
      walked.push(boardId);
      if (options.walkThrows) throw new Error('the walk failed');
    },
    takeNotes: (...args) => {
      trace.push('notes');
      noted.push(args);
    },
    gm(actor) {
      actors.push(actor);
      return {
        ...common,
        scenes,
        proposals,
        limits: { ...DEFAULT_TURN_LIMITS, estimateMicrousd: 100 },
      };
    },
    companion(actor) {
      actors.push(actor);
      return { ...common, limits: { ...DEFAULT_COMPANION_LIMITS, estimateMicrousd: 100 } };
    },
    clock: common.clock,
    leaseSeconds: 150,
    modelConfigured: options.modelConfigured ?? true,
    log: common.log,
  };
  return {
    deps,
    handler: createAdvanceHandler(deps),
    rolls,
    combat,
    order,
    turns,
    roundLog,
    proposals,
    requests,
    settled,
    reserved,
    gmLoads,
    companionLoads,
    actors,
    logs,
    trace,
    walked,
    noted,
  };
}

export const body = { action: 'advance', campaignId: CAMPAIGN };
export const ok = (reply: AdvanceReply) => {
  if (!reply.ok) throw new Error(`expected an answer, got ${reply.error}`);
  return reply;
};
