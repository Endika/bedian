// Generated from src/server/ai/proposalHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CampaignRoles } from '../board/ports.ts';
import type { AiCombat } from '../combat/aiCombat.ts';
import type { NarrationBlock, NarrationVerdict, RawToolCall, ToolCallVerdict } from './gmPorts.ts';
import type { ToolResult, ToolRunner } from './gmToolRunner.ts';
import { parseApproveBody } from './proposalBody.ts';
import type { ProposalStore } from './proposalPorts.ts';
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
  /** Settles the first turn of a combat that the approved calls began. */
  combat: Pick<AiCombat, 'settle'>;
  /** Walks the townsfolk of a board; it throws when it cannot. */
  walkAmbient(boardId: string): Promise<void>;
  /** Whether the campaign is in a combat, where nobody walks. */
  fighting(campaignId: string): Promise<boolean>;
  /** Called with a short fixed code, never with text from a person or a model. */
  log(code: string): void;
};

const sameBlocks = (a: readonly NarrationBlock[], b: readonly NarrationBlock[]) =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * The gm approves what the copilot proposed. The text may come back corrected, block by block: the
 * speakers and the kinds stay as proposed, and a block may be removed. The proposal is claimed and its narration published in
 * one step, so a second approval finds nothing, and only then are its tool calls run, through the
 * same use cases as any call of the game master, which decide again whether each one is allowed. The
 * townsfolk walk when the proposal is approved, never when it is made, before its calls run and not in a
 * combat; a proposal that is discarded moves nobody. A table can do without the walk, so a failure is logged
 * and the approval goes on. Anyone but a gm of the campaign, and any proposal that is not waiting there, gets `not_found`.
 */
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
