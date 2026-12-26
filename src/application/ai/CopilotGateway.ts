import type { GmError, GmResult, GmToolReport } from './GmGateway';
import type { Proposal } from './proposals';

export type CopilotError = GmError;

export type CopilotResult<T> = GmResult<T>;

export type ProposalRequest = {
  campaignId: string;
  boardId: string;
  input?: string;
};

export type Approval = {
  campaignId: string;
  proposalId: string;
  /**
   * In the order proposed; null is a block the gm removed. Omitted: published as is. Speakers and
   * block kinds cannot change.
   */
  texts?: readonly (string | null)[];
};

export type CopilotGateway = {
  ask(request: ProposalRequest): Promise<CopilotResult<{ proposalId: string }>>;
  pending(campaignId: string): Promise<CopilotResult<Proposal | null>>;
  approve(approval: Approval): Promise<CopilotResult<readonly GmToolReport[]>>;
  discard(proposalId: string): Promise<CopilotResult<null>>;
  exportMine(): Promise<CopilotResult<ExportedCopilot>>;
};

/** Rows as stored: the export keeps them whatever their shape. */
export type ExportedCopilot = {
  proposals: readonly object[];
  narrations: readonly object[];
};
