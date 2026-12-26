/**
 * A notice only says that something changed; each person asks for their own view, filtered by the
 * server.
 */
export type TableNotice =
  | { kind: 'board'; boardId: string; version: number }
  | { kind: 'boards' }
  | { kind: 'rolls' }
  | { kind: 'seats' }
  | { kind: 'events' }
  | { kind: 'turn' }
  | { kind: 'combat' }
  | { kind: 'sessions' }
  | { kind: 'days' };

/** `down` when the connection is lost; what was missed is not said. */
export type TableLink = 'live' | 'down';

/** Only what the database policies let the person read. */
export type TableEvents = {
  /**
   * Until the returned function is called. `onLink` is told at once and on change; down until first
   * connected.
   */
  watch(
    campaignId: string,
    onNotice: (notice: TableNotice) => void,
    onLink?: (link: TableLink) => void,
  ): () => void;
};
