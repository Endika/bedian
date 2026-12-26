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
import { parseMoveBody } from './boardBody.ts';
import { createWalkTraps } from './moveTraps.ts';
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

/**
 * Where a walk ended short of the cell it was asked to reach, and why when everybody at the table saw why: a trap that went
 * off, or the attack of a creature that dropped the walker. A walk that ends short for any other reason has no `why`, so a trap
 * nobody has found is not told by the walk that went around it.
 */
export type Stopped = { x: number; y: number; why: 'trap' | 'attack' | null };

/** What the core of a move adds to the answer: what the token noticed on the way, found or not, and where it stopped. Never sent to a browser. */
export type MoveOutcome =
  | (Extract<MoveReply, { ok: true }> & {
      noticed: ZoneNotice[];
      stopped: Stopped | null;
      /** The lines of the attacks the walk provoked. */
      provoked: MoveAttack['events'];
    })
  | Extract<MoveReply, { ok: false }>;

export type MoveHandlerDeps = {
  store: BoardReader & MarkReader & TokenWalker;
  roles: CampaignRoles;
  /** How a rule profile prices movement, or null for a profile this server does not know. */
  movementFor(profileId: string): MovementPolicy | null;
  /** How a rule profile turns light into sight, or null for a profile this server does not know. */
  visionFor(profileId: string): VisionPolicy | null;
  /** Where a token stands in the combat of its board; without it a move never meets one. */
  turns?: CombatTurns;
  /** Without it a move notices nothing. */
  notice?: NoticeDeps;
  /** What a walk in the turn of a combat provokes in the creatures that see it; without it a walk provokes nothing. */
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

/** Who moves what: the board as it was read, the token, and the person who asks. */
type Mover = { board: LoadedBoard; role: BoardRole; token: BoardToken; userId: string };
type Policies = { movement: MovementPolicy; vision: VisionPolicy };
type TurnOfToken = Extract<TurnStanding, { kind: 'turn' }>;

/** How a walk ends: where, after which cells and at what cost, and what is written with it. */
type Ending = {
  end: Cell;
  cells: readonly Cell[];
  cost: number;
  spend?: MoveSpend | undefined;
  secrets?: WalkSecrets | undefined;
};

const refused = (reason: MoveReason, step = 0) =>
  ({ ok: false, error: 'move_refused', reason, step }) as const;

/** Why the game master cannot put `token` on `end`, or null when it can stand there. */
function refusalToStand({ map, tokens }: LoadedBoard, token: BoardToken, end: Cell) {
  const others = tokens.filter(({ id }) => id !== token.id);
  const refusal = refusalToPlace(map, others, token.size, end);
  if (refusal) return FREE_REFUSALS[refusal];
  return openGroundOf(map)(token.size, end.x, end.y) ? null : 'impassable_terrain';
}

/** What walking `path` comes to for the token of `mover`, with only `tokens` on the board. */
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
 * Moves a token for a signed-in person. The server loads the whole map, with its secret doors, and
 * decides alone: nothing about the path, the cost or the place of the token is taken from the client
 * but the cells it wants to walk. A player moves only their own token, and one they are shown, on the
 * active board of the campaign; a copy is never theirs to move, and they are told what they are told
 * for a token that is not theirs.
 *
 * A player's move is first judged with only the tokens they are shown, so that no reason to refuse
 * it can come from one they cannot see. If the path is free that way but not with every token, the
 * answer is `move_blocked`, with no reason and no step, and nothing says what is in the way.
 *
 * The game master may ask for a free move (`free`): the token is put on the last cell of the path, with
 * no walk, no cost and no walls in the way, to mend a token that stands where it cannot move from. The cell
 * must still lie on the map, be free of other tokens and be ground a creature can stand on (`openGroundOf`);
 * a player who asks is told `forbidden`, and nothing is changed.
 *
 * In a combat, a token of its order walks only in its own turn and no further than it has left of it: what
 * its speed gives, plus a dash for each Dash action, less what it has walked, and the feet of the move are
 * taken from the turn with the move. A token on the ground does not walk until it has stood up. A player
 * is refused out of turn (`not_your_turn`), or when their token is not in the order, and told nothing of whose
 * turn it is. The game master moves any token out of its turn at the cost of nothing, within its speed: a forced
 * move. If the turn moves between the look and the write, nothing is written (`turn_moved`).
 *
 * A token that walks in its own turn out of the reach of a hostile creature that can react provokes an attack of it,
 * and the attacks are worked out before the write (`reactions`) and written with the move, all or nothing. A token
 * that falls stays on the cell where it was hit, and only the feet it walked until there are taken from the turn. `key`
 * is the one of the step of the AI that asks for the move: the dice of the attacks hang from it, so that a step that is
 * tried again meets the same ones. The answer says nothing of the attacks: the record does, as it does of any.
 *
 * After the move the party's sight is worked out again and saved with it, and the answer holds
 * the tokens the person is shown after it.
 *
 * A token of the party that is no copy also notices what the map hides along its path, the cell it
 * leaves included, as the map and the tokens stood before the move; what it noticed is written with
 * the move (`ZoneMark`) and answered by the core to its callers, and the answer to a browser says
 * nothing of it. Whatever the map hides, a move of such a token reads the sheet and the marks, so the
 * time of the answer says nothing of it; if that read fails the token just moves, and notices nothing
 * this time (a low score worked out without the sheet would be written as a failed check).
 *
 * A secret door that touches a `secret` zone the token found becomes a plain door for everyone, written
 * with the move and the marks, with the sight worked out on the map that holds it: the walk itself was
 * judged with the door shut, as a wall, so no step of it goes through the door. A find that touches no
 * secret door writes and answers as one that finds nothing; the find of a door is public by design, and
 * the version of the board moves for it.
 *
 * A hidden token with a difficulty (`noticeDc`) is noticed as a zone of the map is, and what the token made of it is written as
 * a mark of the zone that has its id; nothing of it is in the answer to a caller, which holds only the zones of the map, and a
 * token that is not noticed leaves the move answered, versioned and written as if there were none.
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

  /** Writes the token where its walk ends, with the sight that follows from it, and answers with what the person is shown. */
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

  /**
   * The turn the walk is taken from, or null when it is taken from none, and the feet it may take, unless the token may
   * not walk now. With no combat on the board nothing hurries the game master, who takes a token as far as the story goes.
   */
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

    /** Where a walker stops after `steps` cells: the last of them it may stand on (it may have crossed a friend), else where it was. */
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
    const walked = {
      ...outcome,
      stopped: reached.cells.length < path.length ? { ...reached.end, why } : null,
      provoked: reaction?.attack.events ?? [],
    };
    if (!(await met?.finish(sprung))) return walked;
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

/** The core of a move as the browser and the tools read it: without what the token noticed, with exactly the keys it always had. */
export function createMoveHandler(deps: MoveHandlerDeps) {
  const core = createMoveCore(deps);
  return async (userId: string, body: unknown, key?: string): Promise<MoveReply> => {
    const outcome = await core(userId, body, key);
    if (!outcome.ok) return outcome;
    const { version, cost, tokens } = outcome;
    return { ok: true, version, cost, tokens };
  };
}
