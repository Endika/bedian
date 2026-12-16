// Generated from src/server/ai/companionVoice.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CompanionSelf } from './companionPorts.ts';

const isSpeech = (block: unknown): block is Record<string, unknown> =>
  (block as { kind?: unknown } | null | undefined)?.kind === 'speech';

/**
 * A companion speaks as itself and nobody else, so a speech block with no speaker, a null or empty
 * one, or the id of its character instead of its token (the sheet shows both), is its own voice.
 * Any other speaker is left as it is, for the validation to refuse.
 */
export function ownVoice(raw: unknown, self: CompanionSelf): unknown {
  if (!Array.isArray(raw)) return raw;
  return raw.map((block: unknown) =>
    isSpeech(block) &&
    [undefined, null, '', self.characterId].includes(block.speakerId as string | null | undefined)
      ? { ...block, speakerId: self.tokenId }
      : block,
  );
}
