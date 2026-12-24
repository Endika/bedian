import type { GameEvent } from '../gamelog/GameEvent';

/** Whether the table has played and its last session is over, going by the lines of the chat. */
export function sessionClosed(events: readonly Pick<GameEvent, 'content'>[]): boolean {
  const last = events
    .flatMap(({ content }) => (content.kind === 'session' ? [content.step] : []))
    .at(-1);
  return last === 'end';
}
