export type EndingError = 'forbidden' | 'not_ready' | 'network' | 'unknown';

export type EndingResult<T> = { ok: true; value: T } | { ok: false; error: EndingError };

/** How the adventure of a table stands, for whoever may end it. */
export type Ending = {
  ended: boolean;
  /** The bestiary ids of the foes that were beaten, one for each. */
  beaten: readonly string[];
  /** Who gets the experience. */
  party: readonly { name: string; level: number }[];
};

/** `done` with the session it closed, if one was open; or why nothing changed. */
export type EndingOutcome =
  { kind: 'done'; session: number | null } | { kind: 'already_ended' } | { kind: 'combat_running' };

/** The end of the adventure of a table. Only its game master may. */
export type EndingGateway = {
  read(campaignId: string): Promise<EndingResult<Ending>>;
  /** Gives everybody the same experience, closes the open session and marks the adventure as over: all or nothing. */
  end(campaignId: string, xp: number): Promise<EndingResult<EndingOutcome>>;
};
