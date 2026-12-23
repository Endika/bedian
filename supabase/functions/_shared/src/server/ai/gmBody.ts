// Generated from src/server/ai/gmBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { MAX_INPUT_LENGTH } from '../../domain/campaign/proposal/proposalRequest.ts';
import { fields, orNone, reader } from '../../domain/shared/schema.ts';
import { uuid, written } from '../body.ts';

export { MAX_INPUT_LENGTH };

/** `input` is what the person said or did to prompt the turn, or null for a turn that just goes on. */
export const parseGmBody = reader(
  fields({ campaignId: uuid, boardId: uuid, input: orNone(written(MAX_INPUT_LENGTH)) }),
);
