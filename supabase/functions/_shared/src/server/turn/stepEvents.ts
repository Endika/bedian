// Generated from src/server/turn/stepEvents.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { NarrationBlock } from '../ai/gmPorts.ts';
import type { StepActor, StepEvent } from './turnPorts.ts';

/**
 * The lines of the record that the blocks of a step make. A voice is a `speech` line with the token
 * that speaks and its name; one whose token has no name to show is kept as narration, never lost.
 */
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
