import type { NarrationBlock } from '../../src/server/ai/gmPorts';
import type { NewProposal, ProposalStore, StoredProposal } from '../../src/server/ai/proposalPorts';

export type KeptProposal = NewProposal & {
  id: string;
  status: 'pending' | 'approved' | 'discarded';
};

export type Published = {
  campaignId: string;
  blocks: readonly NarrationBlock[];
  names: Readonly<Record<string, string>>;
  edited: boolean;
};

export type FakeProposalStore = ProposalStore & {
  readonly kept: KeptProposal[];
  readonly published: Published[];
};

/**
 * An in-memory store with the semantics of the `gm_proposals` functions: a new proposal discards the
 * one that was waiting, and approving takes a waiting proposal of a campaign the person is a gm of,
 * once, and publishes what it is given.
 */
export function createFakeProposalStore(
  isGm: (campaignId: string, userId: string) => boolean = () => true,
): FakeProposalStore {
  const kept: KeptProposal[] = [];
  const published: Published[] = [];
  return {
    kept,
    published,
    async create(proposal) {
      for (const earlier of kept) {
        if (earlier.campaignId === proposal.campaignId && earlier.status === 'pending') {
          earlier.status = 'discarded';
        }
      }
      const id = `d0000000-0000-4000-8000-${String(kept.length + 1).padStart(12, '0')}`;
      kept.push({ ...proposal, id, status: 'pending' });
      return { ok: true, id };
    },
    async loadPending(id, campaignId): Promise<StoredProposal | null> {
      const found = kept.find(
        (item) => item.id === id && item.campaignId === campaignId && item.status === 'pending',
      );
      if (!found) return null;
      return {
        id: found.id,
        campaignId: found.campaignId,
        boardId: found.boardId,
        blocks: [...found.blocks],
        calls: [...found.calls],
      };
    },
    async approve(id, userId, blocks, edited) {
      const found = kept.find((item) => item.id === id && item.status === 'pending');
      if (!found || !isGm(found.campaignId, userId)) return false;
      if (blocks.length > 0) {
        const speakers = blocks.flatMap((block) =>
          block.kind === 'speech' ? [block.speakerId] : [],
        );
        const names = Object.fromEntries(
          Object.entries(found.names).filter(([id]) => speakers.includes(id)),
        );
        published.push({ campaignId: found.campaignId, blocks, names, edited });
      }
      found.status = 'approved';
      return true;
    },
  };
}
