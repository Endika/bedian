// Generated from src/server/turn/stepEvents.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { NarrationBlock } from '../ai/gmPorts.ts';
import type { StepActor, StepEvent } from './turnPorts.ts';

/** A speaker with no name to show is kept as narration. */
export function eventsOf(
  blocks: readonly NarrationBlock[],
  actor: StepActor,
  names: Readonly<Record<string, string>>,
): StepEvent[] {
  return blocks.map((block): StepEvent => {
    const narrated: StepEvent = { actor, kind: 'narration', body: { text: block.text } };
    if (block.kind === 'narration') return narrated;
    const name = names[block.speakerId];
    return name
      ? { actor, kind: 'speech', body: { tokenId: block.speakerId, name, text: block.text } }
      : narrated;
  });
}
