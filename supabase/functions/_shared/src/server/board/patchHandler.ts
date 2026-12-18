// Generated from src/server/board/patchHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import { type HitPointsChange, parsePatchBody } from './boardBody.ts';
import { loadBoardForGm } from './gmBoard.ts';
import type {
  BoardStore,
  CampaignRoles,
  ConditionCatalog,
  PartyVitals,
  WriteFailure,
} from './ports.ts';
import { observe } from './sight.ts';

export type PatchError =
  | 'invalid_request'
  | 'board_not_found'
  | 'token_not_found'
  | 'owner_not_player'
  | 'token_linked'
  | 'stale_version'
  | 'unavailable';

export type PatchReply =
  | { ok: true; version: number; tokens: BoardToken[] }
  | { ok: false; error: PatchError };

export type PatchHandlerDeps = {
  store: BoardStore;
  roles: CampaignRoles;
  /** Where a character's hit points are written, which is its sheet; without it they cannot be changed. */
  vitals?: PartyVitals;
  /** Which conditions a token may carry; without it they cannot be changed. */
  conditions?: ConditionCatalog;
  /** How a rule profile turns light into sight, or null for a profile this server does not know. */
  visionFor(profileId: string): VisionPolicy | null;
};

const WRITE_ERRORS = {
  stale: 'stale_version',
  not_found: 'token_not_found',
  unavailable: 'unavailable',
} as const satisfies Record<WriteFailure, PatchError>;

const SHEET_ERRORS = {
  not_found: 'token_not_found',
  unavailable: 'unavailable',
} as const satisfies Record<'not_found' | 'unavailable', PatchError>;

/** Whether the hit points asked for are what a sheet can take: what is left within its maximum, which is not the token's to change. */
const fitsSheet = (hp: HitPointsChange, token: BoardToken): boolean =>
  token.hpMax !== null && hp.hpMax === token.hpMax && (hp.hpCurrent as number) >= 0;

/**
 * Hides, shows, renames, changes the side, the owner, the hit points, the conditions or the exhaustion of a token for the game master of its campaign.
 * The conditions asked for must be ones of the rule profile and are kept in its order; they are the whole list, not what is added to it.
 * The hit points of a token made from a character are the ones on its sheet: only what is left may be
 * changed, within the most the sheet allows, and it is written there once the token is saved.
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

    const side = request.side ?? current.side;
    const hidden = request.hidden ?? current.hidden;
    const touchesVisibility = request.side !== undefined || request.hidden !== undefined;
    if (
      (side === 'party' && hidden && touchesVisibility) ||
      (typeof request.ownerId === 'string' && side !== 'party')
    ) {
      return { ok: false, error: 'invalid_request' };
    }
    if (
      typeof request.ownerId === 'string' &&
      (await roles.roleOf(board.campaignId, request.ownerId)) !== 'player'
    ) {
      return { ok: false, error: 'owner_not_player' };
    }
    const onSheet = current.characterId !== null;
    if (onSheet && request.hp !== undefined && (!vitals || !fitsSheet(request.hp, current))) {
      return { ok: false, error: 'invalid_request' };
    }
    let conditions = current.conditions;
    const listed = request.conditions;
    if (listed !== undefined) {
      const known = await catalog?.idsOf(board.profileId);
      if (!known || !listed.every((id) => known.includes(id))) {
        return { ok: false, error: 'invalid_request' };
      }
      conditions = known.filter((id) => listed.includes(id));
    }
    const kept = request.ownerId === undefined ? current.ownerId : request.ownerId;
    const changed: BoardToken = {
      ...current,
      side,
      hidden,
      label: request.label ?? current.label,
      ownerId: side === 'party' ? kept : null,
      ambientScript: side === 'ambient' ? current.ambientScript : null,
      conditions,
      exhaustion: request.exhaustion ?? current.exhaustion,
      ...(onSheet ? { hpCurrent: request.hp?.hpCurrent ?? current.hpCurrent } : request.hp),
    };
    const same =
      changed.side === current.side &&
      changed.hidden === current.hidden &&
      changed.label === current.label &&
      changed.ownerId === current.ownerId &&
      changed.hpCurrent === current.hpCurrent &&
      changed.hpMax === current.hpMax &&
      changed.exhaustion === current.exhaustion &&
      changed.conditions.join() === current.conditions.join();
    if (same) return { ok: true, version: board.version, tokens: board.tokens };
    const linked =
      current.copyOf !== null || board.tokens.some((token) => token.copyOf === current.id);
    const recovered =
      current.cover !== null && (changed.label !== current.label || changed.side !== current.side);
    if (linked || recovered) return { ok: false, error: 'token_linked' };

    const { tokens, sight } = observe(
      board.map,
      board.tokens.map((token) => (token.id === changed.id ? changed : token)),
      vision,
    );
    const saved = await store.patchToken(board.id, changed, board.version, sight);
    if (!saved.ok) return { ok: false, error: WRITE_ERRORS[saved.error] };
    if (vitals && onSheet && changed.hpCurrent !== current.hpCurrent) {
      const written = await vitals.setCurrent(
        current.characterId as string,
        changed.hpCurrent as number,
      );
      if (!written.ok) return { ok: false, error: SHEET_ERRORS[written.error] };
    }
    return { ok: true, version: saved.version, tokens };
  };
}
