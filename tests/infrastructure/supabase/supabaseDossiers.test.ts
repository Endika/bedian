import { describe, expect, test } from 'vitest';
import {
  createSupabaseDossiers,
  type DossierRow,
  type ExportedDossierRow,
  type SupabaseDossiersApi,
} from '../../../src/infrastructure/supabase/supabaseDossiers';
import {
  asJson,
  id,
  makeDossier,
  makeLinkedDossier,
} from '../../domain/campaign/dossier/dossierFixtures';

const CAMPAIGN = '22222222-2222-4222-8222-222222222222';
const failed = (error: string) => ({ ok: false, error });

type Replies = {
  row?: DossierRow | null | { current_scene_id: unknown };
  saved?: unknown;
  exported?: ExportedDossierRow[] | null;
  error?: unknown;
  throws?: unknown;
};

function fakeApi(replies: Replies = {}) {
  const calls: { call: string; args: unknown }[] = [];
  const settle = async (data: unknown) => {
    if (replies.throws) throw replies.throws;
    return { data: replies.error ? null : data, error: replies.error ?? null };
  };
  const api: SupabaseDossiersApi = {
    from: ((table: string) => ({
      select: (columns: string) => ({
        eq: (column: string, value: string) => ({
          maybeSingle: () => {
            calls.push({ call: 'select', args: { table, columns, column, value } });
            return settle(replies.row === undefined ? null : replies.row);
          },
        }),
      }),
    })) as unknown as SupabaseDossiersApi['from'],
    rpc: ((fn: string, args: unknown) => {
      calls.push({ call: fn, args });
      return settle(fn === 'dossier_save' ? replies.saved : replies.exported);
    }) as unknown as SupabaseDossiersApi['rpc'],
  };
  return { api, calls };
}

const row = (overrides: Partial<DossierRow> = {}): DossierRow => ({
  data: asJson(),
  version: 3,
  ...overrides,
});

describe('load', () => {
  test('reads the dossier of the campaign and its version', async () => {
    const { api, calls } = fakeApi({ row: row() });
    expect(await createSupabaseDossiers(api).load(CAMPAIGN)).toStrictEqual({
      ok: true,
      value: { dossier: makeDossier(), version: 3 },
    });
    expect(calls).toStrictEqual([
      {
        call: 'select',
        args: {
          table: 'campaign_dossiers',
          columns: 'data, version',
          column: 'campaign_id',
          value: CAMPAIGN,
        },
      },
    ]);
  });

  test('reads the links, and a row from before them as one with none', async () => {
    const linked = await createSupabaseDossiers(
      fakeApi({ row: row({ data: asJson(makeLinkedDossier()) }) }).api,
    ).load(CAMPAIGN);
    expect(linked.ok && linked.value?.dossier).toStrictEqual(makeLinkedDossier());
    const { placeIds: _a, npcIds: _n, treasureIds: _t, ...scene } = makeDossier().scenes[0]!;
    const old = await createSupabaseDossiers(
      fakeApi({ row: row({ data: { ...asJson(), scenes: [scene] } }) }).api,
    ).load(CAMPAIGN);
    expect(old.ok && old.value?.dossier).toStrictEqual(makeDossier());
  });

  test('no row is no dossier', async () => {
    expect(await createSupabaseDossiers(fakeApi({ row: null }).api).load(CAMPAIGN)).toStrictEqual({
      ok: true,
      value: null,
    });
  });

  test('says which links to places that were gone it took out', async () => {
    const data = JSON.parse(JSON.stringify(makeDossier()));
    data.encounters[0].placeId = id(77);
    expect(
      await createSupabaseDossiers(fakeApi({ row: row({ data }) }).api).load(CAMPAIGN),
    ).toStrictEqual({
      ok: true,
      value: { dossier: makeDossier(), version: 3, cleaned: ['encounters[0].placeId'] },
    });
  });

  test('a row the limits refuse is loaded as unreadable, with its version', async () => {
    for (const data of [{ ...asJson(), title: '' }, 'text', { junk: 1 }, null]) {
      expect(
        await createSupabaseDossiers(fakeApi({ row: row({ data }) }).api).load(CAMPAIGN),
      ).toStrictEqual({ ok: true, value: { dossier: null, version: 3 } });
    }
  });

  test('a row with a bad version is unknown', async () => {
    for (const bad of [
      row({ version: 0 }),
      row({ version: 1.5 }),
      row({ version: '3' as unknown as number }),
    ]) {
      expect(await createSupabaseDossiers(fakeApi({ row: bad }).api).load(CAMPAIGN)).toStrictEqual(
        failed('unknown'),
      );
    }
  });

  test('maps what the database and the network say', async () => {
    const answer = (replies: Replies) =>
      createSupabaseDossiers(fakeApi(replies).api).load(CAMPAIGN);
    expect(await answer({ error: { code: '42501' } })).toStrictEqual(failed('forbidden'));
    expect(await answer({ error: { code: 'XX000' } })).toStrictEqual(failed('unknown'));
    expect(await answer({ throws: new TypeError('x') })).toStrictEqual(failed('network'));
  });
});

describe('save', () => {
  const storedMine = {
    title: 'La mina',
    premise: 'Una mina sellada hace cien años.',
    hook: 'Un minero llama a la puerta.',
    scenes: [{ id: id(1), title: 'La entrada', summary: 'Un portón podrido.' }],
    places: [{ id: id(2), name: 'El pozo', description: 'Hondo.', secret: 'Hay un pasaje.' }],
    npcs: [
      {
        id: id(3),
        name: 'Marta',
        role: 'Capataz',
        personality: 'Seca',
        goal: 'Callar',
        secret: 'Cerró la mina.',
      },
    ],
    encounters: [{ id: id(4), title: 'Ratas', foes: '3 ratas gigantes', notes: 'Huyen.' }],
    treasures: [{ id: id(5), name: 'Pico de plata', where: 'Bajo el altar', notes: 'Brilla.' }],
    secrets: [{ id: id(6), text: 'Marta lo sabe todo.', revealWhen: 'Si la presionan.' }],
  };

  test('sends the dossier cleaned, with the version read, and answers the new one', async () => {
    const { api, calls } = fakeApi({ saved: 4 });
    const dirty = makeDossier({ title: '  La mina\u0000 ' });
    expect(await createSupabaseDossiers(api).save(CAMPAIGN, dirty, 3)).toStrictEqual({
      ok: true,
      value: 4,
    });
    expect(calls).toStrictEqual([
      {
        call: 'dossier_save',
        args: {
          p_campaign: CAMPAIGN,
          p_data: storedMine,
          p_version: 3,
        },
      },
    ]);
  });

  test('sends the links', async () => {
    const { api, calls } = fakeApi({ saved: 4 });
    await createSupabaseDossiers(api).save(CAMPAIGN, makeLinkedDossier(), 3);
    expect(calls[0]).toMatchObject({ args: { p_data: makeLinkedDossier() } });
  });

  test('leaves out the links that hold nothing, so a dossier of before them is stored as it was', async () => {
    const { api, calls } = fakeApi({ saved: 4 });
    await createSupabaseDossiers(api).save(CAMPAIGN, makeDossier(), 3);
    const sent = JSON.stringify((calls[0] as { args: { p_data: unknown } }).args.p_data);
    for (const key of ['placeIds', 'npcIds', 'treasureIds', 'mapId', 'placeId', 'foeList']) {
      expect(sent).not.toContain(key);
    }
  });

  test('a dossier the limits refuse is invalid and never reaches the database', async () => {
    const { api, calls } = fakeApi({ saved: 1 });
    expect(
      await createSupabaseDossiers(api).save(CAMPAIGN, makeDossier({ title: ' ' }), 0),
    ).toStrictEqual(failed('invalid'));
    expect(calls).toStrictEqual([]);
  });

  test('an answer that is not a version is unknown', async () => {
    for (const saved of [0, 1.5, '2', null, undefined]) {
      expect(
        await createSupabaseDossiers(fakeApi({ saved }).api).save(CAMPAIGN, makeDossier(), 0),
      ).toStrictEqual(failed('unknown'));
    }
  });

  test('maps what the database and the network say', async () => {
    const answer = (replies: Replies) =>
      createSupabaseDossiers(fakeApi(replies).api).save(CAMPAIGN, makeDossier(), 1);
    expect(await answer({ error: { code: '40001' } })).toStrictEqual(failed('conflict'));
    expect(await answer({ error: { code: '42501' } })).toStrictEqual(failed('forbidden'));
    expect(await answer({ error: { code: '23514' } })).toStrictEqual(failed('invalid'));
    expect(await answer({ throws: new TypeError('x') })).toStrictEqual(failed('network'));
  });
});

describe('exportMine', () => {
  const exportedRow = (overrides: Partial<ExportedDossierRow> = {}): ExportedDossierRow => ({
    ...row(),
    campaign_id: CAMPAIGN,
    updated_at: '2026-12-14T10:00:00Z',
    ...overrides,
  });

  test('asks for the export and maps the rows in the order given', async () => {
    const { api, calls } = fakeApi({
      exported: [exportedRow(), exportedRow({ campaign_id: 'c2', version: 1 })],
    });
    expect(await createSupabaseDossiers(api).exportMine()).toStrictEqual({
      ok: true,
      value: [
        {
          campaignId: CAMPAIGN,
          dossier: makeDossier(),
          version: 3,
          updatedAt: '2026-12-14T10:00:00Z',
        },
        { campaignId: 'c2', dossier: makeDossier(), version: 1, updatedAt: '2026-12-14T10:00:00Z' },
      ],
    });
    expect(calls).toStrictEqual([{ call: 'export_dossiers', args: undefined }]);
  });

  test('nothing to export is an empty list', async () => {
    expect(await createSupabaseDossiers(fakeApi({ exported: [] }).api).exportMine()).toStrictEqual({
      ok: true,
      value: [],
    });
  });

  test('exports the data as it is stored, whatever its shape', async () => {
    const odd = [{ junk: 1 }, 'text', null, { ...asJson(), title: '' }];
    const exported = await createSupabaseDossiers(
      fakeApi({ exported: odd.map((data) => exportedRow({ data })) }).api,
    ).exportMine();
    expect(exported.ok && exported.value.map((item) => item.dossier)).toStrictEqual(odd);
  });

  test('a row without its id, its date or a version makes the whole export unknown', async () => {
    for (const bad of [
      exportedRow({ campaign_id: 7 as unknown as string }),
      exportedRow({ updated_at: null as unknown as string }),
      exportedRow({ version: 0 }),
    ]) {
      expect(
        await createSupabaseDossiers(fakeApi({ exported: [exportedRow(), bad] }).api).exportMine(),
      ).toStrictEqual(failed('unknown'));
    }
  });

  test('maps no data, what the database says and the network', async () => {
    const answer = (replies: Replies) => createSupabaseDossiers(fakeApi(replies).api).exportMine();
    expect(await answer({ exported: null })).toStrictEqual(failed('unknown'));
    expect(await answer({ error: { code: '42501' } })).toStrictEqual(failed('forbidden'));
    expect(await answer({ throws: new TypeError('x') })).toStrictEqual(failed('network'));
  });
});

describe('currentScene', () => {
  const read = (replies: Replies) =>
    createSupabaseDossiers(fakeApi(replies).api).currentScene(CAMPAIGN);

  test('reads the scene of the campaign by its id, naming only that column', async () => {
    const { api, calls } = fakeApi({ row: { current_scene_id: 'scene-1' } });
    expect(await createSupabaseDossiers(api).currentScene(CAMPAIGN)).toStrictEqual({
      ok: true,
      value: 'scene-1',
    });
    expect(calls).toStrictEqual([
      {
        call: 'select',
        args: { table: 'campaigns', columns: 'current_scene_id', column: 'id', value: CAMPAIGN },
      },
    ]);
  });

  test('is none for no scene and for a campaign the person cannot see', async () => {
    expect(await read({ row: { current_scene_id: null } })).toStrictEqual({
      ok: true,
      value: null,
    });
    expect(await read({ row: null })).toStrictEqual({ ok: true, value: null });
  });

  test('is none, not a failure, while the database has no such column yet', async () => {
    expect(await read({ error: { code: '42703' } })).toStrictEqual({ ok: true, value: null });
  });

  test('fails with the error of the database or when the answer is not a scene id', async () => {
    expect(await read({ error: { code: 'XX000' } })).toStrictEqual(failed('unknown'));
    expect(await read({ row: { current_scene_id: 7 } })).toStrictEqual(failed('unknown'));
    expect(await read({ throws: new TypeError('x') })).toStrictEqual(failed('network'));
  });
});

describe('setCurrentScene', () => {
  test('asks the function with the campaign and the scene', async () => {
    const { api, calls } = fakeApi();
    expect(await createSupabaseDossiers(api).setCurrentScene(CAMPAIGN, 'scene-1')).toStrictEqual({
      ok: true,
      value: null,
    });
    expect(await createSupabaseDossiers(api).setCurrentScene(CAMPAIGN, null)).toStrictEqual({
      ok: true,
      value: null,
    });
    expect(calls).toStrictEqual([
      { call: 'campaign_set_current_scene', args: { p_campaign: CAMPAIGN, p_scene: 'scene-1' } },
      { call: 'campaign_set_current_scene', args: { p_campaign: CAMPAIGN, p_scene: null } },
    ]);
  });

  test('says forbidden to anyone but the gm and fails on any other error', async () => {
    const set = (error: unknown) =>
      createSupabaseDossiers(fakeApi({ error }).api).setCurrentScene(CAMPAIGN, 's');
    expect(await set({ code: '42501' })).toStrictEqual(failed('forbidden'));
    expect(await set({ message: 'TypeError: Failed to fetch' })).toStrictEqual(failed('network'));
  });
});
