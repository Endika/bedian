import { describe, expect, test } from 'vitest';
import { PRICES } from '../../../src/domain/ai/CostLedger';
import { DEFAULT_BAR_COLORS } from '../../../src/domain/campaign/barColors';
import { DEFAULT_LIMITS } from '../../../src/server/ai/budget';
import {
  COMPLETION_ESTIMATE_MICROUSD,
  createDossierHandler,
  DRAFT_CALL_TIMEOUT_MS,
  DRAFT_ESTIMATE_MICROUSD,
  DRAFT_MAX_OUTPUT_TOKENS,
} from '../../../src/server/ai/dossierHandler';
import type {
  CampaignTables,
  CreatureRef,
  DraftAnswer,
  DraftInput,
  TextModelPort,
} from '../../../src/server/ai/dossierPorts';
import { makeDossier } from '../../domain/campaign/dossier/dossierFixtures';
import { createFakeSpendReserver } from '../../fakes/fakeSpendReserver';
import { SCRIPTED_USAGE } from '../../fakes/scriptedTextModel';

const CAMPAIGN = '11111111-1111-4111-8111-111111111111';
const GM = 'user-gm';
const BODY = {
  campaignId: CAMPAIGN,
  request: 'Un pantano.',
  players: { count: 1, levels: [3] },
};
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
const CREATURES: CreatureRef[] = [{ name: 'Rata', challengeRating: 0 }];
const OK: DraftAnswer = { ok: true, dossier: { title: 'x' } };

function setup(
  options: {
    role?: 'gm' | 'player' | null;
    creatures?: CreatureRef[] | null;
    table?: Awaited<ReturnType<CampaignTables['load']>>;
    dailySpent?: number;
    monthlySpent?: number;
  } = {},
) {
  const roles: [string, string][] = [];
  const tables: string[] = [];
  const loaded: string[] = [];
  const drafted: { model: TextModelPort; input: DraftInput }[] = [];
  const reserver = createFakeSpendReserver(options);
  let answer: DraftAnswer = OK;
  const handle = createDossierHandler({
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
    creatures: {
      load: async (profileId) => {
        loaded.push(profileId);
        return options.creatures === undefined ? CREATURES : options.creatures;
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
    answerWith: (next: DraftAnswer) => {
      answer = next;
    },
  };
}

describe('the limits of a dossier', () => {
  test('are 3 000 tokens and 70 s a call, and 0.1 USD of estimate', () => {
    expect(DRAFT_MAX_OUTPUT_TOKENS).toBe(3000);
    expect(DRAFT_CALL_TIMEOUT_MS).toBe(70_000);
    expect(DRAFT_ESTIMATE_MICROUSD).toBe(100_000);
    expect(COMPLETION_ESTIMATE_MICROUSD).toBe(150_000);
  });

  test('let two calls fit in the 150 s of an Edge Function', () => {
    expect(2 * DRAFT_CALL_TIMEOUT_MS).toBeLessThan(150_000);
  });
});

describe('the request', () => {
  test('is invalid when the body is, and nothing is asked of anyone', async () => {
    const { handle, roles, tables, loaded, drafted } = setup();
    expect(await handle(GM, { ...BODY, request: '' })).toStrictEqual({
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
    expect(tables).toStrictEqual([]);
    expect(loaded).toStrictEqual([]);
    expect(drafted).toStrictEqual([]);
  });

  test('is not found for a campaign that is gone, and nothing is loaded or drafted', async () => {
    const { handle, tables, loaded, drafted } = setup({ table: null });
    expect(await handle(GM, BODY)).toStrictEqual({ ok: false, error: 'not_found' });
    expect(tables).toStrictEqual([CAMPAIGN]);
    expect(loaded).toStrictEqual([]);
    expect(drafted).toStrictEqual([]);
  });

  test('is read from the campaign, whatever the body says about its table and profile', async () => {
    const { handle, drafted, loaded } = setup();
    await handle(GM, {
      ...BODY,
      profileId: 'otro',
      tableSettings: { ...TABLE.tableSettings, lines: [], playMode: 'heroico' },
    });
    expect(loaded).toStrictEqual(['srd-5.2']);
    expect(drafted[0]?.input.tableSettings).toStrictEqual(TABLE.tableSettings);
  });

  test('is invalid for a profile without creatures, and nothing is drafted', async () => {
    const { handle, drafted, loaded } = setup({ creatures: null });
    expect(await handle(GM, BODY)).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(loaded).toStrictEqual(['srd-5.2']);
    expect(drafted).toStrictEqual([]);
  });

  test('is told no profile but the one of the campaign', async () => {
    const { handle, loaded } = setup({ table: { ...TABLE, profileId: 'casa-1' } });
    await handle(GM, BODY);
    expect(loaded).toStrictEqual(['casa-1']);
  });
});

describe('a game master', () => {
  test('is asked for its role in the campaign of the body', async () => {
    const { handle, roles } = setup();
    await handle(GM, { ...BODY, campaignId: CAMPAIGN.toUpperCase() });
    expect(roles).toStrictEqual([[CAMPAIGN, GM]]);
  });

  test('gets the draft, written from its request, its table, its party and the creatures of its profile', async () => {
    const { handle, drafted } = setup();
    expect(await handle(GM, BODY)).toStrictEqual(OK);
    expect(drafted).toHaveLength(1);
    expect(drafted[0]?.input).toStrictEqual({
      request: 'Un pantano.',
      tableSettings: TABLE.tableSettings,
      players: { count: 1, levels: [3] },
      creatures: CREATURES,
    });
  });

  test('has its dossier completed, with a bigger estimate as the model reads it too', async () => {
    const { handle, drafted, reserver } = setup();
    const dossier = { ...makeDossier(), premise: '' };
    expect(await handle(GM, { ...BODY, request: '', dossier })).toStrictEqual(OK);
    expect(drafted[0]?.input).toStrictEqual({
      request: '',
      tableSettings: TABLE.tableSettings,
      players: { count: 1, levels: [3] },
      creatures: CREATURES,
      dossier,
    });
    await drafted[0]?.model.complete({ system: 's', user: 'u' });
    expect(reserver.bookings[0]?.microusd).toBe(COMPLETION_ESTIMATE_MICROUSD);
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
      microusd: DRAFT_ESTIMATE_MICROUSD,
      settled: { userId: GM, campaignId: CAMPAIGN, role: 'tool' },
    });
  });

  test('is refused a call that the estimate would take over the cap, so the draft ends out of budget', async () => {
    const { handle, drafted, reserver } = setup({
      dailySpent: DEFAULT_LIMITS.dailyPerPersonMicrousd - DRAFT_ESTIMATE_MICROUSD + 1,
    });
    await handle(GM, BODY);
    expect(await drafted[0]?.model.complete({ system: 's', user: 'u' })).toStrictEqual({
      ok: false,
      error: 'out_of_budget',
      scope: 'daily',
    });
    expect(reserver.bookings).toStrictEqual([]);
  });

  test('is allowed a call that takes it exactly to the cap', async () => {
    const { handle, drafted } = setup({
      dailySpent: DEFAULT_LIMITS.dailyPerPersonMicrousd - DRAFT_ESTIMATE_MICROUSD,
    });
    await handle(GM, BODY);
    expect((await drafted[0]?.model.complete({ system: 's', user: 'u' }))?.ok).toBe(true);
  });
});
