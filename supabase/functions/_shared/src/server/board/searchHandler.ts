// Generated from src/server/board/searchHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, isShownToPlayers, toMapToken } from '../../domain/board/BoardToken.ts';
import { hidingZones } from '../../domain/board/secrets/hidingCreatures.ts';
import { noticeAlong } from '../../domain/board/secrets/noticeAlong.ts';
import { revealFoundDoors } from '../../domain/board/secrets/revealFoundDoors.ts';
import type { Sha256 } from '../../domain/dice/commitment.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import { checkLines, groupSees } from '../combat/combatLog.ts';
import type { CombatRoller } from '../combat/combatRoller.ts';
import { leftOf, spentWhole } from '../combat/economy.ts';
import type { CombatStore } from '../combat/ports.ts';
import { isUp } from '../combat/standing.ts';
import { idsFromKey } from '../combat/uuidFromKey.ts';
import type { EventActor } from '../gamelog/ports.ts';
import { betterMarks, foundNew } from './betterMarks.ts';
import { parseSearchBody, type SearchBody } from './boardBody.ts';
import type { NoticeDeps } from './moveNoticing.ts';
import { type BoardRole, projectMapForPlayers } from './playerView.ts';
import type { BoardStore, CampaignRoles, LoadedBoard, SearchStore, SearchWrite } from './ports.ts';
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

/**
 * What the one who searches is told. `found` is whether the character met the difficulty of something for the first
 * time, which is all it says: a search that fails and one that has nothing to find answer the same, and no answer says
 * what there was, how hard it was or how many things are left. `total` and `natural` are the roll, as the record has it.
 */
export type SearchReply =
  | {
      ok: true;
      version: number;
      total: number;
      natural: number;
      found: boolean;
      /** Set when the same request had been made before, which is not made again. */
      replayed?: true;
    }
  | { ok: false; error: SearchError };

export type SearchCoreDeps = {
  store: BoardStore;
  searches: SearchStore;
  combats: CombatStore;
  roller: CombatRoller;
  notice: NoticeDeps;
  /** How a rule profile turns light into sight, or null for a profile this server does not know. */
  visionFor(profileId: string): VisionPolicy | null;
  /** How a rule profile plays a fight, or null for a profile this server does not know. */
  combatFor(profileId: string): CombatPolicy | null;
  sha256: Sha256;
};

/** Who searches and how the lines are signed: a seat that is not the game master's looks only with the tokens it `controls`. */
export type SearchSeat = {
  role: BoardRole;
  actor: EventActor;
  controls(token: BoardToken): boolean;
};

export type SearchHandlerDeps = { store: BoardStore; roles: CampaignRoles; core: SearchCore };

const SEARCH_LABEL = 'Buscar';

/** The most times a search is worked out again because the board moved while it was. */
const ATTEMPTS = 2;

const specOf = (bonus: number): string => `1d20${bonus < 0 ? bonus : bonus > 0 ? `+${bonus}` : ''}`;

/** Where the token stands in the combat of the table: no combat, or the turn it acts in and what a search spends of it. */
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

/**
 * A character looks on purpose for what lies hidden around it. The roll is a d20 plus its Perception, public as every
 * other one and rolled as the owner of the campaign with keys that come from the request, so the same request meets the
 * same roll; it is a line of the record whatever it finds. What the zones near the token make of it is scored with the
 * rules of what a creature notices (the same reach, line and light, and what the clue of a zone says), the best score
 * of each zone is kept as a mark, and a door that touches a zone it found is revealed. All of it, the line, what the
 * action spends of the turn in a combat and the marks, is written once, in one step: asking again with the same key
 * writes nothing and says so, and if the board moved meanwhile the search is worked out again from the start with the
 * same dice.
 *
 * In a combat the creature must be of the slot in turn, and the search takes its action. A search that fails and one
 * that has nothing to find write the same and answer the same.
 */
export function createSearchCore(deps: SearchCoreDeps) {
  const { store, searches, combats, roller, notice, visionFor, combatFor, sha256 } = deps;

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

    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const board = attempt === 0 ? first : await store.load(first.id);
      if (!board) return { ok: false, error: 'board_not_found' };
      const token = board.tokens.find(({ id }) => id === tokenId);
      if (!token || (seat.role === 'player' && !isShownToPlayers(token))) {
        return { ok: false, error: 'token_not_found' };
      }
      if (!seat.controls(token)) return { ok: false, error: 'not_your_token' };
      if (!isUp(token)) return { ok: false, error: 'cannot_act' };

      const turn = await turnOf(combats, policy, board, token);
      if (!turn.ok) return turn;

      const read = await Promise.all([
        notice.skills.of(board.profileId, token),
        store.marksOf(board.id),
      ]).catch(() => null);
      if (read === null) return { ok: false, error: 'unavailable' };
      const [skills, stored] = read;

      const ids = idsFromKey(sha256, requestKey);
      const key = await ids();
      const shown = groupSees([token]);
      const bonus = skills.get(perception.defaultSkillId) ?? 0;
      const rolled = await roller({
        campaignId: board.campaignId,
        rollerId: campaign.ownerId,
        requestKey: await ids(),
        spec: specOf(bonus),
        purpose: shown && token.cover === null ? SEARCH_LABEL : 'Tirada',
        visibility: shown ? 'public' : 'gm',
      });
      if (!rolled.ok) return { ok: false, error: rolled.error };
      const { roll } = rolled;

      const hiders = hidingZones(
        board.tokens.filter(({ side }) => side !== token.side),
        board.map.width,
      );
      const noticed = noticeAlong(
        {
          ...board.map,
          tokens: board.tokens.map(toMapToken),
          zones: [...board.map.zones, ...hiders],
        },
        [{ x: token.x, y: token.y }],
        {
          size: token.size,
          senses: { darkvisionFeet: token.darkvisionFeet },
          conditions: token.conditions,
          exhaustion: token.exhaustion,
          skillBonuses: skills,
        },
        { vision, perception, natural: roll.natural },
      );
      const revealed = revealFoundDoors(board.map, noticed);
      const found = foundNew(noticed, stored, token.id, hiders);
      const written = await searches.write({
        campaignId: board.campaignId,
        boardId: board.id,
        boardVersion: board.version,
        requestKey: key,
        tokenId: token.id,
        events: await checkLines(
          seat.actor,
          { roll, label: SEARCH_LABEL, secret: false },
          token,
          ids,
        ),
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
      if (written.ok) {
        return {
          ok: true,
          version: written.version,
          total: roll.total,
          natural: roll.natural,
          found,
        };
      }
      if (written.reason === 'replayed') {
        return {
          ok: true,
          version: board.version,
          total: roll.total,
          natural: roll.natural,
          found: false,
          replayed: true,
        };
      }
      if (written.reason !== 'stale') return { ok: false, error: 'turn_moved' };
    }
    return { ok: false, error: 'conflict' };
  };
}

export type SearchCore = ReturnType<typeof createSearchCore>;

/** A search for a signed-in person: they search with their own characters, and the game master with any token of the board they run. */
export function createSearchHandler({ store, roles, core }: SearchHandlerDeps) {
  return async (userId: string, body: unknown): Promise<SearchReply> => {
    const request = parseSearchBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const board = await store.load(request.boardId);
    const role = board ? await roles.roleOf(board.campaignId, userId) : null;
    if (!board || !role || (role === 'player' && !board.active)) {
      return { ok: false, error: 'board_not_found' };
    }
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

/** The AI that plays the game master looks with any token of the board it runs. */
export const AI_GM_SEARCH: SearchSeat = {
  role: 'gm',
  actor: { kind: 'ai_gm' },
  controls: () => true,
};

/** A companion of the party looks as a player does, never with an illusory copy; which token is its own is for the tools it is given. */
export const companionSearch = (seatId: string): SearchSeat => ({
  role: 'player',
  actor: { kind: 'companion', seatId },
  controls: ({ copyOf }) => copyOf === null,
});
