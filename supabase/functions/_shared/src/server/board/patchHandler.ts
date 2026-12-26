// Generated from src/server/board/patchHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { NO_DEATH_SAVES } from '../../domain/board/tokenConditions.ts';
import { statusOf } from '../../domain/board/vitalStatus.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import { loadBoardForGm } from './boardAccess.ts';
import { type HitPointsChange, parsePatchBody } from './boardBody.ts';
import type {
  BoardReader,
  CampaignRoles,
  ConditionCatalog,
  PartyVitals,
  TokenWriter,
} from './ports.ts';
import { observe } from './sight.ts';
import { WRITE_ERRORS } from './tokenControl.ts';

export type PatchError =
  | 'invalid_request'
  | 'board_not_found'
  | 'token_not_found'
  | 'owner_not_player'
  | 'token_linked'
  | 'stale_version'
  | 'unavailable';

export type PatchReply =
  { ok: true; version: number; tokens: BoardToken[] } | { ok: false; error: PatchError };

export type PatchHandlerDeps = {
  store: BoardReader & TokenWriter;
  roles: CampaignRoles;
  /** Where a character's hit points are written, which is its sheet; without it they cannot be changed. */
  vitals?: PartyVitals;
  /** Which conditions a token may carry; without it they cannot be changed. */
  conditions?: ConditionCatalog;
  /** How a rule profile turns light into sight, or null for a profile this server does not know. */
  visionFor(profileId: string): VisionPolicy | null;
};

const SHEET_ERRORS = {
  not_found: 'token_not_found',
  unavailable: 'unavailable',
} as const satisfies Record<'not_found' | 'unavailable', PatchError>;

/** Whether the hit points asked for are what a sheet can take: what is left within its maximum, which is not the token's to change. */
const fitsSheet = (hp: HitPointsChange, token: BoardToken): boolean =>
  token.hpMax !== null && hp.hpMax === token.hpMax && (hp.hpCurrent as number) >= 0;

type PatchBody = NonNullable<ReturnType<typeof parsePatchBody>>;

/** Whether the side, the flag and the owner asked for go together: a token of the party is never hidden, and only one of it has an owner. */
function fitsParty(request: PatchBody, current: BoardToken): boolean {
  const party = (request.side ?? current.side) === 'party';
  const hidden = request.hidden ?? current.hidden;
  const touchesVisibility = request.side !== undefined || request.hidden !== undefined;
  if (party) return !(hidden && touchesVisibility);
  return typeof request.ownerId !== 'string';
}

/** The token as the request leaves it. */
function changedBy(
  request: PatchBody,
  current: BoardToken,
  conditions: readonly string[],
): BoardToken {
  const side = request.side ?? current.side;
  const ownerId = request.ownerId === undefined ? current.ownerId : request.ownerId;
  const changed = {
    ...current,
    side,
    hidden: request.hidden ?? current.hidden,
    label: request.label ?? current.label,
    ownerId: side === 'party' ? ownerId : null,
    ambientScript: side === 'ambient' ? current.ambientScript : null,
    conditions,
    exhaustion: request.exhaustion ?? current.exhaustion,
    ...(isOnSheet(current)
      ? { hpCurrent: request.hp?.hpCurrent ?? current.hpCurrent }
      : request.hp),
  };
  return isRaised(current, changed) ? onItsFeet(changed) : changed;
}

/** Whether a character at 0 hit points, dying or dead, is given some. */
const isRaised = (current: BoardToken, changed: BoardToken): boolean =>
  isOnSheet(current) && statusOf(current) !== 'up' && (changed.hpCurrent ?? 0) > 0;

const onItsFeet = (token: BoardToken): BoardToken => ({
  ...token,
  deathSaves: NO_DEATH_SAVES,
  conditions: token.conditions.filter((id) => id !== 'unconscious'),
});

const isOnSheet = ({ characterId }: BoardToken): boolean => characterId !== null;

const PATCHED = [
  'side',
  'hidden',
  'label',
  'ownerId',
  'hpCurrent',
  'hpMax',
  'exhaustion',
] as const satisfies readonly (keyof BoardToken)[];

const isSame = (one: BoardToken, other: BoardToken): boolean =>
  PATCHED.every((key) => one[key] === other[key]) &&
  one.conditions.join() === other.conditions.join();

/** Whether the change would tell a copy from what it copies, or part a disguise from the truth. */
const givesAway = (
  current: BoardToken,
  changed: BoardToken,
  tokens: readonly BoardToken[],
): boolean =>
  current.copyOf !== null ||
  tokens.some(({ copyOf }) => copyOf === current.id) ||
  (current.cover !== null && (changed.label !== current.label || changed.side !== current.side));

/**
 * Hides, shows, renames, changes the side, the owner, the hit points, the conditions or the exhaustion of a token for the game master of its campaign.
 * The conditions asked for must be ones of the rule profile and are kept in its order; they are the whole list, not what is added to it.
 * The hit points of a token made from a character are the ones on its sheet: only what is left may be
 * changed, within the most the sheet allows, and it is written there once the token is saved.
 * A character that is given hit points when it had none, dying or dead, is on its feet: with no death saves, and conscious.
 * Only a token of the party has an owner, who must be a player of the campaign, so one that leaves the
 * party loses it and none can be given to another; and a token of the party is never hidden, as players
 * always see it. A token with copies, or a copy, is not changed (`token_linked`): a difference
 * between the two would tell which is which. Nor is the name or the side of a disguised token, as
 * the cover and the truth would part: it is uncovered first. Asking for what already is
 * writes nothing and keeps the version. Otherwise the party's sight is worked out again, as a new
 * side may be a new watcher or a new thing to watch, and saved with the change.
 */
export function createPatchHandler({
  store,
  roles,
  vitals,
  conditions: catalog,
  visionFor,
}: PatchHandlerDeps) {
  /** The conditions asked for, in the order of the rule profile, or null when one of them is not of it. */
  async function conditionsOf(
    listed: readonly string[],
    profileId: string,
  ): Promise<string[] | null> {
    const known = await catalog?.idsOf(profileId);
    if (!known || !listed.every((id) => known.includes(id))) return null;
    return known.filter((id) => listed.includes(id));
  }

  return async (userId: string, body: unknown): Promise<PatchReply> => {
    const request = parsePatchBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const loaded = await loadBoardForGm(store, roles, userId, request.boardId, request.version);
    if (!loaded.ok) return loaded;
    const { board } = loaded;
    const vision = visionFor(board.profileId);
    if (!vision) return { ok: false, error: 'unavailable' };
    const current = board.tokens.find((token) => token.id === request.tokenId);
    if (!current) return { ok: false, error: 'token_not_found' };

    if (!fitsParty(request, current)) return { ok: false, error: 'invalid_request' };
    if (
      typeof request.ownerId === 'string' &&
      (await roles.roleOf(board.campaignId, request.ownerId)) !== 'player'
    ) {
      return { ok: false, error: 'owner_not_player' };
    }
    if (isOnSheet(current) && request.hp && (!vitals || !fitsSheet(request.hp, current))) {
      return { ok: false, error: 'invalid_request' };
    }
    const conditions = request.conditions
      ? await conditionsOf(request.conditions, board.profileId)
      : current.conditions;
    if (!conditions) return { ok: false, error: 'invalid_request' };

    const changed = changedBy(request, current, conditions);
    if (isSame(changed, current)) return { ok: true, version: board.version, tokens: board.tokens };
    if (givesAway(current, changed, board.tokens)) return { ok: false, error: 'token_linked' };

    const { tokens, sight } = observe(
      board.map,
      board.tokens.map((token) => (token.id === changed.id ? changed : token)),
      vision,
    );
    const saved = await store.patchToken(board.id, changed, board.version, sight);
    if (!saved.ok) return { ok: false, error: WRITE_ERRORS[saved.error] };
    if (vitals && isOnSheet(current) && changed.hpCurrent !== current.hpCurrent) {
      const written = await vitals.setCurrent(
        current.characterId as string,
        changed.hpCurrent as number,
      );
      if (!written.ok) return { ok: false, error: SHEET_ERRORS[written.error] };
    }
    return { ok: true, version: saved.version, tokens };
  };
}
