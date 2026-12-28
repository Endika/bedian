import abilityScoreGeneration from '../../../../src/content/srd-5.2/fixes/ability-score-generation.json';
import choices from '../../../../src/content/srd-5.2/fixes/choices.json';
import effects from '../../../../src/content/srd-5.2/fixes/effects.json';
import encounterXpBudget from '../../../../src/content/srd-5.2/fixes/encounter-xp-budget.json';
import featChoices from '../../../../src/content/srd-5.2/fixes/feat-choices.json';
import featIncreases from '../../../../src/content/srd-5.2/fixes/feat-increases.json';
import featureLanguages from '../../../../src/content/srd-5.2/fixes/feature-languages.json';
import languageTables from '../../../../src/content/srd-5.2/fixes/language-tables.json';
import levelAdvancement from '../../../../src/content/srd-5.2/fixes/level-advancement.json';
import lineageSpells from '../../../../src/content/srd-5.2/fixes/lineage-spells.json';
import magicItemRestrictions from '../../../../src/content/srd-5.2/fixes/magic-item-restrictions.json';
import magicItemVariants from '../../../../src/content/srd-5.2/fixes/magic-item-variants.json';
import monsterForms from '../../../../src/content/srd-5.2/fixes/monster-forms.json';
import monsterInitiatives from '../../../../src/content/srd-5.2/fixes/monster-initiatives.json';
import monsterRecords from '../../../../src/content/srd-5.2/fixes/monster-records.json';
import monsterSpeeds from '../../../../src/content/srd-5.2/fixes/monster-speeds.json';
import multiclassing from '../../../../src/content/srd-5.2/fixes/multiclassing.json';
import optionGrants from '../../../../src/content/srd-5.2/fixes/option-grants.json';
import optionPrerequisites from '../../../../src/content/srd-5.2/fixes/option-prerequisites.json';
import packContents from '../../../../src/content/srd-5.2/fixes/pack-contents.json';
import packages from '../../../../src/content/srd-5.2/fixes/packages.json';
import progressionColumns from '../../../../src/content/srd-5.2/fixes/progression-columns.json';
import replacementRules from '../../../../src/content/srd-5.2/fixes/replacement-rules.json';
import ruleAliases from '../../../../src/content/srd-5.2/fixes/rule-aliases.json';
import ruleSections from '../../../../src/content/srd-5.2/fixes/rule-sections.json';
import speciesSpells from '../../../../src/content/srd-5.2/fixes/species-spells.json';
import spellEffects from '../../../../src/content/srd-5.2/fixes/spell-effects.json';
import startingAtHigherLevels from '../../../../src/content/srd-5.2/fixes/starting-at-higher-levels.json';
import subclassSpells from '../../../../src/content/srd-5.2/fixes/subclass-spells.json';
import toolCategories from '../../../../src/content/srd-5.2/fixes/tool-categories.json';
import trapSeverities from '../../../../src/content/srd-5.2/fixes/traps.json';
import travel from '../../../../src/content/srd-5.2/fixes/travel.json';
import weaponMastery from '../../../../src/content/srd-5.2/fixes/weapon-mastery.json';
import { type ClassFixes, parseClassFixes } from '../../../../src/content/srd-5.2/mapping/fixes';

/** The fix data as it ships, checked by the parser. */
export const realFixes: ClassFixes = parseClassFixes({
  packages,
  packContents,
  choices,
  optionGrants,
  optionPrerequisites,
  featIncreases,
  featChoices,
  replacementRules,
  effects,
  weaponMastery,
  toolCategories,
  featureLanguages,
  subclassSpells,
  lineageSpells,
  speciesSpells,
  spellEffects,
  progressionColumns,
  magicItemRestrictions,
  magicItemVariants,
  monsterInitiatives,
  monsterSpeeds,
  monsterRecords,
  monsterForms,
  ruleSections,
  ruleAliases,
  abilityScoreGeneration,
  languageTables,
  levelAdvancement,
  startingAtHigherLevels,
  multiclassing,
  travel,
  encounterXpBudget,
  trapSeverities,
});

export const noFixes: ClassFixes = {
  packages: {},
  packContents: {},
  choices: {},
  optionGrants: {},
  optionPrerequisites: {},
  featIncreases: {},
  featChoices: {},
  replacementRules: {},
  effects: {},
  weaponMastery: {},
  toolCategories: {},
  featureLanguages: {},
  subclassSpells: {},
  lineageSpells: {},
  speciesSpells: {},
  spellEffects: {},
  progressionColumns: {},
  magicItemRestrictions: {},
  magicItemVariants: {},
  monsterInitiatives: {},
  monsterSpeeds: {},
  monsterRecords: {},
  monsterForms: {},
  ruleSections: [],
  ruleAliases: {},
  abilityScoreGeneration: {
    standardArray: [],
    random: { rolls: 6, dice: 4, sides: 6, keepHighest: 3 },
    pointBuy: { budget: 0, costs: [] },
    standardArrayByClass: [],
  },
  languageTables: { standard: { sides: 12, knownByAllId: 'common', chosenCount: 2, rows: [] } },
  levelAdvancement: {
    levelOneHitPoints: {},
    fixedHitPoints: {},
    stepIds: [],
    spellbooks: {},
    meleeMasteryClassIds: [],
  },
  startingAtHigherLevels: [],
  multiclassing: { minimumScore: 13, classes: [], casterSpellSlots: [] },
  travel: { paces: [], terrains: [] },
  encounterXpBudget: [],
  trapSeverities: [],
};
