// Generated from src/server/gamelog/messageBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { cleanMessageText, isMessageStyle } from '../../domain/gamelog/message.ts';
import { cleaned, fields, mapped, optional, reader, that } from '../../domain/shared/schema.ts';
import { uuid } from '../body.ts';

/** Author and audience are decided by the server, never by the request. */
export const parseMessageBody = reader(
  mapped(
    fields({
      campaignId: uuid,
      requestKey: uuid,
      style: that(isMessageStyle),
      text: cleaned(cleanMessageText),
      tokenId: optional(uuid),
    }),
    ({ tokenId, ...message }) => ({ ...message, ...(tokenId && { tokenId }) }),
  ),
);
