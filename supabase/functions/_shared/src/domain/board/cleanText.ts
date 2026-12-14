// Generated from src/domain/board/cleanText.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** Control characters, line and paragraph separators, and the bidirectional controls that can reorder text on screen. */
const FORBIDDEN = /[\p{Cc}\p{Zl}\p{Zp}\u200E\u200F\u202A-\u202E\u2066-\u2069]/u;
const LONE_SURROGATE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;

/** Whether the text has none of the characters above and no lone surrogate, which the database refuses in JSON. */
export const isCleanText = (text: string): boolean =>
  !FORBIDDEN.test(text) && !LONE_SURROGATE.test(text);

/** The text without the characters `isCleanText` refuses; a new line is one of them, so a caller that keeps new lines cleans line by line. */
export const removeUncleanText = (text: string): string =>
  text.replace(new RegExp(FORBIDDEN, 'gu'), '').replace(new RegExp(LONE_SURROGATE, 'g'), '');
