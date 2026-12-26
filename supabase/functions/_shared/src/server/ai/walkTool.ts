// Generated from src/server/ai/walkTool.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, isShownToPlayers, shownToPlayers } from '../../domain/board/BoardToken.ts';
import type { LoadedBoard } from '../board/ports.ts';
import type { ToolCall } from './gmPorts.ts';
import { createMoveTool, type MoveToolDeps } from './moveTool.ts';
import { fail, succeed, type ToolContext, type ToolResult, type ToolRunner } from './toolResult.ts';
import type { ToolTargets } from './toolTargets.ts';

/** Whether a walk left the token where it was sent. */
const isThere = (walked: ToolResult): boolean =>
  walked.ok ? walked.data.stopped !== true : walked.code === 'already_there';

const ONE_BY_ONE =
  'in a combat each one walks in its own turn: send the call again with no "withIds"';

/** Walks a token, alone or with others along, and tells whom the party comes to see. */
export function createWalkTool(deps: MoveToolDeps, { boardOf, onToken }: ToolTargets): ToolRunner {
  const walk = createMoveTool(deps);

  /**
   * Walks the token of the call and then, one after another, those of `withIds` to its side, or behind one that has
   * come when there is no room left there. Nobody follows one that was stopped on the way.
   */
  async function walkTogether(
    context: ToolContext,
    call: ToolCall,
    board: LoadedBoard,
    token: BoardToken,
  ): Promise<ToolResult> {
    const others = new Set(call.args.withIds as string[] | undefined);
    others.delete(token.id);
    if (others.size === 0) return walk(context, call, board, token);
    if ((await deps.combats.current(context.campaignId)) !== null) {
      return fail(call, 'one_by_one', {}, ONE_BY_ONE);
    }
    const led = await walk(context, call, board, token);
    if (!isThere(led)) return led;
    const there = [token.id];
    const follows = async (now: LoadedBoard, other: BoardToken): Promise<boolean> => {
      for (const near of there) {
        const key = context.callKey && `${context.callKey}:${other.id}:${near}`;
        const follow = { ...call, args: { tokenId: other.id, near } };
        const walked = await walk({ ...context, callKey: key }, follow, now, other);
        if (walked.ok || walked.code !== 'no_route_near') return isThere(walked);
      }
      return false;
    };
    const came: string[] = [];
    const leftBehind: string[] = [];
    for (const id of others) {
      const now = await boardOf(context);
      const other = now?.tokens.find((one) => one.id === id);
      if (now && other && (await follows(now, other))) {
        there.push(id);
        came.push(other.label);
      } else {
        leftBehind.push(other?.label ?? id);
      }
    }
    return succeed(call, {
      ...led.data,
      ...(came.length > 0 && { came: came.join(', ') }),
      ...(leftBehind.length > 0 && { leftBehind: leftBehind.join(', ') }),
    });
  }

  /** Moves a token and tells whom the party sees because of it, whom the scene the model read does not list. */
  return onToken(async (context, call, board, token) => {
    const before = new Set(board.tokens.filter(isShownToPlayers).map(({ id }) => id));
    const moved = await walkTogether(context, call, board, token);
    if (!moved.ok) return moved;
    const after = await boardOf(context);
    const found = after?.tokens.filter((other) => isShownToPlayers(other) && !before.has(other.id));
    if (!found?.length) return moved;
    const nowInSight = JSON.stringify(
      found.map((other) => ({ id: other.id, label: shownToPlayers(other, null).label })),
    );
    return succeed(call, { ...moved.data, nowInSight });
  });
}
