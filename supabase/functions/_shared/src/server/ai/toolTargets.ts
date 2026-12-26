// Generated from src/server/ai/toolTargets.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { Sha256 } from '../../domain/dice/commitment.ts';
import type { BoardStore, LoadedBoard } from '../board/ports.ts';
import { uuidFromKey } from '../combat/uuidFromKey.ts';
import type { ToolCall } from './gmPorts.ts';
import { fail, type ToolContext, type ToolResult, type ToolRunner } from './toolResult.ts';

export type CallKeyDeps = {
  newId(): string;
  /** Makes the key of a call that has a name the same every time it is made. */
  sha256: Sha256;
};

/** The key of what a call rolls or writes; `part` tells apart the several things one call does. */
export type KeyOf = (context: ToolContext, part?: string) => Promise<string>;

export const createKeyOf =
  ({ newId, sha256 }: CallKeyDeps): KeyOf =>
  async ({ callKey }, part = '') =>
    callKey === undefined ? newId() : uuidFromKey(sha256, `${callKey}${part}`, 0);

type TokenTool = (
  context: ToolContext,
  call: ToolCall,
  board: LoadedBoard,
  token: BoardToken,
) => Promise<ToolResult>;

/** Finds what a call is about: the board of the turn as it is now, and the token it names on it. */
export type ToolTargets = {
  boardOf(context: ToolContext): Promise<LoadedBoard | null>;
  onToken(tool: TokenTool): ToolRunner;
};

export function createToolTargets(boards: Pick<BoardStore, 'load'>): ToolTargets {
  async function boardOf({ boardId, campaignId }: ToolContext): Promise<LoadedBoard | null> {
    const board = await boards.load(boardId);
    return board?.campaignId === campaignId ? board : null;
  }

  const onToken: ToolTargets['onToken'] = (tool) => async (context, call) => {
    const board = await boardOf(context);
    if (!board) return fail(call, 'board_not_found');
    const token = board.tokens.find(({ id }) => id === call.args.tokenId);
    return token ? tool(context, call, board, token) : fail(call, 'token_not_found');
  };

  return { boardOf, onToken };
}
