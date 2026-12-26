// Generated from src/domain/mechanics/srd/replacements.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character, FeatChoices, FeatSelection } from '../../character/Character.ts';
import { issue, type ValidationIssue } from '../../character/ValidationIssue.ts';
import type { Feat } from '../../rules/RuleProfile.ts';
import type { ResolvedCharacter } from './resolveCharacter.ts';

const recorded = <V>(record: Readonly<Record<string, V>>, key: string): V[] =>
  Object.entries(record)
    .filter(([name]) => name === key)
    .map(([, value]) => value);

const dropped = (was: readonly string[], now: readonly string[]): string[] =>
  was.filter((id) => !now.includes(id));

const beyond = (ids: readonly string[], limit: number | null): ValidationIssue[] =>
  limit === null
    ? []
    : ids.slice(limit).map((id) => issue('replacement-limit-exceeded', id, limit));

const pickedIds = (choices: FeatChoices | null): string[] =>
  choices === null
    ? []
    : choices.kind === 'spells'
      ? [...choices.cantripIds, ...choices.spellIds]
      : [...choices.skillIds, ...choices.toolIds];

/** Some spells and no proficiencies. */
const featLimit = ({ choices }: Feat): number =>
  choices !== null && choices.kind === 'spells' ? choices.replacements : 0;

/**
 * Counts what was had and is gone. A class other than the one levelled replaces nothing when
 * limited; null limits are not checked. The spellbook only grows; feat picks change as the feat
 * says.
 */
export function replacementIssues(
  before: ResolvedCharacter,
  after: Character,
  classId: string,
): ValidationIssue[] {
  const { replacements } = before.profile.levelAdvancement;
  const { character: was } = before;
  const limitOf = (id: string, pick: (rule: (typeof replacements)[string]) => number | null) => {
    const limit = pick(replacements[id] as (typeof replacements)[string]);
    return id === classId || limit === null ? limit : 0;
  };
  const spellsOf = (character: Character, id: string) => recorded(character.spells.byClass, id);
  return [
    ...Object.keys(was.spells.byClass).flatMap((id) => {
      const now = spellsOf(after, id);
      return spellsOf(was, id).flatMap((spells) => [
        ...beyond(
          dropped(
            spells.cantripIds,
            now.flatMap(({ cantripIds }) => cantripIds),
          ),
          limitOf(id, ({ cantrips }) => cantrips),
        ),
        ...beyond(
          dropped(
            spells.preparedIds,
            now.flatMap(({ preparedIds }) => preparedIds),
          ),
          limitOf(id, ({ prepared }) => prepared),
        ),
        ...dropped(
          spells.spellbookIds,
          now.flatMap(({ spellbookIds }) => spellbookIds),
        ).map((spellId) => issue('spellbook-not-kept', spellId)),
      ]);
    }),
    ...Object.entries(was.spells.bonusCantripIds).flatMap(([sourceId, ids]) => {
      const owner = before.featureOptions.find(({ option }) => option.id === sourceId);
      return beyond(
        dropped(ids, recorded(after.spells.bonusCantripIds, sourceId).flat()),
        owner === undefined ? 0 : limitOf(owner.classId, ({ bonusCantrips }) => bonusCantrips),
      );
    }),
    ...Object.entries((replacements[classId] as (typeof replacements)[string]).choices).flatMap(
      ([featureId, limit]) =>
        recorded(was.classFeatureChoices, featureId).flatMap((byChoice) =>
          Object.entries(byChoice).flatMap(([choiceId, ids]) =>
            beyond(
              dropped(
                ids,
                recorded(after.classFeatureChoices, featureId).flatMap((now) =>
                  recorded(now, choiceId).flat(),
                ),
              ),
              limit,
            ),
          ),
        ),
    ),
    ...beyond(
      dropped(
        before.featSelections
          .filter(({ feat }) => feat.category === 'fighting-style')
          .map(({ feat }) => feat.id),
        after.feats.map(({ featId }) => featId),
      ),
      (replacements[classId] as (typeof replacements)[string]).fightingStyles,
    ),
    ...before.originFeats.flatMap(({ source, feat, choices }) =>
      beyond(dropped(pickedIds(choices), pickedIds(after.originFeats[source])), featLimit(feat)),
    ),
    ...before.featSelections.flatMap(({ feat, selection }, index) =>
      beyond(
        dropped(
          pickedIds(selection.choices),
          pickedIds((after.feats[index] as FeatSelection).choices),
        ),
        featLimit(feat),
      ),
    ),
  ];
}
