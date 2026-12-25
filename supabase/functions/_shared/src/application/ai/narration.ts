// Generated from src/application/ai/narration.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isCleanText } from '../../domain/board/cleanText.ts';
import { isObject } from '../../domain/shared/schema.ts';

export const MAX_BLOCKS = 40;
export const MAX_NARRATION_LENGTH = 2000;
export const MAX_SPEECH_LENGTH = 400;

export type NarrationBlock =
  { kind: 'narration'; text: string } | { kind: 'speech'; speakerId: string; text: string };

/** What the bubbles and the chat show; the server adds the message id when it stores it. */
export type SpokeEvent = { type: 'Spoke'; speakerId: string; text: string };

export type NarrationVerdict =
  { ok: true; blocks: NarrationBlock[] } | { ok: false; error: string };

/** The name of a tool, such as `cast_spell`, which no player is to read. */
const TOOL_NAME = /[a-z]_[a-z]/;
const NAMES_A_TOOL =
  'it names a tool: tell only what happens in the story, and call the tool instead of telling of it';
/** A cell of the board by its numbers, which mean nothing to a player. */
const CELL = /\b(?:columna|fila|casilla) \d/i;
const NAMES_A_CELL =
  'it names a cell of the board by its numbers: say instead how far something is or what it is next to';
const NOT_IN_SCENE =
  'speaker is not in the scene: leave this block out, or tell as narration what is heard';

/** Why no player is to read a text, or null. */
const backstage = (text: string): string | null => {
  if (TOOL_NAME.test(text)) return NAMES_A_TOOL;
  return CELL.test(text) ? NAMES_A_CELL : null;
};

const refuse = (index: number, reason: string): NarrationVerdict => ({
  ok: false,
  error: `block ${index}: ${reason}`,
});

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\r\n?/g, '\n').replaceAll('\t', ' ').replaceAll('\u00AD', '').trim();
  if (text === '' || text.length > max || !text.split('\n').every(isCleanText)) return null;
  return text;
}

/**
 * Checks the blocks a model sent. Text is trimmed, its line breaks are `\n` and a tab is a space and a soft hyphen is dropped; unknown kinds, unknown extra fields, speakers that
 * are not in the scene and texts that are empty, too long, not clean or that name a tool or a cell are refused. The error is short
 * enough to be sent back to the model.
 */
export function validateNarration(
  raw: unknown,
  sceneSpeakerIds: readonly string[],
): NarrationVerdict {
  if (!Array.isArray(raw)) return { ok: false, error: 'narration must be a list of blocks' };
  if (raw.length > MAX_BLOCKS) return { ok: false, error: `at most ${MAX_BLOCKS} blocks` };
  const blocks: NarrationBlock[] = [];
  for (const [index, block] of raw.entries()) {
    if (!isObject(block)) return refuse(index, 'must be an object');
    if (block.kind === 'narration') {
      if (Object.keys(block).some((key) => key !== 'kind' && key !== 'text')) {
        return refuse(index, 'unexpected field');
      }
      const text = cleanText(block.text, MAX_NARRATION_LENGTH);
      if (text === null) {
        return refuse(index, `text must be 1 to ${MAX_NARRATION_LENGTH} clean characters`);
      }
      const slip = backstage(text);
      if (slip !== null) return refuse(index, slip);
      blocks.push({ kind: 'narration', text });
    } else if (block.kind === 'speech') {
      if (Object.keys(block).some((key) => !['kind', 'speakerId', 'text'].includes(key))) {
        return refuse(index, 'unexpected field');
      }
      const speakerId = sceneSpeakerIds.find((id) => id === block.speakerId);
      if (speakerId === undefined) {
        return refuse(index, NOT_IN_SCENE);
      }
      const text = cleanText(block.text, MAX_SPEECH_LENGTH);
      if (text === null) {
        return refuse(index, `text must be 1 to ${MAX_SPEECH_LENGTH} clean characters`);
      }
      const slip = backstage(text);
      if (slip !== null) return refuse(index, slip);
      blocks.push({ kind: 'speech', speakerId, text });
    } else {
      return refuse(index, 'unknown kind');
    }
  }
  return { ok: true, blocks };
}

/** One `Spoke` per speech block, in order; plain narration speaks through no one. */
export function spokeEvents(blocks: readonly NarrationBlock[]): SpokeEvent[] {
  return blocks.flatMap((block) =>
    block.kind === 'speech'
      ? [{ type: 'Spoke' as const, speakerId: block.speakerId, text: block.text }]
      : [],
  );
}
