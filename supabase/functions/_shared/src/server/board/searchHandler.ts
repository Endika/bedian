// Generated from src/server/board/searchHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, isShownToPlayers } from '../../domain/board/BoardToken.ts';
import { hidingZones } from '../../domain/board/secrets/hidingCreatures.ts';
import { revealFoundDoors } from '../../domain/board/secrets/revealFoundDoors.ts';
import type { Sha256 } from '../../domain/dice/commitment.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { PerceptionPolicy } from '../../domain/mechanics/PerceptionPolicy.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import type { ByProfile } from '../ByProfile.ts';
import { checkLines, groupSees } from '../combat/combatLog.ts';
import type { CombatRoller } from '../combat/combatRoller.ts';
import { leftOf, spentWhole } from '../combat/economy.ts';
import type { CombatStore } from '../combat/ports.ts';
import { isUp } from '../combat/standing.ts';
import { idsFromKey } from '../combat/uuidFromKey.ts';
import type { EventActor } from '../gamelog/ports.ts';
import { betterMarks, foundNew } from './betterMarks.ts';
import { boardFor } from './boardAccess.ts';
import { parseSearchBody, type SearchBody } from './boardBody.ts';
import { lookAlong, type NoticeDeps, readSenses } from './noticing.ts';
import { type BoardRole, projectMapForPlayers } from './playerView.ts';
import type {
  BoardReader,
  CampaignRoles,
  LoadedBoard,
  MarkReader,
  SearchStore,
  SearchWrite,
} from './ports.ts';
import { observe } from './sight.ts';

export type SearchError =
  | 'invalid_request'
  | 'board_not_found'
  | 'token_not_found'
  | 'not_your_token'
  | 'not_your_turn'
  | 'cannot_act'
  | 'nothing_left'
  | 'turn_moved'
  | 'conflict'
  | 'rate_limited'
  | 'unavailable';

/** A failed search and an empty one answer the same, so players learn nothing. */
export type SearchReply =
  | {
      ok: true;
      version: number;
      total: number;
      natural: number;
      found: boolean;
      replayed?: true;
    }
  | { ok: false; error: SearchError };

export type SearchCoreDeps = {
  store: BoardReader & MarkReader;
  searches: SearchStore;
  combats: CombatStore;
  roller: CombatRoller;
  notice: NoticeDeps;
  visionFor: ByProfile<VisionPolicy>;
  combatFor: ByProfile<CombatPolicy>;
  sha256: Sha256;
};

/** A seat that is not the game master's looks only with the tokens it `controls`. */
export type SearchSeat = {
  role: BoardRole;
  actor: EventActor;
  controls(token: BoardToken): boolean;
};

export type SearchHandlerDeps = {
  store: BoardReader & MarkReader;
  roles: CampaignRoles;
  core: SearchCore;
};

const SEARCH_LABEL = 'Buscar';

/** When the board moves during the search. */
const ATTEMPTS = 2;

const specOf = (bonus: number): string => `1d20${bonus < 0 ? bonus : bonus > 0 ? `+${bonus}` : ''}`;

async function turnOf(
  combats: CombatStore,
  policy: CombatPolicy,
  board: LoadedBoard,
  token: BoardToken,
): Promise<
  { ok: true; turn?: NonNullable<SearchWrite['turn']> } | { ok: false; error: SearchError }
> {
  const combat = await combats.current(board.campaignId);
  if (!combat) return { ok: true };
  const row = combat.combatants.find((fighter) => fighter.tokenId === token.id);
  if (combat.boardId !== board.id || !row || row.position !== combat.position) {
    return { ok: false, error: 'not_your_turn' };
  }
  const allowance = policy.allowance(
    { speedFeet: token.speedFeet, attacksPerAction: 1 },
    { conditions: token.conditions, exhaustion: token.exhaustion, dodging: row.dodging },
  );
  const left = leftOf('action', row, allowance);
  if (left !== 'ok') return { ok: false, error: left };
  return {
    ok: true,
    turn: {
      combatId: combat.id,
      round: combat.round,
      position: combat.position,
      spent: [spentWhole('action', token.id)],
    },
  };
}

function searcherOf(
  { role, controls }: SearchSeat,
  board: LoadedBoard,
  tokenId: string,
): { ok: true; token: BoardToken } | { ok: false; error: SearchError } {
  const token = board.tokens.find(({ id }) => id === tokenId);
  if (!token || (role === 'player' && !isShownToPlayers(token))) {
    return { ok: false, error: 'token_not_found' };
  }
  if (!controls(token)) return { ok: false, error: 'not_your_token' };
  return isUp(token) ? { ok: true, token } : { ok: false, error: 'cannot_act' };
}

/** Dice are keyed by the request, so a retry or a moved board rolls the same. */
export function createSearchCore(deps: SearchCoreDeps) {
  const { store, searches, combats, roller, notice, visionFor, combatFor, sha256 } = deps;

  type Rules = { policy: CombatPolicy; vision: VisionPolicy; perception: PerceptionPolicy };

  /** Null when the board moved meanwhile. */
  async function searchOnce(
    seat: SearchSeat,
    board: LoadedBoard,
    token: BoardToken,
    { policy, vision, perception }: Rules,
    rollerId: string,
    requestKey: string,
  ): Promise<SearchReply | null> {
    const turn = await turnOf(combats, policy, board, token);
    if (!turn.ok) return turn;
    const senses = await readSenses(store, notice.skills, board, token);
    if (senses === null) return { ok: false, error: 'unavailable' };
    const [skills, stored] = senses;

    const ids = idsFromKey(sha256, requestKey);
    const lineKey = await ids();
    const shown = groupSees([token]);
    const rolled = await roller({
      campaignId: board.campaignId,
      rollerId,
      requestKey: await ids(),
      spec: specOf(skills.get(perception.defaultSkillId) ?? 0),
      purpose: shown && token.cover === null ? SEARCH_LABEL : 'Tirada',
      visibility: shown ? 'public' : 'gm',
    });
    if (!rolled.ok) return { ok: false, error: rolled.error };
    const { roll } = rolled;

    const others = board.tokens.filter(({ side }) => side !== token.side);
    const hiders = hidingZones(others, board.map.width);
    const noticed = lookAlong(board, token, [{ x: token.x, y: token.y }], hiders, skills, {
      vision,
      perception,
      natural: roll.natural,
    });
    const revealed = revealFoundDoors(board.map, noticed);
    const found = foundNew(noticed, stored, token.id, hiders);
    const facts = { roll, label: SEARCH_LABEL, secret: false };
    const written = await searches.write({
      campaignId: board.campaignId,
      boardId: board.id,
      boardVersion: board.version,
      requestKey: lineKey,
      tokenId: token.id,
      events: await checkLines(seat.actor, facts, token, ids),
      marks: betterMarks(noticed, stored, token.id, hiders),
      found,
      ...(turn.turn && { turn: turn.turn }),
      ...(revealed && {
        doors: {
          whole: revealed,
          shown: projectMapForPlayers(revealed),
          sight: observe(revealed, board.tokens, vision).sight,
        },
      }),
    });
    const { total, natural } = roll;
    if (written.ok) return { ok: true, version: written.version, total, natural, found };
    if (written.reason === 'replayed') {
      return { ok: true, version: board.version, total, natural, found: false, replayed: true };
    }
    return written.reason === 'stale' ? null : { ok: false, error: 'turn_moved' };
  }

  return async (
    seat: SearchSeat,
    first: LoadedBoard,
    { tokenId, requestKey }: Pick<SearchBody, 'tokenId' | 'requestKey'>,
  ): Promise<SearchReply> => {
    const policy = combatFor(first.profileId);
    const vision = visionFor(first.profileId);
    const perception = notice.perceptionFor(first.profileId);
    const campaign = await combats.campaignOf(first.campaignId);
    if (!policy || !vision || !perception || !campaign) return { ok: false, error: 'unavailable' };
    const rules = { policy, vision, perception };

    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const board = attempt === 0 ? first : await store.load(first.id);
      if (!board) return { ok: false, error: 'board_not_found' };
      const chosen = searcherOf(seat, board, tokenId);
      if (!chosen.ok) return chosen;
      const reply = await searchOnce(
        seat,
        board,
        chosen.token,
        rules,
        campaign.ownerId,
        requestKey,
      );
      if (reply) return reply;
    }
    return { ok: false, error: 'conflict' };
  };
}

export type SearchCore = ReturnType<typeof createSearchCore>;

/** Players search with their own characters; the game master with any token of the board. */
export function createSearchHandler({ store, roles, core }: SearchHandlerDeps) {
  return async (userId: string, body: unknown): Promise<SearchReply> => {
    const request = parseSearchBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const entered = await boardFor({ store, roles }, userId, request.boardId);
    if (!entered) return { ok: false, error: 'board_not_found' };
    const { board, role } = entered;
    return core(
      {
        role,
        actor: { kind: 'person', userId },
        controls: (token) => role === 'gm' || (token.ownerId === userId && token.copyOf === null),
      },
      board,
      request,
    );
  };
}

export const AI_GM_SEARCH: SearchSeat = {
  role: 'gm',
  actor: { kind: 'ai_gm' },
  controls: () => true,
};

/** Looks as a player does, never with an illusory copy; its tools decide which token is its own. */
export const companionSearch = (seatId: string): SearchSeat => ({
  role: 'player',
  actor: { kind: 'companion', seatId },
  controls: ({ copyOf }) => copyOf === null,
});
