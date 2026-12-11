import type { Character } from '../../../domain/character/Character';
import type { CharacterRepository } from '../CharacterRepository';
import { characterErrorMessage } from '../messages';
import { tidied } from './edits';

export type SaveOutcome =
  | { readonly kind: 'saved'; readonly character: Character; readonly updatedAt: string }
  | { readonly kind: 'conflict'; readonly message: string }
  | { readonly kind: 'failed'; readonly message: string };

/** Writes the character over the version it was read at; a change made elsewhere meanwhile is a conflict, never overwritten. */
export async function saveCharacter(
  repository: CharacterRepository,
  character: Character,
  expectedUpdatedAt: string,
): Promise<SaveOutcome> {
  const clean = tidied(character);
  const result = await repository.update(clean, expectedUpdatedAt);
  if (result.ok) return { kind: 'saved', character: clean, updatedAt: result.value.updatedAt };
  const message = characterErrorMessage(result.error);
  return result.error === 'conflict' ? { kind: 'conflict', message } : { kind: 'failed', message };
}
