// Generated from src/application/character/CharacterRepository.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character, GrammaticalGender } from '../../domain/character/Character.ts';

/** Per person; the database enforces the same figure. */
export const CHARACTER_LIMIT = 200;

export type CharacterStoreError =
  'not_found' | 'conflict' | 'too_many' | 'invalid' | 'network' | 'unknown';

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
  portraitAssetId: string | null;
};

/** An unreadable record is listed by id, never dropped silently. */
export type CharacterListing = {
  characters: readonly CharacterSummary[];
  unreadableIds: readonly string[];
};

/** The stored version: a change must name the one it started from. */
export type StoredCharacter = { character: Character; profileId: string; updatedAt: string };

/** Data unread: the export must not drop what cannot be read. */
export type ExportedCharacter = {
  id: string;
  profileId: string;
  schemaVersion: number;
  createdAt: string;
  updatedAt: string;
  data: unknown;
};

export type Saved = { updatedAt: string };

/** Someone else's character answers the same as a missing one. */
export type CharacterRepository = {
  list(): Promise<StoreResult<CharacterListing>>;
  exportAll(): Promise<StoreResult<readonly ExportedCharacter[]>>;
  /** Null when there is none for this person. */
  get(id: string): Promise<StoreResult<StoredCharacter | null>>;
  /** Cast at a table the person runs; read only. */
  getInParty(id: string): Promise<StoreResult<StoredCharacter | null>>;
  /** Readable by its owner and the game master of a table it sits at; null for anyone else. */
  portrait(id: string): Promise<StoreResult<string | null>>;
  /**
   * `assetId` must be a confirmed portrait of the person; null removes it. Owner or table game
   * master, else not found. The sheet is untouched, so an open one still saves.
   */
  setPortrait(id: string, assetId: string | null): Promise<StoreResult<null>>;
  create(character: Character, profileId: string): Promise<StoreResult<Saved>>;
  /** Conflict when the stored version is not `expectedUpdatedAt`. */
  update(character: Character, expectedUpdatedAt: string): Promise<StoreResult<Saved>>;
  delete(id: string): Promise<StoreResult<null>>;
};
