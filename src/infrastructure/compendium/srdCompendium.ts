import type {
  ClassBook,
  CompendiumCounts,
  CompendiumRepository,
  EquipmentBook,
  Lookups,
  MagicItemBook,
  MonsterBook,
  RuleBook,
  SpellBook,
  Terms,
} from '../../application/compendium/CompendiumRepository';
import { required } from '../../application/compendium/required';
import { SPELLCASTING_CLASSES } from '../../application/compendium/spellcastingClasses';
import { loadMonsterIndex } from '../../content/srd-5.2';
import { MONSTER_FILE_LIMITS } from '../../content/srd-5.2/mapping/monsters';
import type {
  Background,
  Feat,
  Monster,
  MonsterIndexEntry,
  Species,
} from '../../domain/rules/RuleProfile';

type Module = { readonly default: unknown };
type Source = () => Promise<Module>;

export interface SrdSources {
  readonly abilities: Source;
  readonly skills: Source;
  readonly languages: Source;
  readonly terms: Source;
  readonly spells: Source;
  readonly monsterIndex: () => Promise<readonly MonsterIndexEntry[]>;
  /** The stat blocks in chunks by challenge rating, from the lowest to the highest. */
  readonly monsterChunks: readonly [Source, Source, Source, Source];
  readonly magicItems: Source;
  readonly magicItemTables: Source;
  readonly equipment: Source;
  readonly poisons: Source;
  readonly currencies: Source;
  readonly classes: Source;
  readonly xp: Source;
  readonly species: Source;
  readonly backgrounds: Source;
  readonly feats: Source;
  readonly rules: Source;
}

export const SRD_SOURCES: SrdSources = {
  abilities: () => import('../../content/srd-5.2/abilities.json'),
  skills: () => import('../../content/srd-5.2/skills.json'),
  languages: () => import('../../content/srd-5.2/languages.json'),
  terms: () => import('../../content/srd-5.2/terms.json'),
  spells: () => import('../../content/srd-5.2/spells.json'),
  monsterIndex: loadMonsterIndex,
  monsterChunks: [
    () => import('../../content/srd-5.2/monsters-1.json'),
    () => import('../../content/srd-5.2/monsters-2.json'),
    () => import('../../content/srd-5.2/monsters-3.json'),
    () => import('../../content/srd-5.2/monsters-4.json'),
  ],
  magicItems: () => import('../../content/srd-5.2/magic-items.json'),
  magicItemTables: () => import('../../content/srd-5.2/magic-item-tables.json'),
  equipment: () => import('../../content/srd-5.2/equipment.json'),
  poisons: () => import('../../content/srd-5.2/poisons.json'),
  currencies: () => import('../../content/srd-5.2/currencies.json'),
  classes: () => import('../../content/srd-5.2/classes.json'),
  xp: () => import('../../content/srd-5.2/xp.json'),
  species: () => import('../../content/srd-5.2/species.json'),
  backgrounds: () => import('../../content/srd-5.2/backgrounds.json'),
  feats: () => import('../../content/srd-5.2/feats.json'),
  rules: () => import('../../content/srd-5.2/rules.json'),
};

/** What the hub shows, without loading any chunk; a test keeps it equal to the data. */
export const SRD_COUNTS: CompendiumCounts = {
  spells: 339,
  monsters: 330,
  'magic-items': 258,
  equipment: 196,
  classes: 12,
  species: 9,
  backgrounds: 4,
  feats: 17,
  rules: 375,
};

export function monsterChunkOf(challengeRating: number): number {
  return MONSTER_FILE_LIMITS.findIndex((limit) => challengeRating <= limit);
}

/** Loads once, and again after a failure so the page can offer a retry. */
function remember<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | null = null;
  return () => {
    pending ??= load().catch((error: unknown) => {
      pending = null;
      throw error;
    });
    return pending;
  };
}

async function read<T>(source: Source): Promise<T> {
  return (await source()).default as T;
}

export function createSrdCompendium(
  sources: SrdSources = SRD_SOURCES,
  counts: CompendiumCounts = SRD_COUNTS,
): CompendiumRepository {
  const abilities = remember(() => read<Lookups['abilities']>(sources.abilities));
  const skills = remember(() => read<Lookups['skills']>(sources.skills));
  const terms = remember(() => read<Terms>(sources.terms));

  const lookups = remember<Lookups>(async () => {
    const [abilityTable, skillTable, languages, termTable] = await Promise.all([
      abilities(),
      skills(),
      read<Lookups['languages']>(sources.languages),
      terms(),
    ]);
    return { ...termTable, abilities: abilityTable, skills: skillTable, languages };
  });

  const spells = remember<SpellBook>(async () => {
    const book = await read<{ spells: SpellBook['spells']; spellSchools: SpellBook['schools'] }>(
      sources.spells,
    );
    return { spells: book.spells, schools: book.spellSchools, classes: SPELLCASTING_CLASSES };
  });

  const monsters = remember<MonsterBook>(async () => {
    const [entries, termTable] = await Promise.all([sources.monsterIndex(), terms()]);
    return { entries, types: termTable.creatureTypes, sizes: termTable.creatureSizes };
  });

  const chunks = sources.monsterChunks.map((source) =>
    remember(() => read<readonly Monster[]>(source)),
  );

  const magicItems = remember<MagicItemBook>(async () => {
    const [book, tables] = await Promise.all([
      read<{ magicItems: MagicItemBook['items'] }>(sources.magicItems),
      read<{
        magicItemCategories: MagicItemBook['categories'];
        magicItemRarities: MagicItemBook['rarities'];
      }>(sources.magicItemTables),
    ]);
    return {
      items: book.magicItems,
      categories: tables.magicItemCategories,
      rarities: tables.magicItemRarities,
    };
  });

  const equipment = remember<EquipmentBook>(async () => {
    const [gear, poisons, currencies, termTable] = await Promise.all([
      read<{
        items: EquipmentBook['items'];
        weapons: EquipmentBook['weapons'];
        armors: EquipmentBook['armors'];
        itemCategories: EquipmentBook['categories'];
        weaponProperties: EquipmentBook['properties'];
        weaponMasteries: EquipmentBook['masteries'];
      }>(sources.equipment),
      read<Pick<EquipmentBook, 'poisons' | 'poisonTypes'>>(sources.poisons),
      read<EquipmentBook['currencies']>(sources.currencies),
      terms(),
    ]);
    const { itemCategories, weaponProperties, weaponMasteries, ...rest } = gear;
    return {
      ...rest,
      categories: itemCategories,
      properties: weaponProperties,
      masteries: weaponMasteries,
      ...poisons,
      currencies,
      damageTypes: termTable.damageTypes,
    };
  });

  const classes = remember<ClassBook>(async () => {
    const [list, xp] = await Promise.all([
      read<ClassBook['classes']>(sources.classes),
      read<{ proficiencyBonusByLevel: readonly number[] }>(sources.xp),
    ]);
    return { classes: list, proficiencyBonusByLevel: xp.proficiencyBonusByLevel };
  });

  const species = remember(() => read<readonly Species[]>(sources.species));
  const backgrounds = remember(() => read<readonly Background[]>(sources.backgrounds));
  const feats = remember(() => read<readonly Feat[]>(sources.feats));

  const rules = remember<RuleBook>(async () => {
    const book = await read<{
      ruleEntries: RuleBook['entries'];
      ruleSections: RuleBook['sections'];
    }>(sources.rules);
    return { entries: book.ruleEntries, sections: book.ruleSections };
  });

  return {
    counts: () => counts,
    lookups,
    abilities,
    skills,
    terms,
    spells,
    monsters,
    async monster(id) {
      const { entries } = await monsters();
      const entry = entries.find((candidate) => candidate.id === id);
      if (!entry) return null;
      const chunk = await required(chunks, monsterChunkOf(entry.challengeRating))();
      const monster = chunk.find((candidate) => candidate.id === id);
      if (!monster) throw new Error(`The monster ${id} is missing from its chunk`);
      return monster;
    },
    magicItems,
    equipment,
    classes,
    species,
    backgrounds,
    feats,
    rules,
  };
}
