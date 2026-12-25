// Generated from src/server/ai/proposalNames.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { GridMap } from '../../domain/board/GridMap.ts';
import { propById } from '../../domain/board/propCatalog.ts';
import type { NarrationBlock, ToolCall } from './gmPorts.ts';

/** The objects of a map as something to name, for a proposal that sends somebody beside one. */
export const namedObjects = ({ props = [] }: Pick<GridMap, 'props'>) =>
  props.map(({ id, propId }) => ({
    id,
    label: propById(propId)?.name.toLowerCase() ?? '',
    characterId: null,
  }));

/**
 * The names, by token id, of the tokens that a proposal has speak or move, and by character id of who it gives something to, so that the gm reads
 * who is who and the table reads who spoke.
 */
export function namesOf(
  tokens: readonly { id: string; label: string; characterId: string | null }[],
  blocks: readonly NarrationBlock[],
  calls: readonly ToolCall[],
): Record<string, string> {
  const mentioned = new Set<string | null>();
  for (const block of blocks) {
    // Stryker disable next-line ConditionalExpression: equivalent, a narration adds undefined, which is no token id and is never looked up
    if (block.kind === 'speech') mentioned.add(block.speakerId);
  }
  for (const call of calls) {
    for (const value of [
      call.args.tokenId,
      call.args.characterId,
      call.args.near,
      call.args.targetId,
      call.args.targetIds,
      call.args.tokenIds,
      call.args.withIds,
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
    tokens.flatMap(({ id, characterId, label }) =>
      [id, characterId]
        .filter((known) => mentioned.has(known))
        .map((known) => [known, label] as const),
    ),
  );
}
