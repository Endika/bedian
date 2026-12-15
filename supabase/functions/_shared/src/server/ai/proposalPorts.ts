// Generated from src/server/ai/proposalPorts.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { NarrationBlock, ToolCall } from './gmPorts.ts';

/** What the copilot proposed for a table, before anyone but the gm has seen it. */
export type NewProposal = {
  campaignId: string;
  boardId: string;
  /** The gm who asked for it. */
  requestedBy: string;
  /** What the gm said or did to prompt the proposal. */
  input: string | null;
  blocks: readonly NarrationBlock[];
  calls: readonly ToolCall[];
  /** The names of the tokens the proposal mentions (who speaks, who moves), by id. */
  names: Readonly<Record<string, string>>;
};

export type StoredProposal = {
  id: string;
  campaignId: string;
  boardId: string;
  blocks: NarrationBlock[];
  calls: ToolCall[];
};

export type ProposalStore = {
  /** Keeps a proposal and discards the one that was waiting. */
  create(proposal: NewProposal): Promise<{ ok: true; id: string } | { ok: false }>;
  /** The proposal of the campaign that is still waiting, or null for one that is decided, of another table or missing. */
  loadPending(id: string, campaignId: string): Promise<StoredProposal | null>;
  /**
   * Approves a waiting proposal and publishes `blocks` to the table in one step. False if it is no
   * longer waiting or the person is no gm of its table, in which case nothing is published.
   */
  approve(
    id: string,
    userId: string,
    blocks: readonly NarrationBlock[],
    edited: boolean,
  ): Promise<boolean>;
};
