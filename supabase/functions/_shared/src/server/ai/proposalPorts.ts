// Generated from src/server/ai/proposalPorts.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { NarrationBlock, ToolCall } from './gmPorts.ts';

/** Seen by nobody but the gm yet. */
export type NewProposal = {
  campaignId: string;
  boardId: string;
  requestedBy: string;
  input: string | null;
  blocks: readonly NarrationBlock[];
  calls: readonly ToolCall[];
  /** By token id. */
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
  /** Also discards the one that was waiting. */
  create(proposal: NewProposal): Promise<{ ok: true; id: string } | { ok: false }>;
  /** Null unless it is still waiting at this table. */
  loadPending(id: string, campaignId: string): Promise<StoredProposal | null>;
  /** False, publishing nothing, if no longer waiting or the person is not its gm. */
  approve(
    id: string,
    userId: string,
    blocks: readonly NarrationBlock[],
    edited: boolean,
  ): Promise<boolean>;
};
