import type { NarrationVerdict } from './gmPorts';

/**
 * A companion only speaks, and only as its own token: the narrator's voice, and what the world does,
 * belong to the game master. The scene validator already refuses any other speaker.
 */
export function validateCompanionNarration(
  raw: unknown,
  tokenId: string,
  validate: (raw: unknown, speakerIds: readonly string[]) => NarrationVerdict,
): NarrationVerdict {
  const verdict = validate(raw, [tokenId]);
  if (!verdict.ok) return verdict;
  const narrated = verdict.blocks.findIndex((block) => block.kind === 'narration');
  return narrated === -1
    ? verdict
    : { ok: false, error: `block ${narrated}: a companion may only speak, not narrate` };
}
