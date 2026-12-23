// Generated from src/server/ai/companionDraftBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { MAX_CONCEPT_LENGTH } from '../../domain/campaign/companion/companionRequest.ts';
import { MAX_CHARACTER_LEVEL } from '../../domain/campaign/dossier/draftRequest.ts';
import { fields, reader, whole } from '../../domain/shared/schema.ts';
import { uuid, written } from '../body.ts';

/** The rule profile and the table settings are the campaign's own, read by the server, never the caller's. */
export const parseCompanionDraftBody = reader(
  fields({
    campaignId: uuid,
    concept: written(MAX_CONCEPT_LENGTH),
    level: whole(1, MAX_CHARACTER_LEVEL),
  }),
);
