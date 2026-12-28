import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderCoreFiles } from '../../src/content/srd-5.2/mapping/build.ts';
import { assertClassTablesUsed } from '../../src/content/srd-5.2/mapping/classes.ts';
import { assertCreatureTermsUsed } from '../../src/content/srd-5.2/mapping/creatures.ts';
import { parseClassFixes } from '../../src/content/srd-5.2/mapping/fixes.ts';
import { assertGameTextsUsed } from '../../src/content/srd-5.2/mapping/gameTables.ts';
import {
  assertMagicItemFixesUsed,
  assertMagicItemTextsUsed,
} from '../../src/content/srd-5.2/mapping/magicItems.ts';
import { assertMonsterTextsUsed } from '../../src/content/srd-5.2/mapping/monsters.ts';
import { assertPoisonTextsUsed } from '../../src/content/srd-5.2/mapping/poisons.ts';
import { assertRuleTextsUsed } from '../../src/content/srd-5.2/mapping/rules.ts';
import { assertSpeciesSpellsUsed } from '../../src/content/srd-5.2/mapping/species.ts';
import {
  assertSpellEffectsUsed,
  assertSpellTermsUsed,
  assertSpellTextsUsed,
} from '../../src/content/srd-5.2/mapping/spells.ts';
import { readSource } from './sources.mjs';

/* v8 ignore start */
// Stryker disable all
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const cacheDir = path.join(root, '.cache/srd');
const contentDir = path.join(root, 'src/content/srd-5.2');

const readJson = (file) => JSON.parse(readFileSync(file, 'utf-8'));
const glossary = {
  ...readJson(path.join(contentDir, 'glossary.es.json')),
  monsters: readJson(path.join(contentDir, 'glossary.monsters.es.json')),
  ...readJson(path.join(contentDir, 'glossary.rules.es.json')),
};
const fixesDir = path.join(contentDir, 'fixes');
const fixes = parseClassFixes({
  packages: readJson(path.join(fixesDir, 'packages.json')),
  packContents: readJson(path.join(fixesDir, 'pack-contents.json')),
  choices: readJson(path.join(fixesDir, 'choices.json')),
  featureLanguages: readJson(path.join(fixesDir, 'feature-languages.json')),
  optionGrants: readJson(path.join(fixesDir, 'option-grants.json')),
  optionPrerequisites: readJson(path.join(fixesDir, 'option-prerequisites.json')),
  featIncreases: readJson(path.join(fixesDir, 'feat-increases.json')),
  featChoices: readJson(path.join(fixesDir, 'feat-choices.json')),
  replacementRules: readJson(path.join(fixesDir, 'replacement-rules.json')),
  effects: readJson(path.join(fixesDir, 'effects.json')),
  weaponMastery: readJson(path.join(fixesDir, 'weapon-mastery.json')),
  toolCategories: readJson(path.join(fixesDir, 'tool-categories.json')),
  subclassSpells: readJson(path.join(fixesDir, 'subclass-spells.json')),
  lineageSpells: readJson(path.join(fixesDir, 'lineage-spells.json')),
  speciesSpells: readJson(path.join(fixesDir, 'species-spells.json')),
  spellEffects: readJson(path.join(fixesDir, 'spell-effects.json')),
  progressionColumns: readJson(path.join(fixesDir, 'progression-columns.json')),
  magicItemRestrictions: readJson(path.join(fixesDir, 'magic-item-restrictions.json')),
  magicItemVariants: readJson(path.join(fixesDir, 'magic-item-variants.json')),
  monsterInitiatives: readJson(path.join(fixesDir, 'monster-initiatives.json')),
  monsterSpeeds: readJson(path.join(fixesDir, 'monster-speeds.json')),
  monsterRecords: readJson(path.join(fixesDir, 'monster-records.json')),
  monsterForms: readJson(path.join(fixesDir, 'monster-forms.json')),
  ruleSections: readJson(path.join(fixesDir, 'rule-sections.json')),
  ruleAliases: readJson(path.join(fixesDir, 'rule-aliases.json')),
  abilityScoreGeneration: readJson(path.join(fixesDir, 'ability-score-generation.json')),
  languageTables: readJson(path.join(fixesDir, 'language-tables.json')),
  levelAdvancement: readJson(path.join(fixesDir, 'level-advancement.json')),
  startingAtHigherLevels: readJson(path.join(fixesDir, 'starting-at-higher-levels.json')),
  multiclassing: readJson(path.join(fixesDir, 'multiclassing.json')),
  travel: readJson(path.join(fixesDir, 'travel.json')),
  encounterXpBudget: readJson(path.join(fixesDir, 'encounter-xp-budget.json')),
  trapSeverities: readJson(path.join(fixesDir, 'traps.json')),
});
const source = readSource((fileName) => readJson(path.join(cacheDir, fileName)));

assertClassTablesUsed(source, fixes);
assertSpeciesSpellsUsed(source.species, fixes);
assertSpellTextsUsed(source.spells, glossary);
assertSpellTermsUsed(source.spells, glossary);
assertSpellEffectsUsed(source.spells, fixes.spellEffects);
assertMagicItemTextsUsed(source.magicItems, glossary, fixes);
assertMagicItemFixesUsed(source.magicItems, fixes);
assertPoisonTextsUsed(source.poisons, glossary);
assertCreatureTermsUsed(glossary);
assertMonsterTextsUsed(source.monsters, glossary, fixes);
assertRuleTextsUsed(glossary, fixes.ruleSections, fixes.ruleAliases);
assertGameTextsUsed(glossary, fixes);
const files = renderCoreFiles(source, glossary, fixes);
mkdirSync(contentDir, { recursive: true });
for (const [fileName, text] of Object.entries(files)) {
  writeFileSync(path.join(contentDir, fileName), text);
  console.log(`Wrote ${fileName}`);
}
// Stryker restore all
/* v8 ignore stop */
