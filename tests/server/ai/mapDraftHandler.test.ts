import { describe, expect, test } from 'vitest';
import { PRICES } from '../../../src/domain/ai/CostLedger';
import { DEFAULT_BAR_COLORS } from '../../../src/domain/campaign/barColors';
import { DEFAULT_LIMITS } from '../../../src/server/ai/budget';
import type { CampaignTables, TextModelPort } from '../../../src/server/ai/dossierPorts';
import {
  createMapDraftHandler,
  MAP_ESTIMATE_MICROUSD,
} from '../../../src/server/ai/mapDraftHandler';
import type { MapDraftAnswer, MapDraftInput } from '../../../src/server/ai/mapDraftPorts';
import { createFakeSpendReserver } from '../../fakes/fakeSpendReserver';
import { SCRIPTED_USAGE } from '../../fakes/scriptedTextModel';

const CAMPAIGN = '11111111-1111-4111-8111-111111111111';
const GM = 'user-gm';
const BODY = { campaignId: CAMPAIGN, request: 'Una cripta.', secrets: false, arriving: false };
const TABLE = {
  profileId: 'srd-5.2',
  tableSettings: {
    playMode: 'normal' as const,
    gmMode: 'ia' as const,
    lines: ['arañas'],
    veils: [],
    romance: false,
    distanceUnit: 'm' as const,
    replyLength: 'breve' as const,
    barColors: DEFAULT_BAR_COLORS,
  },
};
const OK: MapDraftAnswer = { ok: true, map: { name: 'Cripta', schemaVersion: 3, data: {} } };

function setup(
  options: {
    role?: 'gm' | 'player' | null;
    table?: Awaited<ReturnType<CampaignTables['load']>>;
    dailySpent?: number;
  } = {},
) {
  const roles: [string, string][] = [];
  const tables: string[] = [];
  const arrivals: string[] = [];
  const drafted: { model: TextModelPort; input: MapDraftInput }[] = [];
  const reserver = createFakeSpendReserver(options);
  let answer: MapDraftAnswer = OK;
  const handle = createMapDraftHandler({
    roles: {
      roleOf: async (campaignId, userId) => {
        roles.push([campaignId, userId]);
        return options.role === undefined ? 'gm' : options.role;
      },
    },
    tables: {
      load: async (campaignId) => {
        tables.push(campaignId);
        return options.table === undefined ? TABLE : options.table;
      },
    },
    arrivals: {
      sideFor: async (campaignId) => {
        arrivals.push(campaignId);
        return 'left';
      },
    },
    model: {
      complete: async () => ({
        ok: true,
        text: 'hola',
        usage: { ...SCRIPTED_USAGE, model: 'eu.anthropic.claude-sonnet-4-6' },
      }),
    },
    draft: async (model, input) => {
      drafted.push({ model, input });
      return answer;
    },
    reserver,
    clock: { now: () => new Date('2026-12-14T10:00:00Z') },
    budget: DEFAULT_LIMITS,
    prices: PRICES,
    log: () => {},
  });
  return {
    handle,
    roles,
    tables,
    arrivals,
    drafted,
    reserver,
    answerWith: (next: MapDraftAnswer) => {
      answer = next;
    },
  };
}

test('a map is estimated at 0.06 USD', () => {
  expect(MAP_ESTIMATE_MICROUSD).toBe(60_000);
});

describe('the request', () => {
  test('is invalid when the body is, and nothing is asked of anyone', async () => {
    const { handle, roles, tables, drafted } = setup();
    expect(await handle(GM, { ...BODY, request: '' })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect([roles, tables, drafted]).toStrictEqual([[], [], []]);
  });

  test.each([['a player', 'player' as const]])(
    'is not found for %s, and nothing is loaded or drafted',
    async (_, role) => {
      const { handle, tables, drafted } = setup({ role });
      expect(await handle(GM, BODY)).toStrictEqual({ ok: false, error: 'not_found' });
      expect([tables, drafted]).toStrictEqual([[], []]);
    },
  );

  test('is not found for a campaign that is gone, and nothing is drafted', async () => {
    const { handle, tables, drafted } = setup({ table: null });
    expect(await handle(GM, BODY)).toStrictEqual({ ok: false, error: 'not_found' });
    expect(tables).toStrictEqual([CAMPAIGN]);
    expect(drafted).toStrictEqual([]);
  });
});

describe('a game master', () => {
  test('is asked for its role in the campaign of the body', async () => {
    const { handle, roles } = setup();
    await handle(GM, { ...BODY, campaignId: CAMPAIGN.toUpperCase() });
    expect(roles).toStrictEqual([[CAMPAIGN, GM]]);
  });

  test('has the way in put on the side the party comes from, only when it is on its way', async () => {
    const { handle, drafted, arrivals } = setup();
    await handle(GM, BODY);
    expect(arrivals).toStrictEqual([]);
    await handle(GM, { ...BODY, arriving: true });
    expect(arrivals).toStrictEqual([CAMPAIGN]);
    expect(drafted.map(({ input }) => input.arriveBy)).toStrictEqual([null, 'left']);
  });

  test('is told when the map may have traps and secrets', async () => {
    const { handle, drafted } = setup();
    await handle(GM, { ...BODY, secrets: true });
    expect(drafted[0]?.input.secrets).toBe(true);
  });

  test('gets the error the draft ends with, and the cap when it was one', async () => {
    const { handle, answerWith } = setup();
    for (const error of ['invalid_draft', 'out_of_budget', 'timeout'] as const) {
      answerWith({ ok: false, error });
      expect(await handle(GM, BODY)).toStrictEqual({ ok: false, error });
    }
    answerWith({ ok: false, error: 'out_of_budget', scope: 'monthly' });
    expect(await handle(GM, BODY)).toStrictEqual({
      ok: false,
      error: 'out_of_budget',
      scope: 'monthly',
    });
  });

  test('is refused a call that the estimate would take over the cap, and allowed one that takes it to the cap', async () => {
    const over = setup({
      dailySpent: DEFAULT_LIMITS.dailyPerPersonMicrousd - MAP_ESTIMATE_MICROUSD + 1,
    });
    await over.handle(GM, BODY);
    expect(await over.drafted[0]?.model.complete({ system: 's', user: 'u' })).toStrictEqual({
      ok: false,
      error: 'out_of_budget',
      scope: 'daily',
    });
    const exact = setup({
      dailySpent: DEFAULT_LIMITS.dailyPerPersonMicrousd - MAP_ESTIMATE_MICROUSD,
    });
    await exact.handle(GM, BODY);
    expect((await exact.drafted[0]?.model.complete({ system: 's', user: 'u' }))?.ok).toBe(true);
  });
});
