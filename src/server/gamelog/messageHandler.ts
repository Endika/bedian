import type { CampaignMembership } from '../dice/ports';
import { parseMessageBody } from './messageBody';
import type { AppendFailure, GameEventRow, GameEventStore, SessionResumer } from './ports';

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
