// Generated from src/server/session/ports.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** Why a try to write a summary failed: a short fixed code, the same the database keeps. */
export type SummaryError =
  'out_of_budget' | 'unavailable' | 'timeout' | 'invalid_reply' | 'not_configured' | 'too_long';

/** The work of writing the summaries of a session, and the lease that only its holder may finish or fail. */
export type SummaryClaim = { leaseId: string; fromSeq: number; toSeq: number };

/** Why there is nothing to do: somebody is on it, a person wrote it, it is written (or failed and nobody asked again), or it is not closed. */
export type NothingToDo = 'busy' | 'by_hand' | 'settled' | 'open' | 'missing';

export type ClaimResult = { status: 'claimed'; claim: SummaryClaim } | { status: NothingToDo };

/** What a finished summary came to: both texts written, or nothing to say in the session. */
export type FinishedState = 'ready' | 'empty';

export type SummaryTexts = { summary: string | null; summaryGm: string | null };

/** The lines of a session for one of its two readers. */
export type SummaryReader = 'group' | 'gm';

export type SummaryStore = {
  /** Takes the work for `leaseSeconds`; `retry` takes a failed one too. Two calls at once give one claim. */
  claim(
    campaignId: string,
    number: number,
    leaseSeconds: number,
    retry: boolean,
  ): Promise<ClaimResult>;
  /** Writes the texts if the lease is still the one held; null when it is not (a person wrote the summary meanwhile). */
  finish(
    campaignId: string,
    number: number,
    leaseId: string,
    texts: SummaryTexts,
  ): Promise<FinishedState | null>;
  /** Records why it failed; false when the lease is no longer the one held. */
  fail(campaignId: string, number: number, leaseId: string, error: SummaryError): Promise<boolean>;
};

export type SummaryLines<Line> = {
  /** The lines from `fromSeq` to `toSeq`, both included, that the reader may read, in order, with who said each. */
  load(
    campaignId: string,
    fromSeq: number,
    toSeq: number,
    reader: SummaryReader,
  ): Promise<readonly Line[]>;
};

/** The work of adding to the notes of the open session the lines from `fromSeq` to `toSeq`, both included. */
export type NotesClaim = {
  leaseId: string;
  sessionId: string;
  notes: string;
  fromSeq: number;
  toSeq: number;
};

export type NotesStore = {
  /** Takes the work for `leaseSeconds` when enough was said since the last notes; null when there is nothing to do. */
  claim(campaignId: string, leaseSeconds: number): Promise<NotesClaim | null>;
  /** Writes the notes, unless the lease is no longer the one held. */
  finish(claim: NotesClaim, text: string): Promise<void>;
};
