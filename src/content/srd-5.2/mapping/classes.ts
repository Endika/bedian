import type { AbilityId, CharacterClass, HitDie } from '../../../domain/rules/RuleProfile.ts';
import { assertFixesUsed, mapStartingEquipment } from './classEquipment.ts';
import {
  assertToolCategoriesUsed,
  indexWeaponsByPlural,
  mapPrimaryAbilities,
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
import { assertChoicesUsed, mapFeatures, mapSubclasses } from './features.ts';
import { type Glossary, translate } from './glossary.ts';
import type { RawClass, RawFeature, RawLevel } from './raw.ts';

const HIT_DICE: readonly HitDie[] = [6, 8, 10, 12];

/**
 * What the Spanish SRD adds to the base armor class without armor. The data has no field for
 * it: it is a feature text.
 */
const UNARMORED_DEFENSE: Readonly<Record<string, readonly AbilityId[]>> = {
  barbarian: ['con'],
  monk: ['wis'],
};

export interface ClassSource {
  readonly classes: readonly RawClass[];
  readonly levels: readonly RawLevel[];
  readonly features: readonly RawFeature[];
}

function hitDie(raw: RawClass): HitDie {
  const die = HIT_DICE.find((candidate) => candidate === raw.hit_die);
  if (die === undefined) {
    throw new Error(`Class "${raw.index}" has an unsupported hit die ${raw.hit_die}`);
  }
  return die;
}

function unarmoredDefense(classId: string, hasFeature: boolean): AbilityId[] {
  const abilities = UNARMORED_DEFENSE[classId] ?? [];
  if (hasFeature !== abilities.length > 0) {
    throw new Error(`Class "${classId}" has Unarmored Defense out of step with the data`);
  }
  return [...abilities];
}

/** What every class is mapped against, built once from the whole source. */
interface Context {
  readonly source: ClassSource;
  readonly featureIds: ReadonlySet<string>;
  readonly levelsOf: ReadonlyMap<string, readonly number[]>;
  readonly weaponsByPlural: ReadonlyMap<string, string>;
  readonly glossary: Glossary;
}

function mapClass(raw: RawClass, context: Context): CharacterClass {
  const { source, featureIds, levelsOf, weaponsByPlural, glossary } = context;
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
    savingThrows: mapSavingThrows(raw),
    skillChoices: mapSkillChoices(raw),
    armorProficiencies: proficiencies.armor,
    weaponProficiencies: proficiencies.weapons,
    toolProficiencies: mapToolProficiencies(raw, proficiencies.tools),
    startingEquipment: mapStartingEquipment(raw, glossary),
    unarmoredDefense: unarmoredDefense(raw.index, featureIds.has(feature('unarmored-defense'))),
    spellcasting: mapSpellcasting(raw, rows),
    weaponMasteryByLevel: mapWeaponMastery(
      raw.index,
      rows,
      featureIds.has(feature('weapon-mastery')),
    ),
    subclassLevel: levelsFor('subclass')[0] as number,
    abilityScoreImprovementLevels: [...levelsFor('ability-score-improvement')],
    progression: mapProgression(raw.index, rows, glossary),
    features: mapFeatures(source.features, raw.index, undefined, levelsOf, glossary),
    subclasses: mapSubclasses(raw, source.features, levelsOf, glossary),
  };
}

/**
 * Refuses every fix, pick or tool category of the tables of this module that the data no
 * longer needs. It runs on the whole SRD data, so the importer calls it, not each mapping.
 */
export function assertClassTablesUsed(source: ClassSource): void {
  assertFixesUsed(source.classes);
  assertToolCategoriesUsed(source.classes);
  assertChoicesUsed(new Set(source.features.map(({ index }) => index)));
}

export function mapClasses(
  source: ClassSource,
  weapons: readonly { readonly id: string }[],
  glossary: Glossary,
): CharacterClass[] {
  const featureIds = new Set(source.features.map(({ index }) => index));
  const context: Context = {
    source,
    featureIds,
    levelsOf: featureLevels(source.levels),
    weaponsByPlural: indexWeaponsByPlural(weapons),
    glossary,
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
