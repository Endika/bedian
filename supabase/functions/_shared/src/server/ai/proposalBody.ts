// Generated from src/server/ai/proposalBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { APPROVE_ACTION } from '../../domain/campaign/proposal/proposalRequest.ts';
import { literal, nullable, string } from '../../domain/shared/schema.ts';
import { between, fields, mapped, orNone, reader, uuid } from '../body.ts';

/** The most blocks a narration has; the database repeats it. */
const MAX_EDITED_BLOCKS = 40;

/**
 * `texts` is the text of each block as the gm settled on it, in order, or null for a block the gm removed;
 * null instead of the list to publish the proposal as it is.
 */
export const parseApproveBody = reader(
  mapped(
    fields({
      action: literal(APPROVE_ACTION),
      campaignId: uuid,
      proposalId: uuid,
      texts: orNone(between(0, MAX_EDITED_BLOCKS, nullable(string))),
    }),
    ({ action: _action, ...approval }) => approval,
  ),
);
