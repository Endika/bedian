// Generated from src/domain/mechanics/srd/replacements.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character, FeatChoices, FeatSelection } from '../../character/Character.ts';
import { issue, type ValidationIssue } from '../../character/ValidationIssue.ts';
import type { Feat } from '../../rules/RuleProfile.ts';
import type { ResolvedCharacter } from './resolveCharacter.ts';

/** The value held under the key, as a list of none or one. */
const recorded = <V>(record: Readonly<Record<string, V>>, key: string): V[] =>
  Object.entries(record)
    .filter(([name]) => name === key)
    .map(([, value]) => value);

const dropped = (was: readonly string[], now: readonly string[]): string[] =>
  was.filter((id) => !now.includes(id));

/** What goes past the limit; null leaves it free. */
const beyond = (ids: readonly string[], limit: number | null): ValidationIssue[] =>
  limit === null
    ? []
    : ids.slice(limit).map((id) => issue('replacement-limit-exceeded', id, limit));

/** What a feat had its taker pick, as the ids of the spells and of the proficiencies. */
const pickedIds = (choices: FeatChoices | null): string[] =>
  choices === null
    ? []
    : choices.kind === 'spells'
      ? [...choices.cantripIds, ...choices.spellIds]
      : [...choices.skillIds, ...choices.toolIds];

/** What the feat lets be replaced at each level: some of its spells, and none of its proficiencies. */
const featLimit = ({ choices }: Feat): number =>
  choices !== null && choices.kind === 'spells' ? choices.replacements : 0;

/**
 * Whether the character replaced no more than the rules let it when it gained a level in the
 * class: what it had and no longer has, apart from what is new. A class that is not the one that
 * gained the level replaces nothing when its rules limit it, and what the rules leave free is
 * not looked at. The spellbook only grows, and what the feats had it pick changes as they say.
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
