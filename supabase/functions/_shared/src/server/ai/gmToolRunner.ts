// Generated from src/server/ai/gmToolRunner.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { allegianceOf, toMapToken } from '../../domain/board/BoardToken.ts';
import { findPath } from '../../domain/board/findPath.ts';
import type { Allegiance, MovementPolicy } from '../../domain/mechanics/MovementPolicy.ts';
import type { MoveReply } from '../board/moveHandler.ts';
import type { PatchReply } from '../board/patchHandler.ts';
import type { BoardStore } from '../board/ports.ts';
import { MAX_PURPOSE_LENGTH } from '../dice/rollBody.ts';
import type { RollReply } from '../dice/rollHandler.ts';
import type { ToolCall } from './gmPorts.ts';

export type ResultData = Readonly<Record<string, string | number | boolean | null>>;

/**
 * What a tool answered. `detail` is for the model only and never leaves the server; `code` is short
 * and fixed. `name` is null for a call that did not name a tool of the catalogue.
 */
export type ToolResult =
  | { id: string; name: string | null; ok: true; data: ResultData }
  | { id: string; name: string | null; ok: false; code: string; data: ResultData; detail?: string };

export type ToolContext = { userId: string; campaignId: string; boardId: string };

export type ToolRunner = (context: ToolContext, call: ToolCall) => Promise<ToolResult>;

export type ToolRunnerDeps = {
  boards: BoardStore;
  /** The move use case, which decides alone whether a move is allowed. */
  move(userId: string, body: unknown): Promise<MoveReply>;
  /** The use case that changes a token, which shows a hidden one. */
  patch(userId: string, body: unknown): Promise<PatchReply>;
  /** The roll use case. */
  roll(userId: string, body: unknown): Promise<RollReply>;
  movementFor(profileId: string): MovementPolicy | null;
  newId(): string;
};

const fail = (
  call: ToolCall,
  code: string,
  data: ResultData = {},
  detail?: string,
): ToolResult => ({
  id: call.id,
  name: call.name,
  ok: false,
  code,
  data,
  ...(detail === undefined ? {} : { detail }),
});

const succeed = (call: ToolCall, data: ResultData): ToolResult => ({
  id: call.id,
  name: call.name,
  ok: true,
  data,
});

/**
 * Runs the calls of the game master through the same use cases a person goes through, as the
 * campaign's game master: nothing is written here, so every rule they enforce holds for the model too.
 * The tools that have no use case yet answer `not_available_yet`, which the model reads as a refusal.
 */
export function createToolRunner(deps: ToolRunnerDeps): ToolRunner {
  async function moveToken(context: ToolContext, call: ToolCall): Promise<ToolResult> {
    const board = await deps.boards.load(context.boardId);
    if (!board || board.campaignId !== context.campaignId) return fail(call, 'board_not_found');
    const token = board.tokens.find((candidate) => candidate.id === call.args.tokenId);
    if (!token) return fail(call, 'token_not_found');
    const policy = deps.movementFor(board.profileId);
    if (!policy) return fail(call, 'unavailable');
    const route = findPath(
      { ...board.map, tokens: board.tokens.map(toMapToken) },
      toMapToken(token),
      { x: call.args.x as number, y: call.args.y as number },
      policy,
      {
        remainingFeet: token.speedFeet,
        allegiance: allegianceOf(token.side),
        occupants: new Map<string, Allegiance>(
          board.tokens.map((other) => [other.id, allegianceOf(other.side)]),
        ),
      },
    );
    if (!route) return fail(call, 'no_route');
    if (route.path.length === 0) return fail(call, 'already_there');
    const reply = await deps.move(context.userId, {
      boardId: board.id,
      tokenId: token.id,
      path: route.path,
      version: board.version,
    });
    if (reply.ok) return succeed(call, { version: reply.version, cost: reply.cost });
    return reply.error === 'move_refused'
      ? fail(call, reply.error, { reason: reply.reason, step: reply.step })
      : fail(call, reply.error);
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
      requestKey: deps.newId(),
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
    if (call.name === 'request_roll') return requestRoll(context, call);
    return fail(call, 'not_available_yet');
  };
}
