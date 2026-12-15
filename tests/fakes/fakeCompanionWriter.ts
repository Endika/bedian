import type {
  CompanionDraftRequest,
  CompanionWriter,
  GeneratedCompanion,
} from '../../src/application/campaign/companion/CompanionWriter';
import type { WriterError } from '../../src/application/campaign/dossier/CampaignWriter';
import { MAX_AI_COMPANIONS } from '../../src/domain/campaign/companion/companionRequest';
import { MAX_CHARACTER_LEVEL } from '../../src/domain/campaign/dossier/draftRequest';
import { makeCompanion } from '../application/campaign/companion/companionFixtures';
import type { FakeCampaignStore } from './fakeCampaigns';

export type FakeCompanionStore = {
  as(userId: string): CompanionWriter;
  /** The next drafts, one for each call; after them every draft is `makeCompanion()`. */
  willDraft(...companions: GeneratedCompanion[]): void;
  /** The next draft fails with this error. */
  willFail(error: WriterError): void;
  /** Every draft requested, in order, with who made it. */
  readonly requests: readonly { userId: string; request: CompanionDraftRequest }[];
  /** Every companion saved, in order. */
  readonly saved: readonly { userId: string; campaignId: string; companion: GeneratedCompanion }[];
};

/**
 * A writer with the access rules of the function and of the database and none of the model: only a
 * gm of the campaign drafts or saves, a blank concept or a level out of range is refused, a table
 * keeps at most three companions, and the drafts come from the script.
 */
export function createFakeCompanionStore(options: {
  campaigns: FakeCampaignStore;
}): FakeCompanionStore {
  const drafts: GeneratedCompanion[] = [];
  const failures: WriterError[] = [];
  const requests: { userId: string; request: CompanionDraftRequest }[] = [];
  const saved: { userId: string; campaignId: string; companion: GeneratedCompanion }[] = [];
  return {
    requests,
    saved,
    willDraft: (...companions) => {
      drafts.push(...companions);
    },
    willFail: (error) => {
      failures.push(error);
    },
    as: (userId) => ({
      async draft(request) {
        requests.push({ userId, request });
        const failure = failures.shift();
        if (failure !== undefined) return { ok: false, error: failure };
        if (options.campaigns.roleOf(request.campaignId, userId) !== 'gm') {
          return { ok: false, error: 'not_found' };
        }
        if (
          request.concept.trim() === '' ||
          request.level < 1 ||
          request.level > MAX_CHARACTER_LEVEL
        ) {
          return { ok: false, error: 'invalid_request' };
        }
        return { ok: true, value: structuredClone(drafts.shift() ?? makeCompanion()) };
      },
      async save(campaignId, companion) {
        if (options.campaigns.roleOf(campaignId, userId) !== 'gm') {
          return { ok: false, error: 'forbidden' };
        }
        const held = saved.filter((entry) => entry.campaignId === campaignId).length;
        if (held >= MAX_AI_COMPANIONS) return { ok: false, error: 'too_many' };
        saved.push({ userId, campaignId, companion: structuredClone(companion) });
        return {
          ok: true,
          value: { seatId: `seat-${saved.length}`, characterId: companion.character.id },
        };
      },
    }),
  };
}
