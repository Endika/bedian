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
  /** The spells a species gives whatever its lineage, by species id. */
  /** The languages a feature teaches without a choice, by feature id. */
  readonly featureLanguages: Readonly<Record<string, readonly string[]>>;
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
  /** The numbers of the ways to generate the scores; the text of the random method is in the glossary. */
  readonly abilityScoreGeneration: AbilityScoreGenerationFix;
  readonly languageTables: LanguageTables;
  readonly levelAdvancement: LevelAdvancementFix;
  readonly startingAtHigherLevels: readonly StartingBand[];
  readonly multiclassing: Multiclassing;
  /** The paces and terrains of travel; their names and notes are in the glossary. */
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

/** A version of a magic item as the fix data writes it: its name is in the glossary. */
export interface VariantFix {
  readonly id: string;
  readonly rarity: MagicItemVariant['rarity'];
}

/** A class table column the data lacks, as the fix data writes it: its name is in the glossary. */
export interface ProgressionFix {
  readonly id: string;
  readonly unit: ProgressionUnit;
  readonly values: readonly number[];
}

type Raw = Readonly<Record<keyof ClassFixes, unknown>>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

const isNumber = (value: unknown): value is number => typeof value === 'number';

const isFeatIncrease = (value: unknown): value is FeatAbilityIncrease =>
  isRecord(value) &&
  Object.keys(value).length === 2 &&
  isStringArray(value.abilityIds) &&
  Array.isArray(value.shapes) &&
  value.shapes.every((shape) => Array.isArray(shape) && shape.every(isNumber));

const isString = (value: unknown): value is string => typeof value === 'string';

const isReplacementRule = (value: unknown): value is ReplacementRule =>
  isRecord(value) &&
  Object.keys(value).length === 5 &&
  isNumber(value.fightingStyles) &&
  [value.cantrips, value.prepared, value.bonusCantrips].every(
    (limit) => limit === null || isNumber(limit),
  ) &&
  isRecord(value.choices) &&
  Object.values(value.choices).every(isNumber);

const isStack = (value: unknown): value is ItemStack =>
  isRecord(value) &&
  typeof value.quantity === 'number' &&
  (typeof value.itemId === 'string' ||
    typeof value.categoryId === 'string' ||
    value.chosenTool === true);

const isContent = (value: unknown): value is ItemContent =>
  isRecord(value) &&
  Object.keys(value).length === 2 &&
  typeof value.itemId === 'string' &&
  Number.isInteger(value.quantity) &&
  (value.quantity as number) > 0;

/** The keys each kind of choice needs besides its kind and id. */
const CHOICE_KEYS: ReadonlyMap<unknown, readonly string[]> = new Map([
  ['skill', ['count', 'pool']],
  ['language', ['count']],
  ['feat', ['category', 'alternativeIds', 'anyFeat']],
  ['options', ['count', 'countProgressionId', 'optionIds']],
]);

const isChoice = (value: unknown): value is ChoiceSpec => {
  if (!isRecord(value) || typeof value.id !== 'string') {
    return false;
  }
  const keys = CHOICE_KEYS.get(value.kind);
  return (
    keys?.every((key) => Object.hasOwn(value, key)) === true &&
    (value.kind !== 'feat' || typeof value.anyFeat === 'boolean')
  );
};

const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';

const oneOf =
  (...allowed: readonly string[]) =>
  (value: unknown): boolean =>
    allowed.includes(value as string);

const FEAT_CHOICE_KEYS: ReadonlyMap<
  unknown,
  Readonly<Record<string, (value: unknown) => boolean>>
> = new Map([
  [
    'spells',
    {
      listClassIds: isStringArray,
      abilityIds: isStringArray,
      cantrips: isNumber,
      spells: isNumber,
      spellLevel: isNumber,
      replacements: isNumber,
    },
  ],
  [
    'proficiencies',
    {
      count: isNumber,
      skills: isBoolean,
      toolCategoryId: (value: unknown) => value === null || isString(value),
    },
  ],
]);

const isFeatChoice = (value: unknown): value is FeatChoiceSpec => {
  if (!isRecord(value)) {
    return false;
  }
  const { kind, ...rest } = value;
  const fields = FEAT_CHOICE_KEYS.get(kind);
  return (
    fields !== undefined &&
    Object.keys(rest).length === Object.keys(fields).length &&
    Object.entries(fields).every(([key, valid]) => valid(rest[key]))
  );
};

/** The fields each kind of effect has besides its kind and the optional level it needs, and what they hold. */
const EFFECT_FIELDS: ReadonlyMap<
  unknown,
  Readonly<Record<string, (value: unknown) => boolean>>
> = new Map([
  ['max-hp', { perLevel: isNumber, scope: oneOf('character', 'class') }],
  ['speed', { addMetres: isNumber, unless: oneOf('heavy-armor', 'armor') }],
  ['speed-column', { progressionId: isString, unless: oneOf('heavy-armor', 'armor') }],
  ['base-speed', { metres: isNumber }],
  ['ac-bonus', { value: isNumber, when: oneOf('armored', 'always') }],
  ['unarmored-ac', { abilities: isStringArray, allowsShield: isBoolean }],
  ['initiative', { add: oneOf('proficiency', 'half-proficiency') }],
  ['half-proficiency-unskilled', {}],
  ['extra-attack', { attacks: isNumber }],
  [
    'extra-cantrips',
    { count: isNumber, listClassId: (value: unknown) => value === null || isString(value) },
  ],
  ['ability-increase', { abilities: isStringArray, value: isNumber, max: isNumber }],
  ['save-proficiency', { abilities: (value: unknown) => value === 'all' || isStringArray(value) }],
  ['save-bonus', { ability: isString, minimum: isNumber }],
  ['skill-bonus', { skillIds: isStringArray, ability: isString, minimum: isNumber }],
]);

const isEffect = (value: unknown): value is Effect => {
  if (!isRecord(value)) {
    return false;
  }
  const fields = EFFECT_FIELDS.get(value.kind);
  const { kind, minClassLevel, ...rest } = value;
  return (
    fields !== undefined &&
    (minClassLevel === undefined || isNumber(minClassLevel)) &&
    Object.keys(rest).length === Object.keys(fields).length &&
    Object.entries(fields).every(([key, valid]) => valid(rest[key]))
  );
};

const isGrants = (value: unknown): value is OptionGrants =>
  isRecord(value) && isStringArray(value.weaponCategories) && isStringArray(value.armorCategories);

const isPrerequisite = (value: unknown): value is OptionPrerequisite =>
  isRecord(value) &&
  Object.entries(value).every(
    ([key, item]) =>
      (key === 'level' && typeof item === 'number') ||
      (key === 'optionId' && typeof item === 'string'),
  );

const isPreparedRow = (value: unknown): value is AlwaysPreparedSpells =>
  isRecord(value) &&
  typeof value.level === 'number' &&
  isStringArray(value.spellIds) &&
  Object.entries(value).every(
    ([key, item]) =>
      key === 'level' || key === 'spellIds' || (key === 'optionId' && typeof item === 'string'),
  );

const isGranted = (value: unknown): value is GrantedSpell =>
  isRecord(value) &&
  Object.keys(value).length === 2 &&
  typeof value.level === 'number' &&
  typeof value.spellId === 'string';

const PROGRESSION_UNITS = [
  'count',
  'die',
  'd6',
  'bonus',
  'metres',
] as const satisfies readonly ProgressionUnit[];

const isProgressionFix = (value: unknown): value is ProgressionFix =>
  isRecord(value) &&
  Object.keys(value).length === 3 &&
  typeof value.id === 'string' &&
  (PROGRESSION_UNITS as readonly unknown[]).includes(value.unit) &&
  Array.isArray(value.values) &&
  value.values.every(isNumber);

const isVariantFix = (value: unknown): value is VariantFix =>
  isRecord(value) &&
  Object.keys(value).length === 2 &&
  typeof value.id === 'string' &&
  (CONCRETE_RARITIES as readonly unknown[]).includes(value.rarity);

const isInitiative = (value: unknown): value is [number, number] =>
  Array.isArray(value) && value.length === 2 && isNumber(value[0]) && isNumber(value[1]);

const isSpeedFix = (value: unknown): value is MonsterSpeedFix =>
  isRecord(value) &&
  Object.keys(value).length === 3 &&
  typeof value.mode === 'string' &&
  typeof value.metres === 'number' &&
  (value.note === null || typeof value.note === 'string');

const isSectionFix = (value: unknown): value is RuleSectionFix =>
  isRecord(value) &&
  typeof value.id === 'string' &&
  (value.parentId === null || typeof value.parentId === 'string') &&
  (Object.keys(value).length === 2 || (Object.keys(value).length === 3 && value.sidebar === true));

const isRawMonster = (value: unknown): value is RawMonster =>
  isRecord(value) && typeof value.index === 'string';

const objectOf = <V extends object>(value: unknown): value is V => isRecord(value);

const listOf =
  <V>(valid: (item: unknown) => item is V) =>
  (value: unknown): value is V[] =>
    Array.isArray(value) && value.every(valid);

function table<V>(
  name: string,
  data: unknown,
  valid: (value: unknown) => value is V,
): Readonly<Record<string, V>> {
  if (!isRecord(data)) {
    throw new Error(`Fix table "${name}" must be an object`);
  }
  for (const [key, value] of Object.entries(data)) {
    if (!valid(value)) {
      throw new Error(`Fix table "${name}" has a malformed entry "${key}"`);
    }
  }
  return data as Readonly<Record<string, V>>;
}

function record<V extends object>(name: string, data: unknown): V {
  if (!isRecord(data)) {
    throw new Error(`Fix table "${name}" must be an object`);
  }
  return data as V;
}

function list<V>(name: string, data: unknown, valid: (value: unknown) => value is V): readonly V[] {
  if (!Array.isArray(data)) {
    throw new Error(`Fix table "${name}" must be a list`);
  }
  data.forEach((value, index) => {
    if (!valid(value)) {
      throw new Error(`Fix table "${name}" has a malformed entry ${index}`);
    }
  });
  return data;
}

/** Checks the shape of the fix files as read from disk and gives them their types. */
export function parseClassFixes(raw: Raw): ClassFixes {
  return {
    packages: table('packages', raw.packages, listOf(isStack)),
    packContents: table('packContents', raw.packContents, listOf(isContent)),
    choices: table('choices', raw.choices, listOf(isChoice)),
    optionGrants: table('optionGrants', raw.optionGrants, isGrants),
    optionPrerequisites: table('optionPrerequisites', raw.optionPrerequisites, isPrerequisite),
    featIncreases: table('featIncreases', raw.featIncreases, isFeatIncrease),
    featChoices: table('featChoices', raw.featChoices, isFeatChoice),
    replacementRules: table('replacementRules', raw.replacementRules, isReplacementRule),
    effects: table('effects', raw.effects, listOf(isEffect)),
    weaponMastery: table('weaponMastery', raw.weaponMastery, isNumber),
    toolCategories: table('toolCategories', raw.toolCategories, isStringArray),
    featureLanguages: table('featureLanguages', raw.featureLanguages, isStringArray),
    subclassSpells: table('subclassSpells', raw.subclassSpells, listOf(isPreparedRow)),
    lineageSpells: table('lineageSpells', raw.lineageSpells, listOf(isGranted)),
    speciesSpells: table('speciesSpells', raw.speciesSpells, listOf(isGranted)),
    progressionColumns: table(
      'progressionColumns',
      raw.progressionColumns,
      listOf(isProgressionFix),
    ),
    magicItemRestrictions: table('magicItemRestrictions', raw.magicItemRestrictions, isString),
    magicItemVariants: table('magicItemVariants', raw.magicItemVariants, listOf(isVariantFix)),
    monsterInitiatives: table('monsterInitiatives', raw.monsterInitiatives, isInitiative),
    monsterSpeeds: table('monsterSpeeds', raw.monsterSpeeds, listOf(isSpeedFix)),
    monsterRecords: table('monsterRecords', raw.monsterRecords, isRawMonster),
    monsterForms: table('monsterForms', raw.monsterForms, isString),
    ruleSections: list('ruleSections', raw.ruleSections, isSectionFix),
    ruleAliases: table('ruleAliases', raw.ruleAliases, isString),
    abilityScoreGeneration: record('abilityScoreGeneration', raw.abilityScoreGeneration),
    languageTables: record('languageTables', raw.languageTables),
    levelAdvancement: record('levelAdvancement', raw.levelAdvancement),
    startingAtHigherLevels: list(
      'startingAtHigherLevels',
      raw.startingAtHigherLevels,
      objectOf<StartingBand>,
    ),
    multiclassing: record('multiclassing', raw.multiclassing),
    travel: record('travel', raw.travel),
    encounterXpBudget: list(
      'encounterXpBudget',
      raw.encounterXpBudget,
      objectOf<EncounterXpBudget>,
    ),
    trapSeverities: list('trapSeverities', raw.trapSeverities, objectOf<TrapSeverityFix>),
  };
}
