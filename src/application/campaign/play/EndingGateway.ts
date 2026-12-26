export type EndingError = 'forbidden' | 'network' | 'unknown';

export type EndingResult<T> = { ok: true; value: T } | { ok: false; error: EndingError };

export type Ending = {
  ended: boolean;
  /** One bestiary id per beaten foe. */
  beaten: readonly string[];
  party: readonly { name: string; level: number }[];
};

/** `session` is the one it closed, if one was open. */
export type EndingOutcome =
  { kind: 'done'; session: number | null } | { kind: 'already_ended' } | { kind: 'combat_running' };

/** Game master only. */
export type EndingGateway = {
  read(campaignId: string): Promise<EndingResult<Ending>>;
  /** All or nothing. */
  end(campaignId: string, xp: number): Promise<EndingResult<EndingOutcome>>;
};
