import { describe, expect, test } from 'vitest';
import { createSupabaseCampaigns } from '../../../src/infrastructure/supabase/supabaseCampaigns';
import { createFakeCampaignsApi } from '../../fakes/fakeSupabaseApis';

const ID = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const ANA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CREATED = '2026-12-13T09:00:00.123456+00:00';
const failed = (error: string) => ({ ok: false, error });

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

describe('getSettings', () => {
  test('reads the option of that campaign', async () => {
    const api = createFakeCampaignsApi({ settings: { allow_physical_dice: true } });
    expect(await createSupabaseCampaigns(api).getSettings(ID)).toStrictEqual({
      ok: true,
      value: { allowPhysicalDice: true },
    });
    expect(api.calls).toStrictEqual([
      {
        method: 'select',
        args: { table: 'campaigns', columns: 'allow_physical_dice', column: 'id', value: ID },
      },
    ]);
    const off = createFakeCampaignsApi({ settings: { allow_physical_dice: false } });
    expect(await createSupabaseCampaigns(off).getSettings(ID)).toStrictEqual({
      ok: true,
      value: { allowPhysicalDice: false },
    });
  });

  test('a campaign the person cannot see is forbidden, the same as one that does not exist', async () => {
    expect(
      await createSupabaseCampaigns(createFakeCampaignsApi({ settings: null })).getSettings(ID),
    ).toStrictEqual(failed('forbidden'));
  });

  test('a returned error and a thrown one fail with their reason, and the error wins', async () => {
    const returned = createFakeCampaignsApi({
      selectError: { message: 'TypeError: Failed to fetch', code: '' },
      settings: { allow_physical_dice: true },
    });
    expect(await createSupabaseCampaigns(returned).getSettings(ID)).toStrictEqual(
      failed('network'),
    );
    const thrown = createFakeCampaignsApi({ selectThrows: new TypeError('x') });
    expect(await createSupabaseCampaigns(thrown).getSettings(ID)).toStrictEqual(failed('network'));
    const other = createFakeCampaignsApi({ selectError: { code: 'XX000' } });
    expect(await createSupabaseCampaigns(other).getSettings(ID)).toStrictEqual(failed('unknown'));
  });
});

describe('setPhysicalDice', () => {
  test('calls the function with the campaign and the choice, and returns what the database says', async () => {
    const api = createFakeCampaignsApi({ physical: true });
    expect(await createSupabaseCampaigns(api).setPhysicalDice(ID, true)).toStrictEqual({
      ok: true,
      value: { allowPhysicalDice: true },
    });
    expect(api.calls).toStrictEqual([
      {
        method: 'rpc',
        args: { fn: 'set_physical_dice', args: { p_campaign: ID, p_enabled: true } },
      },
    ]);
    const off = createFakeCampaignsApi({ physical: false });
    expect(await createSupabaseCampaigns(off).setPhysicalDice(ID, false)).toStrictEqual({
      ok: true,
      value: { allowPhysicalDice: false },
    });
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
});
