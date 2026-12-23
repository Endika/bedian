// Generated from src/server/session/summaryBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { MAX_SESSION_NUMBER } from '../../domain/campaign/sessionRequest.ts';
import { boolean } from '../../domain/shared/schema.ts';
import { fields, optional, reader, uuid, whole } from '../body.ts';

/** `retry` asks for a failed summary to be tried again. */
export const parseSummaryBody = reader(
  fields({
    campaignId: uuid,
    number: whole(1, MAX_SESSION_NUMBER),
    retry: optional(boolean, false),
  }),
);
