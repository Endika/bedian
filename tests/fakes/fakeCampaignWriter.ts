import type {
  CampaignWriter,
  DraftRequest,
  WriterError,
} from '../../src/application/campaign/dossier/CampaignWriter';
import type { Dossier } from '../../src/domain/campaign/dossier/Dossier';
import { makeDossier } from '../domain/campaign/dossier/dossierFixtures';
import type { FakeCampaignStore } from './fakeCampaigns';

export type FakeWriterStore = {
  as(userId: string): CampaignWriter;
  /** The next drafts, one for each call; after them every draft is `makeDossier()`. */
  willDraft(...dossiers: Dossier[]): void;
  /** The next call fails with this error. */
  willFail(error: WriterError): void;
  /** Every request received, in order, with who made it. */
  readonly requests: readonly { userId: string; request: DraftRequest }[];
};

/**
 * A writer with the access rules of the function and none of its model: only a gm of the
 * campaign drafts, a blank request is refused, and the drafts come from the script.
 */
export function createFakeWriterStore(options: { campaigns: FakeCampaignStore }): FakeWriterStore {
  const drafts: Dossier[] = [];
  const failures: WriterError[] = [];
  const requests: { userId: string; request: DraftRequest }[] = [];
  return {
    requests,
    willDraft: (...dossiers) => {
      drafts.push(...dossiers);
    },
    willFail: (error) => {
      failures.push(error);
    },
    as: (userId) => ({
      async draft(request) {
        requests.push({ userId, request });
        const failure = failures.shift();
        if (failure !== undefined) {
          return failure === 'out_of_budget'
            ? { ok: false, error: failure, scope: 'daily' }
            : { ok: false, error: failure };
        }
        if (options.campaigns.roleOf(request.campaignId, userId) !== 'gm') {
          return { ok: false, error: 'not_found' };
        }
        if (request.request.trim() === '') return { ok: false, error: 'invalid_request' };
        return { ok: true, value: structuredClone(drafts.shift() ?? makeDossier()) };
      },
    }),
  };
}
