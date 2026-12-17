import type { CopilotGateway } from '../../src/application/ai/CopilotGateway';
import type { GmError, GmToolReport } from '../../src/application/ai/GmGateway';
import type { NarrationBlock } from '../../src/application/ai/narration';
import type { Proposal, PublishedNarration } from '../../src/application/ai/proposals';
import type { BudgetScope } from '../../src/application/ai/TextModel';

export type FakeCopilot = CopilotGateway & {
  calls: string[];
  /** What the next `ask` proposes. */
  next: { blocks: NarrationBlock[]; calls?: Proposal['calls']; names?: Proposal['names'] };
  proposal: Proposal | null;
  narrations_: PublishedNarration[];
  /** What each tool call of an approval comes to. */
  reports: GmToolReport[];
  /** The failure every call answers with, while there is one. */
  failure: GmError | null;
  /** The spend cap that comes with `out_of_budget`. */
  scope?: BudgetScope;
};

export function createFakeCopilot(): FakeCopilot {
  let ids = 0;
  const fake: FakeCopilot = {
    calls: [],
    next: { blocks: [{ kind: 'narration', text: 'La puerta cruje.' }] },
    proposal: null,
    narrations_: [],
    reports: [],
    failure: null,
    async ask(request) {
      fake.calls.push(`ask:${request.boardId}:${request.input ?? ''}`);
      if (fake.failure)
        return { ok: false, error: fake.failure, ...(fake.scope ? { scope: fake.scope } : {}) };
      ids += 1;
      fake.proposal = {
        id: `p${ids}`,
        campaignId: request.campaignId,
        boardId: request.boardId,
        input: request.input ?? null,
        blocks: fake.next.blocks,
        calls: fake.next.calls ?? [],
        names: fake.next.names ?? {},
        createdAt: '2027-04-10T10:00:00+00:00',
      };
      return { ok: true, value: { proposalId: fake.proposal.id } };
    },
    async pending() {
      fake.calls.push('pending');
      return { ok: true, value: fake.proposal };
    },
    async approve({ proposalId, texts }) {
      fake.calls.push(
        `approve:${proposalId}:${texts ? texts.map((text) => text ?? '<removed>').join('|') : '-'}`,
      );
      if (fake.failure)
        return { ok: false, error: fake.failure, ...(fake.scope ? { scope: fake.scope } : {}) };
      const proposal = fake.proposal;
      if (!proposal || proposal.id !== proposalId) return { ok: false, error: 'not_found' };
      const blocks = proposal.blocks.flatMap((block, index) => {
        const text = texts ? texts[index] : block.text;
        return text === null || text === undefined ? [] : [{ ...block, text }];
      });
      fake.narrations_.unshift({
        id: `n${ids}`,
        blocks,
        names: proposal.names,
        edited: texts !== undefined,
        createdAt: '2027-04-10T10:01:00+00:00',
      });
      fake.proposal = null;
      return { ok: true, value: fake.reports };
    },
    async discard(proposalId) {
      fake.calls.push(`discard:${proposalId}`);
      if (fake.failure)
        return { ok: false, error: fake.failure, ...(fake.scope ? { scope: fake.scope } : {}) };
      if (fake.proposal?.id !== proposalId) return { ok: false, error: 'not_found' };
      fake.proposal = null;
      return { ok: true, value: null };
    },
    async waiting() {
      fake.calls.push('waiting');
      return { ok: true, value: fake.proposal !== null };
    },
    async exportMine() {
      fake.calls.push('exportMine');
      return {
        ok: true,
        value: { proposals: fake.proposal ? [fake.proposal] : [], narrations: fake.narrations_ },
      };
    },
    async narrations() {
      fake.calls.push('narrations');
      return { ok: true, value: fake.narrations_ };
    },
  };
  return fake;
}
