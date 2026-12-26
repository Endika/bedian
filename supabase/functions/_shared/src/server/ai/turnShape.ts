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

/** Short lines are never judged, nor a long answer that takes up their words. */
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

/** Stops a creature being heard twice when the model tells the scene again. */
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
  repeated: number;
  /** Dropped for exceeding the role's limit per turn. */
  surplus: number;
};

const companionKeeps = (blocks: readonly NarrationBlock[]): NarrationBlock[] => {
  const said = blocks.filter(({ kind }) => kind === 'speech');
  return (said.length > 0 ? said : blocks).slice(-1);
};

/** A companion keeps one block: its last speech, else its last narration. */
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
  const kept = role === 'gm' ? fresh : companionKeeps(fresh);
  return {
    blocks: kept,
    repeated: blocks.length - fresh.length,
    surplus: fresh.length - kept.length,
  };
}
