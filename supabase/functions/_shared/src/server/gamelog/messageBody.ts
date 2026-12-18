// Generated from src/server/gamelog/messageBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { cleanMessageText, isMessageStyle, type MessageStyle } from '../../domain/gamelog/message.ts';
import { isUuid } from '../ids.ts';
import { isRecord } from '../record.ts';

export type MessageBody = {
  campaignId: string;
  requestKey: string;
  style: MessageStyle;
  text: string;
  tokenId?: string;
};

/**
 * Reads the body of a message request, or returns null. Only the known fields are read: whoever the
 * message is from and who may read it are decided by the server, never by the request.
 */
export function parseMessageBody(body: unknown): MessageBody | null {
  if (!isRecord(body)) return null;
  const { campaignId, requestKey, style, text, tokenId } = body;
  if (!isUuid(campaignId) || !isUuid(requestKey) || !isMessageStyle(style)) return null;
  if (typeof text !== 'string') return null;
  const clean = cleanMessageText(text);
  if (clean === null) return null;
  if (tokenId !== undefined && !isUuid(tokenId)) return null;
  return {
    campaignId: campaignId.toLowerCase(),
    requestKey: requestKey.toLowerCase(),
    style,
    text: clean,
    ...(tokenId === undefined ? {} : { tokenId: tokenId.toLowerCase() }),
  };
}
