// Generated from src/application/character/CharacterRepository.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character, GrammaticalGender } from '../../domain/character/Character.ts';

/** At most this many characters per person; the database enforces the same figure. */
export const CHARACTER_LIMIT = 200;

export type CharacterStoreError =
  | 'not_found'
  | 'conflict'
  | 'too_many'
  | 'invalid'
  | 'network'
  | 'unknown';

export type StoreResult<T> = { ok: true; value: T } | { ok: false; error: CharacterStoreError };

export type CharacterSummary = {
  id: string;
  name: string;
  profileId: string;
  classes: readonly { classId: string; level: number }[];
  speciesId: string;
  backgroundId: string;
  grammaticalGender: GrammaticalGender;
  updatedAt: string;
};

/** What the person owns. A record that cannot be read any more is listed by id, never dropped silently. */
export type CharacterListing = {
  characters: readonly CharacterSummary[];
  unreadableIds: readonly string[];
};

/** `updatedAt` is the version of the stored character: a change must name the one it started from. */
export type StoredCharacter = { character: Character; profileId: string; updatedAt: string };

/** A stored character as it is, with its data unread: for the export of the person's data, which must not drop what cannot be read. */
export type ExportedCharacter = {
  id: string;
  profileId: string;
  schemaVersion: number;
  createdAt: string;
  updatedAt: string;
  data: unknown;
};

export type Saved = { updatedAt: string };

/**
 * The characters of the signed in person. What belongs to someone else is invisible: asking for it
 * gives the same answer as asking for something that does not exist.
 */
export type CharacterRepository = {
  list(): Promise<StoreResult<CharacterListing>>;
  /** Every character of the person, raw, the unreadable ones included. */
  exportAll(): Promise<StoreResult<readonly ExportedCharacter[]>>;
  /** Null when there is no such character for this person. */
  get(id: string): Promise<StoreResult<StoredCharacter | null>>;
  /**
   * A character cast at a table the person runs, read without owning it; null when there is none such
   * for them. It is for reading: the character is not theirs to change.
   */
  getInParty(id: string): Promise<StoreResult<StoredCharacter | null>>;
  create(character: Character, profileId: string): Promise<StoreResult<Saved>>;
  /** Conflict when the stored character is no longer the version `expectedUpdatedAt`. */
  update(character: Character, expectedUpdatedAt: string): Promise<StoreResult<Saved>>;
  delete(id: string): Promise<StoreResult<null>>;
};
