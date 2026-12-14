// Generated from src/server/ai/gmTurnHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isGameMasterOfBoard } from './gmAccess.ts';
import { parseGmBody } from './gmBody.ts';
import type { GmTurnDeps, TurnLimits } from './gmPorts.ts';
import { createToolRunner, type ToolRunnerDeps } from './gmToolRunner.ts';
import { playTurn, type TurnError, type TurnReply } from './turnLoop.ts';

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

/** What one Bedrock call may write: the narration and its tool calls, about the 1 000 tokens the estimate counts. */
export const GM_MAX_OUTPUT_TOKENS = 1_024;

/** One Bedrock call gives up after 30 s, as `DEFAULT_TURN_LIMITS` expects, half of the turn's time budget. */
export const GM_CALL_TIMEOUT_MS = 30_000;

/** The reply of a game master's turn. */
export type GmTurnReply = TurnReply | { ok: false; error: 'human_gm' };
export type GmTurnError = TurnError | 'human_gm';

export type GmTurnHandlerDeps<Tool extends { name: string }> = GmTurnDeps<Tool> &
  Omit<ToolRunnerDeps, 'boards'>;

/**
 * One turn of the game master. Only a game master of the campaign may ask for it, and the board must
 * be the campaign's: anyone else gets `not_found`. The turn itself is played by `playTurn`, and every
 * tool call is run through the use case a person would use.
 */
export function createGmTurnHandler<Tool extends { name: string }>(deps: GmTurnHandlerDeps<Tool>) {
  const run = createToolRunner(deps);

  return async (userId: string, body: unknown): Promise<GmTurnReply> => {
    const request = parseGmBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    if (!(await isGameMasterOfBoard(deps, userId, request.campaignId, request.boardId))) {
      return { ok: false, error: 'not_found' };
    }
    const scene = await deps.scenes.load({ ...request, userId });
    if (!scene) return { ok: false, error: 'not_found' };
    if (scene.gmMode === 'humano') return { ok: false, error: 'human_gm' };

    return playTurn(deps, {
      userId,
      campaignId: request.campaignId,
      boardId: request.boardId,
      role: 'gm',
      blocks: scene.blocks,
      validateNarration: (raw) => deps.validateNarration(raw, scene.speakerIds),
      run,
    });
  };
}
