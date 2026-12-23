// Generated from src/server/body.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isCleanText } from '../domain/board/cleanText.ts';
import { cleaned, fields, type Parser, reader, that, where } from '../domain/shared/schema.ts';
import { isUuid } from './ids.ts';

/** What a reader of a body gives when the body is good. */
export type Body<Reader extends (...args: never[]) => unknown> = NonNullable<ReturnType<Reader>>;

/** An id, in lower case so that the same one is always the same text. */
export const uuid: Parser<string> = (value) => that(isUuid)(value).toLowerCase();

/** What a person writes, without the spaces around it: at most `max` characters, and none that cannot be seen. */
export const writtenOrBlank = (max: number): Parser<string> =>
  cleaned((text) => {
    const trimmed = text.trim();
    return [...trimmed].length <= max && isCleanText(trimmed) ? trimmed : null;
  });

export const written = (max: number): Parser<string> =>
  where(writtenOrBlank(max), (text) => text !== '');

/** Who a table is looked at as: the group, the game master, who sees it whole, or a member of the campaign. */
export const viewer: Parser<string> = (value) =>
  value === 'party' || value === 'gm' ? value : uuid(value);

/** The body of a request that only says the campaign. */
export const parseCampaignBody = reader(fields({ campaignId: uuid }));
