import type {
  Abbreviation,
  AbilityScoreGeneration,
  Alignment,
  LevelAdvancement,
  Trap,
  Travel,
  Trinket,
} from '../../../domain/rules/RuleProfile.ts';
import type { ClassFixes } from './fixes.ts';
import { type Glossary, translate } from './glossary.ts';

export const RANDOM_METHOD_TEXT = 'ability-score-random-method';

export function mapAbilityScoreGeneration(
  glossary: Glossary,
  { abilityScoreGeneration }: ClassFixes,
): AbilityScoreGeneration {
  return {
    ...abilityScoreGeneration,
    random: {
      ...abilityScoreGeneration.random,
      description: translate(glossary, 'texts', RANDOM_METHOD_TEXT),
    },
  };
}

export function mapLevelAdvancement(
  glossary: Glossary,
  { levelAdvancement, replacementRules }: ClassFixes,
): LevelAdvancement {
  const { levelOneHitPoints, fixedHitPoints, stepIds, spellbooks, meleeMasteryClassIds } =
    levelAdvancement;
  return {
    levelOneHitPoints,
    fixedHitPoints,
    spellbooks,
    replacements: replacementRules,
    meleeMasteryClassIds,
    steps: stepIds.map((id) => ({ id, ...translate(glossary, 'levelAdvancementSteps', id) })),
  };
}

export function mapTravel(glossary: Glossary, { travel }: ClassFixes): Travel {
  return {
    paces: travel.paces.map((pace) => ({
      ...pace,
      name: translate(glossary, 'travelPaces', pace.id).name,
    })),
    terrains: travel.terrains.map((terrain) => ({
      ...terrain,
      ...translate(glossary, 'travelTerrains', terrain.id),
    })),
  };
}

/** The short forms in the order of the Spanish alphabet. */
export function mapAbbreviations(glossary: Glossary): Abbreviation[] {
  return Object.entries(glossary.abbreviations)
    .map(([id, text]) => ({ id, ...text }))
    .sort((a, b) => a.abbreviation.localeCompare(b.abbreviation, 'es'));
}

/** The trinkets in the order of the roll that gives them: whole number keys iterate in ascending order. */
export function mapTrinkets(glossary: Glossary): Trinket[] {
  return Object.entries(glossary.trinkets).map(([id, { description }]) => ({
    id,
    roll: Number(id),
    description,
  }));
}

/** The alignments in the order of the glossary, which is that of the grid. */
export function mapAlignments(glossary: Glossary): Alignment[] {
  return Object.entries(glossary.alignments).map(([id, { name }]) => ({ id, name }));
}

export function mapTraps(glossary: Glossary, { trapSeverities }: ClassFixes): Trap[] {
  return trapSeverities.map(({ id, severities }) => ({
    id,
    severities,
    ...translate(glossary, 'traps', id),
  }));
}

/** Refuses a Spanish text of the tools that no table uses: the data changed. */
export function assertGameTextsUsed(glossary: Glossary, fixes: ClassFixes): void {
  const groups: readonly (readonly [keyof Glossary, readonly string[]])[] = [
    ['traps', fixes.trapSeverities.map(({ id }) => id)],
    ['travelPaces', fixes.travel.paces.map(({ id }) => id)],
    ['travelTerrains', fixes.travel.terrains.map(({ id }) => id)],
    ['levelAdvancementSteps', fixes.levelAdvancement.stepIds],
    ['texts', [RANDOM_METHOD_TEXT]],
  ];
  for (const [group, used] of groups) {
    for (const id of Object.keys(glossary[group])) {
      if (!used.includes(id)) {
        throw new Error(`The Spanish text "${group}" "${id}" matches no data`);
      }
    }
  }
}
