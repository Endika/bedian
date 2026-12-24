import type {
  CampaignWriter,
  DraftRequest,
  GeneratedMap,
  MapDraftRequest,
  TownDraftRequest,
  WriterError,
  WriterResult,
} from '../../src/application/campaign/dossier/CampaignWriter';
import type { Town } from '../../src/domain/ambient/Town';
import type { Dossier } from '../../src/domain/campaign/dossier/Dossier';
import { mapOf } from '../application/board/generated/generatedMapFixtures';
import { TOWN } from '../domain/ambient/townFixtures';
import { makeDossier } from '../domain/campaign/dossier/dossierFixtures';
import type { FakeCampaignStore } from './fakeCampaigns';

export type FakeWriterStore = {
  as(userId: string): CampaignWriter;
  /** The next drafts, one for each call; after them every draft is `makeDossier()`. */
  willDraft(...dossiers: Dossier[]): void;
  /** The next maps, one for each call to `draftMap`; after them every map is `mapOf()`. */
  willDraftMap(...maps: GeneratedMap[]): void;
  /** The next towns, one for each call to `draftTown`; after them every town is `TOWN`. */
  willDraftTown(...towns: Town[]): void;
  /** The next call, to any method, fails with this error. */
  willFail(error: WriterError): void;
  /** Every request received, in order, with who made it. */
  readonly requests: readonly { userId: string; request: DraftRequest }[];
  /** Every request for the people of a place received, in order, with who made it. */
  readonly townRequests: readonly { userId: string; request: TownDraftRequest }[];
  /** Every request for a map received, in order, with who made it. */
  readonly mapRequests: readonly { userId: string; request: MapDraftRequest }[];
};

/**
 * A writer with the access rules of the function and none of its model: only a gm of the
 * campaign drafts, a blank request is refused, and the drafts come from the script.
 */
export function createFakeWriterStore(options: { campaigns: FakeCampaignStore }): FakeWriterStore {
  const drafts: Dossier[] = [];
  const failures: WriterError[] = [];
  const requests: { userId: string; request: DraftRequest }[] = [];
  const maps: GeneratedMap[] = [];
  const towns: Town[] = [];
  const townRequests: { userId: string; request: TownDraftRequest }[] = [];
  const mapRequests: { userId: string; request: MapDraftRequest }[] = [];
  /** The failure that is next in line, or the refusal of someone who is not the gm of the campaign. */
  const refusal = (campaignId: string, userId: string): WriterResult<never> | null => {
    const failure = failures.shift();
    if (failure !== undefined) {
      return failure === 'out_of_budget'
        ? { ok: false, error: failure, scope: 'daily' }
        : { ok: false, error: failure };
    }
    return options.campaigns.roleOf(campaignId, userId) === 'gm'
      ? null
      : { ok: false, error: 'not_found' };
  };
  return {
    requests,
    mapRequests,
    townRequests,
    willDraftTown: (...drafted) => {
      towns.push(...drafted);
    },
    willDraftMap: (...generated) => {
      maps.push(...generated);
    },
    willDraft: (...dossiers) => {
      drafts.push(...dossiers);
    },
    willFail: (error) => {
      failures.push(error);
    },
    as: (userId) => ({
      async draft(request) {
        requests.push({ userId, request });
        const refused = refusal(request.campaignId, userId);
        if (refused) return refused;
        if (request.request.trim() === '') return { ok: false, error: 'invalid_request' };
        return { ok: true, value: structuredClone(drafts.shift() ?? makeDossier()) };
      },
      async draftTown(request) {
        townRequests.push({ userId, request });
        const refused = refusal(request.campaignId, userId);
        if (refused) return refused;
        if (request.request.trim() === '') return { ok: false, error: 'invalid_request' };
        return { ok: true, value: structuredClone(towns.shift() ?? TOWN) };
      },
      async draftMap(request) {
        mapRequests.push({ userId, request });
        const refused = refusal(request.campaignId, userId);
        if (refused) return refused;
        if (request.request.trim() === '') return { ok: false, error: 'invalid_request' };
        return { ok: true, value: structuredClone(maps.shift() ?? mapOf()) };
      },
    }),
  };
}
