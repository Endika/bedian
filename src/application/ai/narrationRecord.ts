import type { GameEvent } from '../gamelog/GameEvent';
import type { PublishedNarration } from './proposals';

/**
 * The narrations the record does not tell yet. Approving a proposal writes the narration and its
 * lines of the record in one transaction, so both carry the same instant: a narration with a
 * `narration` or `speech` event of a person at that instant is already in the record, which the chat shows. A
 * narration approved before the record had them has no such event and stays.
 */
export function notInRecord(
  narrations: readonly PublishedNarration[],
  events: readonly GameEvent[],
): readonly PublishedNarration[] {
  const recorded = new Set(
    events
      .filter(
        (event) =>
          (event.content.kind === 'narration' || event.content.kind === 'speech') &&
          event.actor.kind === 'person',
      )
      .map((event) => Date.parse(event.createdAt))
      .filter(Number.isFinite),
  );
  return narrations.filter((narration) => !recorded.has(Date.parse(narration.createdAt)));
}
