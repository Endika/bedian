// Generated from src/server/body.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isCleanText } from '../domain/board/cleanText.ts';
import { cleaned, fields, type Parser, reader, that, where } from '../domain/shared/schema.ts';
import { isUuid } from './ids.ts';

export type Body<Reader extends (...args: never[]) => unknown> = NonNullable<ReturnType<Reader>>;

/** Lower case, so the same id is always the same text. */
export const uuid: Parser<string> = (value) => that(isUuid)(value).toLowerCase();

/** Trimmed, at most `max` characters, none invisible. */
export const writtenOrBlank = (max: number): Parser<string> =>
  cleaned((text) => {
    const trimmed = text.trim();
    return [...trimmed].length <= max && isCleanText(trimmed) ? trimmed : null;
  });

export const written = (max: number): Parser<string> =>
  where(writtenOrBlank(max), (text) => text !== '');

export const viewer: Parser<string> = (value) =>
  value === 'party' || value === 'gm' ? value : uuid(value);

export const parseCampaignBody = reader(fields({ campaignId: uuid }));
