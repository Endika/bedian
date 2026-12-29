import type { Moment } from './moment';

export const FEEDBACK_KINDS = ['bug', 'idea', 'praise'] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

export const MAX_FEEDBACK_LENGTH = 2000;

export type FeedbackError = 'too_many' | 'network' | 'unknown';

export type FeedbackResult<T> = { ok: true; value: T } | { ok: false; error: FeedbackError };

export type Opinion = {
  id: string;
  kind: FeedbackKind;
  message: string;
  createdAt: string;
  settled: boolean;
  /** As stored: it may come from an older version of the web. */
  moment: unknown;
};

export type FeedbackGateway = {
  /** `moment` is null for someone who chose not to send what they had on screen. */
  send(kind: FeedbackKind, message: string, moment: Moment | null): Promise<FeedbackResult<null>>;
  /** Whether the person reads what everybody sent. */
  isReader(): Promise<FeedbackResult<boolean>>;
  /** The newest first; for anyone but a reader, only their own. */
  list(): Promise<FeedbackResult<Opinion[]>>;
  settle(id: string, settled: boolean): Promise<FeedbackResult<null>>;
  /** For good, only for a reader and once settled. */
  remove(id: string): Promise<FeedbackResult<null>>;
  exportMine(): Promise<FeedbackResult<object[]>>;
};
