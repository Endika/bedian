// Generated from src/server/ai/companionTurnHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type PlayedTurn, restrictToCombatant } from './combatantToolRunner.ts';
import type { CompanionScene } from './companionPorts.ts';
import { restrictToCompanion } from './companionToolRunner.ts';
import { ownVoice } from './companionVoice.ts';
import type { GmTurnDeps, TurnLimits } from './gmPorts.ts';
import { createToolRunner, type ToolRunnerDeps } from './gmToolRunner.ts';
import { playTurn, type TurnReply } from './turnLoop.ts';

/** A companion does one thing: it needs a step to act and one to see the result. A spell in a combat is three calls: the slot, what it does and the action. */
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
    /** What the companion is offered while there is a combat. */
    combatTools: readonly Tool[];
  };

/** What a companion's turn that is already allowed needs besides its scene. */
export type CompanionTurnContext = {
  userId: string;
  campaignId: string;
  boardId: string;
  limits: TurnLimits;
  /** What the table read lately: a narration that repeats it is dropped. */
  earlier?: readonly string[] | undefined;
  /** The turn of the combat the companion plays, when there is one. */
  combat?: PlayedTurn | undefined;
  /** Names the step, so the calls of a retried step do not act twice. */
  stepKey?: string | undefined;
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
