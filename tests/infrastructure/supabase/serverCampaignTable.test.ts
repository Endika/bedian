import { describe, expect, test } from 'vitest';
import {
  createServerCampaignTables,
  type ServerCampaignApi,
} from '../../../src/infrastructure/supabase/serverCampaignTable';

const ROW = {
  profile_id: 'srd-5.2',
  play_mode: 'heroe',
  gm_mode: 'copiloto',
  lines: ['arañas'],
  veils: ['sangre'],
  romance: true,
  distance_unit: 'ft',
  reply_length: 'detallado',
  bar_colors: ['#c93c3c', '#3f9d57', '#3b78d4'],
};

function fakeApi(reply: { data?: unknown; error?: { code?: string } | null }) {
  const calls: unknown[][] = [];
  const api = {
    from: (table: string) => ({
      select: (columns: string) => ({
        eq: (column: string, value: string) => {
          calls.push([table, columns, column, value]);
          return { maybeSingle: async () => ({ data: null, error: null, ...reply }) };
        },
      }),
    }),
  } as unknown as ServerCampaignApi;
  return { tables: createServerCampaignTables(api), calls };
}

describe('the table of a campaign', () => {
  test('is its rule profile and its settings, read by the id of the campaign', async () => {
    const { tables, calls } = fakeApi({ data: ROW });
    expect(await tables.load('c1')).toStrictEqual({
      profileId: 'srd-5.2',
      tableSettings: {
        playMode: 'heroe',
        gmMode: 'copiloto',
        lines: ['arañas'],
        veils: ['sangre'],
        romance: true,
        distanceUnit: 'ft',
        replyLength: 'detallado',
        barColors: ['#c93c3c', '#3f9d57', '#3b78d4'],
      },
    });
    expect(calls).toStrictEqual([
      [
        'campaigns',
        'profile_id, play_mode, gm_mode, lines, veils, romance, distance_unit, reply_length, bar_colors',
        'id',
        'c1',
      ],
    ]);
  });

  test('is null for a campaign that is not there', async () => {
    expect(await fakeApi({ data: null }).tables.load('c1')).toBeNull();
  });

  test('cannot be read when the database fails', async () => {
    const { tables } = fakeApi({ data: ROW, error: { code: '42501' } });
    await expect(tables.load('c1')).rejects.toThrow('campaign lookup failed');
  });

  test('cannot be read when the settings are not the shape the database enforces', async () => {
    const { tables } = fakeApi({ data: { ...ROW, play_mode: 'dios' } });
    await expect(tables.load('c1')).rejects.toThrow('campaign settings are not valid');
  });
});
