import type { GameEvent } from '../../gamelog/GameEvent';
import type { Utterance } from './speechBubbles';

/** The token a message names, else the person's first. */
export function speechMessages(events: readonly GameEvent[]): Utterance[] {
  return events.flatMap(({ seq, actor, visibility, content }): Utterance[] =>
    actor.kind === 'person' &&
    visibility === 'all' &&
    // Stryker disable next-line ConditionalExpression: only a message has a style, so the kind check serves the types and nothing else
    content.kind === 'message' &&
    content.style === 'speech'
      ? [
          {
            key: `event:${seq}`,
            speaker:
              content.tokenId === undefined ? { person: actor.userId } : { token: content.tokenId },
            text: content.text,
          },
        ]
      : [],
  );
}

export function speechEvents(events: readonly GameEvent[]): Utterance[] {
  return events.flatMap(({ seq, content }): Utterance[] =>
    content.kind === 'speech'
      ? [{ key: `event:${seq}`, speaker: { token: content.tokenId }, text: content.text }]
      : [],
  );
}
