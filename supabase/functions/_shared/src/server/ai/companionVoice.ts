// Generated from src/server/ai/companionVoice.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CompanionSelf } from './companionPorts.ts';

const isSpeech = (block: unknown): block is Record<string, unknown> =>
  (block as { kind?: unknown } | null | undefined)?.kind === 'speech';

/** A missing speaker, or the character id instead of the token id, is the companion. */
export function ownVoice(raw: unknown, self: CompanionSelf): unknown {
  if (!Array.isArray(raw)) return raw;
  return raw.map((block: unknown) =>
    isSpeech(block) &&
    [undefined, null, '', self.characterId].includes(block.speakerId as string | null | undefined)
      ? { ...block, speakerId: self.tokenId }
      : block,
  );
}
