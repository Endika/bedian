// Generated from src/domain/mechanics/srd/levelUpApply.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  ClassAdvancementOption,
  FeatDetails,
  FeatureChoiceRequest,
  FightingStyleSwap,
  LevelUpChoice,
  LevelUpResult,
} from '../../character/Advancement.ts';
import type { Character, FeatChoices, FeatSelection } from '../../character/Character.ts';
import {
  isBlocking,
  issue,
  issueIf,
  type ValidationIssue,
  type ValidationIssueCode,
  warning,
} from '../../character/ValidationIssue.ts';
import type { AbilityId, CharacterClass, RuleProfile } from '../../rules/RuleProfile.ts';
import { repeated } from '../../shared/lists.ts';
import { finalAbilityScores } from './abilityScores.ts';
import { attempt } from './attempt.ts';
import { advanceClass } from './classAdvancement.ts';
import { activeEffects } from './effects.ts';
import { featChoiceIssues } from './featChoices.ts';
import { featIncreaseIssues, featProblems, heldFeatIds } from './featPicks.ts';
import { type ChoiceOf, optionMet, picksFor } from './featureRequests.ts';
import { srdLevelUpOptions } from './levelUpOptions.ts';
import { proficientSkillIds } from './proficiencies.ts';
import { replacementIssues } from './replacements.ts';
import { type ResolvedCharacter, resolveCharacter } from './resolveCharacter.ts';
import { offeredSkillIds } from './skillOffers.ts';
import { spellIssues, spellLimits } from './spellRules.ts';
import { srdDerivation } from './srdDerivation.ts';
import { weaponMasteryIssues } from './weaponMasteries.ts';

const NO_DETAILS: FeatDetails = { choices: null, abilityIncreases: {} };

const where = ({ featureId, choice }: FeatureChoiceRequest): string => `${featureId}.${choice.id}`;

const detailsOf = (details: LevelUpChoice['featDetails'], featId: string): FeatDetails =>
  Object.hasOwn(details, featId) ? (details[featId] as FeatDetails) : NO_DETAILS;

interface Context {
  readonly resolved: ResolvedCharacter;
  readonly scores: ReadonlyMap<AbilityId, number>;
  readonly definition: CharacterClass;
  readonly option: ClassAdvancementOption;
  readonly choice: LevelUpChoice;
}

const wrongCount = (request: FeatureChoiceRequest, picks: readonly string[]): ValidationIssue[] =>
  issueIf(picks.length !== request.count, 'feature-choice-count-mismatch', where(request));

const isExpertise = ({ pool }: ChoiceOf<'skill'>): boolean => pool.source === 'proficient';

function skillIssues(
  request: FeatureChoiceRequest,
  choice: ChoiceOf<'skill'>,
  picks: readonly string[],
  { resolved, definition }: Context,
): ValidationIssue[] {
  const proficient = proficientSkillIds(resolved);
  const expertise = isExpertise(choice);
  const offered = offeredSkillIds(choice, resolved, definition);
  const held = expertise ? resolved.character.proficiencies.expertiseSkillIds : [...proficient];
  return [
    ...wrongCount(request, picks),
    ...picks
      .filter((id) => !offered.includes(id))
      .map((id) =>
        issue(
          expertise && !proficient.has(id) ? 'expertise-not-proficient' : 'skill-not-offered',
          id,
        ),
      ),
    ...[...repeated(picks), ...picks.filter((id) => held.includes(id))].map((id) =>
      expertise ? issue('expertise-duplicate', id) : warning('skill-redundant', id),
    ),
  ];
}

function languageIssues(
  request: FeatureChoiceRequest,
  picks: readonly string[],
  { resolved }: Context,
): ValidationIssue[] {
  const { profile, character } = resolved;
  const known = [
    profile.languageTables.standard.knownByAllId,
    ...character.proficiencies.languageIds,
  ];
  return [
    ...wrongCount(request, picks),
    ...picks
      .filter((id) => !profile.languages.some((language) => language.id === id))
      .map((id) => issue('language-not-offered', id)),
    ...[...repeated(picks), ...picks.filter((id) => known.includes(id))].map((id) =>
      warning('language-redundant', id),
    ),
  ];
}

function optionIssues(
  request: FeatureChoiceRequest,
  { options }: ChoiceOf<'options'>,
  picks: readonly string[],
  { option }: Context,
): ValidationIssue[] {
  return [
    ...wrongCount(request, picks),
    ...picks
      .filter((id) => !options.some((candidate) => candidate.id === id))
      .map((id) => issue('feature-option-not-offered', id)),
    ...repeated(picks).map((id) => issue('feature-option-duplicate', id)),
    ...options
      .filter((candidate) => picks.includes(candidate.id))
      .filter((candidate) => !optionMet(candidate, option.newLevel, picks))
      .map(({ id }) => issue('feature-option-prerequisite', id)),
  ];
}

const isAlternative = ({ alternatives }: ChoiceOf<'feat'>, pick: string | undefined): boolean =>
  alternatives.some(({ id }) => id === pick);

function featIssues(
  request: FeatureChoiceRequest,
  choice: ChoiceOf<'feat'>,
  picks: readonly string[],
  { resolved, scores, choice: levelUp }: Context,
): ValidationIssue[] {
  const [pick] = picks;
  if (picks.length !== 1 || isAlternative(choice, pick)) {
    return wrongCount(request, picks);
  }
  return resolved.profile.feats
    .filter(({ id }) => id === pick)
    .flatMap((feat) => [
      ...featProblems(feat, choice, {
        resolved,
        levelAfter: resolved.totalLevel + 1,
        scores,
        held: heldFeatIds(resolved),
        gaining: request.featureId,
      }).map((code) => issue(code, feat.id)),
      ...featIncreaseIssues(feat, detailsOf(levelUp.featDetails, feat.id).abilityIncreases, scores),
    ]);
}

/** What stops a fighting style feat being replaced by another feat of the category; a feat the profile lacks is reported when the character is resolved. */
function swapIssues(
  { from, to }: FightingStyleSwap,
  { resolved, scores }: Context,
): ValidationIssue[] {
  const held = resolved.featSelections.some(
    ({ feat }) => feat.id === from && feat.category === 'fighting-style',
  );
  return [
    ...issueIf(!held, 'fighting-style-swap-invalid', from),
    ...resolved.profile.feats
      .filter(({ id }) => id === to)
      .flatMap((feat) =>
        featProblems(
          feat,
          { category: 'fighting-style', anyFeat: false },
          {
            resolved,
            levelAfter: resolved.totalLevel + 1,
            scores,
            held: heldFeatIds(resolved),
            gaining: null,
          },
        ).map((code) => issue(code, to)),
      ),
  ];
}

function requestIssues(request: FeatureChoiceRequest, context: Context): ValidationIssue[] {
  const picks = picksFor(context.choice.picks, request);
  const { choice } = request;
  switch (choice.kind) {
    case 'skill':
      return skillIssues(request, choice, picks, context);
    case 'language':
      return languageIssues(request, picks, context);
    case 'options':
      return optionIssues(request, choice, picks, context);
    case 'feat':
      return featIssues(request, choice, picks, context);
  }
}

function unexpectedIssues(
  requests: readonly FeatureChoiceRequest[],
  { picks, featDetails }: LevelUpChoice,
): ValidationIssue[] {
  const asked = requests.map(where);
  const given = Object.entries(picks).flatMap(([featureId, byChoice]) =>
    Object.keys(byChoice).map((choiceId) => `${featureId}.${choiceId}`),
  );
  const pickedFeats = requests.flatMap((request) => picksFor(picks, request));
  return [
    ...given
      .filter((key) => !asked.includes(key))
      .map((key) => issue('feature-choice-unexpected', key)),
    ...Object.keys(featDetails)
      .filter((featId) => !pickedFeats.includes(featId))
      .map((featId) => issue('feature-choice-unexpected', featId)),
  ];
}

function subclassIssues(
  { subclasses, classId }: ClassAdvancementOption,
  { subclassId }: LevelUpChoice,
): ValidationIssue[] {
  if (subclasses.length === 0) {
    return subclassId === null ? [] : [issue('subclass-not-offered', subclassId)];
  }
  return issueIf(subclassId === null, 'subclass-required', classId);
}

function pickGroupIssues(
  group: { readonly count: number },
  offered: readonly string[],
  picks: readonly string[],
  count: string,
): ValidationIssue[] {
  return [
    ...issueIf(picks.length !== group.count, 'multiclass-choice-invalid', count),
    ...picks
      .filter((id) => !offered.includes(id))
      .map((id) => issue('multiclass-choice-invalid', id)),
    ...repeated(picks).map((id) => issue('multiclass-choice-invalid', id)),
  ];
}

function multiclassIssues(
  { multiclass }: ClassAdvancementOption,
  chosen: LevelUpChoice['multiclass'],
): ValidationIssue[] {
  if (multiclass === null) {
    return [...chosen.skillIds, ...chosen.toolIds].map((id) =>
      issue('multiclass-choice-invalid', id),
    );
  }
  return [
    ...pickGroupIssues(multiclass.skills, multiclass.skills.skillIds, chosen.skillIds, 'skills'),
    ...pickGroupIssues(multiclass.tools, multiclass.tools.toolIds, chosen.toolIds, 'tools'),
  ];
}

function hitPointIssues(
  { hitDie, classId }: ClassAdvancementOption,
  { hitPoints }: LevelUpChoice,
): ValidationIssue[] {
  return issueIf(
    hitPoints.kind === 'roll' &&
      !(Number.isInteger(hitPoints.value) && hitPoints.value >= 1 && hitPoints.value <= hitDie),
    'hit-points-roll-out-of-range',
    classId,
  );
}

const pickedBy = (
  requests: readonly FeatureChoiceRequest[],
  choice: LevelUpChoice,
  wanted: (request: FeatureChoiceRequest) => boolean,
): string[] => requests.filter(wanted).flatMap((request) => picksFor(choice.picks, request));

/** What the options and the alternatives to a feat picked say, by feature and choice, on top of what the character had. */
function withRecordedChoices(
  character: Character,
  requests: readonly FeatureChoiceRequest[],
  choice: LevelUpChoice,
): Character['classFeatureChoices'] {
  const recorded = requests.flatMap((request) => {
    const { choice: asked } = request;
    const ids = picksFor(choice.picks, request).filter(
      (id) => asked.kind === 'options' || (asked.kind === 'feat' && isAlternative(asked, id)),
    );
    return ids.length === 0 ? [] : [{ featureId: request.featureId, choiceId: asked.id, ids }];
  });
  const featureIds = new Set([
    ...Object.keys(character.classFeatureChoices),
    ...recorded.map(({ featureId }) => featureId),
  ]);
  return Object.fromEntries(
    [...featureIds].map((featureId) => [
      featureId,
      {
        ...character.classFeatureChoices[featureId],
        ...Object.fromEntries(
          recorded
            .filter((entry) => entry.featureId === featureId)
            .map(({ choiceId, ids }) => [choiceId, ids]),
        ),
      },
    ]),
  );
}

function pickedFeats(
  requests: readonly FeatureChoiceRequest[],
  choice: LevelUpChoice,
  option: ClassAdvancementOption,
): FeatSelection[] {
  return requests
    .filter(({ choice: asked }) => asked.kind === 'feat')
    .flatMap((request) =>
      picksFor(choice.picks, request)
        .filter((id) => !isAlternative(request.choice as ChoiceOf<'feat'>, id))
        .map((featId) => ({
          featId,
          source: { kind: 'class', classId: option.classId, level: option.newLevel } as const,
          ...detailsOf(choice.featDetails, featId),
        })),
    );
}

function withPicks(
  character: Character,
  { option, choice }: Context,
  requests: readonly FeatureChoiceRequest[],
  hitPoints: number,
): Character {
  const skills = (expertise: boolean) =>
    pickedBy(
      requests,
      choice,
      (request) => request.choice.kind === 'skill' && isExpertise(request.choice) === expertise,
    );
  const { proficiencies } = character;
  return {
    ...character,
    classes: advanceClass(
      character.classes,
      option.classId,
      choice.subclassId,
      hitPoints,
      option.fixedHitPoints,
    ),
    classFeatureChoices: withRecordedChoices(character, requests, choice),
    weaponMasteryIds:
      choice.weaponMasteries === null
        ? character.weaponMasteryIds
        : { ...character.weaponMasteryIds, [option.classId]: choice.weaponMasteries },
    originFeats: choice.originFeats === null ? character.originFeats : choice.originFeats,
    feats: [
      ...character.feats.map((selection, index) => ({
        ...selection,
        featId:
          choice.fightingStyleSwaps.find(({ from }) => from === selection.featId)?.to ??
          selection.featId,
        choices:
          choice.featChoices === null
            ? selection.choices
            : (choice.featChoices[index] as FeatChoices | null),
      })),
      ...pickedFeats(requests, choice, option),
    ],
    proficiencies: {
      ...proficiencies,
      skillIds: [...proficiencies.skillIds, ...skills(false), ...choice.multiclass.skillIds],
      expertiseSkillIds: [...proficiencies.expertiseSkillIds, ...skills(true)],
      languageIds: [
        ...proficiencies.languageIds,
        ...pickedBy(requests, choice, (request) => request.choice.kind === 'language'),
      ],
      toolIds: [...proficiencies.toolIds, ...choice.multiclass.toolIds],
    },
    spells: choice.spells,
  };
}

const refusal = (code: ValidationIssueCode, subject: string): LevelUpResult => ({
  ok: false,
  issues: [issue(code, subject)],
});

/**
 * Takes the level, if the XP, the class and every pick allow it: the hit points rolled or fixed,
 * the subclass, what the new features ask for, the feats and their increases, the skills and tools
 * of a class joined, and the spells after the level. The character it gives has the hit points
 * the level adds on top of its current ones.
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
  const extra =
    srdDerivation.derive(next, profile).maxHitPoints -
    srdDerivation.derive(character, profile).maxHitPoints;
  return {
    ok: true,
    warnings: [...issues, ...afterIssues],
    character: {
      ...next,
      hitPoints: { ...next.hitPoints, current: next.hitPoints.current + extra },
    },
  };
}
