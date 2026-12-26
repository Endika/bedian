// Generated from src/server/session/ports.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** The codes the database keeps. */
export type SummaryError =
  'out_of_budget' | 'unavailable' | 'timeout' | 'invalid_reply' | 'not_configured' | 'too_long';

/** Only the lease holder may finish or fail it. */
export type SummaryClaim = { leaseId: string; fromSeq: number; toSeq: number };

/** `by_hand`: a person wrote it; `settled`: nothing to do; `open`: not closed. */
export type NothingToDo = 'busy' | 'by_hand' | 'settled' | 'open' | 'missing';

export type ClaimResult = { status: 'claimed'; claim: SummaryClaim } | { status: NothingToDo };

/** `empty`: nothing to say in the session. */
export type FinishedState = 'ready' | 'empty';

export type SummaryTexts = { summary: string | null; summaryGm: string | null };

export type SummaryReader = 'group' | 'gm';

export type SummaryStore = {
  /** `retry` takes a failed one too; two calls at once give one claim. */
  claim(
    campaignId: string,
    number: number,
    leaseSeconds: number,
    retry: boolean,
  ): Promise<ClaimResult>;
  /** Null when the lease is lost (a person wrote the summary meanwhile). */
  finish(
    campaignId: string,
    number: number,
    leaseId: string,
    texts: SummaryTexts,
  ): Promise<FinishedState | null>;
  /** False when the lease is no longer held. */
  fail(campaignId: string, number: number, leaseId: string, error: SummaryError): Promise<boolean>;
};

export type SummaryLines<Line> = {
  /** `fromSeq` to `toSeq` inclusive, only what the reader may read. */
  load(
    campaignId: string,
    fromSeq: number,
    toSeq: number,
    reader: SummaryReader,
  ): Promise<readonly Line[]>;
};

/** `fromSeq` to `toSeq` inclusive. */
export type NotesClaim = {
  leaseId: string;
  sessionId: string;
  notes: string;
  fromSeq: number;
  toSeq: number;
};

export type NotesStore = {
  /** Null when there is nothing to do, or not enough was said since the last notes. */
  claim(campaignId: string, leaseSeconds: number): Promise<NotesClaim | null>;
  /** Ignored if the lease is no longer held. */
  finish(claim: NotesClaim, text: string): Promise<void>;
};
