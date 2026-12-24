// Generated from src/server/ai/moveTool.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { allegianceOf, type BoardToken, toMapToken } from '../../domain/board/BoardToken.ts';
import { findPath, type Route } from '../../domain/board/findPath.ts';
import { findPathNear } from '../../domain/board/findPathNear.ts';
import type { Allegiance, MovementPolicy } from '../../domain/mechanics/MovementPolicy.ts';
import type { MoveReply, Stopped } from '../board/moveHandler.ts';
import type { LoadedBoard, MoveAttack } from '../board/ports.ts';
import type { ToolCall } from './gmPorts.ts';
import { fail, type ResultData, succeed, type ToolContext, type ToolResult } from './toolResult.ts';

/** What a move answers to the tools: what the browser is told and, when the walk ended short, where and why. */
export type Walked =
  | (Pick<Extract<MoveReply, { ok: true }>, 'ok' | 'version' | 'cost'> & {
      stopped?: Stopped | null;
      provoked?: MoveAttack['events'];
    })
  | Extract<MoveReply, { ok: false }>;

export type MoveToolDeps = {
  /** The move use case, which decides alone whether a move is allowed. */
  move(userId: string, body: unknown, key?: string): Promise<Walked>;
  movementFor(profileId: string): MovementPolicy | null;
};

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

type AttackLine = {
  who: { name: string } | null;
  outcome?: string;
  damage?: { total: number };
};

/** The attacks the walk provoked, as the table reads them, so that they are told: they have happened already. */
function provokedData(events: MoveAttack['events'] | undefined): ResultData {
  const attacks = events
    ?.filter(({ kind, visibility }) => kind === 'combat_roll' && visibility === 'all')
    .map(({ body }) => {
      const { who, outcome, damage } = body as AttackLine;
      return { by: who?.name ?? 'a creature not seen', outcome, damage: damage?.total ?? 0 };
    });
  return attacks?.length
    ? { attackedOnTheWay: JSON.stringify(attacks), note: 'narrate these attacks too' }
    : {};
}

const cellOf = ({ x, y }: ToolCall['args']) => ({ x: x as number, y: y as number });

/** The way of `token` to the cell or next to the token the call names, or why there is none to walk. */
function routeFor(
  { args }: ToolCall,
  board: LoadedBoard,
  token: BoardToken,
  policy: MovementPolicy,
): { ok: true; path: Route['path'] } | { ok: false; error: string } {
  const map = { ...board.map, tokens: board.tokens.map(toMapToken) };
  const mover = toMapToken(token);
  const rules = {
    remainingFeet: token.speedFeet,
    allegiance: allegianceOf(token.side),
    occupants: new Map<string, Allegiance>(
      board.tokens.map((other) => [other.id, allegianceOf(other.side)]),
    ),
  };
  const found = (route: Route | null, none: string) => {
    if (!route) return { ok: false, error: none } as const;
    return route.path.length === 0
      ? ({ ok: false, error: 'already_there' } as const)
      : ({ ok: true, path: route.path } as const);
  };
  if (args.near === undefined) {
    return found(findPath(map, mover, cellOf(args), policy, rules), 'no_route');
  }
  if (args.near === token.id) return { ok: false, error: 'near_itself' };
  const target = board.tokens.find(({ id }) => id === args.near);
  if (!target) return { ok: false, error: 'near_not_found' };
  return found(findPathNear(map, mover, toMapToken(target), policy, rules), 'no_route_near');
}

const refusal = (call: ToolCall, reply: Extract<Walked, { ok: false }>): ToolResult =>
  reply.error === 'move_refused'
    ? fail(call, reply.error, { reason: reply.reason, step: reply.step })
    : fail(call, reply.error);

/** Walks a token along the way it finds, or puts it on a cell when the call says `free`. */
export function createMoveTool({ move, movementFor }: MoveToolDeps) {
  return async (
    context: ToolContext,
    call: ToolCall,
    board: LoadedBoard,
    token: BoardToken,
  ): Promise<ToolResult> => {
    const request = { boardId: board.id, tokenId: token.id, version: board.version };
    if (call.args.free === true) {
      if (call.args.near !== undefined) return fail(call, 'free_needs_cell');
      const freed = await move(context.userId, {
        ...request,
        path: [cellOf(call.args)],
        free: true,
      });
      return freed.ok
        ? succeed(call, { version: freed.version, cost: freed.cost })
        : refusal(call, freed);
    }
    const policy = movementFor(board.profileId);
    if (!policy) return fail(call, 'unavailable');
    const route = routeFor(call, board, token, policy);
    if (!route.ok) return fail(call, route.error);
    const reply = await move(context.userId, { ...request, path: route.path }, context.callKey);
    if (!reply.ok) return refusal(call, reply);
    const { version, cost, stopped, provoked } = reply;
    return succeed(call, { version, cost, ...stoppedData(stopped), ...provokedData(provoked) });
  };
}
