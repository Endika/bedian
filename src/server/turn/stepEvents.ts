import type { NarrationBlock } from '../ai/gmPorts';
import type { StepActor, StepEvent } from './turnPorts';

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
