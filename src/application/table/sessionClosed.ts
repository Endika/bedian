import type { GameEvent } from '../gamelog/GameEvent';

/** Whether the table has played, its last session is over and nobody has written since, going by the lines of the chat. */
export function sessionClosed(events: readonly Pick<GameEvent, 'content'>[]): boolean {
  const last = events
    .map(({ content }) => content)
    .filter(({ kind }) => kind === 'session' || kind === 'message')
    .at(-1);
  return last?.kind === 'session' && last.step === 'end';
}
