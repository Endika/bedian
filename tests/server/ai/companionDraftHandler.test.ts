import { describe, expect, test } from 'vitest';
import { PRICES } from '../../../src/domain/ai/CostLedger';
import { DEFAULT_BAR_COLORS } from '../../../src/domain/campaign/barColors';
import type { RuleProfile } from '../../../src/domain/rules/RuleProfile';
import { DEFAULT_LIMITS } from '../../../src/server/ai/budget';
import {
  COMPANION_ESTIMATE_MICROUSD,
  createCompanionDraftHandler,
} from '../../../src/server/ai/companionDraftHandler';
import type {
  CompanionDraftAnswer,
  CompanionDraftInput,
} from '../../../src/server/ai/companionDraftPorts';
import type { CampaignTables, TextModelPort } from '../../../src/server/ai/dossierPorts';
import { createFakeSpendReserver } from '../../fakes/fakeSpendReserver';
import { SCRIPTED_USAGE } from '../../fakes/scriptedTextModel';

const CAMPAIGN = '11111111-1111-4111-8111-111111111111';
const GM = 'user-gm';
const BODY = { campaignId: CAMPAIGN, concept: 'Una clériga.', level: 3 };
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
const PROFILE = { id: 'a-profile' } as unknown as RuleProfile;
const OK: CompanionDraftAnswer = { ok: true, companion: { character: 1 } };

function setup(
  options: {
    role?: 'gm' | 'player' | null;
    profile?: RuleProfile | null;
    table?: Awaited<ReturnType<CampaignTables['load']>>;
    dailySpent?: number;
  } = {},
) {
  const roles: [string, string][] = [];
  const tables: string[] = [];
  const loaded: string[] = [];
  const drafted: { model: TextModelPort; input: CompanionDraftInput }[] = [];
  const reserver = createFakeSpendReserver(options);
  let answer: CompanionDraftAnswer = OK;
  const handle = createCompanionDraftHandler({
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
    profiles: {
      load: async (profileId) => {
        loaded.push(profileId);
        return options.profile === undefined ? PROFILE : options.profile;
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
    loaded,
    drafted,
    reserver,
    answerWith: (next: CompanionDraftAnswer) => {
      answer = next;
    },
  };
}

test('a draft is estimated at 0.05 USD', () => {
  expect(COMPANION_ESTIMATE_MICROUSD).toBe(50_000);
});

describe('the request', () => {
  test('is invalid when the body is, and nothing is asked of anyone', async () => {
    const { handle, roles, tables, loaded, drafted } = setup();
    expect(await handle(GM, { ...BODY, concept: '' })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect([roles, tables, loaded, drafted]).toStrictEqual([[], [], [], []]);
  });

  test.each([
    ['a player', 'player' as const],
    ['somebody outside the campaign', null],
  ])('is not found for %s, and nothing is loaded or drafted', async (_, role) => {
    const { handle, tables, loaded, drafted } = setup({ role });
    expect(await handle(GM, BODY)).toStrictEqual({ ok: false, error: 'not_found' });
    expect([tables, loaded, drafted]).toStrictEqual([[], [], []]);
  });

  test('is not found for a campaign that is gone, and no profile is loaded or drafted', async () => {
    const { handle, tables, loaded, drafted } = setup({ table: null });
    expect(await handle(GM, BODY)).toStrictEqual({ ok: false, error: 'not_found' });
    expect(tables).toStrictEqual([CAMPAIGN]);
    expect([loaded, drafted]).toStrictEqual([[], []]);
  });

  test('is invalid for a profile that is not there, and nothing is drafted', async () => {
    const { handle, drafted, loaded } = setup({ profile: null });
    expect(await handle(GM, BODY)).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(loaded).toStrictEqual(['srd-5.2']);
    expect(drafted).toStrictEqual([]);
  });

  test('is read from the campaign, whatever the body says about its table and profile', async () => {
    const { handle, drafted, loaded } = setup({ table: { ...TABLE, profileId: 'casa-1' } });
    await handle(GM, { ...BODY, profileId: 'otro', tableSettings: { lines: [] } });
    expect(loaded).toStrictEqual(['casa-1']);
    expect(drafted[0]?.input.tableSettings).toStrictEqual(TABLE.tableSettings);
  });
});

describe('a game master', () => {
  test('is asked for its role in the campaign of the body', async () => {
    const { handle, roles } = setup();
    await handle(GM, { ...BODY, campaignId: CAMPAIGN.toUpperCase() });
    expect(roles).toStrictEqual([[CAMPAIGN, GM]]);
  });

  test('gets the draft, written from its concept, its level, its table and the rules of its profile', async () => {
    const { handle, drafted } = setup();
    expect(await handle(GM, BODY)).toStrictEqual(OK);
    expect(drafted).toHaveLength(1);
    expect(drafted[0]?.input).toStrictEqual({
      concept: 'Una clériga.',
      level: 3,
      tableSettings: TABLE.tableSettings,
      profile: PROFILE,
    });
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

  test('has the calls of the draft booked as a tool of the campaign and settled with their usage', async () => {
    const { handle, drafted, reserver } = setup();
    await handle(GM, BODY);
    await drafted[0]?.model.complete({ system: 's', user: 'u' });
    expect(reserver.bookings).toHaveLength(1);
    expect(reserver.bookings[0]).toMatchObject({
      userId: GM,
      campaignId: CAMPAIGN,
      microusd: COMPANION_ESTIMATE_MICROUSD,
      settled: { userId: GM, campaignId: CAMPAIGN, role: 'tool' },
    });
  });

  test('is refused a call that the estimate would take over the cap, and allowed one that takes it to the cap', async () => {
    const over = setup({
      dailySpent: DEFAULT_LIMITS.dailyPerPersonMicrousd - COMPANION_ESTIMATE_MICROUSD + 1,
    });
    await over.handle(GM, BODY);
    expect(await over.drafted[0]?.model.complete({ system: 's', user: 'u' })).toStrictEqual({
      ok: false,
      error: 'out_of_budget',
      scope: 'daily',
    });
    const exact = setup({
      dailySpent: DEFAULT_LIMITS.dailyPerPersonMicrousd - COMPANION_ESTIMATE_MICROUSD,
    });
    await exact.handle(GM, BODY);
    expect((await exact.drafted[0]?.model.complete({ system: 's', user: 'u' }))?.ok).toBe(true);
  });
});
