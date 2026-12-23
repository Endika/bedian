import { MAX_SESSION_NUMBER } from '../../domain/campaign/sessionRequest';
import { boolean, fields, optional, reader, whole } from '../../domain/shared/schema';
import { uuid } from '../body';

/** `retry` asks for a failed summary to be tried again. */
export const parseSummaryBody = reader(
  fields({
    campaignId: uuid,
    number: whole(1, MAX_SESSION_NUMBER),
    retry: optional(boolean, false),
  }),
);
