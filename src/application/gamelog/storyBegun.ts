import type { GameEvent } from './GameEvent';

/** Whether the story has begun, as the server tells it: the game master told something, or somebody acted or spoke in character. */
export const storyBegun = (events: readonly GameEvent[]): boolean =>
  events.some(({ content }) =>
    content.kind === 'message'
      ? content.style !== 'ooc'
      : content.kind === 'narration' || content.kind === 'speech',
  );
