// Generated from src/server/gamelog/messageHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CampaignMembership } from '../dice/ports.ts';
import { parseMessageBody } from './messageBody.ts';
import type { AppendFailure, GameEventRow, GameEventStore, SessionResumer } from './ports.ts';

export type MessageError = 'invalid_request' | 'not_member' | AppendFailure;

export type MessageReply = { ok: true; event: GameEventRow } | { ok: false; error: MessageError };

export type MessageHandlerDeps = {
  store: GameEventStore;
  membership: CampaignMembership;
  sessions: SessionResumer;
};

/** The server sets the author; `requestKey` makes it idempotent. */
export function createMessageHandler({ store, membership, sessions }: MessageHandlerDeps) {
  return async (userId: string, body: unknown): Promise<MessageReply> => {
    const request = parseMessageBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    if (!(await membership.roleOf(request.campaignId, userId))) {
      return { ok: false, error: 'not_member' };
    }
    if (request.style !== 'ooc') await sessions.resume(request.campaignId);
    return store.append({
      campaignId: request.campaignId,
      actor: { kind: 'person', userId },
      kind: 'message',
      body: {
        style: request.style,
        text: request.text,
        ...(request.tokenId && request.style !== 'ooc' ? { token_id: request.tokenId } : {}),
      },
      visibility: 'all',
      audienceUserId: null,
      requestKey: request.requestKey,
    });
  };
}
