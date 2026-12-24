// Generated from src/server/turn/openStoryHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { SceneSource, TurnLine } from '../ai/gmPorts.ts';
import { type GmTurnHandlerDeps, playGmTurn } from '../ai/gmTurnHandler.ts';
import { namesOf } from '../ai/proposalNames.ts';
import type { TurnError } from '../ai/turnLoop.ts';
import type { BoardStore, CampaignRoles } from '../board/ports.ts';
import { parseCampaignBody } from '../body.ts';
import { uuidFromKey } from '../combat/uuidFromKey.ts';
import type { GameEventStore, NewGameEvent } from '../gamelog/ports.ts';
import { eventsOf } from './stepEvents.ts';
import type { StepActor, StepEvent, StoryLog, TurnStore } from './turnPorts.ts';

export type OpenStoryReply =
  | { ok: true; narrated: number }
  | { ok: false; error: TurnError | 'human_gm' | 'already_begun'; scope?: 'daily' | 'monthly' };

export type OpenStoryDeps<Tool extends { name: string }> = {
  roles: CampaignRoles;
  turns: Pick<TurnStore, 'activeBoard'>;
  story: StoryLog;
  scenes: SceneSource;
  boards: BoardStore;
  events: GameEventStore;
  /** The deps of a turn whose rolls are written as the actor. */
  gm(actor: StepActor): GmTurnHandlerDeps<Tool>;
  /** Whether a model is wired: without one the turn could only fail. */
  modelConfigured: boolean;
};

/** Who says the line that asks the model to open: nobody at the table. */
export const OPENING_AUTHOR = 'Sistema';

export const OPENING_INSTRUCTION =
  "The story has not begun and nobody has spoken yet. Open the current scene: from the dossier's hook and premise and the summary and place of the current scene, set it in one short narration, greet the party and end by asking what they do. Reveal no secret and decide nothing for the characters.";

const OPENING: readonly TurnLine[] = [{ author: OPENING_AUTHOR, text: OPENING_INSTRUCTION }];

const ACTOR: StepActor = { kind: 'ai_gm' };

const lineOf = (campaignId: string, event: StepEvent, requestKey: string): NewGameEvent => {
  const base = {
    campaignId,
    actor: event.actor,
    visibility: 'all',
    audienceUserId: null,
    requestKey,
  } as const;
  return event.kind === 'narration'
    ? { ...base, kind: 'narration', body: { text: event.body.text } }
    : {
        ...base,
        kind: 'speech',
        body: { token_id: event.body.tokenId, name: event.body.name, text: event.body.text },
      };
};

/**
 * The game master of the AI tells the opening of the scene when a campaign begins, without waiting for a
 * person to write. Only the game master of the campaign may ask, at a table the AI runs, and only before
 * the story has begun: afterwards it answers `already_begun` and does nothing. The lines are written
 * under keys of the campaign, so a repeat after a lost answer writes nothing twice.
 */
export function createOpenStoryHandler<Tool extends { name: string }>(deps: OpenStoryDeps<Tool>) {
  return async (userId: string, body: unknown): Promise<OpenStoryReply> => {
    const request = parseCampaignBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const { campaignId } = request;
    if ((await deps.roles.roleOf(campaignId, userId)) !== 'gm') {
      return { ok: false, error: 'not_found' };
    }
    const boardId = await deps.turns.activeBoard(campaignId);
    if (boardId === null) return { ok: false, error: 'not_found' };
    if (await deps.story.begun(campaignId)) return { ok: false, error: 'already_begun' };
    if (!deps.modelConfigured) return { ok: false, error: 'unavailable' };

    const scene = await deps.scenes.load({
      campaignId,
      boardId,
      userId,
      input: null,
      turns: OPENING,
    });
    if (scene === null) return { ok: false, error: 'not_found' };
    if (scene.gmMode !== 'ia') return { ok: false, error: 'human_gm' };

    const gmDeps = deps.gm(ACTOR);
    const stepKey = `open:${campaignId}`;
    const reply = await playGmTurn(
      gmDeps,
      {
        userId,
        campaignId,
        boardId,
        input: null,
        limits: gmDeps.limits,
        stepKey,
      },
      scene,
    );
    if (!reply.ok) {
      return reply.scope === undefined
        ? { ok: false, error: reply.error }
        : { ok: false, error: reply.error, scope: reply.scope };
    }
    if (reply.blocks.length === 0) return { ok: false, error: 'invalid_reply' };

    const board = await deps.boards.load(boardId);
    const names = board ? namesOf(board.tokens, reply.blocks, []) : {};
    const events = eventsOf(reply.blocks, ACTOR, names);
    for (const [index, event] of events.entries()) {
      const requestKey = await uuidFromKey(gmDeps.sha256, stepKey, index);
      const saved = await deps.events.append(lineOf(campaignId, event, requestKey));
      if (!saved.ok) return { ok: false, error: 'unavailable' };
    }
    return { ok: true, narrated: events.length };
  };
}
