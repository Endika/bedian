import type { GameEvent } from './GameEvent';

const IN_CHARACTER: readonly string[] = ['action', 'speech'];

/** Whether the story has begun, as the server tells it: the game master told something, or somebody acted or spoke in character. */
export const storyBegun = (events: readonly GameEvent[]): boolean =>
  events.some(
    ({ content }) =>
      content.kind === 'narration' ||
      content.kind === 'speech' ||
      (content.kind === 'message' && IN_CHARACTER.includes(content.style)),
  );
