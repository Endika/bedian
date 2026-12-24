// Generated from src/server/ai/moveTool.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { allegianceOf, type BoardToken, toMapToken } from '../../domain/board/BoardToken.ts';
import { asIfOpened, doorsOnTheWay } from '../../domain/board/doorsOnTheWay.ts';
import { findPath, type Route } from '../../domain/board/findPath.ts';
import { findPathNear } from '../../domain/board/findPathNear.ts';
import { occupantsFor } from '../../domain/board/occupantsFor.ts';
import type { MovementPolicy } from '../../domain/mechanics/MovementPolicy.ts';
import type { MoveReply, Stopped } from '../board/moveHandler.ts';
import type { OpenDoors } from '../board/openDoors.ts';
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
  openDoors: OpenDoors;
  /** The combat that runs at the table, if any: nobody opens then a door they do not reach. */
  combats: { current(campaignId: string): Promise<unknown> };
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

type Planned = { ok: true; route: Route } | { ok: false; error: string };

/** The way of `token` to the cell or next to the token the call names, or why there is none to walk. */
function routeFor(
  { args }: ToolCall,
  board: LoadedBoard,
  token: BoardToken,
  policy: MovementPolicy,
): Planned {
  const map = { ...board.map, tokens: board.tokens.map(toMapToken) };
  const mover = toMapToken(token);
  const rules = {
    remainingFeet: token.speedFeet,
    allegiance: allegianceOf(token.side),
    occupants: occupantsFor(board.tokens, allegianceOf(token.side)),
  };
  const found = (route: Route | null, none: string) => {
    if (!route) return { ok: false, error: none } as const;
    return route.path.length === 0
      ? ({ ok: false, error: 'already_there' } as const)
      : ({ ok: true, route } as const);
  };
  if (args.near === undefined) {
    return found(findPath(map, mover, cellOf(args), policy, rules), 'no_route');
  }
  if (args.near === token.id) return { ok: false, error: 'near_itself' };
  const target = board.tokens.find(({ id }) => id === args.near);
  if (!target) return { ok: false, error: 'near_not_found' };
  return found(findPathNear(map, mover, toMapToken(target), policy, rules), 'no_route_near');
}

const LOCKED_DOOR =
  'a locked door is in the way: tell it, and let the players open it with a key, a check or by force; once they have, move with "unlock": true';
const FAR_DOOR =
  'a closed door is in the way and what is behind it is too far for one turn: move to a cell nearer to the door';

const refusal = (call: ToolCall, reply: Extract<Walked, { ok: false }>): ToolResult =>
  reply.error === 'move_refused'
    ? fail(call, reply.error, { reason: reply.reason, step: reply.step })
    : fail(call, reply.error);

/** Walks a token along the way it finds, opening the doors it comes to, or puts it on a cell when the call says `free`. */
export function createMoveTool({ move, movementFor, openDoors, combats }: MoveToolDeps) {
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
    const throughDoors = (locked: boolean) =>
      routeFor(call, { ...board, map: asIfOpened(board.map, locked) }, token, policy);
    const plain = routeFor(call, board, token, policy);
    const planned = plain.ok ? plain : throughDoors(call.args.unlock === true);
    if (!planned.ok) {
      return throughDoors(true).ok
        ? fail(call, 'door_locked', {}, LOCKED_DOOR)
        : fail(call, planned.error);
    }
    const { path, cost: length } = planned.route;
    const doors = doorsOnTheWay(board.map, toMapToken(token), path).map(({ edge }) => edge);
    let { version: at } = board;
    if (doors.length > 0) {
      if (length > token.speedFeet && (await combats.current(context.campaignId)) !== null) {
        return fail(call, 'door_too_far', {}, FAR_DOOR);
      }
      const opened = await openDoors(board, doors);
      if (!opened.ok) return fail(call, opened.error);
      at = opened.version;
    }
    const reply = await move(context.userId, { ...request, version: at, path }, context.callKey);
    if (!reply.ok) return refusal(call, reply);
    const { version, cost, stopped, provoked } = reply;
    return succeed(call, {
      version,
      cost,
      ...(doors.length > 0 ? { openedDoors: doors.length } : {}),
      ...stoppedData(stopped),
      ...provokedData(provoked),
    });
  };
}
