// Generated from src/server/ai/dossierBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Dossier } from '../../domain/campaign/dossier/Dossier.ts';
import {
  MAX_CHARACTER_LEVEL,
  MAX_PLAYERS,
  MAX_REQUEST_LENGTH,
} from '../../domain/campaign/dossier/draftRequest.ts';
import { parseUnfinishedDossier } from '../../domain/campaign/dossier/parseDossier.ts';
import {
  between,
  fields,
  integer,
  Mismatch,
  mapped,
  optional,
  type Parser,
  reader,
  where,
  whole,
} from '../../domain/shared/schema.ts';
import { uuid, writtenOrBlank } from '../body.ts';

const unfinished: Parser<Dossier> = (value) => {
  const read = parseUnfinishedDossier(value);
  if (!read.ok) throw new Mismatch();
  return read.dossier;
};

const players = where(
  fields({
    count: integer,
    levels: between(1, MAX_PLAYERS, whole(1, MAX_CHARACTER_LEVEL)),
  }),
  ({ count, levels }) => levels.length === count,
);

/**
 * The rule profile and the table settings are the campaign's own, read by the server, never the caller's.
 * With a `dossier` it is the one to complete, and then the request may be blank: it already says what the adventure is.
 */
export const parseDossierBody = reader(
  mapped(
    where(
      fields({
        campaignId: uuid,
        request: writtenOrBlank(MAX_REQUEST_LENGTH),
        players,
        dossier: optional(unfinished),
      }),
      ({ request, dossier }) => request !== '' || dossier !== undefined,
    ),
    ({ dossier, ...body }) => ({ ...body, ...(dossier && { dossier }) }),
  ),
);
