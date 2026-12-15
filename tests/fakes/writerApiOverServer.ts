import { draftDossier } from '../../src/application/ai/dossierDraft';
import type { CampaignWriter } from '../../src/application/campaign/dossier/CampaignWriter';
import { PRICES } from '../../src/domain/ai/CostLedger';
import { DEFAULT_TABLE_SETTINGS } from '../../src/domain/campaign/tableSettings';
import type { SupabaseGmApi } from '../../src/infrastructure/supabase/supabaseGm';
import { DEFAULT_LIMITS } from '../../src/server/ai/budget';
import { createDossierHandler } from '../../src/server/ai/dossierHandler';
import type { TextModelPort } from '../../src/server/ai/dossierPorts';
import { createGmHttpHandler } from '../../src/server/ai/gmHttp';
import { asText, CREATURES } from '../application/ai/dossierFixtures';
import type { WriterFixture } from '../application/campaign/dossier/CampaignWriter.contract';
import { createFakeCampaignStore } from './fakeCampaigns';
import { createScriptedTextModel, SCRIPTED_USAGE, type TextStep } from './scriptedTextModel';

const JWT = 'aaa.bbb.ccc';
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
  const apiFor = (userId: string): SupabaseGmApi => {
    const handle = createGmHttpHandler({
      allowedOrigin: 'https://app.example',
      authenticate: async () => userId,
      turn: createDossierHandler({
        roles: { roleOf: async (campaignId, user) => campaigns.roleOf(campaignId, user) ?? null },
        tables: { load: async () => TABLE },
        creatures: { load: async (profileId) => (profileId === 'srd-5.2' ? CREATURES : null) },
        model,
        draft: (metered, input) =>
          draftDossier({ model: metered, newId: () => crypto.randomUUID() }, input),
        reserver: {
          reserve: async () => {
            const over = blocked;
            blocked = false;
            return over
              ? { ok: false, error: 'out_of_budget', scope: 'daily' }
              : { ok: true, id: 'reservation' };
          },
          settle: async () => ({ ok: true }),
        },
        clock: { now: () => new Date('2026-12-14T10:00:00Z') },
        budget: DEFAULT_LIMITS,
        prices: PRICES,
        log: () => {},
      }),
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
    willDraft: (...dossiers) => {
      script.push(...dossiers.map(asText));
    },
    willFail(error) {
      if (error === 'out_of_budget') blocked = true;
      else if (error === 'invalid_draft') script.push('nada', 'nada');
      else script.push({ error });
    },
  };
}
