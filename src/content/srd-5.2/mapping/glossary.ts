import type { GenderedName, TrapLevelTable } from '../../../domain/rules/RuleProfile.ts';

export interface Named {
  readonly name: string;
}

/**
 * Class and subclass names carry their grammatical-gender forms. The masculine is the official
 * SRD text, the feminine the correct Spanish one. The neutral (-e) forms are provisional: they
 * are not in the SRD and await review by native speakers.
 */
export interface GenderedNamed {
  readonly name: GenderedName;
}

/** The name of a species or a background, with the forms the interface picks from by gender. */
export interface NamedWithForms extends Named {
  readonly forms: GenderedName;
}

export interface Described extends Named {
  readonly description: string;
}

/**
 * The Spanish text of a spell. The casting time is only given when it is more than the plain
 * action, bonus action, reaction or span of the data, and the material only when the spell has one.
 */
export interface SpellText extends Described {
  readonly castingTime?: string;
  readonly material?: string;
  readonly higherLevel?: string;
}

/**
 * The Spanish text of a magic item. The restriction is who may attune to it, only when the data
 * says someone must; the base is the Spanish for an armor or weapon that is a whole category, such
 * as "cualquiera sencilla o marcial".
 */
export interface MagicItemText extends Described {
  readonly restriction?: string;
  readonly appliesTo?: string;
}

/** A trait, action or other entry of a stat block, with the name and text the Spanish SRD gives it. */
export interface MonsterEntryText {
  readonly name: string;
  readonly description: string;
}

/**
 * The Spanish text of a monster, as its stat block prints it: the alignment, the descriptive tags
 * after the type, the equipment and the languages as they are written, and a remark on the senses
 * when there is one. Every list is there even when empty.
 */
export interface MonsterText extends Named {
  readonly alignment: string;
  readonly tags: readonly string[];
  readonly gear: readonly string[];
  readonly sensesNote: string | null;
  readonly languages: string;
  readonly traits: readonly MonsterEntryText[];
  readonly actions: readonly MonsterEntryText[];
  readonly bonusActions: readonly MonsterEntryText[];
  readonly reactions: readonly MonsterEntryText[];
  readonly legendary: {
    readonly description: string;
    readonly actions: readonly MonsterEntryText[];
  } | null;
}

/**
 * An entry of the rules glossary as the Spanish SRD prints it. The tag is the id of the entry that
 * names its family of rules, such as the one for "[estado]"; the description is verbatim, tables
 * and lists included, and its "Consulta también" lines point to other entries by name.
 */
export interface RuleText extends Described {
  readonly tag: string | null;
}

/** A short form of the rules and what it stands for. */
export interface AbbreviationText {
  readonly abbreviation: string;
  readonly meaning: string;
}

/**
 * An example trap as the Spanish SRD prints it: the parts of its description, with the table that
 * adapts it to higher levels if it has one and the paragraph that tells how to when it has one.
 */
export interface TrapText extends Named {
  readonly trigger: string;
  readonly duration: string;
  readonly description: string;
  readonly countermeasures: string;
  readonly scaling: string | null;
  readonly levelTable: TrapLevelTable | null;
}

/** A terrain of travel, with the note the table prints under it when it has one. */
export interface TravelTerrainText extends Named {
  readonly note: string | null;
}

/** A type of damage with what the SRD gives as its examples. */
export interface DamageTypeText extends Named {
  readonly examples: string;
}

export interface Glossary {
  readonly abilities: Readonly<Record<string, Named & { readonly abbreviation: string }>>;
  readonly skills: Readonly<Record<string, Named>>;
  readonly languages: Readonly<Record<string, Named>>;
  readonly currencies: Readonly<Record<string, Named & { readonly abbreviation: string }>>;
  readonly species: Readonly<Record<string, NamedWithForms>>;
  readonly traits: Readonly<Record<string, Described>>;
  readonly lineages: Readonly<Record<string, Described>>;
  readonly backgrounds: Readonly<Record<string, NamedWithForms>>;
  readonly feats: Readonly<Record<string, Described>>;
  readonly items: Readonly<Record<string, Named>>;
  readonly itemCategories: Readonly<Record<string, Named>>;
  readonly itemNotes: Readonly<Record<string, Named>>;
  readonly weaponProperties: Readonly<Record<string, Described>>;
  readonly weaponMasteries: Readonly<Record<string, Described>>;
  readonly spellSchools: Readonly<Record<string, Named>>;
  readonly spells: Readonly<Record<string, SpellText>>;
  /** Ranges that are no distance, by the English text of the data. */
  readonly spellRanges: Readonly<Record<string, Named>>;
  /** Durations that are no span of time, by the English text of the data. */
  readonly spellDurations: Readonly<Record<string, Named>>;
  readonly magicItems: Readonly<Record<string, MagicItemText>>;
  /** The versions of an item, by variant id. */
  readonly magicItemVariants: Readonly<Record<string, Named>>;
  readonly magicItemCategories: Readonly<Record<string, Named>>;
  readonly magicItemRarities: Readonly<Record<string, Named>>;
  readonly poisons: Readonly<Record<string, Described>>;
  readonly poisonTypes: Readonly<Record<string, Named>>;
  readonly damageTypes: Readonly<Record<string, DamageTypeText>>;
  readonly conditions: Readonly<Record<string, Named>>;
  readonly creatureTypes: Readonly<Record<string, Named>>;
  readonly creatureSizes: Readonly<Record<string, Named>>;
  readonly speedModes: Readonly<Record<string, Named>>;
  readonly senses: Readonly<Record<string, Named>>;
  /** The notes of the damage lists and the condition immunities, by the English text of the data. */
  readonly monsterNotes: Readonly<Record<string, Named>>;
  readonly monsters: Readonly<Record<string, MonsterText>>;
  /** The glossary of rules, by id; the text of every condition is here too. */
  readonly rules: Readonly<Record<string, RuleText>>;
  /** The parts of the core rules chapter, by id. */
  readonly ruleSections: Readonly<Record<string, Described>>;
  /** The short forms of the rules, by id. */
  readonly abbreviations: Readonly<Record<string, AbbreviationText>>;
  /** The trinkets, by the number of the roll that gives them. */
  readonly trinkets: Readonly<Record<string, { readonly description: string }>>;
  /** The alignments of a character, by id, in the order of the grid. */
  readonly alignments: Readonly<Record<string, Named>>;
  readonly traps: Readonly<Record<string, TrapText>>;
  readonly travelPaces: Readonly<Record<string, Named>>;
  readonly travelTerrains: Readonly<Record<string, TravelTerrainText>>;
  /** The steps of gaining a level, by step id. */
  readonly levelAdvancementSteps: Readonly<Record<string, Described>>;
  /** Texts of the creation and game tools that are no entry of any other group, by id. */
  readonly texts: Readonly<Record<string, string>>;
  readonly classes: Readonly<Record<string, GenderedNamed>>;
  readonly subclasses: Readonly<Record<string, GenderedNamed>>;
  /** By feature id. */
  readonly classFeatures: Readonly<Record<string, Described>>;
  /** The options of a feature choice, by option id. */
  readonly featureOptions: Readonly<Record<string, Described>>;
  /** The names of the class table columns, by progression id. */
  readonly progressions: Readonly<Record<string, Named>>;
}

export class MissingTranslationError extends Error {
  constructor(group: string, id: string) {
    super(`The Spanish glossary has no "${group}" entry for "${id}"`);
    this.name = 'MissingTranslationError';
  }
}

export function translate<G extends keyof Glossary>(
  glossary: Glossary,
  group: G,
  id: string,
): Glossary[G][string] {
  const entry = Object.hasOwn(glossary[group], id) ? glossary[group][id] : undefined;
  if (entry === undefined) {
    throw new MissingTranslationError(group, id);
  }
  return entry as Glossary[G][string];
}
