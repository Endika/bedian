import { describe, expect, test } from 'vitest';
import { characterErrorMessage } from '../../../../src/application/character/messages';
import { renamed } from '../../../../src/application/character/sheet/edits';
import { saveCharacter } from '../../../../src/application/character/sheet/save';
import { fighterAt } from '../../../domain/character/levelUpFixtures';
import { createFakeCharacterStore } from '../../../fakes/fakeCharacters';

const ID = '3b241101-e2bb-4255-8caf-4136c566a962';
const character = fighterAt(1, 0, { id: ID });

async function stored() {
  const repository = createFakeCharacterStore().as('ana');
  const created = await repository.create(character, 'srd-5.2');
  return { repository, updatedAt: created.ok ? created.value.updatedAt : '' };
}

describe('saveCharacter', () => {
  test('writes the tidied character and gives the new version', async () => {
    const { repository, updatedAt } = await stored();
    const outcome = await saveCharacter(repository, renamed(character, '  Zoe '), updatedAt);
    expect(outcome.kind).toBe('saved');
    const read = await repository.get(ID);
    expect(read.ok && read.value?.character.name).toBe('Zoe');
    expect(outcome).toStrictEqual({
      kind: 'saved',
      character: renamed(character, 'Zoe'),
      updatedAt: read.ok && read.value ? read.value.updatedAt : '',
    });
  });

  test('a change made elsewhere meanwhile is a conflict', async () => {
    const { repository } = await stored();
    expect(await saveCharacter(repository, character, '2000-01-01T00:00:00.000Z')).toStrictEqual({
      kind: 'conflict',
      message: characterErrorMessage('conflict'),
    });
  });

  test('any other refusal is a failure with its own message', async () => {
    const { repository, updatedAt } = await stored();
    expect(
      await saveCharacter(repository, { ...character, id: 'not-an-id' }, updatedAt),
    ).toStrictEqual({ kind: 'failed', message: characterErrorMessage('not_found') });
  });
});
