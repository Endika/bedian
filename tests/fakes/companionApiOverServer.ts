import { draftCompanion } from '../../src/application/ai/companionDraft';
import type { CompanionWriter } from '../../src/application/campaign/companion/CompanionWriter';
import { companionToJson } from '../../src/application/campaign/companion/companionJson';
import { PRICES } from '../../src/domain/ai/CostLedger';
import { DEFAULT_TABLE_SETTINGS } from '../../src/domain/campaign/tableSettings';
import type { SupabaseCompanionApi } from '../../src/infrastructure/supabase/supabaseCompanionWriter';
import { DEFAULT_LIMITS } from '../../src/server/ai/budget';
import { createCompanionDraftHandler } from '../../src/server/ai/companionDraftHandler';
import type { TextModelPort } from '../../src/server/ai/dossierPorts';
import { MAX_BODY_BYTES } from '../../src/server/ai/gmHttp';
import { createEndpoint } from '../../src/server/endpoint';
import type { CompanionFixture } from '../application/campaign/companion/CompanionWriter.contract';
import {
  COMPANION_ID,
  RAW_CLERIC,
  RAW_ROGUE,
} from '../application/campaign/companion/companionFixtures';
import { profile } from '../application/character/wizard/wizardHarness';
import { createFakeCampaignStore } from './fakeCampaigns';
import { createScriptedTextModel, SCRIPTED_USAGE, type TextStep } from './scriptedTextModel';

const JWT = 'aaa.bbb.ccc';
const TABLE = { profileId: 'srd-5.2', tableSettings: DEFAULT_TABLE_SETTINGS };
const SONNET = 'eu.anthropic.claude-sonnet-4-6';

/**
 * The `gm` function as the browser reaches it, and the function of the database that seats a
 * companion: the real handler and the real drafting, over the roles of a campaign store and a model
 * that answers from a script, so the adapter can be held to the same contract as the fake.
 */
export function makeServerCompanionFixture(
  createWriter: (api: SupabaseCompanionApi) => CompanionWriter,
): CompanionFixture {
  const campaigns = createFakeCampaignStore();
  const script: TextStep[] = [];
  const seated = new Map<string, number>();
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
  const apiFor = (userId: string): SupabaseCompanionApi => {
    const handle = createEndpoint({
      allowedOrigin: 'https://app.example',
      maxBodyBytes: MAX_BODY_BYTES,
      onFault: () => {},
      authenticate: async () => userId,
      handlers: createCompanionDraftHandler({
        roles: { roleOf: async (campaignId, user) => campaigns.roleOf(campaignId, user) ?? null },
        tables: { load: async () => TABLE },
        profiles: { load: async () => profile },
        cast: { names: async () => [] },
        model,
        draft: async (metered, input) => {
          const drafted = await draftCompanion(
            { model: metered, newId: () => COMPANION_ID },
            input,
          );
          return drafted.ok ? { ok: true, companion: companionToJson(drafted.companion) } : drafted;
        },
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
      async rpc(_fn, args) {
        if (campaigns.roleOf(args.p_campaign, userId) !== 'gm') {
          return { data: null, error: { code: '42501' } };
        }
        const held = seated.get(args.p_campaign) ?? 0;
        if (held >= 3) return { data: null, error: { code: '54000' } };
        seated.set(args.p_campaign, held + 1);
        return { data: `seat-${held + 1}`, error: null };
      },
    };
  };
  return {
    as: (userId) => createWriter(apiFor(userId)),
    campaign: (ownerId) => campaigns.seedCampaign(ownerId, 'La mina'),
    addPlayer: (campaignId, userId) => campaigns.addPlayer(campaignId, userId),
    willDraft: (who) => {
      script.push(JSON.stringify(who === 'cleric' ? RAW_CLERIC : RAW_ROGUE));
    },
    willFail(error) {
      if (error === 'out_of_budget') blocked = true;
      else if (error === 'invalid_draft') script.push('nada', 'nada');
      else script.push({ error });
    },
  };
}
