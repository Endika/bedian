// Generated from src/domain/rules/resolveProfile.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { assertGameTables } from './assertGameTables.ts';
import { assertLengths } from './assertLengths.ts';
import { assertReferences } from './assertReferences.ts';
import { ProfileError } from './ProfileError.ts';
import type { ProfileCollections, ProfileScalars, RuleProfile } from './RuleProfile.ts';

interface RemoveOperation {
  readonly id: string;
  readonly remove: true;
}

function isRemoval(operation: {
  readonly id: string;
  readonly remove?: boolean;
}): operation is RemoveOperation {
  return operation.remove === true;
}

type CollectionOperation<T extends { readonly id: string }> = T | RemoveOperation;

/**
 * A partial profile. Scalar fields replace the lower value. Each collection
 * is a list of operations applied in order: an item with a new id is added,
 * an item with an existing id replaces the whole existing item (no field-level
 * merge), and `{ id, remove: true }` removes it. Within one layer an id may be
 * defined only once (remove then add is allowed).
 */
export type ProfileLayer = Partial<ProfileScalars> & {
  readonly [K in keyof ProfileCollections]?: readonly CollectionOperation<
    ProfileCollections[K][number]
  >[];
};

const SCALAR_KEYS = Object.keys({
  id: 0,
  name: 0,
  mechanicsId: 0,
  baseCurrencyId: 0,
  maxLevel: 0,
  xpByLevel: 0,
  proficiencyBonusByLevel: 0,
  abilityScoreGeneration: 0,
  languageTables: 0,
  levelAdvancement: 0,
  startingAtHigherLevels: 0,
  multiclassing: 0,
  travel: 0,
  encounterXpBudget: 0,
} satisfies Record<keyof ProfileScalars, 0>) as (keyof ProfileScalars)[];

const COLLECTION_KEYS = Object.keys({
  abilities: 0,
  skills: 0,
  languages: 0,
  species: 0,
  backgrounds: 0,
  classes: 0,
  feats: 0,
  spells: 0,
  spellSchools: 0,
  magicItems: 0,
  magicItemCategories: 0,
  magicItemRarities: 0,
  poisons: 0,
  poisonTypes: 0,
  damageTypes: 0,
  conditions: 0,
  ruleEntries: 0,
  ruleSections: 0,
  creatureTypes: 0,
  creatureSizes: 0,
  speedModes: 0,
  senses: 0,
  monsters: 0,
  weapons: 0,
  armors: 0,
  items: 0,
  itemCategories: 0,
  weaponProperties: 0,
  weaponMasteries: 0,
  currencies: 0,
  abbreviations: 0,
  trinkets: 0,
  alignments: 0,
  traps: 0,
  effects: 0,
} satisfies Record<keyof ProfileCollections, 0>) as (keyof ProfileCollections)[];

type Entries = Map<string, { readonly id: string }>;

function applyOperations(
  entries: Entries,
  operations: readonly CollectionOperation<{ readonly id: string }>[],
  where: string,
): void {
  const defined = new Set<string>();
  for (const operation of operations) {
    if (isRemoval(operation)) {
      if (!entries.delete(operation.id)) {
        throw new ProfileError(`${where} removes unknown id "${operation.id}"`);
      }
      defined.delete(operation.id);
    } else {
      if (defined.has(operation.id)) {
        throw new ProfileError(`${where} defines id "${operation.id}" twice`);
      }
      defined.add(operation.id);
      entries.set(operation.id, operation);
    }
  }
}

function assertBaseComplete(base: ProfileLayer): void {
  for (const key of [...SCALAR_KEYS, ...COLLECTION_KEYS]) {
    if (base[key] === undefined) {
      throw new ProfileError(`The base layer is incomplete: missing "${key}"`);
    }
  }
}

/**
 * Merges profile layers, lowest first. The first layer must be a complete
 * profile; later layers override it. Inputs are never mutated.
 */
export function resolveProfile(layers: readonly ProfileLayer[]): RuleProfile {
  const [base] = layers;
  if (base === undefined) {
    throw new ProfileError('At least one layer (the base profile) is required');
  }
  assertBaseComplete(base);

  const scalars: Record<string, unknown> = {};
  const collections = Object.fromEntries(
    COLLECTION_KEYS.map((key): [string, Entries] => [key, new Map()]),
  );
  for (const [index, layer] of layers.entries()) {
    for (const key of SCALAR_KEYS) {
      if (layer[key] !== undefined) {
        scalars[key] = layer[key];
      }
    }
    for (const key of COLLECTION_KEYS) {
      const operations = layer[key];
      if (operations !== undefined) {
        applyOperations(collections[key] as Entries, operations, `layers[${index}] (${key})`);
      }
    }
  }

  const profile = {
    ...scalars,
    ...Object.fromEntries(
      Object.entries(collections).map(([key, map]) => [key, [...map.values()]]),
    ),
  } as unknown as RuleProfile;
  assertLengths(profile);
  if (!profile.currencies.some(({ id }) => id === profile.baseCurrencyId)) {
    throw new ProfileError(`baseCurrencyId "${profile.baseCurrencyId}" is not a known currency`);
  }
  assertReferences(profile);
  assertGameTables(profile);
  return profile;
}
