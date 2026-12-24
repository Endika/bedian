import type { GameEvent } from '../gamelog/GameEvent';

/** Whether the table has played, its last session is over and nobody has written since, going by the lines of the chat. */
export function sessionClosed(events: readonly Pick<GameEvent, 'content'>[]): boolean {
  const last = events
    .flatMap(({ content }) => {
      if (content.kind === 'session') return [content.step];
      return content.kind === 'message' ? ['written'] : [];
    })
    .at(-1);
  return last === 'end';
}
