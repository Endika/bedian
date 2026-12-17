// Generated from src/server/ai/companionTurnHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { parseCompanionBody } from './companionBody.ts';
import type { CompanionScene, CompanionSceneSource } from './companionPorts.ts';
import { restrictToCompanion } from './companionToolRunner.ts';
import { ownVoice } from './companionVoice.ts';
import { isGameMasterOfBoard } from './gmAccess.ts';
import type { GmTurnDeps, TurnLimits } from './gmPorts.ts';
import { createToolRunner, type ToolRunnerDeps } from './gmToolRunner.ts';
import { playTurn, type TurnReply } from './turnLoop.ts';

/** A companion does one thing, speaks or moves: it needs a step to act and one to see the result. */
export const DEFAULT_COMPANION_LIMITS: TurnLimits = {
  maxSteps: 2,
  maxCallsPerStep: 2,
  timeBudgetMs: 30_000,
  estimateMicrousd: 25_000,
};

export type CompanionTurnReply = TurnReply;

export type CompanionTurnHandlerDeps<Tool extends { name: string }> = Omit<
  GmTurnDeps<Tool>,
  'scenes'
> &
  Omit<ToolRunnerDeps, 'boards'> & { companions: CompanionSceneSource };

export type CompanionTurnPlayDeps<Tool extends { name: string }> = Omit<
  CompanionTurnHandlerDeps<Tool>,
  'companions'
>;

/** What a companion's turn that is already allowed needs besides its scene. */
export type CompanionTurnContext = {
  userId: string;
  campaignId: string;
  boardId: string;
  limits: TurnLimits;
};

/**
 * Plays the turn of an AI companion in its scene, as `context.userId`. The caller has already decided
 * that this person may ask for it: nothing is checked here. The companion acts as its own character
 * only: the catalogue is the companion's, and the calls and the speech that are not its own are
 * refused by the code before they reach a use case. It may narrate what it does, and speech is only
 * ever in its own voice.
 */
export function playCompanionTurn<Tool extends { name: string }>(
  deps: CompanionTurnPlayDeps<Tool>,
  context: CompanionTurnContext,
  scene: CompanionScene,
): Promise<CompanionTurnReply> {
  return playTurn(
    { ...deps, limits: context.limits },
    {
      userId: context.userId,
      campaignId: context.campaignId,
      boardId: context.boardId,
      role: 'companion',
      blocks: scene.blocks,
      validateNarration: (raw) => deps.validateNarration(ownVoice(raw, scene), [scene.tokenId]),
      run: restrictToCompanion(createToolRunner(deps), scene),
    },
  );
}

/**
 * One turn of an AI companion. Only the game master of the campaign may ask for it (in solo play, the
 * owner), and the board must be the campaign's: anyone else gets `not_found`.
 */
export function createCompanionTurnHandler<Tool extends { name: string }>(
  deps: CompanionTurnHandlerDeps<Tool>,
) {
  return async (userId: string, body: unknown): Promise<CompanionTurnReply> => {
    const request = parseCompanionBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    if (!(await isGameMasterOfBoard(deps, userId, request.campaignId, request.boardId))) {
      return { ok: false, error: 'not_found' };
    }
    const scene = await deps.companions.load({ ...request, userId });
    if (!scene) return { ok: false, error: 'not_found' };

    return playCompanionTurn(
      deps,
      { userId, campaignId: request.campaignId, boardId: request.boardId, limits: deps.limits },
      scene,
    );
  };
}
