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
  SpellEffect,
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

/** Options and alternatives are glossary ids. */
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
 * What the 5e-bits data lacks or gets wrong against the Spanish SRD, as JSON in `fixes/`.
 * The importer refuses an entry the data no longer needs.
 */
export interface ClassFixes {
  /** Keyed by "class:package" (bard:a); replaces the package whole, keeping its gold. Notes are the glossary's English keys. */
  readonly packages: Readonly<Record<string, readonly ItemStack[]>>;
  /** In pieces, by item id: the data lists packs as opaque objects. */
  readonly packContents: Readonly<Record<string, readonly ItemContent[]>>;
  /** Weapon Mastery is not here: it is a class table. */
  readonly choices: Readonly<Record<string, readonly ChoiceSpec[]>>;
  readonly optionGrants: Readonly<Record<string, OptionGrants>>;
  readonly optionPrerequisites: Readonly<Record<string, OptionPrerequisite>>;
  /** By feat id; the data has it only in text. */
  readonly featIncreases: Readonly<Record<string, FeatAbilityIncrease>>;
  /** By feat id; the data has it only in text. */
  readonly featChoices: Readonly<Record<string, FeatChoiceSpec>>;
  readonly replacementRules: Readonly<Record<string, ReplacementRule>>;
  /** By source id (class or subclass feature, species trait, lineage option, feat); the data has it only in text. */
  readonly effects: Readonly<Record<string, readonly Effect[]>>;
  /** For classes the source has no column for. */
  readonly weaponMastery: Readonly<Record<string, number>>;
  readonly toolCategories: Readonly<Record<string, readonly string[]>>;
  /** The data has them only in text. */
  readonly subclassSpells: Readonly<Record<string, readonly AlwaysPreparedSpells[]>>;
  /** The data does not link them. */
  readonly lineageSpells: Readonly<Record<string, readonly GrantedSpell[]>>;
  /** By feature id, without a choice. */
  readonly featureLanguages: Readonly<Record<string, readonly string[]>>;
  /** By species id, whatever the lineage. */
  readonly speciesSpells: Readonly<Record<string, readonly GrantedSpell[]>>;
  /** By spell id; the data has them in part, and wrong for rays and darts. */
  readonly spellEffects: Readonly<Record<string, SpellEffect>>;
  /** Columns the data lacks but the Spanish text states, by class id. */
  readonly progressionColumns: Readonly<Record<string, readonly ProgressionFix[]>>;
  /** In Spanish, where the English SRD says who may attune and the Spanish one forgot. */
  readonly magicItemRestrictions: Readonly<Record<string, string>>;
  /** Versions the data lacks; their names are in the glossary. */
  readonly magicItemVariants: Readonly<Record<string, readonly VariantFix[]>>;
  /** Modifier and score, as the stat block prints them. */
  readonly monsterInitiatives: Readonly<Record<string, readonly [number, number]>>;
  /** Where the data gets the speeds wrong or lacks the forms. */
  readonly monsterSpeeds: Readonly<Record<string, readonly MonsterSpeedFix[]>>;
  /** Stat blocks the data lacks or splits by form. */
  readonly monsterRecords: Readonly<Record<string, RawMonster>>;
  /** Data ids of forms listed on their own, mapped to the monster id. */
  readonly monsterForms: Readonly<Record<string, string>>;
  /** In chapter order; names and texts are in the glossary. */
  readonly ruleSections: readonly RuleSectionFix[];
  /** Names the rule texts use for an entry, by the id they mean. */
  readonly ruleAliases: Readonly<Record<string, string>>;
  readonly abilityScoreGeneration: AbilityScoreGenerationFix;
  readonly languageTables: LanguageTables;
  readonly levelAdvancement: LevelAdvancementFix;
  readonly startingAtHigherLevels: readonly StartingBand[];
  readonly multiclassing: Multiclassing;
  readonly travel: TravelFix;
  readonly encounterXpBudget: readonly EncounterXpBudget[];
  /** In the order the traps are listed. */
  readonly trapSeverities: readonly TrapSeverityFix[];
}

export type AbilityScoreGenerationFix = Omit<AbilityScoreGeneration, 'random'> & {
  readonly random: Omit<RandomScoreMethod, 'description'>;
};

export interface LevelAdvancementFix {
  readonly levelOneHitPoints: Readonly<Record<string, number>>;
  readonly fixedHitPoints: Readonly<Record<string, number>>;
  /** In order; names and texts are in the glossary. */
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

export interface RuleSectionFix {
  readonly id: string;
  readonly parentId: string | null;
  /** A box set apart, which belongs to the part that holds it. */
  readonly sidebar?: true;
}

/** In metres; the form is in Spanish. */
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

const spellDice = withOptional(shape({ count: finite, die: finite }), {
  plus: finite,
  more: finite,
});
const spellBase = {
  kind: string,
  rangeFeet: finite,
  dice: spellDice,
};
const spellOptions = {
  later: withOptional(shape({ dice: spellDice, when: literal('start', 'end') }), {
    until: string,
  }),
  again: literal('action', 'bonus'),
  targets: withOptional(shape({ count: finite }), { more: finite }),
};

const spellEffect = tagged<unknown>('kind', {
  attack: withOptional(shape({ ...spellBase, damageTypeId: string }), {
    ...spellOptions,
    melee: boolean,
    addsModifier: boolean,
    halfOnMiss: boolean,
    drains: boolean,
    readies: boolean,
    hurled: boolean,
    orTypeIds: strings,
    explodes: boolean,
    leapFeet: finite,
    also: shape({
      dice: spellDice,
      damageTypeId: string,
      abilityId: string,
      aroundFeet: finite,
    }),
  }),
  sure: withOptional(shape({ ...spellBase, damageTypeId: string }), spellOptions),
  heal: withOptional(shape(spellBase), { ...spellOptions, fixed: boolean, cures: strings }),
  save: withOptional(
    shape({ ...spellBase, abilityId: string, damageTypeId: string, halfOnSuccess: boolean }),
    {
      ...spellOptions,
      area: shape({ shape: literal('sphere', 'cone', 'line', 'cube'), feet: finite }),
      also: shape({ dice: spellDice, damageTypeId: string }),
      leapFeet: finite,
      nearFeet: finite,
      conditionId: string,
      lasts: literal('start', 'end'),
    },
  ),
  curse: withOptional(shape({ ...spellBase, damageTypeId: string }), spellOptions),
  snare: shape({ ...spellBase, abilityId: string, damageTypeId: string, conditionId: string }),
  smite: withOptional(shape({ ...spellBase, damageTypeId: string }), {
    ...spellOptions,
    against: shape({ creatureTypeIds: list(string), count: finite }),
  }),
  aura: shape({
    ...spellBase,
    aroundFeet: finite,
    abilityId: string,
    damageTypeId: string,
    halfOnSuccess: boolean,
    lasts: literal('start', 'end'),
  }),
});

/** Returns the file untouched, so what the importer writes keeps its order. */
type Reader<T> = (name: string, data: unknown) => T;

function check(name: string, entry: string | number, parse: Parser<unknown>, value: unknown) {
  // Wrapped in a list because some entries hold null, which is what a mismatch reads as.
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
  spellEffects: table(spellEffect),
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
