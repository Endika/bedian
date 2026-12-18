import type { GameEvent } from '../../gamelog/GameEvent';
import type { Utterance } from './speechBubbles';

/** What people say in character in the chat, which their character says aloud for all to see: the token a message names, else the first of theirs. */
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

/** What the events of kind speech make a token say: the token speaks, whoever wrote the event. */
export function speechEvents(events: readonly GameEvent[]): Utterance[] {
  return events.flatMap(({ seq, content }): Utterance[] =>
    content.kind === 'speech'
      ? [{ key: `event:${seq}`, speaker: { token: content.tokenId }, text: content.text }]
      : [],
  );
}
