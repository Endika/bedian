import type {
  AbilityScoreGeneration,
  AlwaysPreparedSpells,
  Effect,
  EncounterXpBudget,
  FeatAbilityIncrease,
  FeatCategory,
  FeatChoiceSpec,
  FeatureChoice,
  GrantedSpell,
  ItemContent,
  ItemStack,
  LanguageTables,
  MagicItemVariant,
  Multiclassing,
  OptionGrants,
  OptionPrerequisite,
  ProgressionUnit,
  RandomScoreMethod,
  ReplacementRule,
  SpellbookSize,
  StartingBand,
  TrapSeverity,
  TravelPace,
  TravelTerrain,
} from '../../../domain/rules/RuleProfile.ts';
import {
  between,
  boolean,
  dictionary,
  fields,
  finite,
  isObject,
  list,
  literal,
  nullable,
  optional,
  type Parser,
  readOrNull,
  shape,
  string,
  tagged,
  that,
  where,
  whole,
  withOptional,
} from '../../../domain/shared/schema.ts';
import { CONCRETE_RARITIES } from './magicItems.ts';
import type { RawMonster } from './raw.ts';

/** A feature choice as the fix data writes it: options and alternatives are glossary ids. */
export type ChoiceSpec =
  | Extract<FeatureChoice, { kind: 'skill' | 'language' }>
  | {
      readonly kind: 'feat';
      readonly id: string;
      readonly category: FeatCategory;
      readonly alternativeIds: readonly string[];
      readonly anyFeat: boolean;
    }
  | {
      readonly kind: 'options';
      readonly id: string;
      readonly count: number;
      readonly countProgressionId: string | null;
      readonly optionIds: readonly string[];
    };

/**
 * What the Spanish SRD says and the 5e-bits data lacks or gets wrong. Each table is a JSON file in
 * `fixes/`, so the facts are data and not code; every entry is checked against the Spanish SRD,
 * and the importer refuses an entry that the data no longer needs.
 */
export interface ClassFixes {
  /**
   * Starting equipment packages replaced whole, by "class:package" (bard:a, monk:a...). The gold
   * stays as the source has it. The note of a stack is the English key of the glossary.
   */
  readonly packages: Readonly<Record<string, readonly ItemStack[]>>;
  /** What each equipment pack holds, by item id, in pieces: the data lists the packs as opaque objects. */
  readonly packContents: Readonly<Record<string, readonly ItemContent[]>>;
  /** The picks a feature gives, by feature id. Weapon Mastery is not here: it is a class table. */
  readonly choices: Readonly<Record<string, readonly ChoiceSpec[]>>;
  /** What the orders of the cleric and the druid give, by option id. */
  readonly optionGrants: Readonly<Record<string, OptionGrants>>;
  /** The level and invocation an option needs, by option id. */
  readonly optionPrerequisites: Readonly<Record<string, OptionPrerequisite>>;
  /** The ability scores a feat raises and by how much, by feat id; the data has it only in text. */
  readonly featIncreases: Readonly<Record<string, FeatAbilityIncrease>>;
  /** What a feat has its taker pick, by feat id; the data has it only in text. */
  readonly featChoices: Readonly<Record<string, FeatChoiceSpec>>;
  /** What a character may replace when it gains a level in a class, by class id. */
  readonly replacementRules: Readonly<Record<string, ReplacementRule>>;
  /** What each source (class or subclass feature, species trait, lineage option, feat) does to the sheet, by source id; the data has it only in text. */
  readonly effects: Readonly<Record<string, readonly Effect[]>>;
  /** Weapons whose mastery can be used from level 1 to 20, for classes the source has no column for. */
  readonly weaponMastery: Readonly<Record<string, number>>;
  /** What the tool choices of a class pick from, by class: the source nests them. */
  readonly toolCategories: Readonly<Record<string, readonly string[]>>;
  /** The spells each subclass always has prepared, with the spells of every level; the data has them only in text. */
  readonly subclassSpells: Readonly<Record<string, readonly AlwaysPreparedSpells[]>>;
  /** The spells each lineage gives, by lineage id; the data does not link them. */
  readonly lineageSpells: Readonly<Record<string, readonly GrantedSpell[]>>;
  /** By feature id, without a choice. */
  readonly featureLanguages: Readonly<Record<string, readonly string[]>>;
  /** By species id, whatever the lineage. */
  readonly speciesSpells: Readonly<Record<string, readonly GrantedSpell[]>>;
  /** Class table columns the data lacks but the Spanish text states, by class id. */
  readonly progressionColumns: Readonly<Record<string, readonly ProgressionFix[]>>;
  /** Who may attune to an item, in Spanish, where the English SRD says and the Spanish one forgot. */
  readonly magicItemRestrictions: Readonly<Record<string, string>>;
  /** The versions of an item the data lacks but its table gives, by item id; their names are in the glossary. */
  readonly magicItemVariants: Readonly<Record<string, readonly VariantFix[]>>;
  /** The initiative of every monster, by monster id: the modifier and the score the stat block prints. */
  readonly monsterInitiatives: Readonly<Record<string, readonly [number, number]>>;
  /** The speeds the Spanish SRD prints where the data gets them wrong or lacks the forms, by monster id. */
  readonly monsterSpeeds: Readonly<Record<string, readonly MonsterSpeedFix[]>>;
  /** Stat blocks the data lacks or splits by form, written as the data would, by monster id. */
  readonly monsterRecords: Readonly<Record<string, RawMonster>>;
  /** The forms of a monster the data lists on their own, by their data id; the value is the monster id. */
  readonly monsterForms: Readonly<Record<string, string>>;
  /** The parts of the core rules chapter in the order of the chapter; their names and texts are in the glossary. */
  readonly ruleSections: readonly RuleSectionFix[];
  /** Names the texts of the rules use for an entry, by the id of the entry they mean. */
  readonly ruleAliases: Readonly<Record<string, string>>;
  readonly abilityScoreGeneration: AbilityScoreGenerationFix;
  readonly languageTables: LanguageTables;
  readonly levelAdvancement: LevelAdvancementFix;
  readonly startingAtHigherLevels: readonly StartingBand[];
  readonly multiclassing: Multiclassing;
  readonly travel: TravelFix;
  readonly encounterXpBudget: readonly EncounterXpBudget[];
  /** The levels each trap is moderate or deadly at, in the order the traps are listed. */
  readonly trapSeverities: readonly TrapSeverityFix[];
}

export type AbilityScoreGenerationFix = Omit<AbilityScoreGeneration, 'random'> & {
  readonly random: Omit<RandomScoreMethod, 'description'>;
};

export interface LevelAdvancementFix {
  readonly levelOneHitPoints: Readonly<Record<string, number>>;
  readonly fixedHitPoints: Readonly<Record<string, number>>;
  /** The ids of the steps in order; their names and texts are in the glossary. */
  readonly stepIds: readonly string[];
  readonly spellbooks: Readonly<Record<string, SpellbookSize>>;
  readonly meleeMasteryClassIds: readonly string[];
}

export interface TravelFix {
  readonly paces: readonly Omit<TravelPace, 'name'>[];
  readonly terrains: readonly Omit<TravelTerrain, 'name' | 'note'>[];
}

export interface TrapSeverityFix {
  readonly id: string;
  readonly severities: readonly TrapSeverity[];
}

/** A part of the core rules chapter, in the order of the chapter, with the part it belongs to. */
export interface RuleSectionFix {
  readonly id: string;
  readonly parentId: string | null;
  /** A box set apart in the chapter, which belongs to the part that holds it. */
  readonly sidebar?: true;
}

/** A speed as the fix data writes it: in metres, with the form it is only had in, in Spanish. */
export interface MonsterSpeedFix {
  readonly mode: string;
  readonly metres: number;
  readonly note: string | null;
}

export interface VariantFix {
  readonly id: string;
  readonly rarity: MagicItemVariant['rarity'];
}

export interface ProgressionFix {
  readonly id: string;
  readonly unit: ProgressionUnit;
  readonly values: readonly number[];
}

const strings = list(string);

const stack: Parser<unknown> = where(
  fields({
    quantity: finite,
    itemId: optional(string),
    categoryId: optional(string),
    chosenTool: optional(boolean),
    note: optional(string),
  }),
  ({ itemId, categoryId, chosenTool }) => Boolean(itemId ?? categoryId ?? chosenTool),
);

const content = shape({ itemId: string, quantity: whole(1, Number.POSITIVE_INFINITY) });

const choice = tagged<unknown>('kind', {
  skill: fields({
    id: string,
    count: finite,
    pool: fields({ source: string, skillIds: nullable(strings) }),
  }),
  language: fields({ id: string, count: finite }),
  feat: fields({ id: string, category: string, alternativeIds: strings, anyFeat: boolean }),
  options: fields({
    id: string,
    count: finite,
    countProgressionId: nullable(string),
    optionIds: strings,
  }),
});

const featChoice = tagged<unknown>('kind', {
  spells: shape({
    kind: string,
    listClassIds: strings,
    abilityIds: strings,
    cantrips: finite,
    spells: finite,
    spellLevel: finite,
    replacements: finite,
  }),
  proficiencies: shape({
    kind: string,
    count: finite,
    skills: boolean,
    toolCategoryId: nullable(string),
  }),
});

const effect = (spec: Readonly<Record<string, Parser<unknown>>>) =>
  withOptional(shape({ kind: string, ...spec }), { minClassLevel: finite });

const unless = literal('heavy-armor', 'armor');

const effects = tagged<unknown>('kind', {
  'max-hp': effect({ perLevel: finite, scope: literal('character', 'class') }),
  speed: effect({ addMetres: finite, unless }),
  'speed-column': effect({ progressionId: string, unless }),
  'base-speed': effect({ metres: finite }),
  'ac-bonus': effect({ value: finite, when: literal('armored', 'always') }),
  'unarmored-ac': effect({ abilities: strings, allowsShield: boolean }),
  initiative: effect({ add: literal('proficiency', 'half-proficiency') }),
  'half-proficiency-unskilled': effect({}),
  'extra-attack': effect({ attacks: finite }),
  'extra-cantrips': effect({ count: finite, listClassId: nullable(string) }),
  'ability-increase': effect({ abilities: strings, value: finite, max: finite }),
  'save-proficiency': effect({
    abilities: (value) => (value === 'all' ? value : strings(value)),
  }),
  'save-bonus': effect({ ability: string, minimum: finite }),
  'skill-bonus': effect({ skillIds: strings, ability: string, minimum: finite }),
  resistance: effect({ damageTypeId: string }),
  'save-advantage': effect({ abilities: strings }),
  'condition-save-advantage': effect({ conditionId: string }),
  'reroll-ones': effect({}),
  endures: effect({}),
});

const grantedSpell = shape({ level: finite, spellId: string });

/** Checks a fix file and gives it back untouched: what the importer writes keeps the order of the file. */
type Reader<T> = (name: string, data: unknown) => T;

function check(name: string, entry: string | number, parse: Parser<unknown>, value: unknown) {
  // In a list, as null is what some entries hold and what a mismatch reads as.
  if (readOrNull(list(parse), [value]) === null) {
    throw new Error(`Fix table "${name}" has a malformed entry ${JSON.stringify(entry)}`);
  }
}

const table =
  <T>(parse: Parser<unknown> = (entry) => entry): Reader<T> =>
  (name, data) => {
    if (!isObject(data)) throw new Error(`Fix table "${name}" must be an object`);
    for (const [key, value] of Object.entries(data)) check(name, key, parse, value);
    return data as T;
  };

const rows =
  <T>(parse: Parser<unknown>): Reader<T> =>
  (name, data) => {
    if (!Array.isArray(data)) throw new Error(`Fix table "${name}" must be a list`);
    data.forEach((value, index) => {
      check(name, index, parse, value);
    });
    return data as T;
  };

const READERS: { readonly [Name in keyof ClassFixes]: Reader<ClassFixes[Name]> } = {
  packages: table(list(stack)),
  packContents: table(list(content)),
  choices: table(list(choice)),
  optionGrants: table(fields({ weaponCategories: strings, armorCategories: strings })),
  optionPrerequisites: table(withOptional(shape({}), { level: finite, optionId: string })),
  featIncreases: table(shape({ abilityIds: strings, shapes: list(list(finite)) })),
  featChoices: table(featChoice),
  replacementRules: table(
    shape({
      cantrips: nullable(finite),
      prepared: nullable(finite),
      bonusCantrips: nullable(finite),
      fightingStyles: finite,
      choices: dictionary(finite),
    }),
  ),
  effects: table(list(effects)),
  weaponMastery: table(finite),
  toolCategories: table(strings),
  featureLanguages: table(strings),
  subclassSpells: table(
    list(withOptional(shape({ level: finite, spellIds: strings }), { optionId: string })),
  ),
  lineageSpells: table(list(grantedSpell)),
  speciesSpells: table(list(grantedSpell)),
  progressionColumns: table(
    list(
      shape({
        id: string,
        unit: literal('count', 'die', 'd6', 'bonus', 'metres'),
        values: list(finite),
      }),
    ),
  ),
  magicItemRestrictions: table(string),
  magicItemVariants: table(list(shape({ id: string, rarity: literal(...CONCRETE_RARITIES) }))),
  monsterInitiatives: table(between(2, 2, finite)),
  monsterSpeeds: table(list(shape({ mode: string, metres: finite, note: nullable(string) }))),
  monsterRecords: table(fields({ index: string })),
  monsterForms: table(string),
  ruleSections: rows(
    withOptional(shape({ id: string, parentId: nullable(string) }), {
      sidebar: that((value): value is true => value === true),
    }),
  ),
  ruleAliases: table(string),
  abilityScoreGeneration: table(),
  languageTables: table(),
  levelAdvancement: table(),
  startingAtHigherLevels: rows(that(isObject)),
  multiclassing: table(),
  travel: table(),
  encounterXpBudget: rows(that(isObject)),
  trapSeverities: rows(that(isObject)),
};

export const parseClassFixes = (raw: Readonly<Record<keyof ClassFixes, unknown>>): ClassFixes =>
  Object.fromEntries(
    Object.entries(READERS).map(([name, read]) => [
      name,
      read(name, raw[name as keyof ClassFixes]),
    ]),
  ) as unknown as ClassFixes;
