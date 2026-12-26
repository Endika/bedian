// Generated from src/server/ai/proposalHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CampaignRoles } from '../board/ports.ts';
import type { AiCombat } from '../combat/aiCombat.ts';
import type { NarrationBlock, NarrationVerdict, RawToolCall, ToolCallVerdict } from './gmPorts.ts';
import { parseApproveBody } from './proposalBody.ts';
import type { ProposalStore } from './proposalPorts.ts';
import type { ToolResult, ToolRunner } from './toolResult.ts';
import { type ToolReport, toolReport } from './turnLoop.ts';

export type ProposalError = 'invalid_request' | 'not_found';

export type ProposalReply = { ok: true; tools: ToolReport[] } | { ok: false; error: ProposalError };

export type ProposalHandlerDeps<Tool extends { name: string }> = {
  roles: CampaignRoles;
  proposals: ProposalStore;
  tools: readonly Tool[];
  validateNarration(raw: unknown, speakerIds: readonly string[]): NarrationVerdict;
  validateToolCall(call: RawToolCall, catalogue: readonly Tool[]): ToolCallVerdict;
  run: ToolRunner;
  combat: Pick<AiCombat, 'settle'>;
  /** Throws when it cannot. */
  walkAmbient(boardId: string): Promise<void>;
  /** Nobody walks during a combat. */
  fighting(campaignId: string): Promise<boolean>;
  /** Short fixed code, never text from a person or a model. */
  log(code: string): void;
};

const sameBlocks = (a: readonly NarrationBlock[], b: readonly NarrationBlock[]) =>
  JSON.stringify(a) === JSON.stringify(b);

/** Claimed and published in one step, so a second approval cannot run the calls twice. */
export function createProposalHandler<Tool extends { name: string }>(
  deps: ProposalHandlerDeps<Tool>,
) {
  async function walkTownsfolk(campaignId: string, boardId: string): Promise<void> {
    try {
      if (!(await deps.fighting(campaignId))) await deps.walkAmbient(boardId);
    } catch {
      deps.log('proposal_walk_threw');
    }
  }

  return async (userId: string, body: unknown): Promise<ProposalReply> => {
    const request = parseApproveBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const { campaignId, proposalId } = request;
    if ((await deps.roles.roleOf(campaignId, userId)) !== 'gm') {
      return { ok: false, error: 'not_found' };
    }
    const proposal = await deps.proposals.loadPending(proposalId, campaignId);
    if (!proposal) return { ok: false, error: 'not_found' };

    let blocks = proposal.blocks;
    if (request.texts !== null) {
      const { texts } = request;
      if (texts.length !== proposal.blocks.length) return { ok: false, error: 'invalid_request' };
      const kept = proposal.blocks.flatMap((block, index) => {
        const text = texts[index];
        return text === null ? [] : [{ ...block, text }];
      });
      if (kept.length === 0 && proposal.calls.length === 0) {
        return { ok: false, error: 'invalid_request' };
      }
      const speakers = kept.flatMap((block) => (block.kind === 'speech' ? [block.speakerId] : []));
      const verdict = deps.validateNarration(kept, speakers);
      if (!verdict.ok) return { ok: false, error: 'invalid_request' };
      blocks = verdict.blocks;
    }
    const edited = !sameBlocks(blocks, proposal.blocks);
    if (!(await deps.proposals.approve(proposal.id, userId, blocks, edited))) {
      return { ok: false, error: 'not_found' };
    }

    await walkTownsfolk(campaignId, proposal.boardId);

    const context = { userId, campaignId, boardId: proposal.boardId };
    const results: ToolResult[] = [];
    for (const [index, call] of proposal.calls.entries()) {
      const verdict = deps.validateToolCall(
        { id: call.id, name: call.name, arguments: call.args },
        deps.tools,
      );
      results.push(
        verdict.ok
          ? await deps.run({ ...context, callKey: `${proposal.id}:0:${index}` }, verdict.call)
          : {
              id: verdict.callId,
              name: null,
              ok: false,
              code: 'invalid_call',
              data: {},
              detail: verdict.error,
            },
      );
    }
    if (results.some((result) => result.ok && result.name === 'start_combat')) {
      await deps.combat.settle(campaignId, `settle:${proposal.id}`);
    }
    return { ok: true, tools: results.map(toolReport) };
  };
}
