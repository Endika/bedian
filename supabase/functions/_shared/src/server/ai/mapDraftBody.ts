// Generated from src/server/ai/mapDraftBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { MAX_MAP_REQUEST_LENGTH } from '../../domain/board/plan/mapRequest.ts';
import { fields, reader } from '../../domain/shared/schema.ts';
import { uuid, written } from '../body.ts';

/** A map has traps and secrets only when `secrets` is true; a body without it, as an older web app sends, asks for none. With `arriving` the party is about to go there from where it stands. */
export const parseMapDraftBody = reader(
  fields({
    campaignId: uuid,
    request: written(MAX_MAP_REQUEST_LENGTH),
    secrets: (value) => value === true,
    arriving: (value) => value === true,
  }),
);
