// Generated from src/server/ai/gmToolRunner.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { allegianceOf, toMapToken } from '../../domain/board/BoardToken.ts';
import { findPath, type Route } from '../../domain/board/findPath.ts';
import { findPathNear } from '../../domain/board/findPathNear.ts';
import type { Sha256 } from '../../domain/dice/commitment.ts';
import type { Allegiance, MovementPolicy } from '../../domain/mechanics/MovementPolicy.ts';
import type { MoveReply, Stopped } from '../board/moveHandler.ts';
import type { PatchReply } from '../board/patchHandler.ts';
import type { BoardStore, LoadedBoard } from '../board/ports.ts';
import type { SearchReply } from '../board/searchHandler.ts';
import type { AiCombat } from '../combat/aiCombat.ts';
import { uuidFromKey } from '../combat/uuidFromKey.ts';
import { MAX_PURPOSE_LENGTH } from '../dice/rollBody.ts';
import type { RollReply } from '../dice/rollHandler.ts';
import type { ApplyReply } from '../rest/restApply.ts';
import { createCombatTools } from './combatToolRunner.ts';
import type { ToolCall } from './gmPorts.ts';
import type { GiveHomebrew } from './homebrewGift.ts';
import type { TravelReply } from './placeTravel.ts';
import { fail, type ResultData, succeed, type ToolContext, type ToolResult } from './toolResult.ts';

export type { ToolContext, ToolResult } from './toolResult.ts';

export type ToolRunner = (context: ToolContext, call: ToolCall) => Promise<ToolResult>;

/** What a move answers to the tools: what the browser is told and, when the walk ended short, where and why. */
export type Walked =
  | (Pick<Extract<MoveReply, { ok: true }>, 'ok' | 'version' | 'cost'> & {
      stopped?: Stopped | null;
    })
  | Extract<MoveReply, { ok: false }>;

export type ToolRunnerDeps = {
  boards: BoardStore;
  /** The move use case, which decides alone whether a move is allowed. */
  move(userId: string, body: unknown, key?: string): Promise<Walked>;
  /** The use case that changes a token, which shows a hidden one. */
  patch(userId: string, body: unknown): Promise<PatchReply>;
  /** A search on purpose with a token of the board, as the seat that plays this runner; the same key is the same search. */
  search(board: LoadedBoard, tokenId: string, requestKey: string): Promise<SearchReply>;
  /** The roll use case. */
  roll(userId: string, body: unknown): Promise<RollReply>;
  /** Takes the table to a place of the dossier and brings the party along, as the game master. */
  travel(
    userId: string,
    campaignId: string,
    fromBoardId: string,
    placeId: string,
  ): Promise<TravelReply>;
  /** The use case of the rest the game master's own button goes through. */
  rest(userId: string, body: unknown): Promise<ApplyReply>;
  /** Makes an item for a character and leaves it for its player. */
  giveHomebrew: GiveHomebrew;
  /** What the AI does in a combat and to its creatures, through the use cases of the combat. */
  combat: AiCombat;
  movementFor(profileId: string): MovementPolicy | null;
  newId(): string;
  /** Makes the key of a call that has a name the same every time it is made. */
  sha256: Sha256;
};

/**
 * Runs the calls of the game master through the same use cases a person goes through, as the
 * campaign's game master: nothing is written here, so every rule they enforce holds for the model too.
 * The tools that have no use case yet answer `not_available_yet`, which the model reads as a refusal.
 */
/** Where a walk ended short, and why when everybody saw why. */
const stoppedData = (stopped: Stopped | null | undefined): ResultData =>
  !stopped
    ? {}
    : {
        stopped: true,
        stoppedAtX: stopped.x,
        stoppedAtY: stopped.y,
        ...(stopped.why === null ? {} : { stoppedBecause: stopped.why }),
      };

export function createToolRunner(deps: ToolRunnerDeps): ToolRunner {
  const combatTools = createCombatTools(deps.combat, deps.newId);

  async function moveToken(context: ToolContext, call: ToolCall): Promise<ToolResult> {
    const board = await deps.boards.load(context.boardId);
    if (!board || board.campaignId !== context.campaignId) return fail(call, 'board_not_found');
    const token = board.tokens.find((candidate) => candidate.id === call.args.tokenId);
    if (!token) return fail(call, 'token_not_found');
    if (call.args.free === true) {
      if (call.args.near !== undefined) return fail(call, 'free_needs_cell');
      const freed = await deps.move(context.userId, {
        boardId: board.id,
        tokenId: token.id,
        path: [{ x: call.args.x as number, y: call.args.y as number }],
        version: board.version,
        free: true,
      });
      if (freed.ok) return succeed(call, { version: freed.version, cost: freed.cost });
      return freed.error === 'move_refused'
        ? fail(call, freed.error, { reason: freed.reason, step: freed.step })
        : fail(call, freed.error);
    }
    const policy = deps.movementFor(board.profileId);
    if (!policy) return fail(call, 'unavailable');
    const map = { ...board.map, tokens: board.tokens.map(toMapToken) };
    const mover = toMapToken(token);
    const rules = {
      remainingFeet: token.speedFeet,
      allegiance: allegianceOf(token.side),
      occupants: new Map<string, Allegiance>(
        board.tokens.map((other) => [other.id, allegianceOf(other.side)]),
      ),
    };
    let route: Route | null;
    if (call.args.near === undefined) {
      route = findPath(
        map,
        mover,
        { x: call.args.x as number, y: call.args.y as number },
        policy,
        rules,
      );
      if (!route) return fail(call, 'no_route');
    } else {
      if (call.args.near === token.id) return fail(call, 'near_itself');
      const target = board.tokens.find((candidate) => candidate.id === call.args.near);
      if (!target) return fail(call, 'near_not_found');
      route = findPathNear(map, mover, toMapToken(target), policy, rules);
      if (!route) return fail(call, 'no_route_near');
    }
    if (route.path.length === 0) return fail(call, 'already_there');
    const reply = await deps.move(
      context.userId,
      { boardId: board.id, tokenId: token.id, path: route.path, version: board.version },
      context.callKey,
    );
    if (reply.ok) {
      return succeed(call, {
        version: reply.version,
        cost: reply.cost,
        ...stoppedData(reply.stopped),
      });
    }
    return reply.error === 'move_refused'
      ? fail(call, reply.error, { reason: reply.reason, step: reply.step })
      : fail(call, reply.error);
  }

  async function goToPlace(context: ToolContext, call: ToolCall): Promise<ToolResult> {
    const reply = await deps.travel(
      context.userId,
      context.campaignId,
      context.boardId,
      call.args.placeId as string,
    );
    if (!reply.ok) return fail(call, reply.error);
    return succeed(call, {
      boardId: reply.boardId,
      created: reply.created,
      moved: reply.moved,
      ...(reply.stayed === undefined ? {} : { stayed: reply.stayed }),
    });
  }

  async function requestRoll(context: ToolContext, call: ToolCall): Promise<ToolResult> {
    const reason = call.args.reason as string;
    if ([...reason].length > MAX_PURPOSE_LENGTH) {
      return fail(
        call,
        'reason_too_long',
        {},
        `reason must be at most ${MAX_PURPOSE_LENGTH} characters`,
      );
    }
    const reply = await deps.roll(context.userId, {
      campaignId: context.campaignId,
      spec: call.args.dice,
      purpose: reason,
      requestKey:
        context.callKey === undefined
          ? deps.newId()
          : await uuidFromKey(deps.sha256, context.callKey, 0),
      ...(call.args.visibility === undefined ? {} : { visibility: call.args.visibility }),
    });
    if (!reply.ok) return fail(call, reply.error);
    const { roll } = reply;
    return succeed(call, {
      rollId: roll.id,
      visibility: roll.visibility,
      total: roll.total,
      success: roll.success,
    });
  }

  async function search(context: ToolContext, call: ToolCall): Promise<ToolResult> {
    const board = await deps.boards.load(context.boardId);
    if (!board || board.campaignId !== context.campaignId) return fail(call, 'board_not_found');
    const reply = await deps.search(
      board,
      call.args.tokenId as string,
      context.callKey === undefined
        ? deps.newId()
        : await uuidFromKey(deps.sha256, context.callKey, 0),
    );
    if (!reply.ok) return fail(call, reply.error);
    return succeed(call, { total: reply.total, found: reply.found });
  }

  /** Rests the party through the rest use case, which decides alone who rests, rolls every die and refuses a combat or a day that is over. */
  async function rest(context: ToolContext, call: ToolCall): Promise<ToolResult> {
    const reply = await deps.rest(context.userId, {
      campaignId: context.campaignId,
      requestKey:
        context.callKey === undefined
          ? deps.newId()
          : await uuidFromKey(deps.sha256, context.callKey, 0),
      day: call.args.day,
      kind: call.args.kind,
      ...(call.args.days === undefined ? {} : { days: call.args.days }),
      ...(call.args.interrupted === undefined ? {} : { interrupted: call.args.interrupted }),
    });
    return reply.ok ? succeed(call, { day: reply.day }) : fail(call, reply.error);
  }

  async function giveHomebrew(context: ToolContext, call: ToolCall): Promise<ToolResult> {
    const itemId =
      context.callKey === undefined
        ? deps.newId()
        : await uuidFromKey(deps.sha256, context.callKey, 0);
    return deps.giveHomebrew(context, call, itemId);
  }

  async function reveal(context: ToolContext, call: ToolCall): Promise<ToolResult> {
    const board = await deps.boards.load(context.boardId);
    if (!board || board.campaignId !== context.campaignId) return fail(call, 'board_not_found');
    const token = board.tokens.find((candidate) => candidate.id === call.args.tokenId);
    if (!token) return fail(call, 'token_not_found');
    if (!token.hidden) return fail(call, 'not_hidden');
    const reply = await deps.patch(context.userId, {
      boardId: board.id,
      tokenId: token.id,
      version: board.version,
      hidden: false,
    });
    return reply.ok ? succeed(call, { version: reply.version }) : fail(call, reply.error);
  }

  return async (context: ToolContext, call: ToolCall): Promise<ToolResult> => {
    if (call.name === 'move_token') return moveToken(context, call);
    if (call.name === 'reveal') return reveal(context, call);
    if (call.name === 'search') return search(context, call);
    if (call.name === 'request_roll') return requestRoll(context, call);
    if (call.name === 'go_to_place') return goToPlace(context, call);
    if (call.name === 'rest') return rest(context, call);
    if (call.name === 'give_homebrew') return giveHomebrew(context, call);
    return (await combatTools(context, call)) ?? fail(call, 'not_available_yet');
  };
}
