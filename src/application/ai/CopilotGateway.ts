import type { GmError, GmResult, GmToolReport } from './GmGateway';
import type { Proposal, PublishedNarration } from './proposals';

export type CopilotError = GmError;

export type CopilotResult<T> = GmResult<T>;

export type ProposalRequest = {
  campaignId: string;
  boardId: string;
  /** What the gm said or did to prompt the proposal; omitted for a turn that just goes on. */
  input?: string;
};

export type Approval = {
  campaignId: string;
  proposalId: string;
  /**
   * The text of every block as the gm settled on it, in the order proposed, or null for a block the
   * gm removed. Omitted to publish the proposal as it is; the speakers and the kinds of the blocks
   * cannot change.
   */
  texts?: readonly (string | null)[];
};

/**
 * The copilot of a table run by a person: the AI proposes a turn, only the gm reads it, and what the
 * table sees is what the gm approves. Players learn only that a proposal is waiting.
 */
export type CopilotGateway = {
  /** Asks the AI for a proposal. It replaces the one that was waiting. */
  ask(request: ProposalRequest): Promise<CopilotResult<{ proposalId: string }>>;
  /** The proposal waiting for the gm, or null; a person who is not a gm is given none. */
  pending(campaignId: string): Promise<CopilotResult<Proposal | null>>;
  /** Publishes the proposal and runs its tool calls; says what each came to. */
  approve(approval: Approval): Promise<CopilotResult<readonly GmToolReport[]>>;
  /** Throws a waiting proposal away. */
  discard(proposalId: string): Promise<CopilotResult<null>>;
  /** Whether a proposal is waiting for the gm: all that a player is told. */
  waiting(campaignId: string): Promise<CopilotResult<boolean>>;
  /** What the gm has published to the table, newest first. */
  narrations(campaignId: string): Promise<CopilotResult<readonly PublishedNarration[]>>;
  /** The proposals and narrations of the campaigns the person runs, for the export of their data. */
  exportMine(): Promise<CopilotResult<ExportedCopilot>>;
};

/** The rows of the campaigns the person runs, as stored: an export keeps what it holds, whatever its shape. */
export type ExportedCopilot = {
  proposals: readonly object[];
  narrations: readonly object[];
};

/** How many published narrations `narrations` returns at most. */
export const NARRATIONS_LIMIT = 30;
