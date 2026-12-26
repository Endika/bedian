// Generated from src/server/ai/proposalBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { APPROVE_ACTION } from '../../domain/campaign/proposal/proposalRequest.ts';
import {
  between,
  fields,
  literal,
  mapped,
  nullable,
  orNone,
  reader,
  string,
} from '../../domain/shared/schema.ts';
import { uuid } from '../body.ts';

/** The database repeats this limit. */
const MAX_EDITED_BLOCKS = 40;

/** A null block was removed by the gm; a null list publishes the proposal as it is. */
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
