// Generated from src/domain/mechanics/srd/levelUpApply.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { LevelUpChoice, LevelUpResult } from '../../character/Advancement.ts';
import type { Character } from '../../character/Character.ts';
import {
  isBlocking,
  issue,
  issueIf,
  type ValidationIssueCode,
} from '../../character/ValidationIssue.ts';
import type { CharacterClass, RuleProfile } from '../../rules/RuleProfile.ts';
import { finalAbilityScores } from './abilityScores.ts';
import { attempt } from './attempt.ts';
import { activeEffects } from './effects.ts';
import { featChoiceIssues } from './featChoices.ts';
import { hitPointIssues, multiclassIssues, subclassIssues } from './levelUp/classIssues.ts';
import { swapIssues } from './levelUp/featIssues.ts';
import type { Context } from './levelUp/LevelUpContext.ts';
import { requestIssues, unexpectedIssues } from './levelUp/pickIssues.ts';
import { withPicks } from './levelUp/withPicks.ts';
import { srdLevelUpOptions } from './levelUpOptions.ts';
import { replacementIssues } from './replacements.ts';
import { resolveCharacter } from './resolveCharacter.ts';
import { spellIssues, spellLimits } from './spellRules.ts';
import { srdDerivation } from './srdDerivation.ts';
import { weaponMasteryIssues } from './weaponMasteries.ts';

const refusal = (code: ValidationIssueCode, subject: string): LevelUpResult => ({
  ok: false,
  issues: [issue(code, subject)],
});

/**
 * Takes the level, if the XP, the class and every pick allow it: the hit points rolled or fixed,
 * the subclass, what the new features ask for, the feats and their increases, the skills and tools
 * of a class joined, and the spells after the level. The character it gives has the hit points
 * the level adds on top of its current ones, unless it has none left: a level raises nobody from the ground.
 */
export function srdApplyLevelUp(
  character: Character,
  choice: LevelUpChoice,
  profile: RuleProfile,
): LevelUpResult {
  const options = srdLevelUpOptions(character, profile);
  if (options.blocked !== null) {
    return refusal(options.blocked, character.id);
  }
  const option = options.classes.find(({ classId }) => classId === choice.classId);
  if (option === undefined) {
    const known = profile.classes.some(({ id }) => id === choice.classId);
    return refusal(known ? 'multiclass-prerequisite' : 'unknown-class', choice.classId);
  }
  const resolved = resolveCharacter(character, profile);
  const context: Context = {
    resolved,
    scores: finalAbilityScores(resolved, activeEffects(resolved)),
    definition: profile.classes.find(({ id }) => id === choice.classId) as CharacterClass,
    option,
    choice,
  };
  const requests = [
    ...option.featureChoices,
    ...option.subclasses
      .filter(({ subclassId }) => subclassId === choice.subclassId)
      .flatMap(({ featureChoices }) => featureChoices),
  ];
  const issues = [
    ...hitPointIssues(option, choice),
    ...subclassIssues(option, choice),
    ...requests.flatMap((request) => requestIssues(request, context)),
    ...unexpectedIssues(requests, choice),
    ...multiclassIssues(option, choice.multiclass),
    ...choice.fightingStyleSwaps.flatMap((swap) => swapIssues(swap, context)),
    ...issueIf(
      choice.featChoices !== null && choice.featChoices.length !== character.feats.length,
      'feature-choice-count-mismatch',
      'feat-choices',
      character.feats.length,
    ),
  ];
  if (issues.some(isBlocking)) {
    return { ok: false, issues };
  }
  const gained = choice.hitPoints.kind === 'roll' ? choice.hitPoints.value : option.fixedHitPoints;
  const next = withPicks(character, context, requests, gained);
  const after = attempt(() => resolveCharacter(next, profile));
  if (after.issue !== null) {
    return { ok: false, issues: [after.issue] };
  }
  const afterIssues = [
    ...featChoiceIssues(after.value),
    ...weaponMasteryIssues(after.value),
    ...replacementIssues(resolved, next, choice.classId),
    ...spellIssues(choice.spells, spellLimits(after.value), profile),
  ];
  if (afterIssues.some(isBlocking)) {
    return { ok: false, issues: afterIssues };
  }
  const { current } = next.hitPoints;
  const extra =
    srdDerivation.derive(next, profile).maxHitPoints -
    srdDerivation.derive(character, profile).maxHitPoints;
  return {
    ok: true,
    warnings: [...issues, ...afterIssues],
    character: {
      ...next,
      hitPoints: { ...next.hitPoints, current: current > 0 ? current + extra : current },
    },
  };
}
