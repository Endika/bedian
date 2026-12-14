// Generated from src/domain/mechanics/srd/srdCreation.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../character/Character.ts';
import { issue, issueIf, type ValidationIssue } from '../../character/ValidationIssue.ts';
import type { RuleProfile } from '../../rules/RuleProfile.ts';
import { finalAbilityScores } from './abilityScores.ts';
import { attempt } from './attempt.ts';
import { abilityScoreMethodIssues, backgroundIncreaseIssues } from './creationAbilities.ts';
import { featIssues, featureOptionIssues, speciesChoiceIssues } from './creationChoices.ts';
import { equipmentIssues } from './creationEquipment.ts';
import { expertiseIssues, languageIssues, skillIssues, toolIssues } from './creationProficiencies.ts';
import { cantripRedundancyIssues } from './creationRedundancy.ts';
import { activeEffects } from './effects.ts';
import { featChoiceIssues } from './featChoices.ts';
import { choiceRequests } from './featureRequests.ts';
import { featuresOf, resolveCharacter } from './resolveCharacter.ts';
import { spellIssues, spellLimits } from './spellRules.ts';
import { srdDerivation } from './srdDerivation.ts';
import { weaponMasteryIssues } from './weaponMasteries.ts';

/**
 * What keeps a character from being a valid level 1 character of the SRD 5.2: what it uses must exist
 * in the profile, the scores must come from the method it names, the background, the class and the
 * species must have their picks, and the equipment, the spells and the hit points must be those of
 * a character that has just been made.
 */
export function srdValidateCreation(character: Character, profile: RuleProfile): ValidationIssue[] {
  const resolution = attempt(() => resolveCharacter(character, profile));
  if (resolution.issue !== null) {
    return [resolution.issue];
  }
  const resolved = resolution.value;
  if (resolved.totalLevel !== 1) {
    return [issue('not-level-one', character.id, 1)];
  }
  const { firstClass } = resolved;
  const requests = choiceRequests(featuresOf(firstClass), firstClass.definition, 1);
  const scores = finalAbilityScores(resolved, activeEffects(resolved));
  const maxHitPoints = srdDerivation.derive(character, profile).maxHitPoints;
  return [
    ...issueIf(
      firstClass.levels.subclassId !== null && 1 < firstClass.definition.subclassLevel,
      'subclass-before-its-level',
      String(firstClass.levels.subclassId),
    ),
    ...issueIf(
      character.alignmentId !== null &&
        !profile.alignments.some(({ id }) => id === character.alignmentId),
      'alignment-not-offered',
      character.alignmentId as string,
    ),
    ...abilityScoreMethodIssues(character.creation.abilityScoreMethod, character, profile),
    ...backgroundIncreaseIssues(character, resolved.background),
    ...speciesChoiceIssues(resolved),
    ...skillIssues(resolved, requests),
    ...expertiseIssues(resolved, requests),
    ...toolIssues(resolved),
    ...languageIssues(resolved, requests),
    ...featureOptionIssues(resolved, requests),
    ...featIssues(resolved, requests, scores),
    ...featChoiceIssues(resolved),
    ...weaponMasteryIssues(resolved),
    ...equipmentIssues(resolved),
    ...spellIssues(character.spells, spellLimits(resolved), profile),
    ...cantripRedundancyIssues(resolved),
    ...issueIf(
      firstClass.levels.hitPointRolls.length > 0,
      'hit-point-rolls-at-level-one',
      firstClass.definition.id,
    ),
    ...issueIf(
      character.hitPoints.current !== maxHitPoints || character.hitPoints.temporary !== 0,
      'hit-points-not-full',
      character.id,
      maxHitPoints,
    ),
    ...issueIf(
      character.xp < (profile.xpByLevel[0] as number) ||
        character.xp >= (profile.xpByLevel[1] as number),
      'xp-out-of-level',
      String(character.xp),
    ),
  ];
}
