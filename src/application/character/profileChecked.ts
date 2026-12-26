import type { Character } from '../../domain/character/Character';
import { CharacterRulesError } from '../../domain/character/CharacterRulesError';
import { validateCreation } from '../../domain/character/creation';
import { deriveStats } from '../../domain/character/deriveStats';
import { isBlocking } from '../../domain/character/ValidationIssue';
import type { RuleProfile } from '../../domain/rules/RuleProfile';
import type { CharacterRepository, StoredCharacter, StoreResult } from './CharacterRepository';

const INVALID = { ok: false, error: 'invalid' } as const;

/** A layer may have removed what it uses. */
function fitsProfile(character: Character, profile: RuleProfile): boolean {
  try {
    deriveStats(character, profile);
    return true;
  } catch (error) {
    if (error instanceof CharacterRulesError) return false;
    throw error;
  }
}

/**
 * New and changed characters must be valid; one read that no longer fits is an error, not a later
 * crash.
 */
export function withProfileCheck(
  repository: CharacterRepository,
  profile: RuleProfile,
): CharacterRepository {
  const checked = (found: StoreResult<StoredCharacter | null>) =>
    found.ok &&
    found.value !== null &&
    (found.value.profileId !== profile.id || !fitsProfile(found.value.character, profile))
      ? INVALID
      : found;
  return {
    ...repository,

    async get(id) {
      return checked(await repository.get(id));
    },

    async getInParty(id) {
      return checked(await repository.getInParty(id));
    },

    async create(character, profileId) {
      return profileId !== profile.id || validateCreation(character, profile).some(isBlocking)
        ? INVALID
        : repository.create(character, profileId);
    },

    async update(character, expectedUpdatedAt) {
      return fitsProfile(character, profile)
        ? repository.update(character, expectedUpdatedAt)
        : INVALID;
    },
  };
}
