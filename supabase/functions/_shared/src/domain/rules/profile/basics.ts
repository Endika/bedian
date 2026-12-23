// Generated from src/domain/rules/profile/basics.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export type AbilityId = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';

export interface Ability {
  readonly id: AbilityId;
  readonly name: string;
  readonly abbreviation: string;
}

export interface Skill {
  readonly id: string;
  readonly name: string;
  readonly ability: AbilityId;
}

export interface Money {
  readonly currencyId: string;
  readonly amount: number;
}

export interface Currency {
  readonly id: string;
  readonly name: string;
  readonly abbreviation: string;
  readonly valueInBase: number;
}

export interface Language {
  readonly id: string;
  readonly name: string;
  readonly rare: boolean;
}

/** A named rule with its text, such as a weapon property. */
export interface RuleTerm {
  readonly id: string;
  readonly name: string;
  readonly description: string;
}

export interface Trait {
  readonly id: string;
  readonly name: string;
  readonly description: string;
}

export type Size = 'small' | 'medium';

/** A type of damage, such as fire or slashing, with what the SRD gives as its examples. */
export interface DamageType {
  readonly id: string;
  readonly name: string;
  readonly examples: string;
}

/** A condition a creature can have, such as grappled or poisoned, with what it does to the creature. */
export interface Condition {
  readonly id: string;
  readonly name: string;
  readonly description: string;
}

/**
 * An entry of the rules glossary. The tag is the id of the entry that names its family of rules
 * (action, condition, hazard...), and `seeAlso` the ids of the entries its text points to.
 */
export interface RuleEntry {
  readonly id: string;
  readonly name: string;
  readonly tag: string | null;
  readonly seeAlso: readonly string[];
  readonly description: string;
}

/** A part of a core rules chapter, such as "Advantage and Disadvantage", inside the part it belongs to. */
export interface RuleSection {
  readonly id: string;
  readonly name: string;
  readonly parentId: string | null;
  /** Whether it is a box set apart in the chapter rather than one of its headings. */
  readonly sidebar: boolean;
  readonly description: string;
}

/** A short form the rules use, such as "CA" for armor class, with what it stands for. */
export interface Abbreviation {
  readonly id: string;
  readonly abbreviation: string;
  readonly meaning: string;
}

/** One of the alignments a character may have. */
export interface Alignment {
  readonly id: string;
  readonly name: string;
}

export interface Trinket {
  readonly id: string;
  /** The result of the 1d100 roll that gives it; 100 stands for 00. */
  readonly roll: number;
  readonly description: string;
}
