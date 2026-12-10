import { describe, expect, test } from 'vitest';
import type { CharacterRepository } from '../../../src/application/character/CharacterRepository';
import { toColumns } from '../../../src/application/character/characterDto';
import { fighterCharacter, wizardCharacter } from '../../domain/character/creationFixtures';

export type RepositoryFactory = () => { as(userId: string): CharacterRepository };

const ANA = 'ana';
const BEN = 'ben';

const versionOf = (result: { ok: boolean; value?: { updatedAt: string } }): string =>
  result.value?.updatedAt ?? '';

const ok = <T>(value: T) => ({ ok: true, value });
const fail = (error: string) => ({ ok: false, error });

/**
 * What every `CharacterRepository` must do. It runs against the in-memory fake; to run it against a
 * local Supabase (`supabase start`), build a factory that signs in one client per user id with the
 * adapter from `createSupabaseApis` and pass it here.
 */
export function describeCharacterRepository(name: string, makeStore: RepositoryFactory): void {
  describe(`${name} as a character repository`, () => {
    const fighter = fighterCharacter({ id: '11111111-1111-4111-8111-111111111111' });
    const wizard = wizardCharacter({ id: '22222222-2222-4222-8222-222222222222' });

    test('a created character comes back whole with its profile and version', async () => {
      const ana = makeStore().as(ANA);
      const created = await ana.create(fighter, 'srd-5.2');
      expect(created.ok).toBe(true);
      const updatedAt = versionOf(created as never);
      expect(await ana.get(fighter.id)).toStrictEqual(
        ok({ character: fighter, profileId: 'srd-5.2', updatedAt }),
      );
    });

    test('an unknown id is null, not an error', async () => {
      expect(await makeStore().as(ANA).get('33333333-3333-4333-8333-333333333333')).toStrictEqual(
        ok(null),
      );
    });

    test('the list is summaries, the latest change first', async () => {
      const ana = makeStore().as(ANA);
      const first = await ana.create(fighter, 'srd-5.2');
      await ana.create(wizard, 'srd-5.2');
      expect(
        await ana.update({ ...fighter, name: 'Renamed' }, versionOf(first as never)),
      ).toHaveProperty('ok', true);
      const listing = await ana.list();
      expect(listing.ok && listing.value.unreadableIds).toStrictEqual([]);
      expect(
        listing.ok &&
          listing.value.characters.map(({ id, name, classes }) => ({ id, name, classes })),
      ).toStrictEqual([
        { id: fighter.id, name: 'Renamed', classes: [{ classId: 'fighter', level: 1 }] },
        { id: wizard.id, name: wizard.name, classes: [{ classId: 'wizard', level: 1 }] },
      ]);
    });

    test('the export is raw, whole and only the own characters', async () => {
      const store = makeStore();
      const ana = store.as(ANA);
      const created = await ana.create(fighter, 'srd-5.2');
      await store.as(BEN).create(wizard, 'srd-5.2');
      const exported = await ana.exportAll();
      expect(exported).toStrictEqual(
        ok([
          {
            id: fighter.id,
            profileId: 'srd-5.2',
            schemaVersion: 1,
            createdAt: versionOf(created as never),
            updatedAt: versionOf(created as never),
            data: JSON.parse(JSON.stringify(toColumns(fighter).data)),
          },
        ]),
      );
    });

    test('the export keeps the creation time through updates', async () => {
      const ana = makeStore().as(ANA);
      const created = await ana.create(fighter, 'srd-5.2');
      const updated = await ana.update({ ...fighter, xp: 300 }, versionOf(created as never));
      const exported = await ana.exportAll();
      expect(exported.ok && exported.value[0]?.createdAt).toBe(versionOf(created as never));
      expect(exported.ok && exported.value[0]?.updatedAt).toBe(versionOf(updated as never));
    });

    test('an empty library lists nothing', async () => {
      expect(await makeStore().as(ANA).list()).toStrictEqual(
        ok({ characters: [], unreadableIds: [] }),
      );
    });

    test('an update needs the version it started from', async () => {
      const ana = makeStore().as(ANA);
      const created = await ana.create(fighter, 'srd-5.2');
      const v1 = versionOf(created as never);
      const second = await ana.update({ ...fighter, xp: 300 }, v1);
      const v2 = versionOf(second as never);
      expect(v2).not.toBe(v1);
      expect(await ana.update({ ...fighter, xp: 900 }, v1)).toStrictEqual(fail('conflict'));
      const stored = await ana.get(fighter.id);
      expect(stored.ok && stored.value?.character.xp).toBe(300);
      expect(await ana.update({ ...fighter, xp: 900 }, v2)).toHaveProperty('ok', true);
    });

    test('updating what does not exist is not found', async () => {
      expect(await makeStore().as(ANA).update(fighter, 'any')).toStrictEqual(fail('not_found'));
    });

    test('a deleted character is gone and cannot be deleted twice', async () => {
      const ana = makeStore().as(ANA);
      await ana.create(fighter, 'srd-5.2');
      expect(await ana.delete(fighter.id)).toStrictEqual(ok(null));
      expect(await ana.get(fighter.id)).toStrictEqual(ok(null));
      expect(await ana.delete(fighter.id)).toStrictEqual(fail('not_found'));
    });

    test('a retried create of the same character succeeds with the same version', async () => {
      const ana = makeStore().as(ANA);
      const first = await ana.create(fighter, 'srd-5.2');
      expect(await ana.create(fighter, 'srd-5.2')).toStrictEqual(first);
    });

    test('the same id cannot be created again with other contents', async () => {
      const ana = makeStore().as(ANA);
      await ana.create(fighter, 'srd-5.2');
      expect(await ana.create({ ...fighter, name: 'Other' }, 'srd-5.2')).toStrictEqual(
        fail('conflict'),
      );
      expect(await ana.create(fighter, 'other-profile')).toStrictEqual(fail('conflict'));
    });

    test('what is not strictly a character is refused on create and on update', async () => {
      const ana = makeStore().as(ANA);
      const created = await ana.create(fighter, 'srd-5.2');
      const version = versionOf(created as never);
      for (const bad of [
        { ...fighter, extra: 1 },
        { ...fighter, xp: Number.NaN },
      ]) {
        expect(await ana.create({ ...bad, id: wizard.id } as never, 'srd-5.2')).toStrictEqual(
          fail('invalid'),
        );
        expect(await ana.update(bad as never, version)).toStrictEqual(fail('invalid'));
      }
      const stored = await ana.get(fighter.id);
      expect(stored.ok && stored.value?.updatedAt).toBe(version);
    });

    test('a malformed id is null, not found, or invalid on create', async () => {
      const ana = makeStore().as(ANA);
      const malformed = { ...fighter, id: 'not-a-uuid' };
      expect(await ana.get('not-a-uuid')).toStrictEqual(ok(null));
      expect(await ana.update(malformed, 'v')).toStrictEqual(fail('not_found'));
      expect(await ana.delete('not-a-uuid')).toStrictEqual(fail('not_found'));
      expect(await ana.create(malformed, 'srd-5.2')).toStrictEqual(fail('invalid'));
    });

    describe('somebody else', () => {
      test('cannot see, change or delete the character, and learns nothing about it', async () => {
        const store = makeStore();
        const created = await store.as(ANA).create(fighter, 'srd-5.2');
        const version = versionOf(created as never);
        const ben = store.as(BEN);
        expect(await ben.get(fighter.id)).toStrictEqual(ok(null));
        expect(await ben.list()).toStrictEqual(ok({ characters: [], unreadableIds: [] }));
        expect(await ben.update({ ...fighter, name: 'Stolen' }, version)).toStrictEqual(
          fail('not_found'),
        );
        expect(await ben.delete(fighter.id)).toStrictEqual(fail('not_found'));
        const stored = await store.as(ANA).get(fighter.id);
        expect(stored.ok && stored.value?.character.name).toBe(fighter.name);
      });

      test('cannot take over the id of a character that exists', async () => {
        const store = makeStore();
        await store.as(ANA).create(fighter, 'srd-5.2');
        expect(await store.as(BEN).create(fighter, 'srd-5.2')).toStrictEqual(fail('conflict'));
      });
    });
  });
}
