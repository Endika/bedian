// Generated from src/server/board/secretActHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { looksForParty } from '../../domain/board/BoardToken.ts';
import { parseSecretActBody } from './boardBody.ts';
import type { BoardStore, CampaignRoles, TrapStates } from './ports.ts';
import { pendingOf, type TrapFinisher } from './trapFinish.ts';

export type SecretActError =
  | 'invalid_request'
  | 'board_not_found'
  | 'forbidden'
  | 'zone_not_found'
  | 'unavailable';

export type SecretActReply = { ok: true } | { ok: false; error: SecretActError };

export type SecretActHandlerDeps = {
  store: BoardStore;
  roles: CampaignRoles;
  states: TrapStates;
  finish: TrapFinisher;
};

/**
 * What the game master does to a zone that hides something: rearms or disarms a trap, marks a zone as found by the
 * tokens of the party, or finishes the effect of a trap that went off and was not written (a server that fell
 * between the two). A trap is only a zone that says what it does; marking needs a zone with a difficulty. Nobody
 * but the game master of the board's campaign may, and nobody else is told that the board is there.
 */
export function createSecretActHandler({ store, roles, states, finish }: SecretActHandlerDeps) {
  return async (userId: string, body: unknown): Promise<SecretActReply> => {
    const request = parseSecretActBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const board = await store.load(request.boardId);
    const role = board ? await roles.roleOf(board.campaignId, userId) : null;
    if (!board || role === null) return { ok: false, error: 'board_not_found' };
    if (role !== 'gm') return { ok: false, error: 'forbidden' };
    const zone = board.map.zones.find(({ id }) => id === request.zoneId);
    if (!zone || zone.kind === 'area') return { ok: false, error: 'zone_not_found' };

    if (request.action === 'finish') {
      const pending = (await states.read(board.id)).states
        .filter((state) => state.zoneId === zone.id)
        .flatMap(pendingOf);
      if (pending.length === 0) return { ok: false, error: 'invalid_request' };
      await finish(board, pending);
      return { ok: true };
    }
    if (request.action === 'found') {
      if (zone.dc === null) return { ok: false, error: 'invalid_request' };
      const party = board.tokens.filter(looksForParty).map(({ id }) => id);
      const there = await states.act(board.id, zone.id, 'found', { dc: zone.dc, tokenIds: party });
      return there ? { ok: true } : { ok: false, error: 'board_not_found' };
    }
    if (!zone.trap) return { ok: false, error: 'invalid_request' };
    const there = await states.act(board.id, zone.id, request.action, { dc: 0, tokenIds: [] });
    return there ? { ok: true } : { ok: false, error: 'board_not_found' };
  };
}
