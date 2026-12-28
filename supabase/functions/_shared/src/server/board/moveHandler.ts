// Generated from src/server/board/moveHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { allegianceOf, type BoardToken, toMapToken } from '../../domain/board/BoardToken.ts';
import type { Cell } from '../../domain/board/edges.ts';
import { refusalToPlace } from '../../domain/board/footprint.ts';
import type { MoveReason } from '../../domain/board/MoveError.ts';
import { occupantsFor } from '../../domain/board/occupantsFor.ts';
import { openGroundOf } from '../../domain/board/openGround.ts';
import type { ZoneNotice } from '../../domain/board/secrets/noticeAlong.ts';
import { revealFoundDoors } from '../../domain/board/secrets/revealFoundDoors.ts';
import { validateMove } from '../../domain/board/validateMove.ts';
import type { MovementPolicy } from '../../domain/mechanics/MovementPolicy.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import type { ByProfile } from '../ByProfile.ts';
import { parseMoveBody } from './boardBody.ts';
import { createWalkTraps, type Sprung } from './moveTraps.ts';
import { createNoticing, type NoticeDeps } from './noticing.ts';
import { type BoardRole, projectMapForPlayers, tokensFor } from './playerView.ts';
import type {
  BoardReader,
  CampaignRoles,
  CombatTurns,
  LoadedBoard,
  MarkReader,
  MoveAttack,
  MoveSpend,
  MoveWriteResult,
  TokenWalker,
  TurnStanding,
  WalkReaction,
  WalkReactions,
  WalkReply,
  WalkSecrets,
} from './ports.ts';
import { observe } from './sight.ts';
import { shownToken, WRITE_ERRORS } from './tokenControl.ts';
import type { TrapDeps } from './trapFinish.ts';

export type MoveError =
  | 'invalid_request'
  | 'board_not_found'
  | 'token_not_found'
  | 'not_your_token'
  | 'forbidden'
  | 'stale_version'
  | 'move_refused'
  | 'move_blocked'
  | 'not_your_turn'
  | 'turn_moved'
  | 'must_stand'
  | 'unavailable';

export type MoveReply =
  | { ok: true; version: number; cost: number; tokens: BoardToken[] }
  | { ok: false; error: Exclude<MoveError, 'move_refused'> }
  | { ok: false; error: 'move_refused'; reason: MoveReason; step: number };

/** No `why` for anything else, so a walk around an unfound trap does not reveal it. */
export type Stopped = { x: number; y: number; why: 'trap' | 'attack' | null };

/** For callers of the core; never sent to a browser. */
export type MoveOutcome =
  | (Extract<MoveReply, { ok: true }> & {
      noticed: ZoneNotice[];
      stopped: Stopped | null;
      /** Even when it goes off on the last cell, which stops nobody. */
      trap: Sprung | null;
      provoked: MoveAttack['events'];
    })
  | Extract<MoveReply, { ok: false }>;

export type MoveHandlerDeps = {
  store: BoardReader & MarkReader & TokenWalker;
  roles: CampaignRoles;
  movementFor: ByProfile<MovementPolicy>;
  visionFor: ByProfile<VisionPolicy>;
  /** Without it a move never meets a combat. */
  turns?: CombatTurns;
  /** Without it a move notices nothing. */
  notice?: NoticeDeps;
  /** Without it a walk provokes nothing. */
  reactions?: WalkReactions;
  /** Without it no trap goes off and no trigger warns. */
  traps?: TrapDeps;
};

const FREE_REFUSALS = {
  out_of_bounds: 'out_of_bounds',
  occupied: 'occupied',
} as const satisfies Record<string, MoveReason>;

const MOVE_ERRORS = { ...WRITE_ERRORS, turn_moved: 'turn_moved' } as const satisfies Record<
  Extract<MoveWriteResult, { ok: false }>['error'],
  MoveError
>;

const NO_REACTION = { ok: true, walk: null } as const satisfies WalkReply;

type Mover = { board: LoadedBoard; role: BoardRole; token: BoardToken; userId: string };
type Policies = { movement: MovementPolicy; vision: VisionPolicy };
type TurnOfToken = Extract<TurnStanding, { kind: 'turn' }>;

type Ending = {
  end: Cell;
  cells: readonly Cell[];
  cost: number;
  spend?: MoveSpend | undefined;
  secrets?: WalkSecrets | undefined;
};

const refused = (reason: MoveReason, step = 0) =>
  ({ ok: false, error: 'move_refused', reason, step }) as const;

function refusalToStand({ map, tokens }: LoadedBoard, token: BoardToken, end: Cell) {
  const others = tokens.filter(({ id }) => id !== token.id);
  const refusal = refusalToPlace(map, others, token.size, end);
  if (refusal) return FREE_REFUSALS[refusal];
  return openGroundOf(map)(token.size, end.x, end.y) ? null : 'impassable_terrain';
}

const judgeWalk =
  ({ board, token }: Mover, movement: MovementPolicy, remainingFeet: number) =>
  (tokens: readonly BoardToken[], path: readonly Cell[]) =>
    validateMove(
      { ...board.map, tokens: tokens.map(toMapToken) },
      toMapToken(token),
      path,
      movement,
      {
        remainingFeet,
        allegiance: allegianceOf(token.side),
        occupants: occupantsFor(tokens, allegianceOf(token.side)),
      },
    );

const spendOf = (turn: TurnOfToken, feet: number, walk: WalkReaction | null): MoveSpend => ({
  combatId: turn.combatId,
  round: turn.round,
  position: turn.position,
  feet,
  ...(walk ? { attack: walk.attack } : {}),
});

/**
 * Only the cells come from the client. No refusal may reveal unseen tokens or whose turn it is, and
 * timing tells nothing of hidden things. Attacks are written with the move; `key` seeds their dice.
 */
export function createMoveCore({
  store,
  roles,
  movementFor,
  visionFor,
  turns,
  notice,
  reactions,
  traps,
}: MoveHandlerDeps) {
  const noticing = createNoticing(store, notice);
  const trapsAlong = traps && createWalkTraps(traps);

  async function save(
    { board, role, token, userId }: Mover,
    vision: VisionPolicy,
    { end, cells, cost, spend, secrets }: Ending,
  ): Promise<MoveOutcome> {
    const moved = board.tokens.map((other) =>
      other.id === token.id ? { ...other, ...end } : other,
    );
    const seen = await noticing(board, token, cells, vision);
    const found = seen && revealFoundDoors(board.map, seen.noticed);
    const { tokens, sight } = observe(found ?? board.map, moved, vision);
    const saved = await store.moveToken(
      board.id,
      token.id,
      end,
      board.version,
      sight,
      spend,
      seen?.marks,
      found ? { whole: found, shown: projectMapForPlayers(found) } : undefined,
      secrets,
    );
    if (!saved.ok) return { ok: false, error: MOVE_ERRORS[saved.error] };
    return {
      ok: true,
      version: saved.version,
      cost,
      tokens: tokensFor(role, tokens, userId),
      noticed:
        seen?.noticed.filter(({ zoneId }) => board.map.zones.some(({ id }) => id === zoneId)) ?? [],
      stopped: null,
      trap: null,
      provoked: [],
    };
  }

  async function putFreely(
    mover: Mover,
    vision: VisionPolicy,
    path: readonly Cell[],
  ): Promise<MoveOutcome> {
    if (mover.role !== 'gm') return { ok: false, error: 'forbidden' };
    const end = path.at(-1) as Cell;
    const refusal = refusalToStand(mover.board, mover.token, end);
    return refusal ? refused(refusal) : save(mover, vision, { end, cells: [end], cost: 0 });
  }

  /** Null when no turn is paid from; with no combat the game master moves freely. */
  async function turnFor({
    board,
    role,
    token,
  }: Mover): Promise<
    | { ok: true; turn: TurnOfToken | null; feet: number }
    | { ok: false; error: 'unavailable' | 'not_your_turn' | 'must_stand' }
  > {
    const standing = await turns?.standing(board, token);
    if (standing?.kind === 'unavailable') return { ok: false, error: 'unavailable' };
    if (role === 'player' && (standing?.kind === 'outside' || standing?.kind === 'waiting')) {
      return { ok: false, error: 'not_your_turn' };
    }
    if (standing?.kind === 'turn') {
      return standing.prone
        ? { ok: false, error: 'must_stand' }
        : { ok: true, turn: standing, feet: standing.remainingFeet };
    }
    const unhurried = role === 'gm' && (!standing || standing.kind === 'none');
    return { ok: true, turn: null, feet: unhurried ? Number.POSITIVE_INFINITY : token.speedFeet };
  }

  async function walk(
    mover: Mover,
    { movement, vision }: Policies,
    path: readonly Cell[],
    key: string | undefined,
  ): Promise<MoveOutcome> {
    const { board, role, token, userId } = mover;
    const standing = await turnFor(mover);
    if (!standing.ok) return standing;
    const { turn, feet } = standing;

    const judge = judgeWalk(mover, movement, feet);
    const shown = judge(tokensFor(role, board.tokens, userId), path);
    if (!shown.ok) return refused(shown.error.reason, shown.error.step);
    if (!judge(board.tokens, path).ok) return { ok: false, error: 'move_blocked' };

    /** It may have crossed a friend it cannot stand on. */
    const stoppedAt = (steps: number) => {
      for (let count = steps; ; count -= 1) {
        const cells = path.slice(0, count);
        const prefix = judge(board.tokens, cells);
        if (prefix.ok) return { end: prefix.end, cost: prefix.cost, cells };
      }
    };

    const met = trapsAlong ? await trapsAlong(board, token, path) : null;
    const open = path.slice(0, met?.cut?.steps);
    const along =
      turn && reactions ? await reactions.along({ board, token, cells: open, key }) : NO_REACTION;
    if (!along.ok) return { ok: false, error: 'unavailable' };
    const reaction = along.walk;
    const steps = reaction?.steps ?? met?.cut?.steps;
    const reached =
      steps === undefined ? { end: shown.end, cost: shown.cost, cells: path } : stoppedAt(steps);
    const secrets = await met?.met(reached.cells);
    const sprung = secrets?.trap ?? null;

    const outcome = await save(
      reaction ? { ...mover, board: { ...board, tokens: reaction.tokens } } : mover,
      vision,
      { ...reached, spend: turn ? spendOf(turn, reached.cost, reaction) : undefined, secrets },
    );
    if (!outcome.ok) return outcome;
    const felled = reaction !== null && reaction.steps < open.length;
    const why: Stopped['why'] = sprung ? 'trap' : felled ? 'attack' : null;
    const finished = await met?.finish(sprung);
    const walked = {
      ...outcome,
      trap: finished?.trap ?? null,
      stopped: reached.cells.length < path.length ? { ...reached.end, why } : null,
      provoked: reaction?.attack.events ?? [],
    };
    if (!finished?.wrote) return walked;
    const fresh = await store.load(board.id).catch(() => undefined);
    return fresh
      ? { ...walked, version: fresh.version, tokens: tokensFor(role, fresh.tokens, userId) }
      : walked;
  }

  return async (userId: string, body: unknown, key?: string): Promise<MoveOutcome> => {
    const request = parseMoveBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const shown = await shownToken({ store, roles }, userId, request);
    if (!shown.ok) return shown;
    const { board, role, token } = shown;
    if (role === 'player' && (token.ownerId !== userId || token.copyOf !== null)) {
      return { ok: false, error: 'not_your_token' };
    }
    const movement = movementFor(board.profileId);
    const vision = visionFor(board.profileId);
    if (!movement || !vision) return { ok: false, error: 'unavailable' };

    const mover = { board, role, token, userId };
    return request.free
      ? putFreely(mover, vision, request.path)
      : walk(mover, { movement, vision }, request.path, key);
  };
}

/** Drops what the token noticed, so it never reaches a browser. */
export function createMoveHandler(deps: MoveHandlerDeps) {
  const core = createMoveCore(deps);
  return async (userId: string, body: unknown, key?: string): Promise<MoveReply> => {
    const outcome = await core(userId, body, key);
    if (!outcome.ok) return outcome;
    const { version, cost, tokens } = outcome;
    return { ok: true, version, cost, tokens };
  };
}
