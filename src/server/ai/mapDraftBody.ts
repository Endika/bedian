import { MAX_MAP_REQUEST_LENGTH } from '../../domain/board/plan/mapRequest';
import { boolean, fields, reader } from '../../domain/shared/schema';
import { uuid, written } from '../body';

/** With `arriving` the party is about to go there from where it stands. */
export const parseMapDraftBody = reader(
  fields({
    campaignId: uuid,
    request: written(MAX_MAP_REQUEST_LENGTH),
    secrets: boolean,
    arriving: boolean,
  }),
);
