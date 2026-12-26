// Generated from src/server/turn/openStoryHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { fields, optional, reader, whole } from '../../domain/shared/schema.ts';
import type { SceneSource, TurnLine } from '../ai/gmPorts.ts';
import { type GmTurnHandlerDeps, playGmTurn } from '../ai/gmTurnHandler.ts';
import { namesOf } from '../ai/proposalNames.ts';
import type { TurnError } from '../ai/turnLoop.ts';
import type { BoardReader, CampaignRoles } from '../board/ports.ts';
import { uuid } from '../body.ts';
import { uuidFromKey } from '../combat/uuidFromKey.ts';
import type { GameEventStore, NewGameEvent } from '../gamelog/ports.ts';
import { eventsOf } from './stepEvents.ts';
import type { RoundLog, StepActor, StepEvent, StoryLog, TurnStore } from './turnPorts.ts';

export type OpenStoryReply =
  | { ok: true; narrated: number }
  | { ok: false; error: TurnError | 'human_gm' | 'already_begun'; scope?: 'daily' | 'monthly' };

export type OpenStoryDeps<Tool extends { name: string }> = {
  roles: CampaignRoles;
  turns: Pick<TurnStore, 'activeBoard'>;
  story: StoryLog;
  roundLog: RoundLog;
  scenes: SceneSource;
  boards: BoardReader;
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

export const ARRIVAL_INSTRUCTION =
  'The place the party had set out for has its map now, and they are standing in it: it is the current board. Tell their arrival in one short narration, with what they find and whoever of the story came along, and end by asking what they do. Do not take them anywhere else, reveal no secret and decide nothing for the characters.';

const parseOpenBody = reader(
  fields({
    campaignId: uuid,
    /** The request for a map whose place the party has reached: its arrival is told, not an opening. */
    arrival: optional(whole(1, Number.MAX_SAFE_INTEGER)),
  }),
);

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
 * With `arrival` it tells the arrival at the place whose map was asked for instead, which nobody else would: only for
 * the last request there is, and with what was said at the table before it.
 */
export function createOpenStoryHandler<Tool extends { name: string }>(deps: OpenStoryDeps<Tool>) {
  return async (userId: string, body: unknown): Promise<OpenStoryReply> => {
    const request = parseOpenBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const { campaignId, arrival } = request;
    if ((await deps.roles.roleOf(campaignId, userId)) !== 'gm') {
      return { ok: false, error: 'not_found' };
    }
    const boardId = await deps.turns.activeBoard(campaignId);
    if (boardId === null) return { ok: false, error: 'not_found' };
    const told =
      arrival === undefined
        ? await deps.story.begun(campaignId)
        : (await deps.story.mapAsked(campaignId)) !== arrival;
    if (told) return { ok: false, error: 'already_begun' };
    if (!deps.modelConfigured) return { ok: false, error: 'unavailable' };

    const turns: readonly TurnLine[] =
      arrival === undefined
        ? [{ author: OPENING_AUTHOR, text: OPENING_INSTRUCTION }]
        : [
            ...(await deps.roundLog.recent({ campaignId, upTo: null, withGm: true })),
            { author: OPENING_AUTHOR, text: ARRIVAL_INSTRUCTION },
          ];
    const scene = await deps.scenes.load({
      campaignId,
      boardId,
      userId,
      input: null,
      turns,
    });
    if (scene === null) return { ok: false, error: 'not_found' };
    if (scene.gmMode !== 'ia') return { ok: false, error: 'human_gm' };

    const gmDeps = deps.gm(ACTOR);
    const stepKey =
      arrival === undefined ? `open:${campaignId}` : `arrive:${campaignId}:${arrival}`;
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
