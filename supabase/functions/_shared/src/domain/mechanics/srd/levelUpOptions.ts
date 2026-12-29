// Generated from src/domain/mechanics/srd/levelUpOptions.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  ClassAdvancementOption,
  FeatureChoiceRequest,
  LevelUpOptions,
  MulticlassGrant,
  UnmetPrerequisite,
} from '../../character/Advancement.ts';
import type { Character } from '../../character/Character.ts';
import type { AbilityId, CharacterClass, ClassFeature, RuleProfile } from '../../rules/RuleProfile.ts';
import { finalAbilityScores } from './abilityScores.ts';
import { advanceClass } from './classAdvancement.ts';
import { activeEffects } from './effects.ts';
import { type FeatRequest, featProblems, heldFeatIds } from './featPicks.ts';
import { choiceRequests } from './featureRequests.ts';
import { multiclassEntry, unmetPrerequisite } from './multiclass.ts';
import { proficientSkillIds } from './proficiencies.ts';
import { featuresOf, type ResolvedCharacter, resolveCharacter } from './resolveCharacter.ts';
import { spellLimits } from './spellRules.ts';
import { masteryOffer } from './weaponMasteries.ts';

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

/** None for a class it has already. */
function unmetFor(
  { classes, profile }: ResolvedCharacter,
  scores: ReadonlyMap<AbilityId, number>,
  { id }: CharacterClass,
): UnmetPrerequisite[] {
  const held = classes.map(({ levels }) => levels.classId);
  if (held.includes(id)) return [];
  return [id, ...held]
    .map((classId) => unmetPrerequisite(profile, classId, scores))
    .filter((unmet) => unmet !== null);
}

export function srdLevelUpOptions(character: Character, profile: RuleProfile): LevelUpOptions {
  const resolved = resolveCharacter(character, profile);
  const { totalLevel } = resolved;
  if (totalLevel >= profile.maxLevel) {
    return { totalLevel, xpRequired: null, blocked: 'max-level', classes: [], barred: [] };
  }
  const xpRequired = profile.xpByLevel[totalLevel] as number;
  if (character.xp < xpRequired) {
    return { totalLevel, xpRequired, blocked: 'not-enough-xp', classes: [], barred: [] };
  }
  const scores = finalAbilityScores(resolved, activeEffects(resolved));
  const all = profile.classes.map((definition) => ({
    definition,
    unmet: unmetFor(resolved, scores, definition),
  }));
  return {
    totalLevel,
    xpRequired,
    blocked: null,
    classes: all
      .filter(({ unmet }) => unmet.length === 0)
      .map(({ definition }) => optionFor(resolved, scores, definition)),
    barred: all
      .filter(({ unmet }) => unmet.length > 0)
      .map(({ definition, unmet }) => ({ classId: definition.id, unmet })),
  };
}
