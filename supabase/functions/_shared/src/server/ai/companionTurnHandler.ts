// Generated from src/server/ai/companionTurnHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type PlayedTurn, restrictToCombatant } from './combatantToolRunner.ts';
import type { CompanionScene } from './companionPorts.ts';
import { restrictToCompanion } from './companionToolRunner.ts';
import { ownVoice } from './companionVoice.ts';
import type { GmTurnDeps, TurnLimits } from './gmPorts.ts';
import { createToolRunner, type ToolRunnerDeps } from './gmToolRunner.ts';
import { playTurn, type TurnReply } from './turnLoop.ts';

/** A spell in combat is three calls: slot, effect, action. */
export const DEFAULT_COMPANION_LIMITS: TurnLimits = {
  maxSteps: 2,
  maxCallsPerStep: 3,
  timeBudgetMs: 30_000,
  estimateMicrousd: 25_000,
};

export type CompanionTurnReply = TurnReply;

export type CompanionTurnPlayDeps<Tool extends { name: string }> = Omit<
  GmTurnDeps<Tool>,
  'scenes'
> &
  Omit<ToolRunnerDeps, 'boards'> & {
    combatTools: readonly Tool[];
  };

export type CompanionTurnContext = {
  userId: string;
  campaignId: string;
  boardId: string;
  limits: TurnLimits;
  /** A narration that repeats one of these is dropped. */
  earlier?: readonly string[] | undefined;
  combat?: PlayedTurn | undefined;
  /** So the calls of a retried step do not act twice. */
  stepKey?: string | undefined;
};

/** Authorises nothing: the caller has already decided that this person may ask. */
export function playCompanionTurn<Tool extends { name: string }>(
  deps: CompanionTurnPlayDeps<Tool>,
  context: CompanionTurnContext,
  scene: CompanionScene,
): Promise<CompanionTurnReply> {
  return playTurn(
    { ...deps, limits: context.limits, tools: context.combat ? deps.combatTools : deps.tools },
    {
      userId: context.userId,
      campaignId: context.campaignId,
      boardId: context.boardId,
      role: 'companion',
      blocks: scene.blocks,
      validateNarration: (raw) => deps.validateNarration(ownVoice(raw, scene), [scene.tokenId]),
      run: restrictToCompanion(
        context.combat
          ? restrictToCombatant(createToolRunner(deps), deps.combat, context.combat)
          : createToolRunner(deps),
        scene,
        context.combat !== undefined,
      ),
      names: scene.names,
      earlier: context.earlier,
      stepKey: context.stepKey,
      maySayNothing: context.combat !== undefined,
    },
  );
}
