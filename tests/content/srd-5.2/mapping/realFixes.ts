import choices from '../../../../src/content/srd-5.2/fixes/choices.json';
import lineageSpells from '../../../../src/content/srd-5.2/fixes/lineage-spells.json';
import magicItemRestrictions from '../../../../src/content/srd-5.2/fixes/magic-item-restrictions.json';
import magicItemVariants from '../../../../src/content/srd-5.2/fixes/magic-item-variants.json';
import monsterForms from '../../../../src/content/srd-5.2/fixes/monster-forms.json';
import monsterInitiatives from '../../../../src/content/srd-5.2/fixes/monster-initiatives.json';
import monsterRecords from '../../../../src/content/srd-5.2/fixes/monster-records.json';
import monsterSpeeds from '../../../../src/content/srd-5.2/fixes/monster-speeds.json';
import optionGrants from '../../../../src/content/srd-5.2/fixes/option-grants.json';
import optionPrerequisites from '../../../../src/content/srd-5.2/fixes/option-prerequisites.json';
import packages from '../../../../src/content/srd-5.2/fixes/packages.json';
import progressionColumns from '../../../../src/content/srd-5.2/fixes/progression-columns.json';
import ruleAliases from '../../../../src/content/srd-5.2/fixes/rule-aliases.json';
import ruleSections from '../../../../src/content/srd-5.2/fixes/rule-sections.json';
import speciesSpells from '../../../../src/content/srd-5.2/fixes/species-spells.json';
import subclassSpells from '../../../../src/content/srd-5.2/fixes/subclass-spells.json';
import toolCategories from '../../../../src/content/srd-5.2/fixes/tool-categories.json';
import unarmoredDefense from '../../../../src/content/srd-5.2/fixes/unarmored-defense.json';
import weaponMastery from '../../../../src/content/srd-5.2/fixes/weapon-mastery.json';
import { type ClassFixes, parseClassFixes } from '../../../../src/content/srd-5.2/mapping/fixes';

/** The fix data as it ships, checked by the parser. */
export const realFixes: ClassFixes = parseClassFixes({
  packages,
  choices,
  optionGrants,
  optionPrerequisites,
  unarmoredDefense,
  weaponMastery,
  toolCategories,
  subclassSpells,
  lineageSpells,
  speciesSpells,
  progressionColumns,
  magicItemRestrictions,
  magicItemVariants,
  monsterInitiatives,
  monsterSpeeds,
  monsterRecords,
  monsterForms,
  ruleSections,
  ruleAliases,
});

export const noFixes: ClassFixes = {
  packages: {},
  choices: {},
  optionGrants: {},
  optionPrerequisites: {},
  unarmoredDefense: {},
  weaponMastery: {},
  toolCategories: {},
  subclassSpells: {},
  lineageSpells: {},
  speciesSpells: {},
  progressionColumns: {},
  magicItemRestrictions: {},
  magicItemVariants: {},
  monsterInitiatives: {},
  monsterSpeeds: {},
  monsterRecords: {},
  monsterForms: {},
  ruleSections: [],
  ruleAliases: {},
};
