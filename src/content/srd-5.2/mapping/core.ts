import { SRD_MECHANICS_ID } from '../../../domain/mechanics/mechanicsIds.ts';
import type {
  Ability,
  AbilityId,
  Currency,
  ItemCategory,
  Language,
  RuleTerm,
  Skill,
} from '../../../domain/rules/RuleProfile.ts';
import { type Glossary, translate } from './glossary.ts';
import type { RawAbility, RawLanguage, RawLevel, RawSkill, RawTerm } from './raw.ts';

export const PROFILE_ID = 'srd-5.2';
export const MECHANICS_ID = SRD_MECHANICS_ID;
export const PROFILE_NAME = 'D&D · SRD 5.2';
export const BASE_CURRENCY_ID = 'cp';
export const MAX_LEVEL = 20;

/** Prefix of the skill proficiencies in the source. */
export const SKILL_PREFIX = 'skill-';

/** Total XP needed to reach each level, from the "Character Advancement" table. */
export const XP_BY_LEVEL: readonly number[] = [
  0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000,
  195000, 225000, 265000, 305000, 355000,
];

/** Value of each coin in copper pieces, from the "Coin Values" table. */
const COPPER_VALUE: Readonly<Record<string, number>> = {
  cp: 1,
  sp: 10,
  ep: 50,
  gp: 100,
  pp: 1000,
};

/** The "Standard Languages" table; every other language is rare. */
const STANDARD_LANGUAGES: ReadonlySet<string> = new Set([
  'common',
  'common-sign-language',
  'draconic',
  'dwarvish',
  'elvish',
  'giant',
  'gnomish',
  'goblin',
  'halfling',
  'orc',
]);

export function mapAbilities(raw: readonly RawAbility[], glossary: Glossary): Ability[] {
  return raw.map(({ index }) => ({
    id: index as AbilityId,
    ...translate(glossary, 'abilities', index),
  }));
}

export function mapSkills(raw: readonly RawSkill[], glossary: Glossary): Skill[] {
  return raw.map(({ index, ability_score }) => ({
    id: index,
    name: translate(glossary, 'skills', index).name,
    ability: ability_score.index as AbilityId,
  }));
}

export function mapLanguages(raw: readonly RawLanguage[], glossary: Glossary): Language[] {
  return raw.map(({ index }) => ({
    id: index,
    name: translate(glossary, 'languages', index).name,
    rare: !STANDARD_LANGUAGES.has(index),
  }));
}

export function mapCurrencies(glossary: Glossary): Currency[] {
  return Object.entries(COPPER_VALUE).map(([id, valueInBase]) => ({
    id,
    ...translate(glossary, 'currencies', id),
    valueInBase,
  }));
}

export function mapProficiencyBonuses(levels: readonly RawLevel[]): number[] {
  const byLevel = new Map<number, number>();
  for (const { level, prof_bonus } of levels) {
    if (prof_bonus === undefined) {
      continue;
    }
    const known = byLevel.get(level);
    if (known !== undefined && known !== prof_bonus) {
      throw new Error(`The data gives two proficiency bonuses for level ${level}`);
    }
    byLevel.set(level, prof_bonus);
  }
  return Array.from({ length: MAX_LEVEL }, (_, index) => {
    const bonus = byLevel.get(index + 1);
    if (bonus === undefined) {
      throw new Error(`The data has no proficiency bonus for level ${index + 1}`);
    }
    return bonus;
  });
}

function mapTerms(
  raw: readonly RawTerm[],
  glossary: Glossary,
  group: 'weaponProperties' | 'weaponMasteries',
): RuleTerm[] {
  return raw.map(({ index }) => ({ id: index, ...translate(glossary, group, index) }));
}

export const mapWeaponProperties = (raw: readonly RawTerm[], glossary: Glossary) =>
  mapTerms(raw, glossary, 'weaponProperties');

export const mapWeaponMasteries = (raw: readonly RawTerm[], glossary: Glossary) =>
  mapTerms(raw, glossary, 'weaponMasteries');

export function mapItemCategories(ids: readonly string[], glossary: Glossary): ItemCategory[] {
  return ids.map((id) => ({ id, name: translate(glossary, 'itemCategories', id).name }));
}
