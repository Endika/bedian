import { describe, expect, test } from 'vitest';
import { withProfileCheck } from '../../../src/application/character/profileChecked';
import { loadSrdLayer } from '../../../src/content/srd-5.2';
import type { RuleProfile } from '../../../src/domain/rules/RuleProfile';
import { resolveProfile } from '../../../src/domain/rules/resolveProfile';
import { classLevels } from '../../domain/character/characterFixtures';
import { fighterCharacter } from '../../domain/character/creationFixtures';
import { createFakeCharacterStore } from '../../fakes/fakeCharacters';

const profile = resolveProfile([await loadSrdLayer()]);
const ID = '11111111-1111-4111-8111-111111111111';
const INVALID = { ok: false, error: 'invalid' };

function setup(checked: RuleProfile = profile) {
  const store = createFakeCharacterStore();
  const raw = store.as('ana');
  return { store, raw, repository: withProfileCheck(raw, checked) };
}

describe('create', () => {
  test('stores a valid new character', async () => {
    const { repository, raw } = setup();
    const fighter = fighterCharacter({ id: ID });
    expect(await repository.create(fighter, 'srd-5.2')).toHaveProperty('ok', true);
    const stored = await raw.get(ID);
    expect(stored.ok && stored.value?.character).toStrictEqual(fighter);
  });

  test('refuses a character the creation rules reject, without storing it', async () => {
    const { repository, raw } = setup();
    const thirdLevel = fighterCharacter({ id: ID, classes: [classLevels('fighter', 3)] });
    expect(await repository.create(thirdLevel, 'srd-5.2')).toStrictEqual(INVALID);
    expect(await raw.get(ID)).toStrictEqual({ ok: true, value: null });
  });

  test('refuses a character that uses what the profile lacks', async () => {
    const { repository } = setup();
    expect(
      await repository.create(
        fighterCharacter({ id: ID, speciesId: 'gnome-of-the-moon' }),
        'srd-5.2',
      ),
    ).toStrictEqual(INVALID);
  });

  test('refuses a profile id that is not the one it checks with', async () => {
    const { repository } = setup();
    expect(await repository.create(fighterCharacter({ id: ID }), 'house')).toStrictEqual(INVALID);
  });

  test('passes on what the store says', async () => {
    const { repository } = setup();
    await repository.create(fighterCharacter({ id: ID }), 'srd-5.2');
    expect(
      await repository.create(fighterCharacter({ id: ID, name: 'Other' }), 'srd-5.2'),
    ).toStrictEqual({
      ok: false,
      error: 'conflict',
    });
  });
});

describe('update', () => {
  test('stores a change the profile can still work out', async () => {
    const { repository } = setup();
    const fighter = fighterCharacter({ id: ID });
    const created = await repository.create(fighter, 'srd-5.2');
    const version = created.ok ? created.value.updatedAt : '';
    expect(await repository.update({ ...fighter, xp: 300 }, version)).toHaveProperty('ok', true);
  });

  test('refuses a change the profile cannot work out', async () => {
    const { repository, raw } = setup();
    const fighter = fighterCharacter({ id: ID });
    const created = await repository.create(fighter, 'srd-5.2');
    const version = created.ok ? created.value.updatedAt : '';
    expect(await repository.update({ ...fighter, backgroundId: 'nobody' }, version)).toStrictEqual(
      INVALID,
    );
    const stored = await raw.get(ID);
    expect(stored.ok && stored.value?.updatedAt).toBe(version);
  });
});

describe('get', () => {
  test('returns a character that fits, or none', async () => {
    const { repository } = setup();
    const fighter = fighterCharacter({ id: ID });
    await repository.create(fighter, 'srd-5.2');
    const found = await repository.get(ID);
    expect(found.ok && found.value?.character).toStrictEqual(fighter);
    expect(await repository.get('22222222-2222-4222-8222-222222222222')).toStrictEqual({
      ok: true,
      value: null,
    });
  });

  test('is an error, not a crash, when a layer removed what the character uses', async () => {
    const { raw } = setup();
    await raw.create(fighterCharacter({ id: ID }), 'srd-5.2');
    const withoutHuman = resolveProfile([
      await loadSrdLayer(),
      { species: [{ id: 'human', remove: true }] },
    ]);
    expect(await withProfileCheck(raw, withoutHuman).get(ID)).toStrictEqual(INVALID);
  });

  test('is an error when the character was made for another profile', async () => {
    const { raw } = setup();
    await raw.create(fighterCharacter({ id: ID }), 'house');
    expect(await withProfileCheck(raw, profile).get(ID)).toStrictEqual(INVALID);
  });

  test('passes on the errors of the store', async () => {
    const failing = createFakeCharacterStore({ failWith: 'network' }).as('ana');
    expect(await withProfileCheck(failing, profile).get(ID)).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

describe('getInParty', () => {
  test('returns a character that fits, as it is for the table that casts it, or none', async () => {
    const { repository, store } = setup();
    const fighter = fighterCharacter({ id: ID });
    await repository.create(fighter, 'srd-5.2');
    const found = await withProfileCheck(store.as('gm'), profile).getInParty(ID);
    expect(found.ok && found.value?.character).toStrictEqual(fighter);
    expect(await repository.getInParty('22222222-2222-4222-8222-222222222222')).toStrictEqual({
      ok: true,
      value: null,
    });
  });

  test('is an error when the character was made for another profile or no longer fits', async () => {
    const { raw } = setup();
    await raw.create(fighterCharacter({ id: ID }), 'house');
    expect(await withProfileCheck(raw, profile).getInParty(ID)).toStrictEqual(INVALID);
    const { raw: other } = setup();
    await other.create(fighterCharacter({ id: ID }), 'srd-5.2');
    const withoutHuman = resolveProfile([
      await loadSrdLayer(),
      { species: [{ id: 'human', remove: true }] },
    ]);
    expect(await withProfileCheck(other, withoutHuman).getInParty(ID)).toStrictEqual(INVALID);
  });

  test('passes on the errors of the store', async () => {
    const failing = createFakeCharacterStore({ failWith: 'network' }).as('ana');
    expect(await withProfileCheck(failing, profile).getInParty(ID)).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

test('list and delete go straight to the store', async () => {
  const { repository } = setup();
  await repository.create(fighterCharacter({ id: ID }), 'srd-5.2');
  const listing = await repository.list();
  expect(listing.ok && listing.value.characters.map(({ id }) => id)).toStrictEqual([ID]);
  expect(await repository.delete(ID)).toStrictEqual({ ok: true, value: null });
});

test('a bug in the mechanics is not taken for a bad character', async () => {
  const { repository } = setup({ ...profile, mechanicsId: 'nonexistent' });
  await expect(repository.update(fighterCharacter({ id: ID }), 'v')).rejects.toThrow(
    'The profile uses unknown mechanics',
  );
});
