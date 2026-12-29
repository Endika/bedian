import { GM_COMBAT_TOOLS, GM_TOOLS } from '../../../src/application/ai/gmTools';
import { spokeEvents, validateNarration } from '../../../src/application/ai/narration';
import { validateToolCall } from '../../../src/application/ai/validateToolCall';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { srdVision } from '../../../src/domain/mechanics/srd/srdVision';
import type { BudgetLimits } from '../../../src/server/ai/budget';
import type {
  ContextBlock,
  GameMasterAnswer,
  GmScene,
  RawToolCall,
  TurnLimits,
} from '../../../src/server/ai/gmPorts';
import {
  createGmTurnHandler,
  DEFAULT_TURN_LIMITS,
  type GmTurnHandlerDeps,
  type GmTurnReply,
} from '../../../src/server/ai/gmTurnHandler';
import type { NewAiCall, SpendReserver } from '../../../src/server/ai/ports';
import { createMoveHandler } from '../../../src/server/board/moveHandler';
import { createPatchHandler } from '../../../src/server/board/patchHandler';
import { createRollHandler } from '../../../src/server/dice/rollHandler';
import { createFakeAiCombat } from '../../fakes/fakeAiCombat';
import { createFakeProposalStore } from '../../fakes/fakeProposalStore';
import { createFakeRollStore } from '../../fakes/fakeRollStore';
import { createFakeSearch } from '../../fakes/fakeSearch';
import { createFakeSpendReserver } from '../../fakes/fakeSpendReserver';
import { noBoardYet, noTravel } from '../../fakes/fakeTravel';
import { noConcentration, noLastingEffect } from '../../fakes/noConcentration';
import { noDoors } from '../../fakes/noDoors';
import { noGift } from '../../fakes/noGift';
import { noRollEvents } from '../../fakes/rollEvents';
import { sequenceRng } from '../../fakes/sequenceRng';
import { board, table } from '../board/boardFixtures';

export const CAMPAIGN = board().campaignId;

export const BOARD = board().id;

export const GM = 'gm';

export const HAIKU = 'eu.anthropic.claude-haiku-4-5-20251001-v1:0';

export const USAGE = {
  inputTokens: 1000,
  outputTokens: 100,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  model: HAIKU,
};

export const HAIKU_COST = 1650;

export type Step =
  | {
      narration?: unknown;
      toolCalls?: RawToolCall[];
      usage?: typeof USAGE;
      advanceMs?: number;
    }
  | { error: 'unavailable' | 'out_of_budget' | 'invalid_reply' | 'timeout'; advanceMs?: number };

export type Options = {
  steps?: readonly Step[] | ((index: number) => Step);
  limits?: Partial<TurnLimits>;
  budget?: BudgetLimits;
  scene?: GmScene | null;
  boardOverrides?: Parameters<typeof table>[0];
  insert?: 'ok' | 'fail';
  spentToday?: number;
  gmEverywhere?: boolean;
};

export const move = (id: string, tokenId: string, x: number, y: number): RawToolCall => ({
  id,
  name: 'move_token',
  arguments: { tokenId, x, y },
});

export const rollCall = (id: string): RawToolCall => ({
  id,
  name: 'request_roll',
  arguments: { characterId: 'ch1', dice: '1d20+5>=15', reason: 'Stealth check' },
});

export const say = (text: string) => [{ kind: 'narration', text }];

export function setup(options: Options = {}) {
  const boards = table(options.boardOverrides);
  const rolls = createFakeRollStore();
  const proposals = createFakeProposalStore();
  rolls.addMember(CAMPAIGN, GM, 'gm');
  let time = Date.parse('2026-12-14T10:00:00.000Z');
  const clock = { now: () => new Date(time) };
  const requests: {
    role: string;
    context: readonly ContextBlock[];
    tools: readonly unknown[];
    mustTell?: boolean;
  }[] = [];
  const inserted: NewAiCall[] = [];
  const queries: { userId: string | null }[] = [];
  const logs: string[] = [];
  const loads: unknown[] = [];
  const rested: unknown[] = [];
  const steps = options.steps ?? [];
  const stepAt = (index: number): Step =>
    typeof steps === 'function' ? steps(index) : (steps[index] ?? { narration: say('The end.') });

  const base = createFakeSpendReserver({
    dailySpent: options.spentToday ?? 0,
    monthlySpent: options.spentToday ?? 0,
    settleFails: options.insert === 'fail',
  });
  const reserver: SpendReserver = {
    async reserve(request) {
      queries.push({ userId: request.userId });
      return base.reserve(request);
    },
    async settle(id, call) {
      inserted.push(call);
      return base.settle(id, call);
    },
  };
  const scene: GmScene | null =
    options.scene === undefined
      ? {
          blocks: [
            { kind: 'rules', content: 'R', cacheable: true },
            { kind: 'scene', content: 'S', cacheable: false },
          ],
          speakerIds: ['npc-1'],
          gmMode: 'ia',
        }
      : options.scene;
  const combat = createFakeAiCombat();
  const deps: GmTurnHandlerDeps<(typeof GM_TOOLS)[number]> = {
    gm: {
      async takeTurn(request): Promise<GameMasterAnswer> {
        requests.push(request);
        const step = stepAt(requests.length - 1);
        time += step.advanceMs ?? 0;
        if ('error' in step) return { ok: false, error: step.error };
        return {
          ok: true,
          turn: {
            narration: step.narration ?? [],
            toolCalls: step.toolCalls ?? [],
            usage: step.usage ?? USAGE,
          },
        };
      },
    },
    tools: GM_TOOLS,
    validateNarration,
    spokeEvents,
    validateToolCall,
    scenes: {
      async load(request) {
        loads.push(request);
        return scene;
      },
    },
    boards,
    proposals,
    roles: options.gmEverywhere ? { roleOf: async () => 'gm' as const } : boards,
    reserver,
    clock,
    budget: options.budget ?? {
      dailyPerPersonMicrousd: 1_000_000,
      monthlyTotalMicrousd: 5_000_000,
    },
    limits: { ...DEFAULT_TURN_LIMITS, estimateMicrousd: 100, ...options.limits },
    log: (code) => logs.push(code),
    search: createFakeSearch(),
    touch: async () => ({ ok: true, trap: null }),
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
      rng: sequenceRng([14, 123456, 14, 123456, 14, 123456, 14, 123456]),
      sha256: webCryptoSha256,
      newId: () => 'e0000000-0000-4000-8000-000000000002',
    }),
    travel: noTravel,
    boardOfPlace: noBoardYet,
    giveHomebrew: noGift,
    award: noGift,
    endConcentration: noConcentration,
    keepEffect: noLastingEffect,
    lostSpells: () => [],
    rest: async (_userId, body) => {
      rested.push(body);
      return { ok: true, day: 4 };
    },
    combat,
    sha256: webCryptoSha256,
    combatTools: GM_COMBAT_TOOLS,
    ...noDoors,
    movementFor: () => srdMovement,
    newId: (() => {
      let n = 0;
      return () => `e0000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
    })(),
  };
  const handler = createGmTurnHandler(deps);
  return {
    deps,
    combat,
    sha256: webCryptoSha256,
    handler,
    boards,
    rolls,
    proposals,
    requests,
    inserted,
    queries,
    logs,
    loads,
    rested,
  };
}

export const body = (extra: object = {}) => ({ campaignId: CAMPAIGN, boardId: BOARD, ...extra });

export const ok = (reply: GmTurnReply) => {
  if (!reply.ok) throw new Error(`expected an answer, got ${reply.error}`);
  if ('proposed' in reply) throw new Error('expected a turn played in the open, got a proposal');
  return reply;
};
