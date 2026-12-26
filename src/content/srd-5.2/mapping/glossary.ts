import type { GenderedName, TrapLevelTable } from '../../../domain/rules/RuleProfile.ts';

export interface Named {
  readonly name: string;
}

/**
 * Masculine is the official SRD text, feminine the correct Spanish.
 * Neutral (-e) forms are not in the SRD and await review by native speakers.
 */
export interface GenderedNamed {
  readonly name: GenderedName;
}

export interface NamedWithForms extends Named {
  readonly forms: GenderedName;
}

export interface Described extends Named {
  readonly description: string;
}

/** `castingTime` only when more than the plain action, bonus action, reaction or span. */
export interface SpellText extends Described {
  readonly castingTime?: string;
  readonly material?: string;
  readonly higherLevel?: string;
}

/** `restriction` only when the data says someone must attune; `base` is the Spanish for a whole category, as "cualquiera sencilla o marcial". */
export interface MagicItemText extends Described {
  readonly restriction?: string;
  readonly appliesTo?: string;
}

export interface MonsterEntryText {
  readonly name: string;
  readonly description: string;
}

/** As the stat block prints it; lists are there even when empty. */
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

/** `tag` is the id of the entry naming its family of rules; the description is verbatim. */
export interface RuleText extends Described {
  readonly tag: string | null;
}

export interface AbbreviationText {
  readonly abbreviation: string;
  readonly meaning: string;
}

export interface TrapText extends Named {
  readonly trigger: string;
  readonly duration: string;
  readonly description: string;
  readonly countermeasures: string;
  readonly scaling: string | null;
  readonly levelTable: TrapLevelTable | null;
}

/** The note the table prints under it, if any. */
export interface TravelTerrainText extends Named {
  readonly note: string | null;
}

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
  /** Keyed by the English text of the data. */
  readonly spellRanges: Readonly<Record<string, Named>>;
  /** Keyed by the English text of the data. */
  readonly spellDurations: Readonly<Record<string, Named>>;
  readonly magicItems: Readonly<Record<string, MagicItemText>>;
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
  /** Keyed by the English text of the data. */
  readonly monsterNotes: Readonly<Record<string, Named>>;
  readonly monsters: Readonly<Record<string, MonsterText>>;
  /** Holds the text of every condition too. */
  readonly rules: Readonly<Record<string, RuleText>>;
  readonly ruleSections: Readonly<Record<string, Described>>;
  readonly abbreviations: Readonly<Record<string, AbbreviationText>>;
  /** Keyed by the number of the roll. */
  readonly trinkets: Readonly<Record<string, { readonly description: string }>>;
  /** In the order of the grid. */
  readonly alignments: Readonly<Record<string, Named>>;
  readonly traps: Readonly<Record<string, TrapText>>;
  readonly travelPaces: Readonly<Record<string, Named>>;
  readonly travelTerrains: Readonly<Record<string, TravelTerrainText>>;
  readonly levelAdvancementSteps: Readonly<Record<string, Described>>;
  readonly texts: Readonly<Record<string, string>>;
  readonly classes: Readonly<Record<string, GenderedNamed>>;
  readonly subclasses: Readonly<Record<string, GenderedNamed>>;
  readonly classFeatures: Readonly<Record<string, Described>>;
  readonly featureOptions: Readonly<Record<string, Described>>;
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
