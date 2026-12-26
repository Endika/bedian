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

export interface DamageType {
  readonly id: string;
  readonly name: string;
  readonly examples: string;
}

export interface Condition {
  readonly id: string;
  readonly name: string;
  readonly description: string;
}

/**
 * `tag` is the id of the entry naming its family (action, condition, hazard...); `seeAlso`, the
 * entries its text points to.
 */
export interface RuleEntry {
  readonly id: string;
  readonly name: string;
  readonly tag: string | null;
  readonly seeAlso: readonly string[];
  readonly description: string;
}

/** Such as "Advantage and Disadvantage", inside its parent part. */
export interface RuleSection {
  readonly id: string;
  readonly name: string;
  readonly parentId: string | null;
  readonly sidebar: boolean;
  readonly description: string;
}

/** Such as "CA" for armor class. */
export interface Abbreviation {
  readonly id: string;
  readonly abbreviation: string;
  readonly meaning: string;
}

export interface Alignment {
  readonly id: string;
  readonly name: string;
}

export interface Trinket {
  readonly id: string;
  /** The 1d100 result; 100 stands for 00. */
  readonly roll: number;
  readonly description: string;
}
