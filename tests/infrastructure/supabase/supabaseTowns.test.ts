import { describe, expect, test } from 'vitest';
import {
  createSupabaseTowns,
  type SupabaseTownsApi,
} from '../../../src/infrastructure/supabase/supabaseTowns';
import { TOWN } from '../../domain/ambient/townFixtures';

/** A table that writes down how it is asked and answers `reply` to it all. */
function towns(reply: unknown) {
  const calls: unknown[] = [];
  const answer = async () => {
    if (reply instanceof Error) throw reply;
    return reply;
  };
  const query: Record<string, unknown> = {
    // biome-ignore lint/suspicious/noThenProperty: a query of the client is awaited as it is
    then: (...hands: Parameters<Promise<unknown>['then']>) => answer().then(...hands),
  };
  for (const name of ['select', 'eq', 'maybeSingle', 'upsert']) {
    query[name] = (...args: unknown[]) => {
      calls.push([name, ...args]);
      return query;
    };
  }
  const from = (table: string) => {
    calls.push(['from', table]);
    return query;
  };
  const rpc = (name: string, args: unknown) => {
    calls.push(['rpc', name, args]);
    return query;
  };
  return { gateway: createSupabaseTowns({ from, rpc } as unknown as SupabaseTownsApi), calls };
}
const data = (value: unknown) => ({ data: value, error: null });
const error = (code: string) => ({ data: null, error: { code } });

describe('the people of a place', () => {
  test('are read by campaign and place', async () => {
    const { gateway, calls } = towns(data({ data: TOWN }));
    expect(await gateway.load('c1', 'p1')).toStrictEqual({ ok: true, value: TOWN });
    expect(calls).toStrictEqual([
      ['from', 'place_townsfolk'],
      ['select', 'data'],
      ['eq', 'campaign_id', 'c1'],
      ['eq', 'place_id', 'p1'],
      ['maybeSingle'],
    ]);
  });

  test('are nobody until they are written', async () => {
    expect(await towns(data(null)).gateway.load('c1', 'p1')).toStrictEqual({
      ok: true,
      value: null,
    });
  });

  test.each([
    [error('42501'), 'forbidden'],
    [error('23514'), 'invalid'],
    [error('PGRST205'), 'not_ready'],
    [error('42P01'), 'not_ready'],
    [error('XX000'), 'unknown'],
    [{ data: null, error: 'broken' }, 'unknown'],
    [new TypeError('Failed to fetch'), 'network'],
  ])('or why they could not be (%o)', async (reply, why) => {
    expect(await towns(reply).gateway.load('c1', 'p1')).toStrictEqual({ ok: false, error: why });
  });

  test('are kept in the row of the place', async () => {
    const { gateway, calls } = towns(data(null));
    expect(await gateway.save('c1', 'p1', TOWN)).toStrictEqual({ ok: true, value: null });
    expect(calls).toStrictEqual([
      ['from', 'place_townsfolk'],
      ['upsert', { campaign_id: 'c1', place_id: 'p1', data: TOWN }],
    ]);
  });
});

describe('everybody of a campaign', () => {
  test('is whoever lives in some place that can be read', async () => {
    const { gateway, calls } = towns(data([{ data: TOWN }, { data: 'roto' }]));
    expect(await gateway.everybody('c1')).toStrictEqual({ ok: true, value: TOWN.people });
    expect(calls).toStrictEqual([
      ['from', 'place_townsfolk'],
      ['select', 'data'],
      ['eq', 'campaign_id', 'c1'],
    ]);
  });

  test('is nobody when there is nothing', async () => {
    expect(await towns(data(null)).gateway.everybody('c1')).toStrictEqual({ ok: true, value: [] });
  });
});

describe('the people of a board', () => {
  const seen = {
    people: [{ id: 'marea', portrait: null, lines: ['Hola.'] }],
    talks: [[{ who: 'marea', text: 'Hola.' }]],
  };

  test('are asked for by board', async () => {
    const { gateway, calls } = towns(data(seen));
    expect(await gateway.onBoard('b1')).toStrictEqual({ ok: true, value: seen });
    expect(calls).toStrictEqual([['rpc', 'board_town', { p_board: 'b1' }]]);
  });

  test('are quiet when the answer does not read', async () => {
    expect(await towns(data({ people: 3 })).gateway.onBoard('b1')).toStrictEqual({
      ok: true,
      value: { people: [], talks: [] },
    });
  });
});

describe('the export of all of them', () => {
  test('gives each as it is stored', async () => {
    const { gateway, calls } = towns(data([{ campaign_id: 'c1', place_id: 'p1', data: 'raro' }]));
    expect(await gateway.exportMine()).toStrictEqual({
      ok: true,
      value: [{ campaignId: 'c1', placeId: 'p1', town: 'raro' }],
    });
    expect(calls).toStrictEqual([
      ['from', 'place_townsfolk'],
      ['select', 'campaign_id, place_id, data'],
    ]);
  });

  test.each([data(null), error('PGRST205')])(
    'is empty when there is nothing (%o)',
    async (reply) => {
      expect(await towns(reply).gateway.exportMine()).toStrictEqual({ ok: true, value: [] });
    },
  );

  test('says why it could not be', async () => {
    expect(await towns(error('XX000')).gateway.exportMine()).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});
