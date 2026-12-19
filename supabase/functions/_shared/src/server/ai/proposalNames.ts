// Generated from src/server/ai/proposalNames.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { NarrationBlock, ToolCall } from './gmPorts.ts';

/**
 * The names, by token id, of the tokens that a proposal has speak or move, so that the gm reads
 * who is who and the table reads who spoke.
 */
export function namesOf(
  tokens: readonly { id: string; label: string }[],
  blocks: readonly NarrationBlock[],
  calls: readonly ToolCall[],
): Record<string, string> {
  const mentioned = new Set<string>();
  for (const block of blocks) {
    // Stryker disable next-line ConditionalExpression: equivalent, a narration adds undefined, which is no token id and is never looked up
    if (block.kind === 'speech') mentioned.add(block.speakerId);
  }
  for (const call of calls) {
    for (const value of [
      call.args.tokenId,
      call.args.near,
      call.args.targetId,
      call.args.targetIds,
      call.args.tokenIds,
      call.args.surprised,
    ]) {
      // Stryker disable next-line ConditionalExpression: equivalent, an argument that is no string is no token id and is never looked up
      for (const id of Array.isArray(value) ? value : [value]) {
        // Stryker disable next-line ConditionalExpression: equivalent, a value that is no string is no token id and is never looked up
        if (typeof id === 'string') mentioned.add(id);
      }
    }
  }
  return Object.fromEntries(
    tokens.filter((token) => mentioned.has(token.id)).map((token) => [token.id, token.label]),
  );
}
