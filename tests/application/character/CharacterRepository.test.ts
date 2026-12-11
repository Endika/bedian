import { describe, expect, test } from 'vitest';
import { CHARACTER_LIMIT } from '../../../src/application/character/CharacterRepository';
import { toColumns } from '../../../src/application/character/characterDto';
import { fighterCharacter } from '../../domain/character/creationFixtures';
import { createFakeCharacterStore } from '../../fakes/fakeCharacters';
import { describeCharacterRepository } from './CharacterRepository.contract';

describeCharacterRepository('the in-memory fake', () => createFakeCharacterStore());

const character = (n: number) =>
  fighterCharacter({ id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}` });

describe('the limit per person', () => {
  test('is 200', () => {
    expect(CHARACTER_LIMIT).toBe(200);
  });

  test('refuses the character past the limit but only for that person', async () => {
    const store = createFakeCharacterStore({ limit: 2 });
    const ana = store.as('ana');
    expect(await ana.create(character(1), 'srd-5.2')).toHaveProperty('ok', true);
    expect(await ana.create(character(2), 'srd-5.2')).toHaveProperty('ok', true);
    expect(await ana.create(character(3), 'srd-5.2')).toStrictEqual({
      ok: false,
      error: 'too_many',
    });
    expect(await store.as('ben').create(character(3), 'srd-5.2')).toHaveProperty('ok', true);
  });

  test('frees a place when a character is deleted', async () => {
    const store = createFakeCharacterStore({ limit: 1 });
    const ana = store.as('ana');
    await ana.create(character(1), 'srd-5.2');
    await ana.delete(character(1).id);
    expect(await ana.create(character(2), 'srd-5.2')).toHaveProperty('ok', true);
  });

  test('is 200 by default', async () => {
    const ana = createFakeCharacterStore().as('ana');
    for (let n = 1; n <= CHARACTER_LIMIT; n++) await ana.create(character(n), 'srd-5.2');
    expect(await ana.create(character(0), 'srd-5.2')).toStrictEqual({
      ok: false,
      error: 'too_many',
    });
  });
});

describe('a record that cannot be read', () => {
  test('is an invalid character when asked for and listed by id, not dropped', async () => {
    const store = createFakeCharacterStore();
    const ana = store.as('ana');
    await ana.create(character(1), 'srd-5.2');
    await ana.create(character(2), 'srd-5.2');
    store.overwrite(character(1).id, { name: 5 });
    expect(await ana.get(character(1).id)).toStrictEqual({ ok: false, error: 'invalid' });
    const listing = await ana.list();
    expect(listing.ok && listing.value.unreadableIds).toStrictEqual([character(1).id]);
    expect(listing.ok && listing.value.characters.map(({ id }) => id)).toStrictEqual([
      character(2).id,
    ]);
  });

  test('is exported raw instead of dropped', async () => {
    const store = createFakeCharacterStore();
    const ana = store.as('ana');
    await ana.create(character(1), 'srd-5.2');
    store.overwrite(character(1).id, { name: 5 }, 9);
    const exported = await ana.exportAll();
    expect(
      exported.ok && exported.value.map(({ schemaVersion, data }) => [schemaVersion, data]),
    ).toStrictEqual([[9, { name: 5 }]]);
  });

  test('can still be deleted', async () => {
    const store = createFakeCharacterStore();
    const ana = store.as('ana');
    await ana.create(character(1), 'srd-5.2');
    store.overwrite(character(1).id, {}, 99);
    expect(await ana.delete(character(1).id)).toStrictEqual({ ok: true, value: null });
  });
});

describe('a failing store', () => {
  test('answers every call with the error', async () => {
    const ana = createFakeCharacterStore({ failWith: 'network' }).as('ana');
    const failed = { ok: false, error: 'network' };
    expect(await ana.list()).toStrictEqual(failed);
    expect(await ana.get(character(1).id)).toStrictEqual(failed);
    expect(await ana.create(character(1), 'srd-5.2')).toStrictEqual(failed);
    expect(await ana.update(character(1), 'v')).toStrictEqual(failed);
    expect(await ana.delete(character(1).id)).toStrictEqual(failed);
    expect(await ana.exportAll()).toStrictEqual(failed);
  });
});

test('the store records the owner and the calls', async () => {
  const store = createFakeCharacterStore();
  await store.as('ana').create(character(1), 'srd-5.2');
  expect(store.ownerOf(character(1).id)).toBe('ana');
  expect(store.ownerOf(character(9).id)).toBeUndefined();
  expect(store.calls).toStrictEqual([`create:ana:${character(1).id}`]);
});

describe('the order of the checks of the table', () => {
  test('the duplicate id comes before the limit, so a retry at the limit still succeeds', async () => {
    const ana = createFakeCharacterStore({ limit: 1 }).as('ana');
    const first = await ana.create(character(1), 'srd-5.2');
    expect(await ana.create(character(1), 'srd-5.2')).toStrictEqual(first);
    expect(await ana.create({ ...character(1), name: 'Other' }, 'srd-5.2')).toStrictEqual({
      ok: false,
      error: 'conflict',
    });
    expect(await ana.create(character(2), 'srd-5.2')).toStrictEqual({
      ok: false,
      error: 'too_many',
    });
  });

  test('the limit comes before the check constraints', async () => {
    const ana = createFakeCharacterStore({ limit: 1 }).as('ana');
    await ana.create(character(1), 'srd-5.2');
    expect(await ana.create(character(2), 'BAD PROFILE')).toStrictEqual({
      ok: false,
      error: 'too_many',
    });
  });

  test('the check constraints come before the duplicate id', async () => {
    const ana = createFakeCharacterStore().as('ana');
    await ana.create(character(1), 'srd-5.2');
    expect(await ana.create(character(1), 'BAD')).toStrictEqual({ ok: false, error: 'invalid' });
  });
});

describe('the check constraints of the table', () => {
  const create = (profileId: string) =>
    createFakeCharacterStore().as('ana').create(character(1), profileId);

  test('accept the profile ids of the format', async () => {
    for (const id of ['srd-5.2', 'a', '0', 'a'.repeat(64), 'a.b-c']) {
      expect(await create(id)).toHaveProperty('ok', true);
    }
  });

  test('refuse the rest', async () => {
    for (const id of ['', 'SRD', 'srd 5', '-srd', '.srd', 'a'.repeat(65), 'srd_5', 'srd\n']) {
      expect(await create(id)).toStrictEqual({ ok: false, error: 'invalid' });
    }
  });

  const withTraits = (size: number) =>
    fighterCharacter({
      id: character(1).id,
      personality: {
        traits: 'x'.repeat(size),
        ideals: '',
        bonds: '',
        flaws: '',
        relationships: '',
      },
    });
  const overhead = JSON.stringify(toColumns(withTraits(0)).data).length;

  test('refuse data of 256 KB or more, and accept just under', async () => {
    const ana = createFakeCharacterStore().as('ana');
    expect(await ana.create(withTraits(262144 - overhead), 'srd-5.2')).toStrictEqual({
      ok: false,
      error: 'invalid',
    });
    expect(await ana.create(withTraits(262143 - overhead), 'srd-5.2')).toHaveProperty('ok', true);
  });

  test('refuse data that grows past the limit on update', async () => {
    const ana = createFakeCharacterStore().as('ana');
    const created = await ana.create(character(1), 'srd-5.2');
    const version = created.ok ? created.value.updatedAt : '';
    expect(await ana.update(withTraits(262144), version)).toStrictEqual({
      ok: false,
      error: 'invalid',
    });
  });

  test('count bytes, not characters', async () => {
    const ana = createFakeCharacterStore().as('ana');
    const wide = withTraits(Math.ceil((262144 - overhead) / 2));
    const wideChars = { ...wide, personality: { ...wide.personality, traits: 'ñ'.repeat(131072) } };
    expect(await ana.create(wideChars as never, 'srd-5.2')).toStrictEqual({
      ok: false,
      error: 'invalid',
    });
  });
});
