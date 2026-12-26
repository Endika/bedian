export const REPLY_LENGTHS = ['breve', 'normal', 'detallado'] as const;

export type ReplyLength = (typeof REPLY_LENGTHS)[number];

export const DEFAULT_REPLY_LENGTH: ReplyLength = 'breve';
