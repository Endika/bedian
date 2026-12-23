import { MAX_CONCEPT_LENGTH } from '../../domain/campaign/companion/companionRequest';
import { MAX_CHARACTER_LEVEL } from '../../domain/campaign/dossier/draftRequest';
import { fields, reader, whole } from '../../domain/shared/schema';
import { uuid, written } from '../body';

/** The rule profile and the table settings are the campaign's own, read by the server, never the caller's. */
export const parseCompanionDraftBody = reader(
  fields({
    campaignId: uuid,
    concept: written(MAX_CONCEPT_LENGTH),
    level: whole(1, MAX_CHARACTER_LEVEL),
  }),
);
