import { cleanMessageText, isMessageStyle } from '../../domain/gamelog/message';
import { cleaned, fields, mapped, optional, reader, that } from '../../domain/shared/schema';
import { uuid } from '../body';

/** Whoever the message is from and who may read it are decided by the server, never by the request. */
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
