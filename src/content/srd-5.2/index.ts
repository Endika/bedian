import type { Monster, MonsterIndexEntry } from '../../domain/rules/RuleProfile';
import type { ProfileLayer } from '../../domain/rules/resolveProfile';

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
  const index = await import('./monster-index.json');
  return index.default as readonly MonsterIndexEntry[];
}

/**
 * The SRD 5.2 base layer, in Spanish, with all its spells, magic items, poisons, monsters, rules and game tables. The
 * data is imported lazily so it stays out of the initial bundle, the classes, the spells,
 * the magic items, the poisons and the monsters in chunks of their own. It resolves as a base
 * profile on its own. `monsters` is ordered by challenge rating band and then by id, not by id
 * alone: use the monster index for a list by id.
 */
export async function loadSrdLayer(): Promise<ProfileLayer> {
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
    poisons,
    terms,
    rules,
    gameTables,
    effects,
    ...monsterFiles
  ] = await Promise.all([
    import('./profile.json'),
    import('./xp.json'),
    import('./equipment.json'),
    import('./abilities.json'),
    import('./skills.json'),
    import('./languages.json'),
    import('./currencies.json'),
    import('./species.json'),
    import('./backgrounds.json'),
    import('./classes.json'),
    import('./feats.json'),
    import('./spells.json'),
    import('./magic-items.json'),
    import('./poisons.json'),
    import('./terms.json'),
    import('./rules.json'),
    import('./game-tables.json'),
    import('./effects.json'),
    import('./monsters-1.json'),
    import('./monsters-2.json'),
    import('./monsters-3.json'),
    import('./monsters-4.json'),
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
    ...part<'magicItems' | 'magicItemCategories' | 'magicItemRarities'>(magicItems),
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
