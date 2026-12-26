// Generated from src/domain/campaign/replyLength.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export const REPLY_LENGTHS = ['breve', 'normal', 'detallado'] as const;

export type ReplyLength = (typeof REPLY_LENGTHS)[number];

export const DEFAULT_REPLY_LENGTH: ReplyLength = 'breve';
