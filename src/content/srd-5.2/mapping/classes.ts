import type { AbilityId, CharacterClass, HitDie } from '../../../domain/rules/RuleProfile.ts';
import { assertFixesUsed, mapStartingEquipment } from './classEquipment.ts';
import {
  assertToolCategoriesUsed,
  indexWeaponsByPlural,
  mapPrimaryAbilities,
  mapPrimaryAbilityMode,
  mapProficiencies,
  mapSavingThrows,
  mapSkillChoices,
  mapToolProficiencies,
} from './classProficiencies.ts';
import {
  classLevels,
  featureLevels,
  mapProgression,
  mapSpellcasting,
  mapWeaponMastery,
} from './classTables.ts';
import { assertChoicesUsed, type FeatureContext, mapFeatures, mapSubclasses } from './features.ts';
import type { ClassFixes } from './fixes.ts';
import { type Glossary, translate } from './glossary.ts';
import type { RawClass, RawFeature, RawLevel, RawSpell } from './raw.ts';
import { assertSubclassSpellsUsed } from './subclassSpells.ts';

const HIT_DICE: readonly HitDie[] = [6, 8, 10, 12];

export interface ClassSource {
  readonly classes: readonly RawClass[];
  readonly levels: readonly RawLevel[];
  readonly features: readonly RawFeature[];
  readonly spells: readonly RawSpell[];
}

function hitDie(raw: RawClass): HitDie {
  const die = HIT_DICE.find((candidate) => candidate === raw.hit_die);
  if (die === undefined) {
    throw new Error(`Class "${raw.index}" has an unsupported hit die ${raw.hit_die}`);
  }
  return die;
}

function unarmoredDefense(
  classId: string,
  hasFeature: boolean,
  table: ClassFixes['unarmoredDefense'],
): AbilityId[] {
  const abilities = (table[classId] ?? []) as AbilityId[];
  if (hasFeature !== abilities.length > 0) {
    throw new Error(`Class "${classId}" has Unarmored Defense out of step with the data`);
  }
  return abilities;
}

/** What every class is mapped against, built once from the whole source. */
interface Context {
  readonly source: ClassSource;
  readonly featureIds: ReadonlySet<string>;
  readonly weaponsByPlural: ReadonlyMap<string, string>;
  readonly glossary: Glossary;
  readonly fixes: ClassFixes;
  readonly spellIds: ReadonlySet<string>;
  readonly features: FeatureContext;
}

function mapClass(raw: RawClass, context: Context): CharacterClass {
  const { source, featureIds, weaponsByPlural, glossary, fixes, spellIds } = context;
  const { levelsOf } = context.features;
  const feature = (name: string) => `${raw.index}-${name}`;
  const levelsFor = (name: string): readonly number[] => {
    const levels = levelsOf.get(feature(name));
    if (levels === undefined) {
      throw new Error(`Class "${raw.index}" has no "${name}" levels`);
    }
    return levels;
  };
  const rows = classLevels(raw.index, source.levels);
  const proficiencies = mapProficiencies(raw, weaponsByPlural);
  return {
    id: raw.index,
    name: translate(glossary, 'classes', raw.index).name,
    hitDie: hitDie(raw),
    primaryAbilities: mapPrimaryAbilities(raw),
    primaryAbilityMode: mapPrimaryAbilityMode(raw),
    savingThrows: mapSavingThrows(raw),
    skillChoices: mapSkillChoices(raw),
    armorProficiencies: proficiencies.armor,
    weaponProficiencies: proficiencies.weapons,
    toolProficiencies: mapToolProficiencies(raw, proficiencies.tools, fixes.toolCategories),
    startingEquipment: mapStartingEquipment(raw, glossary, fixes.packages),
    unarmoredDefense: unarmoredDefense(
      raw.index,
      featureIds.has(feature('unarmored-defense')),
      fixes.unarmoredDefense,
    ),
    spellcasting: mapSpellcasting(raw, rows),
    weaponMasteryByLevel: mapWeaponMastery(
      raw.index,
      rows,
      featureIds.has(feature('weapon-mastery')),
      fixes.weaponMastery,
    ),
    subclassLevel: levelsFor('subclass')[0] as number,
    abilityScoreImprovementLevels: [...levelsFor('ability-score-improvement')],
    progression: mapProgression(
      raw.index,
      rows,
      glossary,
      fixes.progressionColumns[raw.index] ?? [],
    ),
    features: mapFeatures(source.features, raw.index, undefined, context.features),
    subclasses: mapSubclasses(raw, source.features, context.features, spellIds),
  };
}

/**
 * Refuses every fix, pick or tool category of the tables of this module that the data no
 * longer needs. It runs on the whole SRD data, so the importer calls it, not each mapping.
 */
export function assertClassTablesUsed(source: ClassSource, fixes: ClassFixes): void {
  assertFixesUsed(source.classes, fixes.packages);
  assertToolCategoriesUsed(source.classes, fixes.toolCategories);
  assertChoicesUsed(new Set(source.features.map(({ index }) => index)), fixes);
  const classIds = new Set(source.classes.map(({ index }) => index));
  for (const id of Object.keys(fixes.progressionColumns)) {
    if (!classIds.has(id)) {
      throw new Error(`The extra table columns of class "${id}" match no class`);
    }
  }
  assertSubclassSpellsUsed(
    new Set(source.classes.flatMap(({ subclasses }) => subclasses.map(({ index }) => index))),
    fixes.subclassSpells,
  );
}

export function mapClasses(
  source: ClassSource,
  weapons: readonly { readonly id: string }[],
  glossary: Glossary,
  fixes: ClassFixes,
): CharacterClass[] {
  const featureIds = new Set(source.features.map(({ index }) => index));
  const levelsOf = featureLevels(source.levels);
  const context: Context = {
    source,
    featureIds,
    weaponsByPlural: indexWeaponsByPlural(weapons),
    glossary,
    fixes,
    spellIds: new Set(source.spells.map(({ index }) => index)),
    features: { levelsOf, glossary, fixes },
  };
  const classes = source.classes.map((raw) => mapClass(raw, context));
  const mapped = classes.reduce(
    (total, { features, subclasses }) =>
      total + features.length + subclasses.reduce((sum, sub) => sum + sub.features.length, 0),
    0,
  );
  if (mapped !== source.features.length) {
    throw new Error(
      `${source.features.length - mapped} features of the data belong to no class or subclass`,
    );
  }
  return classes;
}
