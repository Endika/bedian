// Generated from src/server/ai/turnLoop.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { costOf, PRICES } from '../../domain/ai/CostLedger.ts';
import type {
  AiErrorCode,
  ContextBlock,
  GmTurnDeps,
  NarrationBlock,
  NarrationVerdict,
  SpokeEvent,
  TurnRole,
} from './gmPorts.ts';
import type { ToolContext, ToolResult, ToolRunner } from './gmToolRunner.ts';
import { shapeBlocks } from './turnShape.ts';

type BudgetScope = 'daily' | 'monthly';

export type TurnStop = 'done' | 'max_steps' | 'time_budget' | AiErrorCode;

export type TurnError = 'invalid_request' | 'not_found' | AiErrorCode;

/** What the person is told of a tool call: `detail`, which is for the model, stays on the server. */
export type ToolReport =
  | Extract<ToolResult, { ok: true }>
  | Omit<Extract<ToolResult, { ok: false }>, 'detail'>;

export const toolReport = (result: ToolResult): ToolReport => {
  // Stryker disable next-line ConditionalExpression: equivalent, a result that went well has no detail to strip
  if (result.ok) return result;
  const { detail: _detail, ...rest } = result;
  return rest;
};

export type TurnReply =
  | {
      ok: true;
      /** Every action of the turn is the AI's; a person at the game master's seat is a different mode. */
      actor: 'ia';
      steps: number;
      stop: TurnStop;
      blocks: NarrationBlock[];
      /** Whether the code refused the narration of any step: a turn with no blocks that did, did not choose to be silent. */
      refused?: true;
      spoke: SpokeEvent[];
      tools: ToolReport[];
    }
  | { ok: false; error: TurnError; scope?: BudgetScope };

/** What the loop shares between the game master and the companions: everything but who is asking. */
export type TurnLoopDeps<Tool extends { name: string }> = Pick<
  GmTurnDeps<Tool>,
  | 'gm'
  | 'tools'
  | 'spokeEvents'
  | 'validateToolCall'
  | 'reserver'
  | 'clock'
  | 'budget'
  | 'limits'
  | 'prices'
  | 'log'
>;

/** One turn to play, once the caller is known to be allowed to ask for it. */
export type TurnPlay = ToolContext & {
  /** Who plays: the role the calls are recorded under in the ledger, and how strictly the model's text is read. */
  role: TurnRole;
  blocks: readonly ContextBlock[];
  validateNarration(raw: unknown): NarrationVerdict;
  run: ToolRunner;
  /** What the table read lately, to drop a narration that only says it again. */
  earlier?: readonly string[] | undefined;
  /**
   * For a turn that only proposes: the first step whose narration is accepted ends the turn, calls
   * or not, and a step whose narration is refused is thrown away whole, its calls too, so that
   * nothing of it is validated, run or kept.
   */
  endsAtAcceptedNarration?: boolean;
  /** Names the step: the keys of what its calls roll and write come from it and from the place of each call. */
  stepKey?: string | undefined;
};

const FEEDBACK_HEADER =
  'What happened to your calls so far in this turn. Fix every error and go on, or answer without tool calls when the scene is done.';

const DISCARDED_CALLS =
  '- the tool calls of this step were not taken: send them again if you still want them';

const describe = (result: ToolResult): string => {
  const name = result.name ?? 'unknown tool';
  const data = JSON.stringify(result.data);
  if (result.ok) return `- ${result.id} ${name}: ok ${data}`;
  return `- ${result.id} ${name}: error ${result.code} ${data}${result.detail === undefined ? '' : ` (${result.detail})`}`;
};

/**
 * The loop of a turn of the AI, whoever plays it. Before each model call its estimate is booked
 * against the spend caps, and after it the booking is settled with what the call really cost. Each answer is checked by the code: narration that does not fit
 * is refused, and every tool call is validated and then run. Whatever is wrong goes back to the model
 * in the next step, which is bounded by the number of steps and by the time. Effects are saved as
 * they happen, so a turn that stops early still answers with what was done.
 */
export async function playTurn<Tool extends { name: string }>(
  deps: TurnLoopDeps<Tool>,
  play: TurnPlay,
): Promise<TurnReply> {
  const { limits } = deps;
  const { userId, campaignId, boardId } = play;
  const context = { userId, campaignId, boardId };
  const now = () => deps.clock.now().getTime();
  const blocks: NarrationBlock[] = [];
  const tools: ToolResult[] = [];
  const feedback: string[] = [];
  let refused = false;
  const startedAt = now();
  let steps = 0;

  const finish = (stop: TurnStop): TurnReply => {
    // Stryker disable next-line ArrayDeclaration: equivalent, a one-word line is never judged a repeat, so what the default holds changes nothing
    const shaped = shapeBlocks(play.role, blocks, play.earlier ?? []);
    if (shaped.repeated > 0) deps.log('narration_repeat_dropped');
    if (shaped.surplus > 0) deps.log('narration_surplus_dropped');
    return {
      ok: true,
      actor: 'ia',
      steps,
      stop,
      blocks: shaped.blocks,
      ...(refused ? { refused: true } : {}),
      spoke: deps.spokeEvents(shaped.blocks),
      tools: tools.map(toolReport),
    };
  };

  const halt = (stop: AiErrorCode, scope?: BudgetScope): TurnReply => {
    if (steps > 0) return finish(stop);
    return scope === undefined ? { ok: false, error: stop } : { ok: false, error: stop, scope };
  };

  while (steps < limits.maxSteps) {
    if (steps > 0 && now() - startedAt >= limits.timeBudgetMs) return finish('time_budget');
    const reserved = await deps.reserver.reserve({
      userId,
      campaignId,
      estimateMicrousd: limits.estimateMicrousd,
      limits: deps.budget,
    });
    if (!reserved.ok) {
      return reserved.error === 'out_of_budget'
        ? halt('out_of_budget', reserved.scope)
        : halt('unavailable');
    }

    const calledAt = now();
    const answer = await deps.gm.takeTurn({
      role: play.role,
      context: [
        ...play.blocks,
        ...(feedback.length === 0
          ? []
          : [
              {
                kind: 'turns' as const,
                content: [FEEDBACK_HEADER, ...feedback].join('\n'),
                cacheable: false,
              },
            ]),
      ],
      tools: deps.tools,
    });
    if (!answer.ok) return halt(answer.error);
    steps += 1;
    const { usage } = answer.turn;
    const { model, ...tokens } = usage;
    const cost = costOf(tokens, model, deps.prices ?? PRICES);
    if (cost.ok) {
      const settled = await deps.reserver.settle(reserved.id, {
        userId,
        campaignId,
        role: play.role,
        model,
        ...tokens,
        costMicrousd: cost.microusd,
        durationMs: now() - calledAt,
      });
      if (!settled.ok) deps.log(`ledger_${settled.error}`);
    } else {
      deps.log(`ledger_${cost.error}`);
    }

    const lines: string[] = [];
    if (answer.turn.read !== undefined) deps.log(`narration_read: ${answer.turn.read}`);
    const narration = play.validateNarration(answer.turn.narration);
    if (narration.ok) {
      blocks.push(...narration.blocks);
    } else {
      refused = true;
      deps.log(`narration_refused: ${narration.error}`);
      lines.push(`- narration refused: ${narration.error}`);
      if (play.endsAtAcceptedNarration) {
        feedback.push(`Step ${steps}:`, ...lines, DISCARDED_CALLS);
        continue;
      }
    }

    const results: ToolResult[] = [];
    for (const [index, raw] of answer.turn.toolCalls.entries()) {
      if (index >= limits.maxCallsPerStep) {
        results.push({
          id: raw.id,
          name: null,
          ok: false,
          code: 'too_many_calls',
          data: {},
          detail: `at most ${limits.maxCallsPerStep} tool calls per answer`,
        });
        continue;
      }
      const verdict = deps.validateToolCall(raw, deps.tools);
      results.push(
        verdict.ok
          ? await play.run(
              {
                ...context,
                callKey:
                  play.stepKey === undefined ? undefined : `${play.stepKey}:${steps}:${index}`,
              },
              verdict.call,
            )
          : {
              id: verdict.callId,
              name: null,
              ok: false,
              code: 'invalid_call',
              data: {},
              detail: verdict.error,
            },
      );
    }
    tools.push(...results);
    feedback.push(`Step ${steps}:`, ...lines, ...results.map(describe));

    if (narration.ok && (results.length === 0 || play.endsAtAcceptedNarration))
      return finish('done');
  }
  return finish('max_steps');
}
