// Generated from src/domain/mechanics/srd/levelUpOptions.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  ClassAdvancementOption,
  FeatureChoiceRequest,
  LevelUpOptions,
  MulticlassGrant,
} from '../../character/Advancement.ts';
import type { Character } from '../../character/Character.ts';
import type { AbilityId, CharacterClass, ClassFeature, RuleProfile } from '../../rules/RuleProfile.ts';
import { finalAbilityScores } from './abilityScores.ts';
import { advanceClass } from './classAdvancement.ts';
import { activeEffects } from './effects.ts';
import { type FeatRequest, featProblems, heldFeatIds } from './featPicks.ts';
import { choiceRequests } from './featureRequests.ts';
import { meetsMulticlassPrerequisite, multiclassEntry } from './multiclass.ts';
import { proficientSkillIds } from './proficiencies.ts';
import { featuresOf, type ResolvedCharacter, resolveCharacter } from './resolveCharacter.ts';
import { spellLimits } from './spellRules.ts';
import { masteryOffer } from './weaponMasteries.ts';

/** The character a level in the class would make before any pick, which the spell limits are read from. */
function afterLevel(character: Character, definition: CharacterClass, profile: RuleProfile) {
  const fixed = profile.levelAdvancement.fixedHitPoints[definition.id] as number;
  return {
    ...character,
    classes: advanceClass(character.classes, definition.id, null, fixed, fixed),
  };
}

function multiclassGrant(resolved: ResolvedCharacter, definition: CharacterClass): MulticlassGrant {
  const { profile } = resolved;
  const { skills, toolChoices } = multiclassEntry(profile, definition.id).proficiencies;
  const proficient = proficientSkillIds(resolved);
  const pool = (skillPool: 'class' | 'any'): string[] =>
    (skillPool === 'class'
      ? definition.skillChoices.options
      : profile.skills.map(({ id }) => id)
    ).filter((id) => !proficient.has(id));
  return {
    skills:
      skills === null
        ? { count: 0, skillIds: [] }
        : { count: skills.count, skillIds: pool(skills.pool) },
    tools:
      toolChoices === null
        ? { count: 0, toolIds: [] }
        : {
            count: toolChoices.count,
            toolIds: [...profile.items, ...profile.weapons, ...profile.armors]
              .filter(({ categories }) => categories.includes(toolChoices.categoryId))
              .map(({ id }) => id),
          },
  };
}

function optionFor(
  resolved: ResolvedCharacter,
  scores: ReadonlyMap<AbilityId, number>,
  definition: CharacterClass,
): ClassAdvancementOption {
  const { character, profile, totalLevel } = resolved;
  const existing = resolved.classes.find(({ levels }) => levels.classId === definition.id);
  const newLevel = (existing?.levels.level ?? 0) + 1;
  const eligible = (request: FeatRequest, featureId: string): string[] =>
    profile.feats
      .filter(
        (feat) =>
          featProblems(feat, request, {
            resolved,
            levelAfter: totalLevel + 1,
            scores,
            held: heldFeatIds(resolved),
            gaining: featureId,
          }).length === 0,
      )
      .map(({ id }) => id);
  const requests = (features: readonly ClassFeature[]): FeatureChoiceRequest[] =>
    choiceRequests(features, definition, newLevel).map((request) =>
      // Stryker disable next-line ConditionalExpression: any other choice has no feat category, so every feat would be refused and the list would be the same empty one
      request.choice.kind === 'feat'
        ? {
            ...request,
            eligibleFeatIds: eligible(request.choice, request.featureId),
          }
        : request,
    );
  return {
    classId: definition.id,
    isNew: existing === undefined,
    newLevel,
    hitDie: definition.hitDie,
    fixedHitPoints: profile.levelAdvancement.fixedHitPoints[definition.id] as number,
    subclasses:
      (existing?.levels.subclassId ?? null) === null && newLevel >= definition.subclassLevel
        ? definition.subclasses.map(({ id, features }) => ({
            subclassId: id,
            featureChoices: requests(features),
          }))
        : [],
    featureChoices: requests(existing === undefined ? definition.features : featuresOf(existing)),
    spells: spellLimits(resolveCharacter(afterLevel(character, definition, profile), profile)),
    weaponMasteries: masteryOffer(profile, definition, newLevel),
    multiclass: existing === undefined ? multiclassGrant(resolved, definition) : null,
  };
}

/** Whether the character may take a level in the class: one it has, or a new one whose prerequisites it and its classes meet. */
function canTake(
  resolved: ResolvedCharacter,
  scores: ReadonlyMap<AbilityId, number>,
  definition: CharacterClass,
): boolean {
  return (
    resolved.classes.some(({ levels }) => levels.classId === definition.id) ||
    [definition.id, ...resolved.classes.map(({ levels }) => levels.classId)].every((classId) =>
      meetsMulticlassPrerequisite(resolved.profile, classId, scores),
    )
  );
}

/**
 * What the character can pick for its next level, in each class it may take it in. Nothing when it
 * is at the maximum level of the profile or has not the XP of the next level.
 */
export function srdLevelUpOptions(character: Character, profile: RuleProfile): LevelUpOptions {
  const resolved = resolveCharacter(character, profile);
  const { totalLevel } = resolved;
  if (totalLevel >= profile.maxLevel) {
    return { totalLevel, xpRequired: null, blocked: 'max-level', classes: [] };
  }
  const xpRequired = profile.xpByLevel[totalLevel] as number;
  if (character.xp < xpRequired) {
    return { totalLevel, xpRequired, blocked: 'not-enough-xp', classes: [] };
  }
  const scores = finalAbilityScores(resolved, activeEffects(resolved));
  return {
    totalLevel,
    xpRequired,
    blocked: null,
    classes: profile.classes
      .filter((definition) => canTake(resolved, scores, definition))
      .map((definition) => optionFor(resolved, scores, definition)),
  };
}
