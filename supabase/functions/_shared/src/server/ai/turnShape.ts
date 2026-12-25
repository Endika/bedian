// Generated from src/server/ai/turnShape.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { NarrationBlock, TurnRole } from './gmPorts.ts';

const MIN_WORDS = 5;
const OVERLAP = 0.7;

const wordsOf = (text: string): Set<string> =>
  new Set(
    // Stryker disable next-line MethodExpression: equivalent, folding to upper case instead of lower tells the same words apart
    text
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .match(/\p{L}{4,}/gu),
  );

/**
 * Whether `text` says again what `earlier` said: most of its words were there. A long text that takes up the words of a
 * short line, as the answer to what a player does, says something new. Short lines are never judged.
 */
export function repeats(text: string, earlier: string): boolean {
  const mine = wordsOf(text);
  const theirs = wordsOf(earlier);
  if (mine.size < MIN_WORDS) return false;
  let shared = 0;
  for (const word of mine) if (theirs.has(word)) shared += 1;
  return shared / mine.size >= OVERLAP;
}

const speakerOf = (block: NarrationBlock): string | null =>
  block.kind === 'speech' ? block.speakerId : null;

/**
 * The blocks of a turn once one more answer of the model is in. An answer that follows what the calls of the one before
 * did tells the scene again, so a creature that speaks in it is heard only there, and not twice, and what it narrates
 * takes the place of what was narrated before the calls, unless it only says again what the table read `earlier`.
 */
export function supersede(
  blocks: readonly NarrationBlock[],
  answer: readonly NarrationBlock[],
  earlier: readonly string[],
): NarrationBlock[] {
  const heard = new Set(answer.map(speakerOf));
  const retold = answer.some(
    ({ kind, text }) => kind === 'narration' && !earlier.some((line) => repeats(text, line)),
  );
  return [
    ...blocks.filter((block) => {
      const speaker = speakerOf(block);
      return speaker === null ? !retold : !heard.has(speaker);
    }),
    ...answer,
  ];
}

export type ShapedBlocks = {
  blocks: NarrationBlock[];
  /** Narration blocks dropped for repeating an earlier line. */
  repeated: number;
  /** Blocks dropped because the role writes fewer of them in one turn. */
  surplus: number;
};

const lastOf = (blocks: readonly NarrationBlock[], kind: NarrationBlock['kind']): number =>
  blocks.map((block) => block.kind).lastIndexOf(kind);

/** The one block a companion's turn keeps: the last thing it says, or else the last thing it does. */
const companionKeeps = (blocks: readonly NarrationBlock[]): number => {
  const spoken = lastOf(blocks, 'speech');
  return spoken === -1 ? lastOf(blocks, 'narration') : spoken;
};

/**
 * What a turn may put on the table. A narration block that repeats an earlier line of the table or
 * of the same turn is dropped. The game master keeps all the rest; a companion keeps one single block, its last
 * speech with the gesture inside, or else its last narration.
 */
export function shapeBlocks(
  role: TurnRole,
  blocks: readonly NarrationBlock[],
  earlier: readonly string[],
): ShapedBlocks {
  const seen = [...earlier];
  const fresh = blocks.filter((block) => {
    if (block.kind === 'speech') return true;
    if (seen.some((line) => repeats(block.text, line))) return false;
    seen.push(block.text);
    return true;
  });
  const kept = role === 'gm' ? fresh : fresh.slice(companionKeeps(fresh)).slice(0, 1);
  return {
    blocks: kept,
    repeated: blocks.length - fresh.length,
    surplus: fresh.length - kept.length,
  };
}
