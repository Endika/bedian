// Generated from src/server/board/moveHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import {
  allegianceOf,
  isShownToPlayers,
  looksForParty,
  toMapToken,
} from '../../domain/board/BoardToken.ts';
import type { Cell } from '../../domain/board/edges.ts';
import { refusalToPlace } from '../../domain/board/footprint.ts';
import type { MoveReason } from '../../domain/board/MoveError.ts';
import { openGroundOf } from '../../domain/board/openGround.ts';
import { withHidingZones } from '../../domain/board/secrets/hidingCreatures.ts';
import {
  hasCheckedZone,
  noticeAlong,
  type ZoneNotice,
} from '../../domain/board/secrets/noticeAlong.ts';
import { revealFoundDoors } from '../../domain/board/secrets/revealFoundDoors.ts';
import { newTriggers, type TrapCut, trapCut } from '../../domain/board/secrets/walkSecrets.ts';
import { validateMove } from '../../domain/board/validateMove.ts';
import type { Allegiance, MovementPolicy } from '../../domain/mechanics/MovementPolicy.ts';
import type { PerceptionPolicy } from '../../domain/mechanics/PerceptionPolicy.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import { betterMarks } from './betterMarks.ts';
import { parseMoveBody } from './boardBody.ts';
import { type BoardRole, projectMapForPlayers, tokensFor } from './playerView.ts';
import type {
  BoardStore,
  CampaignRoles,
  CombatTurns,
  LoadedBoard,
  MoveSpend,
  MoveWriteResult,
  SkillBonusSource,
  SpringTrap,
  TrapRead,
  TrapState,
  WalkReactions,
  WalkSecrets,
  ZoneMark,
} from './ports.ts';
import { observe } from './sight.ts';
import { createTrapFinisher, pendingOf, type TrapDeps, type TrapFinisher } from './trapFinish.ts';
import { hasEffect, trapKeys, trapText } from './trapPlay.ts';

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
  | (Extract<MoveReply, { ok: true }> & { noticed: ZoneNotice[]; stopped: Stopped | null })
  | Extract<MoveReply, { ok: false }>;

/** What a token of the party notices as it walks, and where its skills come from. */
export type NoticeDeps = {
  /** How a rule profile turns senses into what a creature notices, or null for a profile this server does not know. */
  perceptionFor(profileId: string): PerceptionPolicy | null;
  skills: SkillBonusSource;
};

export type MoveHandlerDeps = {
  store: BoardStore;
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

const WRITE_ERRORS = {
  stale: 'stale_version',
  not_found: 'token_not_found',
  unavailable: 'unavailable',
  turn_moved: 'turn_moved',
} as const satisfies Record<Extract<MoveWriteResult, { ok: false }>['error'], MoveError>;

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
  const finishing = traps && createTrapFinisher(traps);
  /** What `token` notices as it walks `cells` from where it stands, or null when it does not look for the board's party or its reads fail. */
  async function noticing(
    board: LoadedBoard,
    token: BoardToken,
    cells: readonly Cell[],
  ): Promise<{ noticed: ZoneNotice[]; marks: ZoneMark[] } | null> {
    if (!notice) return null;
    const perception = notice.perceptionFor(board.profileId);
    if (!perception || !looksForParty(token)) return null;
    const read = await Promise.all([
      notice.skills.of(board.profileId, token),
      store.marksOf(board.id),
    ]).catch(() => null);
    if (read === null) return null;
    const [skillBonuses, stored] = read;
    const walked = withHidingZones(
      { ...board.map, tokens: board.tokens.map(toMapToken) },
      board.tokens,
    );
    const noticed = hasCheckedZone(walked)
      ? noticeAlong(
          walked,
          [{ x: token.x, y: token.y }, ...cells],
          {
            size: token.size,
            senses: { darkvisionFeet: token.darkvisionFeet },
            conditions: token.conditions,
            exhaustion: token.exhaustion,
            skillBonuses,
          },
          { vision: visionFor(board.profileId) as VisionPolicy, perception },
        )
      : [];
    return { noticed, marks: betterMarks(noticed, stored, token.id) };
  }

  /** Writes the token on `end` with the sight that follows from it, and answers with what `role` is shown. */
  async function save(
    board: LoadedBoard,
    token: BoardToken,
    end: Cell,
    cells: readonly Cell[],
    cost: number,
    role: BoardRole,
    userId: string,
    spend?: MoveSpend,
    secrets?: WalkSecrets,
  ): Promise<MoveOutcome> {
    const vision = visionFor(board.profileId) as VisionPolicy;
    const moved = board.tokens.map((other) =>
      other.id === token.id ? { ...other, ...end } : other,
    );
    const seen = await noticing(board, token, cells);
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
    if (!saved.ok) return { ok: false, error: WRITE_ERRORS[saved.error] };
    return {
      ok: true,
      version: saved.version,
      cost,
      tokens: tokensFor(role, tokens, userId),
      noticed: (seen?.noticed ?? []).filter(({ zoneId }) =>
        board.map.zones.some(({ id }) => id === zoneId),
      ),
      stopped: null,
    };
  }

  /** What the zones that act when somebody goes into them are, or nothing when the token does not look for the party's, there is no way to read them or the read fails: the token just moves. */
  async function readTraps(board: LoadedBoard, token: BoardToken): Promise<TrapRead | undefined> {
    if (!traps || !looksForParty(token)) return undefined;
    return traps.states.read(board.id).catch(() => undefined);
  }

  /** The trap that goes off with the move of `token`, written as the zone says, with the lines and the keys of this time. */
  async function springing(
    board: LoadedBoard,
    token: BoardToken,
    { zone }: TrapCut,
    states: ReadonlyMap<string, TrapState>,
  ): Promise<SpringTrap> {
    const deps = traps as TrapDeps;
    const count = (states.get(zone.id)?.timesSprung ?? 0) + 1;
    const keys = await trapKeys(deps.sha256, board.id, zone.id, count);
    return {
      zoneId: zone.id,
      count,
      rearms: zone.trap.rearms,
      effectKey: hasEffect(zone.trap) ? keys.effectKey : null,
      lineKey: keys.lineKey,
      lines: [{ actor: await deps.authorOf(board.campaignId), text: trapText(token, zone) }],
    };
  }

  return async (userId: string, body: unknown, key?: string): Promise<MoveOutcome> => {
    const request = parseMoveBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const board = await store.load(request.boardId);
    const role = board ? await roles.roleOf(board.campaignId, userId) : null;
    if (!board || !role || (role === 'player' && !board.active)) {
      return { ok: false, error: 'board_not_found' };
    }
    if (board.version !== request.version) return { ok: false, error: 'stale_version' };

    const token = board.tokens.find((candidate) => candidate.id === request.tokenId);
    if (!token || (role === 'player' && !isShownToPlayers(token))) {
      return { ok: false, error: 'token_not_found' };
    }
    if (role === 'player' && (token.ownerId !== userId || token.copyOf !== null)) {
      return { ok: false, error: 'not_your_token' };
    }
    const policy = movementFor(board.profileId);
    const vision = visionFor(board.profileId);
    if (!policy || !vision) return { ok: false, error: 'unavailable' };

    if (request.free) {
      if (role !== 'gm') return { ok: false, error: 'forbidden' };
      const end = request.path.at(-1) as Cell;
      const standing = board.tokens.filter((other) => other.id !== token.id);
      const refusal = refusalToPlace(board.map, standing, token.size, end);
      if (refusal) {
        return { ok: false, error: 'move_refused', reason: FREE_REFUSALS[refusal], step: 0 };
      }
      if (!openGroundOf(board.map)(token.size, end.x, end.y)) {
        return { ok: false, error: 'move_refused', reason: 'impassable_terrain', step: 0 };
      }
      return save(board, token, end, [end], 0, role, userId);
    }

    const standing = turns ? await turns.standing(board, token) : ({ kind: 'none' } as const);
    if (standing.kind === 'unavailable') return { ok: false, error: 'unavailable' };
    if (role === 'player' && (standing.kind === 'outside' || standing.kind === 'waiting')) {
      return { ok: false, error: 'not_your_turn' };
    }
    const turn = standing.kind === 'turn' ? standing : null;
    if (turn?.prone) return { ok: false, error: 'must_stand' };

    const check = (tokens: readonly BoardToken[], path: readonly Cell[] = request.path) =>
      validateMove(
        { ...board.map, tokens: tokens.map(toMapToken) },
        toMapToken(token),
        path,
        policy,
        {
          remainingFeet: turn ? turn.remainingFeet : token.speedFeet,
          allegiance: allegianceOf(token.side),
          occupants: new Map<string, Allegiance>(
            tokens.map((other) => [other.id, allegianceOf(other.side)]),
          ),
        },
      );
    const checked = check(tokensFor(role, board.tokens, userId));
    if (!checked.ok) {
      const { reason, step } = checked.error;
      return { ok: false, error: 'move_refused', reason, step };
    }
    if (!check(board.tokens).ok) return { ok: false, error: 'move_blocked' };

    /** Where a walker stops after `steps` cells: the last of them it may stand on (it may have crossed a friend), else where it was. */
    const stoppedAt = (steps: number) => {
      for (let cells = steps; ; cells -= 1) {
        const prefix = check(board.tokens, request.path.slice(0, cells));
        if (prefix.ok) return { ...prefix, cells };
      }
    };

    const walking = await readTraps(board, token);
    const states = new Map(walking?.states.map((state) => [state.zoneId, state]));
    const start = { x: token.x, y: token.y };
    const cut = walking
      ? trapCut(
          board.map,
          (zoneId) => {
            const state = states.get(zoneId);
            return !state || (state.armed && state.pendingKey === null);
          },
          start,
          request.path,
          token.size,
        )
      : null;
    const path = cut ? request.path.slice(0, cut.steps) : request.path;
    const along =
      turn && reactions
        ? await reactions.along({
            board,
            token,
            cells: path,
            key,
          })
        : ({ ok: true, walk: null } as const);
    if (!along.ok) return { ok: false, error: 'unavailable' };
    const { walk } = along;
    const reached = walk
      ? stoppedAt(walk.steps)
      : cut
        ? stoppedAt(cut.steps)
        : { ...checked, cells: request.path.length };
    const spend = turn
      ? {
          combatId: turn.combatId,
          round: turn.round,
          position: turn.position,
          feet: reached.cost,
          ...(walk ? { attack: walk.attack } : {}),
        }
      : undefined;
    const afterAttacks = walk ? { ...board, tokens: walk.tokens } : board;
    const cells = request.path.slice(0, reached.cells);
    const sprung =
      cut && reached.cells === cut.steps ? await springing(board, token, cut, states) : null;
    const steps = walking
      ? newTriggers(
          board.map,
          new Set(walking.stepped.map(({ zoneId }) => zoneId)),
          start,
          cells,
          token.size,
        )
      : [];
    const outcome = await save(
      afterAttacks,
      token,
      reached.end,
      cells,
      reached.cost,
      role,
      userId,
      spend,
      steps.length > 0 || sprung ? { steps, trap: sprung } : undefined,
    );
    if (!outcome.ok) return outcome;
    const walked = {
      ...outcome,
      stopped:
        cells.length < request.path.length
          ? {
              ...reached.end,
              why: sprung
                ? ('trap' as const)
                : walk && walk.steps < path.length
                  ? ('attack' as const)
                  : null,
            }
          : null,
    };
    if (!walking) return walked;
    const pending = [
      ...walking.states.flatMap(pendingOf),
      ...(sprung?.effectKey
        ? [{ zoneId: sprung.zoneId, tokenId: token.id, key: sprung.effectKey }]
        : []),
    ];
    if (pending.length === 0) return walked;
    await (finishing as TrapFinisher)(board, pending);
    const fresh = await store.load(board.id).catch(() => undefined);
    return fresh
      ? { ...walked, version: fresh.version, tokens: tokensFor(role, fresh.tokens, userId) }
      : walked;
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
