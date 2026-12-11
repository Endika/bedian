import { screen } from '@testing-library/preact';
import type { Services } from '../../../../src/application/services';
import type { Character } from '../../../../src/domain/character/Character';
import { fighterAt, wizardAt } from '../../../domain/character/levelUpFixtures';
import { createFakeAuth } from '../../../fakes/fakeAuth';
import { createFakeCharacterStore, type FakeCharacterStore } from '../../../fakes/fakeCharacters';
import { renderApp } from '../../renderApp';

export const USER = 'user-ana@example.com';
export const FIGHTER_ID = '3b241101-e2bb-4255-8caf-4136c566a962';
export const WIZARD_ID = '9d6c1d0e-5c60-4c6c-9f07-2f3a4a8a0a11';
export const OTHER_ID = 'c3a1b7e4-1c2d-4e5f-8a9b-0c1d2e3f4a5b';

export const fighter = (xp = 0, overrides: Partial<Character> = {}): Character =>
  fighterAt(1, xp, { id: FIGHTER_ID, ...overrides });

export const wizard = (xp = 0, overrides: Partial<Character> = {}): Character =>
  wizardAt(1, xp, { id: WIZARD_ID, name: 'Merel', grammaticalGender: 'neutral', ...overrides });

export async function signedIn() {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  return auth;
}

interface Opened {
  readonly store: FakeCharacterStore;
  readonly repository: Services['characters'];
}

/** Stores the characters for the signed in person and renders the app at the path. */
export async function openAt(
  path: string,
  characters: readonly Character[],
  setup: Parameters<typeof renderApp>[1] = {},
): Promise<Opened & ReturnType<typeof renderApp>> {
  const store = createFakeCharacterStore();
  const repository = setup.characters ?? store.as(USER);
  for (const character of characters) {
    await store.as(USER).create(character, 'srd-5.2');
  }
  const auth = setup.auth ?? (await signedIn());
  const rendered = renderApp(`/bedian${path}`, { ...setup, auth, characters: repository });
  return { store, repository, ...rendered };
}

export const openSheet = async (
  character: Character,
  setup: Parameters<typeof renderApp>[1] = {},
) => {
  const opened = await openAt(`/personajes/${character.id}`, [character], setup);
  await screen.findByRole('heading', { level: 1, name: character.name });
  return opened;
};
