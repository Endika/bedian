// Generated from src/server/ai/mapDraftBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { MAX_MAP_REQUEST_LENGTH } from '../../domain/board/plan/mapRequest.ts';
import { boolean, fields, reader } from '../../domain/shared/schema.ts';
import { uuid, written } from '../body.ts';

/** With `arriving` the party is about to go there from where it stands. */
export const parseMapDraftBody = reader(
  fields({
    campaignId: uuid,
    request: written(MAX_MAP_REQUEST_LENGTH),
    secrets: boolean,
    arriving: boolean,
  }),
);
