// Generated from src/content/srd-5.2/index.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Monster, MonsterIndexEntry } from '../../domain/rules/RuleProfile.ts';
import type { ProfileLayer } from '../../domain/rules/resolveProfile.ts';

type Json = { readonly default: unknown };

const part = <K extends keyof ProfileLayer>(module: Json): Pick<ProfileLayer, K> =>
  module.default as Pick<ProfileLayer, K>;

const collection = <K extends keyof ProfileLayer>(key: K, module: Json): Pick<ProfileLayer, K> =>
  ({ [key]: module.default }) as Pick<ProfileLayer, K>;

/**
 * The monsters of the SRD, light: what a list shows (name, challenge rating, type and size),
 * without the stat blocks. It loads lazily and is small enough to search on the client.
 */
export async function loadMonsterIndex(): Promise<readonly MonsterIndexEntry[]> {
  // Stryker disable next-line ObjectLiteral,StringLiteral: equivalent under Vitest, see loadSrdLayer
  const index = await import('./monster-index.json', { with: { type: 'json' } });
  return index.default as readonly MonsterIndexEntry[];
}

const NO_POISONS: Json = { default: { poisons: [], poisonTypes: [] } };
const NO_MAGIC_ITEMS: Json = { default: { magicItems: [] } };
const NO_RULES: Json = { default: { ruleEntries: [], ruleSections: [] } };

export interface SrdLayerOptions {
  /** Leaves out what making a character never reads (monsters, poisons, magic items and the rules glossary), so those chunks are not downloaded. */
  readonly creationOnly?: boolean;
}

/**
 * The SRD 5.2 base layer, in Spanish, with all its spells, magic items, poisons, monsters, rules and game tables. The
 * data is imported lazily so it stays out of the initial bundle, the classes, the spells,
 * the magic items, the poisons and the monsters in chunks of their own. It resolves as a base
 * profile on its own. `monsters` is ordered by challenge rating band and then by id, not by id
 * alone: use the monster index for a list by id.
 */
export async function loadSrdLayer({
  creationOnly = false,
}: SrdLayerOptions = {}): Promise<ProfileLayer> {
  const [
    profile,
    xp,
    equipment,
    abilities,
    skills,
    languages,
    currencies,
    species,
    backgrounds,
    classes,
    feats,
    spells,
    magicItems,
    magicItemTables,
    poisons,
    terms,
    rules,
    gameTables,
    effects,
    ...monsterFiles
  ] = await Promise.all([
    // Stryker disable ObjectLiteral,StringLiteral: equivalent under Vitest, as Vite reads JSON whatever the attributes say; Deno requires them, which supabase/functions/_tests checks in CI
    import('./profile.json', { with: { type: 'json' } }),
    import('./xp.json', { with: { type: 'json' } }),
    import('./equipment.json', { with: { type: 'json' } }),
    import('./abilities.json', { with: { type: 'json' } }),
    import('./skills.json', { with: { type: 'json' } }),
    import('./languages.json', { with: { type: 'json' } }),
    import('./currencies.json', { with: { type: 'json' } }),
    import('./species.json', { with: { type: 'json' } }),
    import('./backgrounds.json', { with: { type: 'json' } }),
    import('./classes.json', { with: { type: 'json' } }),
    import('./feats.json', { with: { type: 'json' } }),
    import('./spells.json', { with: { type: 'json' } }),
    creationOnly ? NO_MAGIC_ITEMS : import('./magic-items.json', { with: { type: 'json' } }),
    import('./magic-item-tables.json', { with: { type: 'json' } }),
    creationOnly ? NO_POISONS : import('./poisons.json', { with: { type: 'json' } }),
    import('./terms.json', { with: { type: 'json' } }),
    creationOnly ? NO_RULES : import('./rules.json', { with: { type: 'json' } }),
    import('./game-tables.json', { with: { type: 'json' } }),
    import('./effects.json', { with: { type: 'json' } }),
    ...(creationOnly
      ? []
      : [
          import('./monsters-1.json', { with: { type: 'json' } }),
          import('./monsters-2.json', { with: { type: 'json' } }),
          import('./monsters-3.json', { with: { type: 'json' } }),
          import('./monsters-4.json', { with: { type: 'json' } }),
        ]),
    // Stryker restore ObjectLiteral,StringLiteral
  ]);
  return {
    ...part<'id' | 'name' | 'mechanicsId' | 'baseCurrencyId' | 'maxLevel'>(profile),
    ...part<'xpByLevel' | 'proficiencyBonusByLevel'>(xp),
    ...part<
      'items' | 'itemCategories' | 'weapons' | 'armors' | 'weaponProperties' | 'weaponMasteries'
    >(equipment),
    ...collection('abilities', abilities),
    ...collection('skills', skills),
    ...collection('languages', languages),
    ...collection('currencies', currencies),
    ...collection('species', species),
    ...collection('backgrounds', backgrounds),
    ...collection('classes', classes),
    ...collection('feats', feats),
    ...collection('effects', effects),
    ...part<'spells' | 'spellSchools'>(spells),
    ...part<'magicItems'>(magicItems),
    ...part<'magicItemCategories' | 'magicItemRarities'>(magicItemTables),
    ...part<'poisons' | 'poisonTypes'>(poisons),
    ...part<
      'damageTypes' | 'conditions' | 'creatureTypes' | 'creatureSizes' | 'speedModes' | 'senses'
    >(terms),
    ...part<'ruleEntries' | 'ruleSections'>(rules),
    ...part<
      | 'abilityScoreGeneration'
      | 'languageTables'
      | 'levelAdvancement'
      | 'startingAtHigherLevels'
      | 'multiclassing'
      | 'travel'
      | 'encounterXpBudget'
      | 'abbreviations'
      | 'trinkets'
      | 'alignments'
      | 'traps'
    >(gameTables),
    monsters: monsterFiles.flatMap((file) => file.default as Monster[]),
  };
}
