import { describe, expect, test } from 'vitest';
import { withProfileCheck } from '../../../src/application/character/profileChecked';
import { loadSrdLayer } from '../../../src/content/srd-5.2';
import type { RuleProfile } from '../../../src/domain/rules/RuleProfile';
import { resolveProfile } from '../../../src/domain/rules/resolveProfile';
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

  test('refuses a profile id that is not the one it checks with', async () => {
    const { repository } = setup();
    expect(await repository.create(fighterCharacter({ id: ID }), 'house')).toStrictEqual(INVALID);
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
});

test('a bug in the mechanics is not taken for a bad character', async () => {
  const { repository } = setup({ ...profile, mechanicsId: 'nonexistent' });
  await expect(repository.update(fighterCharacter({ id: ID }), 'v')).rejects.toThrow(
    'The profile uses unknown mechanics',
  );
});
