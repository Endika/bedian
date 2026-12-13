// Generated from src/server/ai/gmTurnHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { checkBudget, recordCall } from './budget.ts';
import { parseGmBody } from './gmBody.ts';
import type { AiErrorCode, GmTurnDeps, NarrationBlock, SpokeEvent, TurnLimits } from './gmPorts.ts';
import { createToolRunner, type ToolResult, type ToolRunnerDeps } from './gmToolRunner.ts';

/**
 * Four steps are enough to move, ask for a roll, read the result and narrate; a model that needs more
 * is going in circles. 8 calls in one answer is a full round of a scene. 60 s of waiting for the
 * model is under half of the 150 s that an Edge Function may take to answer, which leaves room for
 * the one step that may start just before the limit (the Bedrock adapter must give up on a single
 * call within 30 s). 50 000 micro-USD is 0.05 USD, about 10 000 tokens read and 1 000 written.
 */
export const DEFAULT_TURN_LIMITS: TurnLimits = {
  maxSteps: 4,
  maxCallsPerStep: 8,
  timeBudgetMs: 60_000,
  estimateMicrousd: 50_000,
};

type BudgetScope = 'daily' | 'monthly';

export type GmStop = 'done' | 'max_steps' | 'time_budget' | AiErrorCode;

export type GmTurnError = 'invalid_request' | 'not_found' | AiErrorCode;

/** What the person is told of a tool call: `detail`, which is for the model, stays on the server. */
export type ToolReport =
  | Extract<ToolResult, { ok: true }>
  | Omit<Extract<ToolResult, { ok: false }>, 'detail'>;

const report = (result: ToolResult): ToolReport => {
  // Stryker disable next-line ConditionalExpression: equivalent, a result that went well has no detail to strip
  if (result.ok) return result;
  const { detail: _detail, ...rest } = result;
  return rest;
};

export type GmTurnReply =
  | {
      ok: true;
      /** Every action of the turn is the AI's; a person at the game master's seat is a different mode. */
      actor: 'ia';
      steps: number;
      stop: GmStop;
      blocks: NarrationBlock[];
      spoke: SpokeEvent[];
      tools: ToolReport[];
    }
  | { ok: false; error: GmTurnError; scope?: BudgetScope };

export type GmTurnHandlerDeps<Tool extends { name: string }> = GmTurnDeps<Tool> &
  Omit<ToolRunnerDeps, 'boards'>;

const FEEDBACK_HEADER =
  'What happened to your calls so far in this turn. Fix every error and go on, or answer without tool calls when the scene is done.';

const describe = (result: ToolResult): string => {
  const name = result.name ?? 'unknown tool';
  const data = JSON.stringify(result.data);
  if (result.ok) return `- ${result.id} ${name}: ok ${data}`;
  return `- ${result.id} ${name}: error ${result.code} ${data}${result.detail === undefined ? '' : ` (${result.detail})`}`;
};

/**
 * One turn of the game master. Only a game master of the campaign may ask for it, and the board must
 * be the campaign's: anyone else gets `not_found`. Before each model call the spend caps are checked
 * and after it the call is recorded. Each answer is checked by the code: narration that does not
 * fit is refused, and every tool call is validated and then run through the use case a person would
 * use. Whatever is wrong goes back to the model in the next step, which is bounded by the number of
 * steps and by the time. Effects are saved as they happen, so a turn that stops early still answers
 * with what was done.
 */
export function createGmTurnHandler<Tool extends { name: string }>(deps: GmTurnHandlerDeps<Tool>) {
  const run = createToolRunner(deps);
  const { limits } = deps;
  const now = () => deps.clock.now().getTime();

  return async (userId: string, body: unknown): Promise<GmTurnReply> => {
    const request = parseGmBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const role = await deps.roles.roleOf(request.campaignId, userId);
    const board = role === 'gm' ? await deps.boards.load(request.boardId) : null;
    if (!board || board.campaignId !== request.campaignId) return { ok: false, error: 'not_found' };
    const scene = await deps.scenes.load({ ...request, userId });
    if (!scene) return { ok: false, error: 'not_found' };

    const context = { userId, campaignId: request.campaignId, boardId: request.boardId };
    const blocks: NarrationBlock[] = [];
    const tools: ToolResult[] = [];
    const feedback: string[] = [];
    const startedAt = now();
    let steps = 0;

    const finish = (stop: GmStop): GmTurnReply => ({
      ok: true,
      actor: 'ia',
      steps,
      stop,
      blocks,
      spoke: deps.spokeEvents(blocks),
      tools: tools.map(report),
    });

    const halt = (stop: AiErrorCode, scope?: BudgetScope): GmTurnReply => {
      if (steps > 0) return finish(stop);
      return scope === undefined ? { ok: false, error: stop } : { ok: false, error: stop, scope };
    };

    while (steps < limits.maxSteps) {
      if (steps > 0 && now() - startedAt >= limits.timeBudgetMs) return finish('time_budget');
      const budget = await checkBudget(
        { store: deps.ledger, clock: deps.clock, limits: deps.budget },
        userId,
        limits.estimateMicrousd,
      );
      if (!budget.ok) {
        return budget.error === 'out_of_budget'
          ? halt('out_of_budget', budget.scope)
          : halt('unavailable');
      }

      const calledAt = now();
      const answer = await deps.gm.takeTurn({
        context: [
          ...scene.blocks,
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
      const recorded = await recordCall(
        deps.ledger,
        {
          userId,
          campaignId: request.campaignId,
          role: 'gm',
          model,
          usage: tokens,
          durationMs: now() - calledAt,
        },
        deps.prices,
      );
      if (!recorded.ok) deps.log(`ledger_${recorded.error}`);

      const lines: string[] = [];
      const narration = deps.validateNarration(answer.turn.narration, scene.speakerIds);
      if (narration.ok) blocks.push(...narration.blocks);
      else lines.push(`- narration refused: ${narration.error}`);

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
            ? await run(context, verdict.call)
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

      if (narration.ok && results.length === 0) return finish('done');
    }
    return finish('max_steps');
  };
}
