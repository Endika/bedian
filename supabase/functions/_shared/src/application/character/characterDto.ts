// Generated from src/application/character/characterDto.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  CHARACTER_SCHEMA_VERSION,
  type Character,
  type CharacterCreation,
  type FeatChoices,
} from '../../domain/character/Character.ts';
import type { AbilityId } from '../../domain/rules/RuleProfile.ts';
import {
  boolean,
  dictionary,
  integer,
  list,
  literal,
  nullable,
  type Parser,
  partial,
  readOrNull,
  shape,
  string,
  tagged,
  withOptional,
} from '../../domain/shared/schema.ts';
import type { CharacterSummary, StoredCharacter } from './CharacterRepository.ts';
import { parseHomebrewItem } from './homebrewDto.ts';

/** What is stored in the `data` column: the character without the id and the schema version, which have columns. */
export type CharacterData = Omit<Character, 'id' | 'schemaVersion'>;

/** A row as the store keeps it, before anything is read from `data`. */
export type CharacterRecord = {
  id: string;
  profileId: string;
  schemaVersion: number;
  data: unknown;
  updatedAt: string;
};

const ABILITIES: readonly AbilityId[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

const strings = list(string);
const ability = literal(...ABILITIES);

const featChoices: Parser<FeatChoices> = tagged<FeatChoices>('kind', {
  spells: shape({
    kind: literal('spells'),
    listClassId: string,
    abilityId: ability,
    cantripIds: strings,
    spellIds: strings,
  }),
  proficiencies: shape({
    kind: literal('proficiencies'),
    skillIds: strings,
    toolIds: strings,
  }),
});

const creation: Parser<CharacterCreation> = shape({
  abilityScoreMethod: tagged<CharacterCreation['abilityScoreMethod']>('kind', {
    'standard-array': shape({ kind: literal('standard-array') }),
    'point-buy': shape({ kind: literal('point-buy') }),
    rolled: shape({ kind: literal('rolled'), dice: list(list(integer)) }),
  }),
  startingEquipment: shape({ classPackageId: string, backgroundPackageId: string }),
  purchases: list(shape({ itemId: string, quantity: integer })),
});

const abilityIncreases = partial(ABILITIES, integer);

const parseCharacterDataV1: Parser<CharacterData> = withOptional(
  shape({
    name: string,
    grammaticalGender: literal('feminine', 'masculine', 'neutral'),
    speciesId: string,
    speciesChoices: dictionary(string),
    speciesSpellcastingAbility: nullable(ability),
    backgroundId: string,
    alignmentId: nullable(string),
    classes: list(
      shape({
        classId: string,
        subclassId: nullable(string),
        level: integer,
        hitPointRolls: list(integer),
      }),
    ),
    baseAbilityScores: shape({
      str: integer,
      dex: integer,
      con: integer,
      int: integer,
      wis: integer,
      cha: integer,
    }),
    backgroundAbilityIncreases: abilityIncreases,
    classFeatureChoices: dictionary(dictionary(strings)),
    weaponMasteryIds: dictionary(strings),
    feats: list(
      shape({
        featId: string,
        source: shape({ kind: literal('class'), classId: string, level: integer }),
        choices: nullable(featChoices),
        abilityIncreases,
      }),
    ),
    originFeats: shape({ background: nullable(featChoices), species: nullable(featChoices) }),
    proficiencies: shape({
      skillIds: strings,
      expertiseSkillIds: strings,
      toolIds: strings,
      backgroundToolId: nullable(string),
      languageIds: strings,
      weaponIds: strings,
    }),
    equipment: list(shape({ itemId: string, quantity: integer, equipped: boolean })),
    coins: dictionary(integer),
    spells: shape({
      byClass: dictionary(
        shape({ cantripIds: strings, preparedIds: strings, spellbookIds: strings }),
      ),
      bonusCantripIds: dictionary(strings),
    }),
    hitPoints: shape({ current: integer, temporary: integer }),
    xp: integer,
    personality: nullable(
      shape({
        traits: string,
        ideals: string,
        bonds: string,
        flaws: string,
        relationships: string,
      }),
    ),
    notes: string,
    creation,
  }),
  {
    homebrew: list(parseHomebrewItem),
    keepsakes: list(shape({ name: string, quantity: integer })),
    spentSlots: dictionary(integer),
  },
);

/**
 * The stored data of a schema version, in the shape of the current one; null when it cannot be read.
 * A new version of the character adds its case here, upgrading what the older cases read.
 */
export function migrateCharacterData(raw: unknown, schemaVersion: number): CharacterData | null {
  switch (schemaVersion) {
    case 1:
      // Characters saved before the notes existed have none.
      return readOrNull((value) => parseCharacterDataV1({ notes: '', ...(value as object) }), raw);
    default:
      return null;
  }
}

/** The columns of a character that change: the id, the schema version and the data. */
export function toColumns(
  character: Character,
): Pick<CharacterRecord, 'id' | 'schemaVersion' | 'data'> {
  const { id, schemaVersion, ...data } = character;
  return { id, schemaVersion, data };
}

/**
 * The columns to write for a character, or null when what would be stored is not a character of its
 * schema version. The data is what JSON will carry (so NaN or undefined cannot slip in) and is
 * read back with the strict parser: extra or missing fields are refused, not stored.
 */
export function toValidColumns(
  character: Character,
): Pick<CharacterRecord, 'id' | 'schemaVersion' | 'data'> | null {
  const { id, schemaVersion, data } = toColumns(character);
  const checked = migrateCharacterData(JSON.parse(JSON.stringify(data)), schemaVersion);
  return checked === null ? null : { id, schemaVersion, data: checked };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether the text can be the id of a character; anything else cannot exist, so it is never asked of the store. */
export const isCharacterId = (id: string): boolean => UUID.test(id);

/** Whether two values read from JSON are the same, whatever the order of the keys (jsonb reorders them). */
export function sameJson(a: unknown, b: unknown): boolean {
  if (Array.isArray(a)) {
    return Array.isArray(b) && a.length === b.length && a.every((item, i) => sameJson(item, b[i]));
  }
  if (typeof a === 'object' && a !== null) {
    if (typeof b !== 'object' || b === null || Array.isArray(b)) return false;
    const keys = Object.keys(a);
    return (
      keys.length === Object.keys(b).length &&
      keys.every(
        (key) =>
          Object.hasOwn(b, key) &&
          sameJson((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
      )
    );
  }
  return a === b;
}

/** The character of a record, or null when its data does not fit its schema version. */
export function fromRecord(record: CharacterRecord): StoredCharacter | null {
  const data = migrateCharacterData(record.data, record.schemaVersion);
  return data === null
    ? null
    : {
        character: { id: record.id, schemaVersion: CHARACTER_SCHEMA_VERSION, ...data },
        profileId: record.profileId,
        updatedAt: record.updatedAt,
      };
}

export function summarize(
  { character, profileId, updatedAt }: StoredCharacter,
  portraitAssetId: string | null,
): CharacterSummary {
  return {
    id: character.id,
    name: character.name,
    profileId,
    classes: character.classes.map(({ classId, level }) => ({ classId, level })),
    speciesId: character.speciesId,
    backgroundId: character.backgroundId,
    grammaticalGender: character.grammaticalGender,
    updatedAt,
    portraitAssetId,
  };
}
