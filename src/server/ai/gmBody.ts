import { MAX_INPUT_LENGTH } from '../../domain/campaign/proposal/proposalRequest';
import { fields, orNone, reader } from '../../domain/shared/schema';
import { uuid, written } from '../body';

export { MAX_INPUT_LENGTH };

/** `input` is what the person said or did to prompt the turn, or null for a turn that just goes on. */
export const parseGmBody = reader(
  fields({ campaignId: uuid, boardId: uuid, input: orNone(written(MAX_INPUT_LENGTH)) }),
);
