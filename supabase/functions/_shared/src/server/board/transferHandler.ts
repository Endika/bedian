// Generated from src/server/board/transferHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, looksForParty, MAX_BOARD_TOKENS } from '../../domain/board/BoardToken.ts';
import type { Cell } from '../../domain/board/edges.ts';
import { closedUp, formationOf } from '../../domain/board/formation.ts';
import type { Light } from '../../domain/board/GridMap.ts';
import { passageTo, wayInFrom, withPassage } from '../../domain/board/passages.ts';
import type { PasteSpot } from '../../domain/board/pastePlan.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import type { ByProfile } from '../ByProfile.ts';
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
  visionFor: ByProfile<VisionPolicy>;
  newId(): string;
};

/** Copies go too, as they cannot stand apart from their original. */
const goesWithParty = (
  tokens: readonly BoardToken[],
  companionIds: readonly string[],
): BoardToken[] => {
  const goes = (token: BoardToken) =>
    looksForParty(token) || (token.side === 'neutral' && companionIds.includes(token.id));
  const party = new Set<string | null>(tokens.filter(goes).map(({ id }) => id));
  return tokens.filter((token) => party.has(token.id) || party.has(token.copyOf));
};

/** By name: whoever is there already need not come. */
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

/** Unowned party tokens with no character are placeholders from a library map. */
export const isRealParty = (token: BoardToken): boolean =>
  looksForParty(token) && (token.ownerId !== null || token.characterId !== null);

/** Undefined on a first visit. */
const comingFrom = (to: LoadedBoard, from: LoadedBoard, leftAt: Cell): Cell | undefined =>
  passageTo(to.map, from.id) ??
  (to.map.passages ? wayInFrom(to.map, from.map, leftAt) : null) ??
  undefined;

/** All arrive on standable ground in one region, else `no_room`. */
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
