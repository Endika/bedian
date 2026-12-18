import { describe, expect, test } from 'vitest';
import { toColumns } from '../../../src/application/character/characterDto';
import { createSupabaseCharacters } from '../../../src/infrastructure/supabase/supabaseCharacters';
import { fighterCharacter } from '../../domain/character/creationFixtures';
import { createFakeCharactersApi } from '../../fakes/fakeSupabaseApis';

const ID = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const reversed = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(reversed)
    : value && typeof value === 'object'
      ? Object.fromEntries(
          Object.entries(value)
            .reverse()
            .map(([key, item]) => [key, reversed(item)]),
        )
      : value;
const THIRD = '33333333-3333-4333-8333-333333333333';
const fighter = fighterCharacter({ id: ID });
const { data } = toColumns(fighter);
const TIME = '2026-12-12T10:00:00.123456+00:00';
const COLUMNS = 'id, profile_id, schema_version, data, created_at, updated_at, portrait_asset_id';
const CREATED = '2026-12-12T09:00:00.123456+00:00';
const row = (overrides = {}) => ({
  id: ID,
  profile_id: 'srd-5.2',
  schema_version: 1,
  data,
  created_at: CREATED,
  updated_at: TIME,
  portrait_asset_id: null,
  ...overrides,
});
const failed = (error: string) => ({ ok: false, error });

describe('list', () => {
  test('summarizes the rows, the latest first', async () => {
    const api = createFakeCharactersApi({ rows: [row()] });
    expect(await createSupabaseCharacters(api).list()).toStrictEqual({
      ok: true,
      value: {
        characters: [
          {
            id: ID,
            name: fighter.name,
            profileId: 'srd-5.2',
            classes: [{ classId: 'fighter', level: 1 }],
            speciesId: fighter.speciesId,
            backgroundId: fighter.backgroundId,
            grammaticalGender: fighter.grammaticalGender,
            updatedAt: TIME,
            portraitAssetId: null,
          },
        ],
        unreadableIds: [],
      },
    });
    expect(api.calls).toStrictEqual([
      {
        method: 'list',
        args: {
          table: 'characters',
          columns: COLUMNS,
          column: 'updated_at',
          options: { ascending: false },
        },
      },
    ]);
  });

  test('carries the stored portrait of each row, in the same read', async () => {
    const api = createFakeCharactersApi({
      rows: [row({ portrait_asset_id: OTHER }), row({ id: THIRD })],
    });
    const listing = await createSupabaseCharacters(api).list();
    expect(listing.ok && listing.value.characters.map((c) => c.portraitAssetId)).toStrictEqual([
      OTHER,
      null,
    ]);
    expect(api.calls).toHaveLength(1);
  });

  test('names the rows it cannot read instead of dropping them', async () => {
    const api = createFakeCharactersApi({
      rows: [row({ id: OTHER, data: { name: 1 } }), row(), row({ id: THIRD, schema_version: 7 })],
    });
    const listing = await createSupabaseCharacters(api).list();
    expect(listing.ok && listing.value.characters.map(({ id }) => id)).toStrictEqual([ID]);
    expect(listing.ok && listing.value.unreadableIds).toStrictEqual([OTHER, THIRD]);
  });

  test('an empty list is a list', async () => {
    const api = createFakeCharactersApi({ rows: [] });
    expect(await createSupabaseCharacters(api).list()).toStrictEqual({
      ok: true,
      value: { characters: [], unreadableIds: [] },
    });
  });

  test('maps errors, missing data and thrown failures', async () => {
    expect(
      await createSupabaseCharacters(
        createFakeCharactersApi({ selectError: { code: '42501' } }),
      ).list(),
    ).toStrictEqual(failed('unknown'));
    expect(
      await createSupabaseCharacters(
        createFakeCharactersApi({ rows: [row()], selectError: { code: '42501' } }),
      ).list(),
    ).toStrictEqual(failed('unknown'));
    expect(await createSupabaseCharacters(createFakeCharactersApi()).list()).toStrictEqual(
      failed('unknown'),
    );
    expect(
      await createSupabaseCharacters(
        createFakeCharactersApi({ selectThrows: new TypeError('x') }),
      ).list(),
    ).toStrictEqual(failed('network'));
  });
});

describe('exportAll', () => {
  test('gives every row raw, the unreadable ones included', async () => {
    const api = createFakeCharactersApi({
      rows: [row(), row({ id: OTHER, schema_version: 7, data: { name: 1 } })],
    });
    expect(await createSupabaseCharacters(api).exportAll()).toStrictEqual({
      ok: true,
      value: [
        {
          id: ID,
          profileId: 'srd-5.2',
          schemaVersion: 1,
          createdAt: CREATED,
          updatedAt: TIME,
          data,
        },
        {
          id: OTHER,
          profileId: 'srd-5.2',
          schemaVersion: 7,
          createdAt: CREATED,
          updatedAt: TIME,
          data: { name: 1 },
        },
      ],
    });
    expect(api.calls.map(({ method }) => method)).toStrictEqual(['list']);
  });

  test('maps errors and missing data', async () => {
    expect(
      await createSupabaseCharacters(
        createFakeCharactersApi({ selectThrows: new TypeError('x') }),
      ).exportAll(),
    ).toStrictEqual(failed('network'));
    expect(await createSupabaseCharacters(createFakeCharactersApi()).exportAll()).toStrictEqual(
      failed('unknown'),
    );
  });
});

describe('get', () => {
  test('reads a character with its profile and version', async () => {
    const api = createFakeCharactersApi({ row: row() });
    expect(await createSupabaseCharacters(api).get(ID)).toStrictEqual({
      ok: true,
      value: { character: fighter, profileId: 'srd-5.2', updatedAt: TIME },
    });
    expect(api.calls).toStrictEqual([
      { method: 'get', args: { table: 'characters', columns: COLUMNS, column: 'id', value: ID } },
    ]);
  });

  test('is null when nothing comes back, which also covers what is not theirs', async () => {
    expect(
      await createSupabaseCharacters(createFakeCharactersApi({ row: null })).get(ID),
    ).toStrictEqual({ ok: true, value: null });
  });

  test('is invalid when the data does not fit its version', async () => {
    for (const bad of [row({ data: {} }), row({ schema_version: 2 })]) {
      expect(
        await createSupabaseCharacters(createFakeCharactersApi({ row: bad })).get(ID),
      ).toStrictEqual(failed('invalid'));
    }
  });

  test('reports a refused look-up as it is', async () => {
    expect(
      await createSupabaseCharacters(
        createFakeCharactersApi({ selectError: { code: '42501' } }),
      ).get(ID),
    ).toStrictEqual(failed('unknown'));
  });

  test('maps errors even when a row comes back', async () => {
    expect(
      await createSupabaseCharacters(
        createFakeCharactersApi({
          row: row(),
          selectError: { message: 'TypeError: fetch failed' },
        }),
      ).get(ID),
    ).toStrictEqual(failed('network'));
    expect(
      await createSupabaseCharacters(
        createFakeCharactersApi({ selectThrows: new TypeError('x') }),
      ).get(ID),
    ).toStrictEqual(failed('network'));
  });
});

describe('create', () => {
  test('inserts the id, the profile, the version and the data, never the owner', async () => {
    const api = createFakeCharactersApi({ inserted: { updated_at: TIME } });
    expect(await createSupabaseCharacters(api).create(fighter, 'srd-5.2')).toStrictEqual({
      ok: true,
      value: { updatedAt: TIME },
    });
    expect(api.calls).toStrictEqual([
      {
        method: 'insert',
        args: {
          table: 'characters',
          values: { id: ID, profile_id: 'srd-5.2', schema_version: 1, data },
          columns: 'updated_at',
        },
      },
    ]);
  });

  test('maps the errors of the database', async () => {
    const create = (insertError: unknown) =>
      createSupabaseCharacters(createFakeCharactersApi({ insertError })).create(fighter, 'srd-5.2');
    expect(await create({ code: '23505' })).toStrictEqual(failed('conflict'));
    expect(await create({ code: '54000' })).toStrictEqual(failed('too_many'));
    expect(await create({ code: '23514' })).toStrictEqual(failed('invalid'));
    expect(await create({ code: '42501' })).toStrictEqual(failed('unknown'));
    expect(await create(new TypeError('x'))).toStrictEqual(failed('network'));
  });

  test('is unknown when nothing comes back', async () => {
    expect(
      await createSupabaseCharacters(createFakeCharactersApi()).create(fighter, 'srd-5.2'),
    ).toStrictEqual(failed('unknown'));
  });
});

describe('update', () => {
  test('changes the row only if it is still the version expected', async () => {
    const api = createFakeCharactersApi({ updated: [{ updated_at: '2026-12-12T11:00:00+00:00' }] });
    expect(await createSupabaseCharacters(api).update(fighter, TIME)).toStrictEqual({
      ok: true,
      value: { updatedAt: '2026-12-12T11:00:00+00:00' },
    });
    expect(api.calls).toStrictEqual([
      {
        method: 'update',
        args: {
          table: 'characters',
          values: { schema_version: 1, data },
          idColumn: 'id',
          id: ID,
          versionColumn: 'updated_at',
          version: TIME,
          columns: 'updated_at',
        },
      },
    ]);
  });

  test('is a conflict when no row matches but the character exists', async () => {
    const api = createFakeCharactersApi({ updated: [], row: row() });
    expect(await createSupabaseCharacters(api).update(fighter, TIME)).toStrictEqual(
      failed('conflict'),
    );
    expect(api.calls.map(({ method }) => method)).toStrictEqual(['update', 'get']);
  });

  test('is not found when no row matches and the character is not there for this person', async () => {
    expect(
      await createSupabaseCharacters(createFakeCharactersApi({ updated: [], row: null })).update(
        fighter,
        TIME,
      ),
    ).toStrictEqual(failed('not_found'));
  });

  test('maps errors from the update and from the look-up', async () => {
    const update = (replies: object) =>
      createSupabaseCharacters(createFakeCharactersApi(replies)).update(fighter, TIME);
    expect(await update({ updateError: { code: '23514' } })).toStrictEqual(failed('invalid'));
    expect(
      await update({ updated: [{ updated_at: TIME }], updateError: { code: '42501' } }),
    ).toStrictEqual(failed('unknown'));
    expect(await update({})).toStrictEqual(failed('unknown'));
    expect(await update({ updated: [], selectError: new TypeError('x') })).toStrictEqual(
      failed('network'),
    );
  });
});

describe('delete', () => {
  test('deletes by id', async () => {
    const api = createFakeCharactersApi({ deleted: [{ id: ID }] });
    expect(await createSupabaseCharacters(api).delete(ID)).toStrictEqual({ ok: true, value: null });
    expect(api.calls).toStrictEqual([
      { method: 'delete', args: { table: 'characters', column: 'id', value: ID, columns: 'id' } },
    ]);
  });

  test('is not found when nothing was deleted', async () => {
    expect(
      await createSupabaseCharacters(createFakeCharactersApi({ deleted: [] })).delete(ID),
    ).toStrictEqual(failed('not_found'));
  });

  test('maps errors, even with rows, and missing data', async () => {
    expect(
      await createSupabaseCharacters(
        createFakeCharactersApi({ deleted: [{ id: ID }], deleteError: new TypeError('x') }),
      ).delete(ID),
    ).toStrictEqual(failed('network'));
    expect(await createSupabaseCharacters(createFakeCharactersApi()).delete(ID)).toStrictEqual(
      failed('unknown'),
    );
  });
});

describe('what never reaches the database', () => {
  const bad = { ...fighter, extra: 1 } as never;
  const nan = { ...fighter, xp: Number.NaN };

  test('a character that is not strictly a character is invalid on create and update', async () => {
    const api = createFakeCharactersApi();
    const characters = createSupabaseCharacters(api);
    expect(await characters.create(bad, 'srd-5.2')).toStrictEqual(failed('invalid'));
    expect(await characters.create(nan, 'srd-5.2')).toStrictEqual(failed('invalid'));
    expect(await characters.update(bad, TIME)).toStrictEqual(failed('invalid'));
    expect(await characters.update(nan, TIME)).toStrictEqual(failed('invalid'));
    expect(api.calls).toStrictEqual([]);
  });

  test('a malformed id is nothing: null, not found, invalid on create', async () => {
    const api = createFakeCharactersApi();
    const characters = createSupabaseCharacters(api);
    const malformed = { ...fighter, id: '../1; drop' };
    expect(await characters.get('not-a-uuid')).toStrictEqual({ ok: true, value: null });
    expect(await characters.update(malformed, TIME)).toStrictEqual(failed('not_found'));
    expect(await characters.delete('not-a-uuid')).toStrictEqual(failed('not_found'));
    expect(await characters.create(malformed, 'srd-5.2')).toStrictEqual(failed('invalid'));
    expect(api.calls).toStrictEqual([]);
  });

  test('ids in capitals are still ids', async () => {
    const api = createFakeCharactersApi({ row: null });
    await createSupabaseCharacters(api).get(ID.toUpperCase());
    expect(api.calls).toHaveLength(1);
  });
});

describe('a retried create', () => {
  const conflict = { code: '23505' };

  test('is the same success when the stored character is the one being created', async () => {
    const api = createFakeCharactersApi({
      insertError: conflict,
      row: row({ data: reversed(data) }),
    });
    expect(await createSupabaseCharacters(api).create(fighter, 'srd-5.2')).toStrictEqual({
      ok: true,
      value: { updatedAt: TIME },
    });
    expect(api.calls.map(({ method }) => method)).toStrictEqual(['insert', 'get']);
  });

  test('is still a conflict when the stored one differs or is not visible', async () => {
    const create = (replies: object, profileId = 'srd-5.2') =>
      createSupabaseCharacters(
        createFakeCharactersApi({ insertError: conflict, ...replies }),
      ).create(fighter, profileId);
    expect(await create({ row: row({ data: { ...(data as object), xp: 1 } }) })).toStrictEqual(
      failed('conflict'),
    );
    expect(await create({ row: row({ profile_id: 'house' }) })).toStrictEqual(failed('conflict'));
    expect(await create({ row: row({ schema_version: 2 }) })).toStrictEqual(failed('conflict'));
    expect(await create({ row: null })).toStrictEqual(failed('conflict'));
    expect(await create({ row: row() }, 'house')).toStrictEqual(failed('conflict'));
  });

  test('reports a refused look-up as it is', async () => {
    const api = createFakeCharactersApi({ insertError: conflict, selectError: { code: '42501' } });
    expect(await createSupabaseCharacters(api).create(fighter, 'srd-5.2')).toStrictEqual(
      failed('unknown'),
    );
  });

  test('reports a failing look-up', async () => {
    const api = createFakeCharactersApi({ insertError: conflict, selectError: new TypeError('x') });
    expect(await createSupabaseCharacters(api).create(fighter, 'srd-5.2')).toStrictEqual(
      failed('network'),
    );
  });
});

describe('portrait', () => {
  const ASSET = 'e0000000-0000-4000-8000-0000000000e1';

  test('asks the database function and reads the file it answers', async () => {
    const api = createFakeCharactersApi({ portrait: ASSET });
    expect(await createSupabaseCharacters(api).portrait(ID)).toStrictEqual({
      ok: true,
      value: ASSET,
    });
    expect(api.calls).toStrictEqual([
      { method: 'rpc', args: { fn: 'character_portrait', args: { p_character: ID } } },
    ]);
  });

  test('is none when the character has none, or the person may not read it', async () => {
    expect(
      await createSupabaseCharacters(createFakeCharactersApi({ portrait: null })).portrait(ID),
    ).toStrictEqual({ ok: true, value: null });
  });

  test('is none, with no question asked, for an id that is no id', async () => {
    const api = createFakeCharactersApi({ portrait: ASSET });
    expect(await createSupabaseCharacters(api).portrait('nope')).toStrictEqual({
      ok: true,
      value: null,
    });
    expect(api.calls).toStrictEqual([]);
  });

  test('maps a refusal to a character that is not found, and the rest as any other', async () => {
    expect(
      await createSupabaseCharacters(
        createFakeCharactersApi({ selectError: { code: '42501' } }),
      ).portrait(ID),
    ).toStrictEqual(failed('not_found'));
    expect(
      await createSupabaseCharacters(
        createFakeCharactersApi({ selectError: { code: 'XX000' } }),
      ).portrait(ID),
    ).toStrictEqual(failed('unknown'));
    expect(
      await createSupabaseCharacters(
        createFakeCharactersApi({ selectThrows: new TypeError('x') }),
      ).portrait(ID),
    ).toStrictEqual(failed('network'));
  });
});

describe('setPortrait', () => {
  const ASSET = 'e0000000-0000-4000-8000-0000000000e1';

  test('gives the portrait through the database function', async () => {
    const api = createFakeCharactersApi();
    expect(await createSupabaseCharacters(api).setPortrait(ID, ASSET)).toStrictEqual({
      ok: true,
      value: null,
    });
    expect(api.calls).toStrictEqual([
      {
        method: 'rpc',
        args: { fn: 'set_character_portrait', args: { p_character: ID, p_asset: ASSET } },
      },
    ]);
  });

  test('takes it away with null', async () => {
    const api = createFakeCharactersApi();
    await createSupabaseCharacters(api).setPortrait(ID, null);
    expect(api.calls).toStrictEqual([
      {
        method: 'rpc',
        args: { fn: 'set_character_portrait', args: { p_character: ID, p_asset: null } },
      },
    ]);
  });

  test('is not found, with no question asked, for an id that is no id', async () => {
    const api = createFakeCharactersApi();
    expect(await createSupabaseCharacters(api).setPortrait('nope', ASSET)).toStrictEqual(
      failed('not_found'),
    );
    expect(api.calls).toStrictEqual([]);
  });

  test('maps a refusal to a character that is not found, and the rest as any other', async () => {
    expect(
      await createSupabaseCharacters(
        createFakeCharactersApi({ selectError: { code: '42501' } }),
      ).setPortrait(ID, ASSET),
    ).toStrictEqual(failed('not_found'));
    expect(
      await createSupabaseCharacters(
        createFakeCharactersApi({ selectError: { code: '22023' } }),
      ).setPortrait(ID, ASSET),
    ).toStrictEqual(failed('unknown'));
    expect(
      await createSupabaseCharacters(
        createFakeCharactersApi({ selectThrows: new TypeError('x') }),
      ).setPortrait(ID, ASSET),
    ).toStrictEqual(failed('network'));
  });
});

describe('getInParty', () => {
  const { created_at: _created, ...party } = row();

  test('asks the database function for the character and reads what it answers', async () => {
    const api = createFakeCharactersApi({ party: [party] });
    const found = await createSupabaseCharacters(api).getInParty(ID);
    expect(found.ok && found.value?.character.name).toBe(fighter.name);
    expect(found.ok && found.value?.updatedAt).toBe(TIME);
    expect(api.calls).toStrictEqual([
      { method: 'rpc', args: { fn: 'party_character', args: { p_character_id: ID } } },
    ]);
  });

  test('is none when the function answers nothing: it is not cast at a table of theirs', async () => {
    expect(
      await createSupabaseCharacters(createFakeCharactersApi({ party: [] })).getInParty(ID),
    ).toStrictEqual({ ok: true, value: null });
  });

  test('is none, with no question asked, for an id that is no id', async () => {
    const api = createFakeCharactersApi({ party: [party] });
    expect(await createSupabaseCharacters(api).getInParty('nope')).toStrictEqual({
      ok: true,
      value: null,
    });
    expect(api.calls).toStrictEqual([]);
  });

  test('is invalid when what is stored cannot be read', async () => {
    const api = createFakeCharactersApi({ party: [{ ...party, data: { name: 1 } }] });
    expect(await createSupabaseCharacters(api).getInParty(ID)).toStrictEqual(failed('invalid'));
  });

  test('maps errors, no answer and thrown failures', async () => {
    expect(
      await createSupabaseCharacters(
        createFakeCharactersApi({ selectError: { code: '42501' } }),
      ).getInParty(ID),
    ).toStrictEqual(failed('unknown'));
    expect(await createSupabaseCharacters(createFakeCharactersApi()).getInParty(ID)).toStrictEqual(
      failed('unknown'),
    );
    expect(
      await createSupabaseCharacters(
        createFakeCharactersApi({ selectThrows: new TypeError('x') }),
      ).getInParty(ID),
    ).toStrictEqual(failed('network'));
  });
});
