import { mapBackgrounds } from './backgrounds.ts';
import { mapClasses } from './classes.ts';
import {
  BASE_CURRENCY_ID,
  MAX_LEVEL,
  MECHANICS_ID,
  mapAbilities,
  mapCurrencies,
  mapItemCategories,
  mapLanguages,
  mapProficiencyBonuses,
  mapSkills,
  mapWeaponMasteries,
  mapWeaponProperties,
  PROFILE_ID,
  PROFILE_NAME,
  XP_BY_LEVEL,
} from './core.ts';
import {
  mapConditions,
  mapCreatureSizes,
  mapCreatureTypes,
  mapDamageTypes,
  mapSenses,
  mapSpeedModes,
} from './creatures.ts';
import { mapEffects } from './effects.ts';
import { mapEquipment, usedCategories } from './equipment.ts';
import { mapFeats } from './feats.ts';
import type { ClassFixes } from './fixes.ts';
import {
  mapAbbreviations,
  mapAbilityScoreGeneration,
  mapAlignments,
  mapLevelAdvancement,
  mapTraps,
  mapTravel,
  mapTrinkets,
} from './gameTables.ts';
import type { Glossary } from './glossary.ts';
import { mapMagicItemCategories, mapMagicItemRarities, mapMagicItems } from './magicItems.ts';
import { mapMonsterIndex, mapMonsters, splitMonsters } from './monsters.ts';
import { mapPoisons, mapPoisonTypes } from './poisons.ts';
import type {
  RawAbility,
  RawBackground,
  RawClass,
  RawEquipment,
  RawFeat,
  RawFeature,
  RawLanguage,
  RawLevel,
  RawMagicItem,
  RawMonster,
  RawPoison,
  RawSkill,
  RawSpecies,
  RawSpell,
  RawTerm,
  RawTrait,
} from './raw.ts';
import { mapRuleEntries, mapRuleSections } from './rules.ts';
import { mapSpecies } from './species.ts';
import { mapSpellSchools, mapSpells } from './spells.ts';

export interface SrdSource {
  readonly abilities: readonly RawAbility[];
  readonly skills: readonly RawSkill[];
  readonly languages: readonly RawLanguage[];
  readonly classes: readonly RawClass[];
  readonly levels: readonly RawLevel[];
  readonly features: readonly RawFeature[];
  readonly traits: readonly RawTrait[];
  readonly species: readonly RawSpecies[];
  readonly backgrounds: readonly RawBackground[];
  readonly feats: readonly RawFeat[];
  readonly equipment: readonly RawEquipment[];
  readonly weaponProperties: readonly RawTerm[];
  readonly weaponMasteries: readonly RawTerm[];
  readonly spells: readonly RawSpell[];
  readonly magicSchools: readonly RawTerm[];
  readonly magicItems: readonly RawMagicItem[];
  readonly poisons: readonly RawPoison[];
  readonly monsters: readonly RawMonster[];
}

/** One entry per JSON file under `src/content/srd-5.2`, keyed by file name without extension. */
export function buildCoreContent(
  source: SrdSource,
  glossary: Glossary,
  fixes: ClassFixes,
): Record<string, unknown> {
  const { items, weapons, armors } = mapEquipment(source.equipment, glossary, fixes.packContents);
  const itemIds = new Set([...items, ...weapons, ...armors].map(({ id }) => id));
  const monsters = mapMonsters(
    source.monsters,
    source.languages.map(({ index }) => index),
    glossary,
    fixes,
  );
  const species = mapSpecies(source.species, source.traits, glossary, fixes);
  const classes = mapClasses(source, weapons, glossary, fixes);
  const feats = mapFeats(source.feats, glossary, fixes);
  return {
    profile: {
      id: PROFILE_ID,
      name: PROFILE_NAME,
      mechanicsId: MECHANICS_ID,
      baseCurrencyId: BASE_CURRENCY_ID,
      maxLevel: MAX_LEVEL,
    },
    abilities: mapAbilities(source.abilities, glossary),
    skills: mapSkills(source.skills, glossary),
    languages: mapLanguages(source.languages, glossary),
    currencies: mapCurrencies(glossary),
    xp: {
      xpByLevel: XP_BY_LEVEL,
      proficiencyBonusByLevel: mapProficiencyBonuses(source.levels),
    },
    species,
    backgrounds: mapBackgrounds(source.backgrounds, source.equipment, glossary),
    classes,
    feats,
    effects: mapEffects(fixes.effects),
    spells: {
      spells: mapSpells(source.spells, glossary),
      spellSchools: mapSpellSchools(source.magicSchools, glossary),
    },
    'magic-items': {
      magicItems: mapMagicItems(source.magicItems, itemIds, glossary, fixes),
    },
    'magic-item-tables': {
      magicItemCategories: mapMagicItemCategories(glossary),
      magicItemRarities: mapMagicItemRarities(glossary),
    },
    poisons: {
      poisons: mapPoisons(source.poisons, glossary),
      poisonTypes: mapPoisonTypes(glossary),
    },
    terms: {
      damageTypes: mapDamageTypes(glossary),
      conditions: mapConditions(glossary),
      creatureTypes: mapCreatureTypes(glossary),
      creatureSizes: mapCreatureSizes(glossary),
      speedModes: mapSpeedModes(glossary),
      senses: mapSenses(glossary),
    },
    rules: {
      ruleEntries: mapRuleEntries(glossary, fixes.ruleAliases),
      ruleSections: mapRuleSections(glossary, fixes.ruleSections),
    },
    'game-tables': {
      abilityScoreGeneration: mapAbilityScoreGeneration(glossary, fixes),
      languageTables: fixes.languageTables,
      levelAdvancement: mapLevelAdvancement(glossary, fixes),
      startingAtHigherLevels: fixes.startingAtHigherLevels,
      multiclassing: fixes.multiclassing,
      travel: mapTravel(glossary, fixes),
      encounterXpBudget: fixes.encounterXpBudget,
      abbreviations: mapAbbreviations(glossary),
      trinkets: mapTrinkets(glossary),
      alignments: mapAlignments(glossary),
      traps: mapTraps(glossary, fixes),
    },
    ...splitMonsters(monsters),
    'monster-index': mapMonsterIndex(monsters),
    equipment: {
      items,
      itemCategories: mapItemCategories(usedCategories(source.equipment), glossary),
      weapons,
      armors,
      weaponProperties: mapWeaponProperties(source.weaponProperties, glossary),
      weaponMasteries: mapWeaponMasteries(source.weaponMasteries, glossary),
    },
  };
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeys);
  }
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(record)
        .sort()
        .map((key) => [key, sortKeys(record[key])]),
    );
  }
  return value;
}

export function stringifySorted(value: unknown): string {
  return `${JSON.stringify(sortKeys(value), null, 2)}\n`;
}

/** The text of every generated file, by file name. */
export function renderCoreFiles(
  source: SrdSource,
  glossary: Glossary,
  fixes: ClassFixes,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(buildCoreContent(source, glossary, fixes)).map(([name, content]) => [
      `${name}.json`,
      stringifySorted(content),
    ]),
  );
}
