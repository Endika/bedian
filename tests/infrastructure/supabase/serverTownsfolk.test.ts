import { expect, test } from 'vitest';
import {
  createServerTownsfolk,
  type ServerTownsfolkApi,
} from '../../../src/infrastructure/supabase/serverTownsfolk';
import { MAREA, ODO, TOWN } from '../../domain/ambient/townFixtures';
import { asJson, makeDossier } from '../../domain/campaign/dossier/dossierFixtures';

const PLACE = '10000000-0000-4000-8000-000000000001';
const OTHER = '10000000-0000-4000-8000-000000000002';
const MAP = '20000000-0000-4000-8000-000000000001';
const place = (id: string, mapId: string | null) => ({
  id,
  name: 'Plaza',
  description: '',
  secret: '',
  mapId,
});
const DOSSIER = asJson(
  makeDossier({ places: [place(PLACE, MAP), place(OTHER, null)], scenes: [], encounters: [] }),
);
const BARE = { people: [ODO], talks: [] };
const ROWS = [
  { place_id: PLACE, data: TOWN },
  { place_id: OTHER, data: BARE },
  { place_id: MAP, data: 'roto' },
];
const ok = (data: unknown) => ({ data, error: null });
const failed = { data: null, error: { code: 'XX000' } };

function townsfolk(rows: unknown, dossier: unknown = ok({ data: DOSSIER })) {
  const calls: unknown[] = [];
  const api = {
    from: (table: string) => ({
      select: (columns: string) => ({
        eq: (column: string, value: string) => {
          calls.push([table, columns, column, value]);
          return table === 'place_townsfolk'
            ? Promise.resolve(rows)
            : { maybeSingle: async () => dossier };
        },
      }),
    }),
  } as unknown as ServerTownsfolkApi;
  return { read: createServerTownsfolk(api), calls };
}

test('everybody of a campaign is whoever lives in some place that can be read', async () => {
  const { read, calls } = townsfolk(ok(ROWS));
  expect(await read.ofCampaign('c1')).toStrictEqual([MAREA, ODO, ODO]);
  expect(calls).toStrictEqual([['place_townsfolk', 'place_id, data', 'campaign_id', 'c1']]);
});

test('the people of a map are those of the places it shows', async () => {
  const { read, calls } = townsfolk(ok(ROWS));
  expect(await read.ofMap('c1', MAP)).toStrictEqual([TOWN]);
  expect(calls[1]).toStrictEqual(['campaign_dossiers', 'data', 'campaign_id', 'c1']);
});

test('the dossier is not read when nobody was written', async () => {
  const { read, calls } = townsfolk(ok([]));
  expect(await read.ofMap('c1', MAP)).toStrictEqual([]);
  expect(calls).toHaveLength(1);
});

test.each([ok(null), ok({ data: 'roto' })])(
  'without a dossier that can be read no map has people (%o)',
  async (dossier) => {
    expect(await townsfolk(ok(ROWS), dossier).read.ofMap('c1', MAP)).toStrictEqual([]);
  },
);

test.each([failed, ok(null)])('a table that cannot be read is a failure (%o)', async (rows) => {
  await expect(townsfolk(rows).read.ofCampaign('c1')).rejects.toThrow('townsfolk lookup failed');
});

test('and so is a dossier that cannot be read', async () => {
  await expect(townsfolk(ok(ROWS), failed).read.ofMap('c1', MAP)).rejects.toThrow(
    'dossier lookup failed',
  );
});
