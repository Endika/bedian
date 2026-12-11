import { loadSrdLayer } from '../../../src/content/srd-5.2';
import {
  type AbilityScores,
  CHARACTER_SCHEMA_VERSION,
  type Character,
  type ClassLevels,
  type EquipmentEntry,
  type FeatSelection,
} from '../../../src/domain/character/Character';
import type { RuleProfile } from '../../../src/domain/rules/RuleProfile';
import { resolveProfile } from '../../../src/domain/rules/resolveProfile';
import { noSpells } from './spells';

/** The real SRD 5.2 profile, resolved from the layer. */
export async function srdProfile(): Promise<RuleProfile> {
  return resolveProfile([await loadSrdLayer()]);
}

export const abilityScores = (
  str: number,
  dex: number,
  con: number,
  int: number,
  wis: number,
  cha: number,
): AbilityScores => ({ str, dex, con, int, wis, cha });

export const classLevels = (
  classId: string,
  level: number,
  overrides: Partial<ClassLevels> = {},
): ClassLevels => ({ classId, subclassId: null, level, hitPointRolls: [], ...overrides });

export const worn = (itemId: string): EquipmentEntry => ({ itemId, quantity: 1, equipped: true });
export const carried = (itemId: string): EquipmentEntry => ({
  itemId,
  quantity: 1,
  equipped: false,
});

/** An Ability Score Improvement taken at a level of a class. */
export const abilityScoreImprovement = (
  classId: string,
  level: number,
  abilityIncreases: FeatSelection['abilityIncreases'],
): FeatSelection => ({
  featId: 'ability-score-improvement',
  source: { kind: 'class', classId, level },
  choices: null,
  abilityIncreases,
});

/** A feat picked at a level of the fighter, with nothing to choose and no increase. */
export const feat = (featId: string, overrides: Partial<FeatSelection> = {}): FeatSelection => ({
  featId,
  source: { kind: 'class', classId: 'fighter', level: 1 },
  choices: null,
  abilityIncreases: {},
  ...overrides,
});

/** A level 1 human soldier fighter with average scores and nothing equipped. */
export function makeCharacter(overrides: Partial<Character> = {}): Character {
  return {
    schemaVersion: CHARACTER_SCHEMA_VERSION,
    id: 'character-1',
    name: 'Aldara',
    grammaticalGender: 'feminine',
    speciesId: 'human',
    speciesChoices: {},
    speciesSpellcastingAbility: null,
    backgroundId: 'soldier',
    alignmentId: null,
    classes: [classLevels('fighter', 1)],
    baseAbilityScores: abilityScores(10, 10, 10, 10, 10, 10),
    backgroundAbilityIncreases: {},
    classFeatureChoices: {},
    weaponMasteryIds: {},
    feats: [],
    originFeats: { background: null, species: null },
    proficiencies: {
      skillIds: [],
      expertiseSkillIds: [],
      toolIds: [],
      backgroundToolId: null,
      languageIds: [],
      weaponIds: [],
    },
    equipment: [],
    coins: {},
    spells: noSpells,
    hitPoints: { current: 1, temporary: 0 },
    xp: 0,
    personality: null,
    notes: '',
    creation: {
      abilityScoreMethod: { kind: 'standard-array' },
      startingEquipment: { classPackageId: 'a', backgroundPackageId: 'a' },
      purchases: [],
    },
    ...overrides,
  };
}
