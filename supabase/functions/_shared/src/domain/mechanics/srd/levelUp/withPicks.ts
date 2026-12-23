// Generated from src/domain/mechanics/srd/levelUp/withPicks.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  ClassAdvancementOption,
  FeatureChoiceRequest,
  LevelUpChoice,
} from '../../../character/Advancement.ts';
import type { Character, FeatChoices, FeatSelection } from '../../../character/Character.ts';
import { advanceClass } from '../classAdvancement.ts';
import { type ChoiceOf, picksFor } from '../featureRequests.ts';
import { type Context, detailsOf, isAlternative, isExpertise } from './LevelUpContext.ts';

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

export function withPicks(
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
