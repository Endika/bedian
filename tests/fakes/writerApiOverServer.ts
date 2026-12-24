import { draftDossier } from '../../src/application/ai/dossierDraft';
import { draftMap } from '../../src/application/ai/mapDraft';
import { mapToJson } from '../../src/application/board/generated/mapJson';
import type { CampaignWriter } from '../../src/application/campaign/dossier/CampaignWriter';
import { PRICES } from '../../src/domain/ai/CostLedger';
import { DRAFT_MAP_ACTION } from '../../src/domain/board/plan/mapRequest';
import { DEFAULT_TABLE_SETTINGS } from '../../src/domain/campaign/tableSettings';
import type { SupabaseGmApi } from '../../src/infrastructure/supabase/supabaseGm';
import { DEFAULT_LIMITS } from '../../src/server/ai/budget';
import { createDossierHandler } from '../../src/server/ai/dossierHandler';
import type { TextModelPort } from '../../src/server/ai/dossierPorts';
import { MAX_BODY_BYTES } from '../../src/server/ai/gmHttp';
import { createMapDraftHandler } from '../../src/server/ai/mapDraftHandler';
import { createEndpoint } from '../../src/server/endpoint';
import { asText, CREATURES } from '../application/ai/dossierFixtures';
import type { WriterFixture } from '../application/campaign/dossier/CampaignWriter.contract';
import { createFakeCampaignStore } from './fakeCampaigns';
import { createScriptedTextModel, SCRIPTED_USAGE, type TextStep } from './scriptedTextModel';

const JWT = 'aaa.bbb.ccc';

const isMapRequest = (body: unknown): boolean =>
  typeof body === 'object' && body !== null && 'action' in body && body.action === DRAFT_MAP_ACTION;
const TABLE = { profileId: 'srd-5.2', tableSettings: DEFAULT_TABLE_SETTINGS };
const SONNET = 'eu.anthropic.claude-sonnet-4-6';

/**
 * The `gm` function as the browser reaches it: the real handler and the real drafting, over the
 * roles of a campaign store and a model that answers from a script, so the adapter can be held to
 * the same contract as the fake.
 */
export function makeServerWriterFixture(
  createWriter: (api: SupabaseGmApi) => CampaignWriter,
): WriterFixture {
  const campaigns = createFakeCampaignStore();
  const script: TextStep[] = [];
  let blocked = false;
  const model: TextModelPort = {
    async complete(request) {
      const step = script.shift();
      const answer = await createScriptedTextModel(step === undefined ? [] : [step]).complete(
        request,
      );
      return answer.ok ? { ...answer, usage: { ...SCRIPTED_USAGE, model: SONNET } } : answer;
    },
  };
  const common = {
    roles: {
      roleOf: async (campaignId: string, user: string) =>
        campaigns.roleOf(campaignId, user) ?? null,
    },
    tables: { load: async () => TABLE },
    model,
    reserver: {
      reserve: async () => {
        const over = blocked;
        blocked = false;
        return over
          ? ({ ok: false, error: 'out_of_budget', scope: 'daily' } as const)
          : ({ ok: true, id: 'reservation' } as const);
      },
      settle: async () => ({ ok: true }) as const,
    },
    clock: { now: () => new Date('2026-12-14T10:00:00Z') },
    budget: DEFAULT_LIMITS,
    prices: PRICES,
    log: () => {},
  };
  const dossiers = createDossierHandler({
    ...common,
    creatures: { load: async (profileId) => (profileId === 'srd-5.2' ? CREATURES : null) },
    draft: (metered, input) =>
      draftDossier({ model: metered, newId: () => crypto.randomUUID() }, input),
  });
  const maps = createMapDraftHandler({
    ...common,
    arrivals: { sideFor: async () => null },
    draft: async (metered, input) => {
      const drafted = await draftMap({ model: metered, newId: () => crypto.randomUUID() }, input);
      return drafted.ok ? { ok: true, map: mapToJson(drafted.map) } : drafted;
    },
  });
  const apiFor = (userId: string): SupabaseGmApi => {
    const handle = createEndpoint({
      allowedOrigin: 'https://app.example',
      maxBodyBytes: MAX_BODY_BYTES,
      onFault: () => {},
      authenticate: async () => userId,
      handlers: (user, body) => (isMapRequest(body) ? maps(user, body) : dossiers(user, body)),
    });
    return {
      functions: {
        async invoke(_name, { body }) {
          const response = await handle(
            new Request('http://gm.local/', {
              method: 'POST',
              headers: { Authorization: `Bearer ${JWT}` },
              body: JSON.stringify(body),
            }),
          );
          return response.ok
            ? { data: await response.json(), error: null }
            : { data: null, error: { name: 'FunctionsHttpError', context: response } };
        },
      },
    };
  };
  return {
    as: (userId) => createWriter(apiFor(userId)),
    campaign: (ownerId) => campaigns.seedCampaign(ownerId, 'La mina'),
    addPlayer: (campaignId, userId) => campaigns.addPlayer(campaignId, userId),
    willDraft: (...drafts) => {
      script.push(...drafts.map(asText));
    },
    willDraftMap: (...plans) => {
      script.push(...plans.map((plan) => JSON.stringify(plan)));
    },
    willFail(error) {
      if (error === 'out_of_budget') blocked = true;
      else if (error === 'invalid_draft') script.push('nada', 'nada');
      else script.push({ error });
    },
  };
}
