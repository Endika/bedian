/**
 * What the table is told has changed. A notice never carries what changed, only that it did: whoever
 * receives it asks for its own view, which the server filters for that person.
 */
export type TableNotice =
  /** A board moved to a new version: a token, a door, the map. */
  | { kind: 'board'; boardId: string; version: number }
  /** Boards came or went, or the table moved to another one. */
  | { kind: 'boards' }
  | { kind: 'rolls' }
  | { kind: 'seats' }
  /** A line was added to the record of the table: chat, speech. */
  | { kind: 'events' }
  /** The round of the table moved: who it waits for changed. */
  | { kind: 'turn' }
  /** The combat moved: its order, its turn or who is in it. */
  | { kind: 'combat' }
  /** A session of the table started or ended. */
  | { kind: 'sessions' }
  /** The day of the game moved: a long rest was made. */
  | { kind: 'days' };

/** Whether notices are reaching this screen: they stop when the connection is lost, and nothing says what was missed meanwhile. */
export type TableLink = 'live' | 'down';

/** Where a notice is heard: the person's table, as far as the policies of the database let them read it. */
export type TableEvents = {
  /**
   * Calls `onNotice` for every change of the table until the returned function is called. Without a
   * connection nothing is heard, which is why what listens keeps asking now and then. `onLink` is
   * told how the connection stands at once, and again whenever it changes; the link is down until it first connects.
   */
  watch(
    campaignId: string,
    onNotice: (notice: TableNotice) => void,
    onLink?: (link: TableLink) => void,
  ): () => void;
};
