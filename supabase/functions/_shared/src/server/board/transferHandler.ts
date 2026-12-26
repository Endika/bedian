// Generated from src/server/board/transferHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, looksForParty, MAX_BOARD_TOKENS } from '../../domain/board/BoardToken.ts';
import type { Cell } from '../../domain/board/edges.ts';
import { closedUp, formationOf } from '../../domain/board/formation.ts';
import type { Light } from '../../domain/board/GridMap.ts';
import { passageTo, wayInFrom, withPassage } from '../../domain/board/passages.ts';
import type { PasteSpot } from '../../domain/board/pastePlan.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import { planArrivalOn } from './arrivalOn.ts';
import { loadBoardForGm } from './boardAccess.ts';
import { parseTransferBody } from './boardBody.ts';
import type {
  BoardReader,
  CampaignRoles,
  LoadedBoard,
  PartyLocator,
  TokenPlacement,
} from './ports.ts';
import { observe } from './sight.ts';
import { WRITE_ERRORS } from './tokenControl.ts';

export type TransferError =
  | 'invalid_request'
  | 'board_not_found'
  | 'token_not_found'
  | 'stale_version'
  | 'no_party'
  | 'no_room'
  | 'board_full'
  | 'character_on_board'
  | 'unavailable';

export type TransferReply =
  | { ok: true; fromBoardId: string; moved: number; elsewhere: number; version: number }
  | { ok: false; error: TransferError };

export type TransferHandlerDeps = {
  store: BoardReader & TokenPlacement;
  roles: CampaignRoles;
  parties: PartyLocator;
  /** How a rule profile turns light into sight, or null for a profile this server does not know. */
  visionFor(profileId: string): VisionPolicy | null;
  /** The id of a light that is new. */
  newId(): string;
};

/**
 * The tokens that go with the party: its own, the people of the story among `companionIds` (never a foe), and the
 * copies of them, which cannot stand apart from what they copy.
 */
const goesWithParty = (
  tokens: readonly BoardToken[],
  companionIds: readonly string[],
): BoardToken[] => {
  const goes = (token: BoardToken) =>
    looksForParty(token) || (token.side === 'neutral' && companionIds.includes(token.id));
  const party = new Set<string | null>(tokens.filter(goes).map(({ id }) => id));
  return tokens.filter((token) => party.has(token.id) || party.has(token.copyOf));
};

/** Those of `companionIds` that `there` has nobody of the same name of: whoever is there already need not come too. */
function absentFrom(
  there: readonly BoardToken[],
  from: readonly BoardToken[],
  companionIds: readonly string[],
): string[] {
  const people = new Set(there.filter(({ side }) => side === 'neutral').map(({ label }) => label));
  return from
    .filter(({ id, label }) => companionIds.includes(id) && !people.has(label))
    .map(({ id }) => id);
}

/** A token of someone's: the party of a table, as opposed to the unowned placeholders a library map may bring. */
export const isRealParty = (token: BoardToken): boolean =>
  looksForParty(token) && (token.ownerId !== null || token.characterId !== null);

/**
 * The cell of `to` that the party comes in by from `from`, which it left by `leftAt`: the way between the two if it has gone
 * from one to the other, else the side that faces it (`wayInFrom`) when it has been there; none on its first visit.
 */
const comingFrom = (to: LoadedBoard, from: LoadedBoard, leftAt: Cell): Cell | undefined =>
  passageTo(to.map, from.id) ??
  (to.map.passages ? wayInFrom(to.map, from.map, leftAt) : null) ??
  undefined;

/**
 * Takes the party to the board the request names, for the game master of their campaign, in one step: the
 * tokens keep their ids, so their light, size, cover, owner, character, hidden flag and copies go with them,
 * and only their cells change. The people of the story the request names go along, but for those the new board has already. The party keeps its formation, closed up if it was scattered, by the way that joins the two boards (`comingFrom`) and else at the entrance (`planArrivalOn`),
 * but every token stands on ground a creature can stand on and all of them in one walkable region, the one
 * nearest to there that has room (`planArrival`): the rest take the nearest free cell of it, so nobody
 * arrives inside rock or cut off from the others. Nothing of the new board is taken off: the placeholders a
 * library map brought stay where they are; with no region that has room for everybody the answer is `no_room`.
 * Both boards must be at the version read: the new one at the version sent, the old one as found. The old
 * board is the one the caller says the group is on, if it is of the same campaign and holds real party
 * tokens (an owner or a character); otherwise the board of the campaign that does and was touched last. When
 * the party is split over several boards the answer says how many others still hold some of it.
 */
export function createTransferHandler({
  store,
  roles,
  parties,
  visionFor,
  newId,
}: TransferHandlerDeps) {
  return async (userId: string, body: unknown): Promise<TransferReply> => {
    const request = parseTransferBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const loaded = await loadBoardForGm(store, roles, userId, request.boardId, request.version);
    if (!loaded.ok) return loaded;
    const { board: to } = loaded;
    const vision = visionFor(to.profileId);
    if (!vision) return { ok: false, error: 'unavailable' };

    const holders = await parties.holdingParty(to.campaignId, to.id);
    const named =
      request.fromBoardId && request.fromBoardId !== to.id
        ? await store.load(request.fromBoardId)
        : null;
    const claimed = named?.campaignId === to.campaignId && named.tokens.some(isRealParty);
    const [first] = holders;
    const from = claimed ? named : first === undefined ? null : await store.load(first);
    if (!from) return { ok: false, error: 'no_party' };
    const going = goesWithParty(
      from.tokens,
      absentFrom(to.tokens, from.tokens, request.companionIds),
    );
    if (going.length === 0) return { ok: false, error: 'no_party' };
    const remaining = to.tokens;
    if (remaining.length + going.length > MAX_BOARD_TOKENS) {
      return { ok: false, error: 'board_full' };
    }
    const characters = new Set(remaining.map(({ characterId }) => characterId));
    if (going.some(({ characterId }) => characterId !== null && characters.has(characterId))) {
      return { ok: false, error: 'character_on_board' };
    }

    const lead = going.find(isRealParty) ?? (going[0] as BoardToken);
    const leftAt = { x: lead.x, y: lead.y };
    const formation = closedUp(formationOf(going));
    const plan = planArrivalOn(to.map, formation, remaining, comingFrom(to, from, leftAt));
    if (!plan.ok) return { ok: false, error: 'no_room' };

    const goingIds = new Set<string | null>(going.map(({ id }) => id));
    const arrived = going.map((token, index) => ({
      ...token,
      ...(plan.spots[index] as PasteSpot).at,
    }));
    const carried = from.map.lights.filter((light) => goingIds.has(light.tokenId));
    const taken = new Set(to.map.lights.map(({ id }) => id));
    const lights: Light[] = carried.map((light) => {
      const carrier = arrived.find(({ id }) => id === light.tokenId) as BoardToken;
      return { ...light, id: taken.has(light.id) ? newId() : light.id, x: carrier.x, y: carrier.y };
    });
    const fromWhole = withPassage(
      { ...from.map, lights: from.map.lights.filter((light) => !carried.includes(light)) },
      to.id,
      leftAt,
    );
    const toWhole = withPassage(
      { ...to.map, lights: [...to.map.lights, ...lights] },
      from.id,
      arrived.find(({ id }) => id === lead.id) as BoardToken,
    );

    const left = from.tokens.filter((token) => !goingIds.has(token.id));
    const gone = observe(fromWhole, left, vision);
    const here = observe(toWhole, [...remaining, ...arrived], vision);
    const saved = await store.transferTokens({
      from: { boardId: from.id, version: from.version, whole: fromWhole, sight: gone.sight },
      to: { boardId: to.id, version: to.version, whole: toWhole, sight: here.sight },
      moves: arrived.map(({ id, x, y }) => ({ id, x, y })),
    });
    return saved.ok
      ? {
          ok: true,
          fromBoardId: from.id,
          moved: going.length,
          elsewhere: holders.filter((id) => id !== from.id).length,
          version: saved.toVersion,
        }
      : { ok: false, error: WRITE_ERRORS[saved.error] };
  };
}
