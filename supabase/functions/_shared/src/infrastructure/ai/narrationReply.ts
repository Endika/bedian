// Generated from src/infrastructure/ai/narrationReply.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { NarrationRead, TurnRole } from '../../application/ai/GameMasterAI.ts';
import { isObject } from '../../domain/shared/schema.ts';

/** What a text reply was read as: the narration to validate, and how it was read. */
export type NarrationReading = { narration: unknown; read: NarrationRead };

const WHOLE_FENCE = /^```[a-z]*\s*([\s\S]*?)\s*```$/i;
const CLOSERS: Readonly<Record<string, string>> = { '[': ']', '{': '}' };
/** Text that shows it means to be blocks, so that if it cannot be read as them it is not shown as prose. */
const LOOKS_LIKE_BLOCKS = /\{|"kind"/;

/** What `parse` gives for a text that is not JSON: no JSON value is this. */
const NOT_JSON = Symbol('not json');

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return NOT_JSON;
  }
}

const isBlock = (value: unknown): value is Record<string, unknown> =>
  isObject(value) && typeof value.kind === 'string';

/** A lone block object is a list of one; a list is blocks only if it has some and all are. */
function blocksOf(value: unknown): unknown[] | null {
  if (isBlock(value)) return [value];
  return Array.isArray(value) && value.length > 0 && value.every(isBlock) ? value : null;
}

/**
 * Every span of the text that is a list of blocks or a block, in its order, read in one pass: a
 * span is what a bracket opens to the one that closes it, looking at strings so that a bracket
 * inside one is no bracket, and a span that is not blocks is skipped whole. `rest` is the text
 * outside the blocks found. Null when there are none, or when a span never closes, since what
 * follows it may be the middle of a list that was cut off, and a part of it must never be shown
 * as the whole.
 */
function findBlocks(text: string): { blocks: unknown[]; rest: string } | null {
  const blocks: unknown[] = [];
  const open: string[] = [];
  let rest = '';
  let start = 0;
  let kept = 0;
  let inString = false;
  let escaped = false;
  for (const [index, char] of text.split('').entries()) {
    if (escaped) {
      escaped = false;
    } else if (inString) {
      escaped = char === '\\';
      inString = escaped || char !== '"';
    } else if (open.length > 0 && char === '"') {
      inString = true;
    } else if (CLOSERS[char] !== undefined) {
      if (open.length === 0) start = index;
      open.push(CLOSERS[char]);
    } else if (char === open.at(-1)) {
      open.pop();
      const found = open.length === 0 ? blocksOf(parse(text.slice(start, index + 1))) : null;
      if (found !== null) {
        blocks.push(...found);
        rest += text.slice(kept, start);
        kept = index + 1;
      }
    }
  }
  return open.length > 0 || blocks.length === 0 ? null : { blocks, rest: rest + text.slice(kept) };
}

function readCompanion(text: string): NarrationReading {
  const fenced = WHOLE_FENCE.exec(text)?.[1];
  const whole = parse(fenced ?? text);
  if (Array.isArray(whole))
    return { narration: whole, read: fenced === undefined ? 'json' : 'fence' };
  if (isBlock(whole)) return { narration: [whole], read: 'object' };
  const found = findBlocks(text);
  if (found !== null)
    return {
      narration: found.blocks,
      read: found.rest.trim() === '' ? 'slice' : 'slice+rest',
    };
  return whole !== NOT_JSON || LOOKS_LIKE_BLOCKS.test(text)
    ? { narration: text, read: 'refused:unparsed' }
    : { narration: [{ kind: 'narration', text }], read: 'prose' };
}

/**
 * What the model said as plain text, as the narration to validate. A companion often says a few words
 * before a tool call, or fences its list, so for it the list is looked for inside the text, and text
 * that has no JSON in it is what it does or says, which is narration. Text that looks like blocks
 * but cannot be read as them is left as it is, for the validation to refuse. The game master reads
 * the dossier, so its text is never taken for narration: it is a list, or it is refused.
 */
export function readNarration(text: string, role: TurnRole): NarrationReading {
  const trimmed = text.trim();
  if (trimmed === '') return { narration: [], read: 'empty' };
  if (role === 'companion') return readCompanion(trimmed);
  const parsed = parse(trimmed);
  return parsed === NOT_JSON
    ? { narration: trimmed, read: 'refused:not_json' }
    : { narration: parsed, read: 'json' };
}
