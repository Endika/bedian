// Generated from src/application/character/levelUp/autoLevel.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { ClassAdvancementOption, LevelUpResult } from '../../../domain/character/Advancement.ts';
import type { Character } from '../../../domain/character/Character.ts';
import { levelUpOptions } from '../../../domain/character/levelUp.ts';
import type { AbilityId, RuleProfile } from '../../../domain/rules/RuleProfile.ts';
import { spellOrder } from '../spellOrder.ts';
import { bumped, currentScores, increaseRule } from './increases.ts';
import { grantedSpellIds, planOf, previewLevelUp, spellChoicesOf } from './plan.ts';
import { picksOf, requestView } from './requests.ts';
import {
  createLevelUpReducer,
  initialLevelUpState,
  type LevelUpAction,
  type LevelUpState,
  type SpellList,
} from './state.ts';

export const totalLevelOf = (character: Character): number =>
  character.classes.reduce((sum, { level }) => sum + level, 0);

type Reduce = (state: LevelUpState, action: LevelUpAction) => LevelUpState;

const apply = (reduce: Reduce, state: LevelUpState, actions: readonly LevelUpAction[]) =>
  actions.reduce(reduce, state);

/** The first ids of the offer that are not picked yet, as many as the request still lacks. */
const firstMissing = (offered: readonly string[], held: readonly string[], count: number) =>
  offered.filter((id) => !held.includes(id)).slice(0, Math.max(0, count - held.length));

function pickRequests(
  reduce: Reduce,
  start: LevelUpState,
  character: Character,
  option: ClassAdvancementOption,
  profile: RuleProfile,
): LevelUpState {
  const plan = planOf(
    { totalLevel: 0, xpRequired: null, blocked: null, classes: [option] },
    start,
    character,
  );
  return plan.requests.reduce((state, request) => {
    const view = requestView(request, option, character, profile, state.picks);
    const held = picksOf(state.picks, request);
    const offered =
      view.kind === 'options'
        ? view.options.map(({ id }) => id)
        : view.kind === 'feat'
          ? [
              ...view.feats.filter((feat) => feat.abilityIncrease !== null),
              // Stryker disable next-line MethodExpression,ConditionalExpression: equivalent, a feat listed twice is picked once, as only the first missing one is taken
              ...view.feats.filter((feat) => feat.abilityIncrease === null),
              ...view.alternatives,
            ].map(({ id }) => id)
          : view.offered;
    const ids = [...held, ...firstMissing(offered, held, request.count)];
    const picked = reduce(state, {
      type: 'set-pick',
      featureId: request.featureId,
      choiceId: request.choice.id,
      ids,
    });
    // Stryker disable next-line ConditionalExpression: equivalent, only the ids of feats raise anything and the picks of the other kinds are not
    return view.kind === 'feat' ? raiseScores(reduce, picked, character, profile, ids) : picked;
  }, start);
}

/** Spends the points of a feat that raises scores on the abilities it allows in which the character scores best. */
function raiseScores(
  reduce: Reduce,
  start: LevelUpState,
  character: Character,
  profile: RuleProfile,
  featIds: readonly string[],
): LevelUpState {
  const scores = currentScores(character, profile);
  return profile.feats
    .filter(({ id }) => featIds.includes(id))
    .reduce((state, feat) => {
      const rule = increaseRule(feat, profile);
      if (rule === null) return state;
      return Array.from({ length: rule.total }).reduce<LevelUpState>((next) => {
        const held = next.featDetails[feat.id]?.abilityIncreases ?? {};
        const abilityId = rule.abilityIds
          .filter((id) => bumped(held, rule, id, 1, scores) !== held)
          .reduce((best, id) =>
            (character.baseAbilityScores[id] as number) >
            (character.baseAbilityScores[best] as number)
              ? id
              : best,
          ) as AbilityId;
        return reduce(next, { type: 'bump-increase', feat, rule, abilityId, delta: 1, scores });
      }, state);
    }, start);
}

function pickSpells(
  reduce: Reduce,
  start: LevelUpState,
  character: Character,
  option: ClassAdvancementOption,
  profile: RuleProfile,
): LevelUpState {
  const plan = planOf(
    { totalLevel: 0, xpRequired: null, blocked: null, classes: [option] },
    start,
    character,
  );
  const limits = plan.spells;
  if (limits === null) return start;
  const granted = grantedSpellIds(character, option, start.subclassId, start.picks, profile);
  const choices = spellChoicesOf(profile, limits, granted);
  const spells = spellOrder(choices.spells);
  const lists: readonly (readonly [SpellList, number, readonly string[]])[] = [
    ['cantripIds', limits.cantrips, spellOrder(choices.cantrips)],
    ['spellbookIds', limits.spellbook ?? 0, spells],
    ['preparedIds', limits.prepared, spells],
  ];
  return lists.reduce((state, [list, max, offered]) => {
    // A class that casts has its entry in the spells from level 1.
    const own = state.spells.byClass[option.classId] as Character['spells']['byClass'][string];
    const pool =
      list === 'preparedIds' && limits.spellbook !== null
        ? offered.filter((id) => own.spellbookIds.includes(id))
        : offered;
    return firstMissing(pool, own[list], max).reduce(
      (next, id) => reduce(next, { type: 'toggle-spell', classId: option.classId, list, id }),
      state,
    );
  }, start);
}

/**
 * The character with its next level, taking at every pick the first thing the rules offer, except the
 * spells, which go in their own order, and the subclass, which is `subclassId` when the level offers it. The level-up engine of the sheet decides
 * whether the result is valid; its issues come back as they are.
 */
function levelOnce(
  character: Character,
  profile: RuleProfile,
  subclassId: string | null,
): LevelUpResult {
  const level = totalLevelOf(character);
  const ready = { ...character, xp: profile.xpByLevel[level] as number };
  const options = levelUpOptions(ready, profile);
  const option = options.classes.find(
    ({ classId }) => classId === character.classes[0]?.classId,
  ) as ClassAdvancementOption;
  const reduce = createLevelUpReducer(ready, () => option);
  let state = apply(reduce, initialLevelUpState(ready), [
    { type: 'select-class', classId: option.classId },
  ]);
  if (option.subclasses.length > 0) {
    const chosen =
      option.subclasses.find((subclass) => subclass.subclassId === subclassId) ??
      (option.subclasses[0] as ClassAdvancementOption['subclasses'][number]);
    state = reduce(state, {
      type: 'select-subclass',
      subclassId: chosen.subclassId,
      granted: grantedSpellIds(ready, option, chosen.subclassId, state.picks, profile),
    });
  }
  state = pickRequests(reduce, state, ready, option, profile);
  const masteries = firstMissing(
    option.weaponMasteries.weaponIds,
    state.weaponMasteries,
    option.weaponMasteries.count,
  );
  state = apply(
    reduce,
    state,
    masteries.map((id) => ({ type: 'toggle-mastery', id })),
  );
  state = pickSpells(reduce, state, ready, option, profile);
  return previewLevelUp(ready, state, planOf(options, state, ready), profile);
}

/** Raises a character of the profile, level by level, to the level asked. */
export function levelUpTo(
  character: Character,
  profile: RuleProfile,
  level: number,
  subclassId: string | null,
): LevelUpResult {
  let current: LevelUpResult = { ok: true, character, warnings: [] };
  while (current.ok && totalLevelOf(current.character) < level) {
    current = levelOnce(current.character, profile, subclassId);
  }
  return current;
}
