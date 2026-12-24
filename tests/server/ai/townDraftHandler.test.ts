import { expect, test } from 'vitest';
import { PRICES } from '../../../src/domain/ai/CostLedger';
import { DEFAULT_TABLE_SETTINGS } from '../../../src/domain/campaign/tableSettings';
import { DEFAULT_LIMITS } from '../../../src/server/ai/budget';
import type { TextModelPort } from '../../../src/server/ai/dossierPorts';
import {
  createTownDraftHandler,
  TOWN_ESTIMATE_MICROUSD,
  type TownDraftInput,
} from '../../../src/server/ai/townDraftHandler';
import { MAREA, TOWN } from '../../domain/ambient/townFixtures';
import { createFakeSpendReserver } from '../../fakes/fakeSpendReserver';
import { SCRIPTED_USAGE } from '../../fakes/scriptedTextModel';

const CAMPAIGN = '11111111-1111-4111-8111-111111111111';
const BODY = {
  campaignId: CAMPAIGN,
  request: 'El mercado.',
  count: 8,
  people: [MAREA],
  cast: ['Pip'],
};

function setup(options: { role?: 'gm' | 'player'; gone?: boolean } = {}) {
  const asked: unknown[] = [];
  const drafted: { model: TextModelPort; input: TownDraftInput }[] = [];
  const reserver = createFakeSpendReserver({});
  const handle = createTownDraftHandler({
    roles: {
      roleOf: async (...who) => {
        asked.push(who);
        return options.role ?? 'gm';
      },
    },
    tables: {
      load: async (campaignId) => {
        asked.push(campaignId);
        return options.gone
          ? null
          : { profileId: 'srd-5.2', tableSettings: DEFAULT_TABLE_SETTINGS };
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
      return { ok: true, town: TOWN };
    },
    reserver,
    clock: { now: () => new Date('2026-12-14T10:00:00Z') },
    budget: DEFAULT_LIMITS,
    prices: PRICES,
    log: () => {},
  });
  return { handle, asked, drafted, reserver };
}

test('the game master gets the people, written for the settings of the table', async () => {
  const { handle, asked, drafted } = setup();
  expect(await handle('gm', { ...BODY, request: ' El mercado. ' })).toStrictEqual({
    ok: true,
    town: TOWN,
  });
  expect(asked).toStrictEqual([[CAMPAIGN, 'gm'], CAMPAIGN]);
  expect(drafted.map(({ input }) => input)).toStrictEqual([
    {
      request: 'El mercado.',
      count: 8,
      people: [MAREA],
      cast: ['Pip'],
      tableSettings: DEFAULT_TABLE_SETTINGS,
    },
  ]);
});

test('a screen that says nothing of the people of the story is answered too', async () => {
  const { handle, drafted } = setup();
  await handle('gm', { ...BODY, cast: undefined });
  expect(drafted[0]?.input.cast).toStrictEqual([]);
});

test('each call to the model is booked for what it costs', async () => {
  const { handle, drafted, reserver } = setup();
  await handle('gm', BODY);
  await drafted[0]?.model.complete({ system: '', user: '' });
  expect(TOWN_ESTIMATE_MICROUSD).toBe(40_000);
  expect(reserver.bookings).toMatchObject([
    { userId: 'gm', campaignId: CAMPAIGN, microusd: TOWN_ESTIMATE_MICROUSD },
  ]);
});

test.each([
  { campaignId: 'x' },
  { request: ' ' },
  { request: 'a'.repeat(401) },
  { count: 0 },
  { count: 13 },
  { people: 'nadie' },
  { cast: 'nadie' },
  { people: [{ ...MAREA, name: '' }] },
])('a request with %o is refused before asking anybody', async (wrong) => {
  const { handle, asked } = setup();
  expect(await handle('gm', { ...BODY, ...wrong })).toStrictEqual({
    ok: false,
    error: 'invalid_request',
  });
  expect(asked).toStrictEqual([]);
});

test.each([
  ['a player', { role: 'player' as const }],
  ['anybody in a campaign that is gone', { gone: true }],
])('%s is told it is not there', async (_, options) => {
  const { handle, drafted } = setup(options);
  expect(await handle('gm', BODY)).toStrictEqual({ ok: false, error: 'not_found' });
  expect(drafted).toStrictEqual([]);
});
