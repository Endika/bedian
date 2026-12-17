// Generated from src/domain/gamelog/message.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/**
 * What a person writes at the table: what their character does, what it says, or a comment from
 * outside the story. The last is never taken by the AI as an action of the character.
 */
export const MESSAGE_STYLES = ['action', 'speech', 'ooc'] as const;

export type MessageStyle = (typeof MESSAGE_STYLES)[number];

export const isMessageStyle = (value: unknown): value is MessageStyle =>
  MESSAGE_STYLES.some((style) => style === value);

export const MAX_MESSAGE_LENGTH = 2000;

const CONTROL_EXCEPT_NEWLINE = /[^\P{C}\n]/u;

/**
 * The text of a message as the record keeps it: without the blank space around it, or null when it
 * is empty, too long (in characters, not bytes) or holds a control character other than a line break.
 */
export function cleanMessageText(raw: string): string | null {
  const text = raw.replace(/^\s+|\s+$/g, '');
  if (text === '' || [...text].length > MAX_MESSAGE_LENGTH) return null;
  return CONTROL_EXCEPT_NEWLINE.test(text) ? null : text;
}
