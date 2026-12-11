import type { Character } from '../../character/Character';
import { issue, issueIf, type ValidationIssue } from '../../character/ValidationIssue';
import type { RuleProfile } from '../../rules/RuleProfile';
import { finalAbilityScores } from './abilityScores';
import { attempt } from './attempt';
import { abilityScoreMethodIssues, backgroundIncreaseIssues } from './creationAbilities';
import { featIssues, featureOptionIssues, speciesChoiceIssues } from './creationChoices';
import { equipmentIssues } from './creationEquipment';
import { expertiseIssues, languageIssues, skillIssues, toolIssues } from './creationProficiencies';
import { cantripRedundancyIssues } from './creationRedundancy';
import { activeEffects } from './effects';
import { featChoiceIssues } from './featChoices';
import { choiceRequests } from './featureRequests';
import { featuresOf, resolveCharacter } from './resolveCharacter';
import { spellIssues, spellLimits } from './spellRules';
import { srdDerivation } from './srdDerivation';
import { weaponMasteryIssues } from './weaponMasteries';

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
