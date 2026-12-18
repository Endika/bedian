import { describe, expect, test } from 'vitest';
import { DEFAULT_TABLE_SETTINGS } from '../../../src/domain/campaign/tableSettings';
import { createSupabaseCampaigns } from '../../../src/infrastructure/supabase/supabaseCampaigns';
import { createFakeCampaignsApi } from '../../fakes/fakeSupabaseApis';

const ID = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const ANA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CREATED = '2026-12-13T09:00:00.123456+00:00';
const failed = (error: string) => ({ ok: false, error });

const tableColumns = {
  play_mode: 'normal',
  gm_mode: 'ia',
  lines: [] as string[],
  veils: [] as string[],
  romance: false,
  distance_unit: 'm',
  reply_length: 'breve',
  bar_colors: ['#c93c3c', '#3f9d57', '#3b78d4'],
};
const settingsRow = (overrides = {}) => ({
  allow_physical_dice: false,
  ...tableColumns,
  ...overrides,
});

const sandboxRow = {
  id: ID,
  owner_id: ANA,
  title: 'Mesa de pruebas',
  profile_id: 'srd-5.2',
  kind: 'sandbox' as const,
  created_at: CREATED,
};

describe('ensureSandbox', () => {
  test('calls the function with the profile and returns the campaign', async () => {
    const api = createFakeCampaignsApi({ sandbox: sandboxRow });
    expect(await createSupabaseCampaigns(api).ensureSandbox('srd-5.2')).toStrictEqual({
      ok: true,
      value: {
        id: ID,
        title: 'Mesa de pruebas',
        profileId: 'srd-5.2',
        kind: 'sandbox',
        createdAt: CREATED,
      },
    });
    expect(api.calls).toStrictEqual([
      { method: 'rpc', args: { fn: 'ensure_sandbox', args: { p_profile_id: 'srd-5.2' } } },
    ]);
  });

  test('maps the limit and a bad profile to their reasons', async () => {
    for (const [code, error] of [
      ['54000', 'too_many'],
      ['23514', 'invalid'],
      ['42501', 'unknown'],
    ] as const) {
      const api = createFakeCampaignsApi({ rpcError: { code, message: 'x' } });
      expect(await createSupabaseCampaigns(api).ensureSandbox('p')).toStrictEqual(failed(error));
    }
  });

  test('a network failure, thrown or returned, is a network error', async () => {
    const thrown = createFakeCampaignsApi({ rpcThrows: new TypeError('Failed to fetch') });
    expect(await createSupabaseCampaigns(thrown).ensureSandbox('p')).toStrictEqual(
      failed('network'),
    );
    const returned = createFakeCampaignsApi({
      rpcError: { message: 'TypeError: Failed to fetch', code: '' },
    });
    expect(await createSupabaseCampaigns(returned).ensureSandbox('p')).toStrictEqual(
      failed('network'),
    );
  });

  test('an error wins over data that came with it', async () => {
    const api = createFakeCampaignsApi({ sandbox: sandboxRow, rpcError: { code: '54000' } });
    expect(await createSupabaseCampaigns(api).ensureSandbox('p')).toStrictEqual(failed('too_many'));
  });

  test('an empty answer without an error is unknown', async () => {
    expect(
      await createSupabaseCampaigns(createFakeCampaignsApi()).ensureSandbox('p'),
    ).toStrictEqual(failed('unknown'));
  });
});

describe('exportAll', () => {
  const exportedRow = (overrides = {}) => ({
    id: ID,
    title: 'Mesa de pruebas',
    profile_id: 'srd-5.2',
    kind: 'sandbox' as const,
    created_at: CREATED,
    ...tableColumns,
    role: 'gm' as const,
    member_count: 1,
    owned_by_you: true,
    ...overrides,
  });

  test('maps the campaigns without other people ids, in the order given', async () => {
    const api = createFakeCampaignsApi({
      rows: [
        exportedRow(),
        exportedRow({
          id: OTHER,
          title: 'Lost Mine',
          kind: 'campaign',
          created_at: '2026-12-14T09:00:00.000000+00:00',
          role: 'player',
          member_count: 3,
          owned_by_you: false,
          play_mode: 'heroe',
          gm_mode: 'humano',
          lines: ['sangre'],
          veils: ['miedo', 'duelo'],
          romance: true,
          distance_unit: 'ft',
          reply_length: 'detallado',
          bar_colors: ['#111111', '#222222', '#333333'],
        }),
      ],
    });
    expect(await createSupabaseCampaigns(api).exportAll()).toStrictEqual({
      ok: true,
      value: [
        {
          id: ID,
          title: 'Mesa de pruebas',
          profileId: 'srd-5.2',
          kind: 'sandbox',
          createdAt: CREATED,
          ...DEFAULT_TABLE_SETTINGS,
          role: 'gm',
          memberCount: 1,
          ownedByYou: true,
        },
        {
          id: OTHER,
          title: 'Lost Mine',
          profileId: 'srd-5.2',
          kind: 'campaign',
          createdAt: '2026-12-14T09:00:00.000000+00:00',
          playMode: 'heroe',
          gmMode: 'humano',
          lines: ['sangre'],
          veils: ['miedo', 'duelo'],
          romance: true,
          distanceUnit: 'ft',
          replyLength: 'detallado',
          barColors: ['#111111', '#222222', '#333333'],
          role: 'player',
          memberCount: 3,
          ownedByYou: false,
        },
      ],
    });
    expect(api.calls).toStrictEqual([
      { method: 'rpc', args: { fn: 'export_campaigns', args: undefined } },
    ]);
  });

  test('a row with a shape the table does not promise fails as unknown', async () => {
    for (const bad of [
      { play_mode: 'dificil' },
      { gm_mode: 'robot' },
      { lines: 'sangre' },
      { lines: [1] },
      { veils: null },
      { veils: [{}] },
      { romance: 'yes' },
      { romance: null },
      { distance_unit: 'yd' },
      { distance_unit: undefined },
      { reply_length: 'largo' },
      { reply_length: undefined },
      { bar_colors: undefined },
      { bar_colors: ['#111111', '#222222'] },
      { bar_colors: ['#111111', '#222222', 'blue'] },
    ]) {
      const api = createFakeCampaignsApi({ rows: [exportedRow(), exportedRow(bad)] });
      expect(await createSupabaseCampaigns(api).exportAll()).toStrictEqual(failed('unknown'));
    }
  });

  test('no campaigns is an empty list, not an error', async () => {
    expect(
      await createSupabaseCampaigns(createFakeCampaignsApi({ rows: [] })).exportAll(),
    ).toStrictEqual({ ok: true, value: [] });
  });

  test('a returned error, a thrown one and a missing answer fail with their reason', async () => {
    expect(
      await createSupabaseCampaigns(
        createFakeCampaignsApi({ rpcError: { message: 'TypeError: Failed to fetch', code: '' } }),
      ).exportAll(),
    ).toStrictEqual(failed('network'));
    expect(
      await createSupabaseCampaigns(
        createFakeCampaignsApi({ rpcThrows: new TypeError('x') }),
      ).exportAll(),
    ).toStrictEqual(failed('network'));
    expect(await createSupabaseCampaigns(createFakeCampaignsApi()).exportAll()).toStrictEqual(
      failed('unknown'),
    );
    expect(
      await createSupabaseCampaigns(
        createFakeCampaignsApi({ rpcError: { code: '42501', message: 'x' } }),
      ).exportAll(),
    ).toStrictEqual(failed('unknown'));
  });

  test('an error wins over data that came with it', async () => {
    const api = createFakeCampaignsApi({ rows: [exportedRow()], rpcError: { code: '42501' } });
    expect(await createSupabaseCampaigns(api).exportAll()).toStrictEqual(failed('unknown'));
  });
});

const CALL_SELECT = {
  method: 'select',
  args: {
    table: 'campaigns',
    columns:
      'allow_physical_dice,play_mode,gm_mode,lines,veils,romance,distance_unit,reply_length,bar_colors',
    column: 'id',
    value: ID,
  },
};
const CALL_GM = { method: 'rpc', args: { fn: 'is_campaign_gm', args: { c: ID } } };

describe('getSettings', () => {
  test('reads the columns of that campaign and the role of the person', async () => {
    const api = createFakeCampaignsApi({ settings: settingsRow(), gm: true });
    expect(await createSupabaseCampaigns(api).getSettings(ID)).toStrictEqual({
      ok: true,
      value: { ...DEFAULT_TABLE_SETTINGS, allowPhysicalDice: false, role: 'gm' },
    });
    expect(api.calls).toStrictEqual([CALL_SELECT, CALL_GM]);
  });

  test('maps every column and a player is not a gm', async () => {
    const api = createFakeCampaignsApi({
      settings: settingsRow({
        allow_physical_dice: true,
        play_mode: 'facil',
        gm_mode: 'copiloto',
        lines: ['a', 'b'],
        veils: ['c'],
        romance: true,
        distance_unit: 'ft',
        reply_length: 'detallado',
        bar_colors: ['#111111', '#222222', '#333333'],
      }),
      gm: false,
    });
    expect(await createSupabaseCampaigns(api).getSettings(ID)).toStrictEqual({
      ok: true,
      value: {
        allowPhysicalDice: true,
        playMode: 'facil',
        gmMode: 'copiloto',
        lines: ['a', 'b'],
        veils: ['c'],
        romance: true,
        distanceUnit: 'ft',
        replyLength: 'detallado',
        barColors: ['#111111', '#222222', '#333333'],
        role: 'player',
      },
    });
  });

  test('accepts every play mode and every gm mode', async () => {
    for (const playMode of ['facil', 'normal', 'heroe']) {
      for (const gmMode of ['ia', 'copiloto', 'humano']) {
        const api = createFakeCampaignsApi({
          settings: settingsRow({ play_mode: playMode, gm_mode: gmMode }),
          gm: true,
        });
        const read = await createSupabaseCampaigns(api).getSettings(ID);
        expect(read.ok && [read.value.playMode, read.value.gmMode]).toStrictEqual([
          playMode,
          gmMode,
        ]);
      }
    }
  });

  test('a campaign the person cannot see is forbidden, the same as one that does not exist', async () => {
    const api = createFakeCampaignsApi({ settings: null, gm: true });
    expect(await createSupabaseCampaigns(api).getSettings(ID)).toStrictEqual(failed('forbidden'));
    expect(api.calls).toStrictEqual([CALL_SELECT]);
  });

  test('a returned error and a thrown one fail with their reason, and the error wins', async () => {
    const returned = createFakeCampaignsApi({
      selectError: { message: 'TypeError: Failed to fetch', code: '' },
      settings: settingsRow(),
      gm: true,
    });
    expect(await createSupabaseCampaigns(returned).getSettings(ID)).toStrictEqual(
      failed('network'),
    );
    const thrown = createFakeCampaignsApi({ selectThrows: new TypeError('x') });
    expect(await createSupabaseCampaigns(thrown).getSettings(ID)).toStrictEqual(failed('network'));
    const other = createFakeCampaignsApi({ selectError: { code: 'XX000' } });
    expect(await createSupabaseCampaigns(other).getSettings(ID)).toStrictEqual(failed('unknown'));
  });

  test('a shape the table does not promise is unknown, never cast', async () => {
    for (const bad of [
      { play_mode: 'dificil' },
      { play_mode: null },
      { gm_mode: 'robot' },
      { gm_mode: 1 },
      { lines: 'sangre' },
      { lines: ['a', 2] },
      { lines: null },
      { veils: 'x' },
      { veils: [null] },
      { romance: 'false' },
      { romance: undefined },
      { distance_unit: 'yd' },
      { distance_unit: null },
      { reply_length: 'largo' },
      { reply_length: null },
      { bar_colors: null },
      { bar_colors: ['#111111', '#222222', '#33333'] },
      { allow_physical_dice: 'true' },
      { allow_physical_dice: null },
    ]) {
      const api = createFakeCampaignsApi({ settings: settingsRow(bad), gm: true });
      expect(await createSupabaseCampaigns(api).getSettings(ID)).toStrictEqual(failed('unknown'));
      expect(api.calls).toStrictEqual([CALL_SELECT]);
    }
  });

  test('an error or a missing answer in the role is a failure with its reason', async () => {
    const down = createFakeCampaignsApi({
      settings: settingsRow(),
      gm: true,
      rpcError: { message: 'TypeError: Failed to fetch', code: '' },
    });
    expect(await createSupabaseCampaigns(down).getSettings(ID)).toStrictEqual(failed('network'));
    for (const gm of [null, 'true', 1] as never[]) {
      const api = createFakeCampaignsApi({ settings: settingsRow(), gm });
      expect(await createSupabaseCampaigns(api).getSettings(ID)).toStrictEqual(failed('unknown'));
    }
    const thrown = createFakeCampaignsApi({
      settings: settingsRow(),
      rpcThrows: new TypeError('x'),
    });
    expect(await createSupabaseCampaigns(thrown).getSettings(ID)).toStrictEqual(failed('network'));
  });
});

describe('setPhysicalDice', () => {
  test('calls the function, then reads the settings, and the answer is what the database says', async () => {
    const api = createFakeCampaignsApi({ physical: true, settings: settingsRow(), gm: true });
    expect(await createSupabaseCampaigns(api).setPhysicalDice(ID, true)).toStrictEqual({
      ok: true,
      value: { ...DEFAULT_TABLE_SETTINGS, allowPhysicalDice: true, role: 'gm' },
    });
    expect(api.calls).toStrictEqual([
      {
        method: 'rpc',
        args: { fn: 'set_physical_dice', args: { p_campaign: ID, p_enabled: true } },
      },
      CALL_SELECT,
      CALL_GM,
    ]);
    const off = createFakeCampaignsApi({
      physical: false,
      settings: settingsRow({ allow_physical_dice: true }),
      gm: true,
    });
    const read = await createSupabaseCampaigns(off).setPhysicalDice(ID, false);
    expect(read.ok && read.value.allowPhysicalDice).toBe(false);
  });

  test('a refusal of the database is forbidden, and other failures keep their reason', async () => {
    const refused = createFakeCampaignsApi({ rpcError: { code: '42501', message: 'x' } });
    expect(await createSupabaseCampaigns(refused).setPhysicalDice(ID, true)).toStrictEqual(
      failed('forbidden'),
    );
    const down = createFakeCampaignsApi({
      rpcError: { message: 'TypeError: Failed to fetch', code: '' },
    });
    expect(await createSupabaseCampaigns(down).setPhysicalDice(ID, true)).toStrictEqual(
      failed('network'),
    );
    const broken = createFakeCampaignsApi({ rpcError: { code: 'XX000' } });
    expect(await createSupabaseCampaigns(broken).setPhysicalDice(ID, true)).toStrictEqual(
      failed('unknown'),
    );
    const thrown = createFakeCampaignsApi({ rpcThrows: new TypeError('x') });
    expect(await createSupabaseCampaigns(thrown).setPhysicalDice(ID, true)).toStrictEqual(
      failed('network'),
    );
  });

  test('an answer that is text or an object is unknown, not a value', async () => {
    for (const physical of ['true', {}, 1] as never[]) {
      expect(
        await createSupabaseCampaigns(createFakeCampaignsApi({ physical })).setPhysicalDice(
          ID,
          true,
        ),
      ).toStrictEqual(failed('unknown'));
    }
  });

  test('an answer that is not true or false is unknown', async () => {
    expect(
      await createSupabaseCampaigns(createFakeCampaignsApi()).setPhysicalDice(ID, true),
    ).toStrictEqual(failed('unknown'));
  });

  test('if the settings cannot be read afterwards, that failure is the answer', async () => {
    const api = createFakeCampaignsApi({ physical: true, settings: null });
    expect(await createSupabaseCampaigns(api).setPhysicalDice(ID, true)).toStrictEqual(
      failed('forbidden'),
    );
  });
});

describe('setTableSettings', () => {
  const chosen = {
    playMode: 'heroe',
    gmMode: 'humano',
    lines: ['sangre', 'duelo'],
    veils: ['miedo'],
    romance: true,
    distanceUnit: 'ft',
    replyLength: 'detallado',
    barColors: ['#111111', '#222222', '#333333'],
  } as const;
  const call = {
    method: 'rpc',
    args: {
      fn: 'set_campaign_settings',
      args: {
        p_campaign: ID,
        p_play_mode: 'heroe',
        p_gm_mode: 'humano',
        p_lines: ['sangre', 'duelo'],
        p_veils: ['miedo'],
        p_romance: true,
        p_distance_unit: 'ft',
        p_reply_length: 'detallado',
        p_bar_colors: ['#111111', '#222222', '#333333'],
      },
    },
  };
  const stored = settingsRow({
    play_mode: 'heroe',
    gm_mode: 'humano',
    lines: ['sangre', 'duelo'],
    veils: ['miedo'],
    romance: true,
    distance_unit: 'ft',
    reply_length: 'detallado',
    bar_colors: ['#111111', '#222222', '#333333'],
  });

  test('sends every field as the function expects and returns what is stored, with the role', async () => {
    const api = createFakeCampaignsApi({ settings: stored, gm: true });
    expect(await createSupabaseCampaigns(api).setTableSettings(ID, chosen)).toStrictEqual({
      ok: true,
      value: { ...chosen, allowPhysicalDice: false, role: 'gm' },
    });
    expect(api.calls).toStrictEqual([call, CALL_SELECT, CALL_GM]);
  });

  test('the lists are sent as they come: the database normalizes them', async () => {
    const api = createFakeCampaignsApi({ settings: stored, gm: true });
    await createSupabaseCampaigns(api).setTableSettings(ID, { ...chosen, lines: [' a ', 'a', ''] });
    expect(api.calls[0]).toStrictEqual({
      method: 'rpc',
      args: {
        fn: 'set_campaign_settings',
        args: { ...call.args.args, p_lines: [' a ', 'a', ''] },
      },
    });
  });

  test('maps the refusals to their reasons', async () => {
    for (const [code, error] of [
      ['42501', 'forbidden'],
      ['23514', 'invalid'],
      ['22001', 'invalid'],
      ['XX000', 'unknown'],
    ] as const) {
      const api = createFakeCampaignsApi({ rpcError: { code, message: 'x' } });
      expect(await createSupabaseCampaigns(api).setTableSettings(ID, chosen)).toStrictEqual(
        failed(error),
      );
      expect(api.calls).toStrictEqual([call]);
    }
  });

  test('a network failure, returned or thrown, is a network error', async () => {
    const returned = createFakeCampaignsApi({
      rpcError: { message: 'TypeError: Failed to fetch', code: '' },
    });
    expect(await createSupabaseCampaigns(returned).setTableSettings(ID, chosen)).toStrictEqual(
      failed('network'),
    );
    const thrown = createFakeCampaignsApi({ rpcThrows: new TypeError('x') });
    expect(await createSupabaseCampaigns(thrown).setTableSettings(ID, chosen)).toStrictEqual(
      failed('network'),
    );
  });

  test('if the settings cannot be read afterwards, that failure is the answer', async () => {
    const api = createFakeCampaignsApi({ settings: null });
    expect(await createSupabaseCampaigns(api).setTableSettings(ID, chosen)).toStrictEqual(
      failed('forbidden'),
    );
  });
});

describe.each([
  ['deleteCampaign', 'delete_campaign'],
  ['leaveCampaign', 'leave_campaign'],
] as const)('%s', (method, fn) => {
  const expected = { method: 'rpc', args: { fn, args: { p_campaign: ID } } };

  test('calls the function with the campaign and answers that it is done', async () => {
    const api = createFakeCampaignsApi();
    expect(await createSupabaseCampaigns(api)[method](ID)).toStrictEqual({ ok: true, value: null });
    expect(api.calls).toStrictEqual([expected]);
  });

  test('maps the refusals to their reasons', async () => {
    for (const [code, error] of [
      ['42501', 'forbidden'],
      ['23514', 'invalid'],
      ['XX000', 'unknown'],
    ] as const) {
      const api = createFakeCampaignsApi({ rpcError: { code, message: 'x' } });
      expect(await createSupabaseCampaigns(api)[method](ID)).toStrictEqual(failed(error));
    }
  });

  test('a network failure, returned or thrown, is a network error', async () => {
    const returned = createFakeCampaignsApi({
      rpcError: { message: 'TypeError: Failed to fetch', code: '' },
    });
    expect(await createSupabaseCampaigns(returned)[method](ID)).toStrictEqual(failed('network'));
    const thrown = createFakeCampaignsApi({ rpcThrows: new TypeError('x') });
    expect(await createSupabaseCampaigns(thrown)[method](ID)).toStrictEqual(failed('network'));
  });
});

describe('create', () => {
  const createdRow = { ...sandboxRow, kind: 'campaign' as const, title: 'La mina' };
  const { owner_id: _owner, ...created } = createdRow;

  test('inserts the trimmed title with the SRD profile and returns the campaign', async () => {
    const api = createFakeCampaignsApi({ created });
    expect(await createSupabaseCampaigns(api).create('  La mina ')).toStrictEqual({
      ok: true,
      value: {
        id: ID,
        title: 'La mina',
        profileId: 'srd-5.2',
        kind: 'campaign',
        createdAt: CREATED,
      },
    });
    expect(api.calls).toStrictEqual([
      {
        method: 'insert',
        args: {
          table: 'campaigns',
          row: { title: 'La mina', profile_id: 'srd-5.2', kind: 'campaign' },
          columns: 'id,title,profile_id,kind,created_at',
        },
      },
    ]);
  });

  test('a title the table would refuse never reaches it', async () => {
    const api = createFakeCampaignsApi({ created });
    const access = createSupabaseCampaigns(api);
    expect(await access.create('   ')).toStrictEqual(failed('invalid'));
    expect(await access.create('a'.repeat(81))).toStrictEqual(failed('invalid'));
    expect(api.calls).toStrictEqual([]);
  });

  test('maps the limit and a refused value to their reasons', async () => {
    for (const [code, error] of [
      ['54000', 'too_many'],
      ['23514', 'invalid'],
      ['42501', 'unknown'],
    ] as const) {
      const api = createFakeCampaignsApi({ insertError: { code, message: 'x' } });
      expect(await createSupabaseCampaigns(api).create('t')).toStrictEqual(failed(error));
    }
  });

  test('an error wins over a row', async () => {
    const api = createFakeCampaignsApi({ created, insertError: { code: '54000' } });
    expect(await createSupabaseCampaigns(api).create('t')).toStrictEqual(failed('too_many'));
  });

  test('a network failure, thrown, is a network error', async () => {
    const api = createFakeCampaignsApi({ insertThrows: new TypeError('Failed to fetch') });
    expect(await createSupabaseCampaigns(api).create('t')).toStrictEqual(failed('network'));
  });

  test('an empty answer is unknown', async () => {
    expect(await createSupabaseCampaigns(createFakeCampaignsApi()).create('t')).toStrictEqual(
      failed('unknown'),
    );
  });

  test('a row of another shape is unknown', async () => {
    const bad = [
      { ...created, id: 7 },
      { ...created, title: null },
      { ...created, profile_id: null },
      { ...created, kind: 'other' },
      { ...created, created_at: 5 },
    ];
    for (const row of bad) {
      const api = createFakeCampaignsApi({ created: row as never });
      expect(await createSupabaseCampaigns(api).create('t')).toStrictEqual(failed('unknown'));
    }
  });
});

describe('listMine', () => {
  const summary = (overrides = {}) => ({
    id: ID,
    title: 'Mesa de pruebas',
    kind: 'sandbox' as const,
    role: 'gm' as const,
    member_count: 1,
    created_at: CREATED,
    ...overrides,
  });

  test('maps the rows in the order given', async () => {
    const api = createFakeCampaignsApi({
      summaries: [
        summary(),
        summary({
          id: OTHER,
          title: 'Lost Mine',
          kind: 'campaign',
          role: 'player',
          member_count: 3,
        }),
      ],
    });
    expect(await createSupabaseCampaigns(api).listMine()).toStrictEqual({
      ok: true,
      value: [
        {
          id: ID,
          title: 'Mesa de pruebas',
          kind: 'sandbox',
          role: 'gm',
          memberCount: 1,
          createdAt: CREATED,
        },
        {
          id: OTHER,
          title: 'Lost Mine',
          kind: 'campaign',
          role: 'player',
          memberCount: 3,
          createdAt: CREATED,
        },
      ],
    });
    expect(api.calls).toStrictEqual([
      { method: 'rpc', args: { fn: 'list_my_campaigns', args: undefined } },
    ]);
  });

  test('no campaigns is an empty list', async () => {
    const api = createFakeCampaignsApi({ summaries: [] });
    expect(await createSupabaseCampaigns(api).listMine()).toStrictEqual({ ok: true, value: [] });
  });

  test('an error wins over data, and a missing answer is unknown', async () => {
    const withError = createFakeCampaignsApi({
      summaries: [summary()],
      rpcError: { code: '54000' },
    });
    expect(await createSupabaseCampaigns(withError).listMine()).toStrictEqual(failed('too_many'));
    expect(await createSupabaseCampaigns(createFakeCampaignsApi()).listMine()).toStrictEqual(
      failed('unknown'),
    );
  });

  test('a network failure is a network error', async () => {
    const api = createFakeCampaignsApi({ rpcThrows: new TypeError('Failed to fetch') });
    expect(await createSupabaseCampaigns(api).listMine()).toStrictEqual(failed('network'));
  });

  test('a row of another shape fails the whole list', async () => {
    const bad = [
      { id: 7 },
      { title: null },
      { kind: 'other' },
      { role: 'owner' },
      { member_count: '1' },
      { member_count: 1.5 },
      { created_at: null },
    ];
    for (const overrides of bad) {
      const api = createFakeCampaignsApi({ summaries: [summary(), summary(overrides) as never] });
      expect(await createSupabaseCampaigns(api).listMine()).toStrictEqual(failed('unknown'));
    }
  });
});
