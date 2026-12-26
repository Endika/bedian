// Generated from src/infrastructure/ai/narrationReply.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { NarrationRead, TurnRole } from '../../application/ai/GameMasterAI.ts';
import { isObject } from '../../domain/shared/schema.ts';

export type NarrationReading = { narration: unknown; read: NarrationRead };

const WHOLE_FENCE = /^```[a-z]*\s*([\s\S]*?)\s*```$/i;
const CLOSERS: Readonly<Record<string, string>> = { '[': ']', '{': '}' };
/** Text like this that cannot be read as blocks is not shown as prose. */
const LOOKS_LIKE_BLOCKS = /\{|"kind"/;

/** No JSON value can equal this. */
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

/** A lone block counts as a list of one; a list only if all its items are blocks. */
function blocksOf(value: unknown): unknown[] | null {
  if (isBlock(value)) return [value];
  return Array.isArray(value) && value.length > 0 && value.every(isBlock) ? value : null;
}

/**
 * Skips non-block spans whole and ignores brackets inside strings. Null when there are none, or when a span never closes:
 * it may be a cut off list, and part of one must never be shown as the whole.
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
 * A companion may talk around or fence its list, and its text without JSON is narration.
 * The game master reads the dossier, so its text is never taken for narration: it is a list or it is refused.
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
