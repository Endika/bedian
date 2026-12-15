// Generated from src/application/character/levelUp/state.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  ClassAdvancementOption,
  FeatDetails,
  HitPointChoice,
  LevelUpChoice,
} from '../../../domain/character/Advancement.ts';
import type { Character } from '../../../domain/character/Character.ts';
import type { AbilityId, Feat } from '../../../domain/rules/RuleProfile.ts';
import { bumped, type IncreaseRule } from './increases.ts';
import { heldPicks, type Picks } from './requests.ts';

export type LevelUpStep =
  | 'class'
  | 'hit-points'
  | 'subclass'
  | 'features'
  | 'masteries'
  | 'spells'
  | 'review';

export type SpellList = 'cantripIds' | 'preparedIds' | 'spellbookIds';

export interface LevelUpState {
  readonly step: LevelUpStep;
  readonly classId: string | null;
  readonly hitPoints: HitPointChoice | null;
  readonly subclassId: string | null;
  readonly picks: Picks;
  readonly featDetails: Readonly<Record<string, FeatDetails>>;
  readonly multiclass: LevelUpChoice['multiclass'];
  readonly weaponMasteries: readonly string[];
  readonly spells: Character['spells'];
}

export type LevelUpAction =
  | { readonly type: 'go'; readonly step: LevelUpStep }
  | { readonly type: 'select-class'; readonly classId: string }
  | { readonly type: 'set-hit-points'; readonly choice: HitPointChoice }
  | {
      readonly type: 'select-subclass';
      readonly subclassId: string;
      /** The spells the subclass always has prepared, which the prepared ones the character picked before no longer need. */
      readonly granted: readonly string[];
    }
  | {
      readonly type: 'set-pick';
      readonly featureId: string;
      readonly choiceId: string;
      readonly ids: readonly string[];
    }
  | {
      readonly type: 'toggle-pick';
      readonly featureId: string;
      readonly choiceId: string;
      readonly id: string;
    }
  | {
      readonly type: 'bump-increase';
      readonly feat: Feat;
      readonly rule: IncreaseRule;
      readonly abilityId: AbilityId;
      readonly delta: 1 | -1;
      /** The scores of the character before the level, which the increase may not take past the maximum. */
      readonly scores: Readonly<Record<AbilityId, number>>;
    }
  | {
      readonly type: 'toggle-multiclass';
      readonly field: 'skillIds' | 'toolIds';
      readonly id: string;
    }
  | { readonly type: 'toggle-mastery'; readonly id: string }
  | {
      readonly type: 'toggle-spell';
      readonly classId: string;
      readonly list: SpellList;
      readonly id: string;
    };

export const initialLevelUpState = (character: Character): LevelUpState => ({
  step: 'class',
  classId: null,
  hitPoints: null,
  subclassId: null,
  picks: {},
  featDetails: {},
  multiclass: { skillIds: [], toolIds: [] },
  weaponMasteries: [],
  spells: character.spells,
});

const toggled = (ids: readonly string[], id: string): string[] =>
  ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id];

const NO_CLASS_SPELLS = { cantripIds: [], preparedIds: [], spellbookIds: [] } as const;

function withSpell(
  spells: Character['spells'],
  classId: string,
  list: SpellList,
  id: string,
): Character['spells'] {
  const own = Object.hasOwn(spells.byClass, classId)
    ? (spells.byClass[classId] as Character['spells']['byClass'][string])
    : NO_CLASS_SPELLS;
  const next = toggled(own[list], id);
  const prepared =
    list === 'spellbookIds'
      ? own.preparedIds.filter((held) => next.includes(held))
      : own.preparedIds;
  return {
    ...spells,
    byClass: { ...spells.byClass, [classId]: { ...own, preparedIds: prepared, [list]: next } },
  };
}

function withoutPrepared(
  spells: Character['spells'],
  classId: string,
  ids: readonly string[],
): Character['spells'] {
  if (!Object.hasOwn(spells.byClass, classId)) return spells;
  const own = spells.byClass[classId] as Character['spells']['byClass'][string];
  return {
    ...spells,
    byClass: {
      ...spells.byClass,
      [classId]: { ...own, preparedIds: own.preparedIds.filter((id) => !ids.includes(id)) },
    },
  };
}

/**
 * The reducer of a level up for a character: choosing a class starts the picks over, with what the
 * character holds already as the starting point; the picks of every other action are kept in step.
 */
export function createLevelUpReducer(
  character: Character,
  optionOf: (classId: string) => ClassAdvancementOption,
) {
  return (state: LevelUpState, action: LevelUpAction): LevelUpState => {
    switch (action.type) {
      case 'go':
        return { ...state, step: action.step };
      case 'select-class': {
        if (action.classId === state.classId) return state;
        const option = optionOf(action.classId);
        return {
          ...initialLevelUpState(character),
          step: state.step,
          classId: action.classId,
          picks: heldPicks(character, option),
          weaponMasteries: Object.hasOwn(character.weaponMasteryIds, action.classId)
            ? (character.weaponMasteryIds[action.classId] as readonly string[])
            : [],
        };
      }
      case 'set-hit-points':
        return { ...state, hitPoints: action.choice };
      case 'select-subclass':
        return {
          ...state,
          subclassId: action.subclassId,
          spells: withoutPrepared(state.spells, state.classId as string, action.granted),
        };
      case 'set-pick':
        return {
          ...state,
          picks: {
            ...state.picks,
            [action.featureId]: { ...state.picks[action.featureId], [action.choiceId]: action.ids },
          },
        };
      case 'toggle-pick': {
        const held = Object.hasOwn(state.picks, action.featureId)
          ? (state.picks[action.featureId] as Picks[string])
          : {};
        const ids = Object.hasOwn(held, action.choiceId)
          ? (held[action.choiceId] as readonly string[])
          : [];
        return {
          ...state,
          picks: {
            ...state.picks,
            [action.featureId]: { ...held, [action.choiceId]: toggled(ids, action.id) },
          },
        };
      }
      case 'bump-increase': {
        const current = Object.hasOwn(state.featDetails, action.feat.id)
          ? (state.featDetails[action.feat.id] as FeatDetails)
          : { choices: null, abilityIncreases: {} };
        return {
          ...state,
          featDetails: {
            ...state.featDetails,
            [action.feat.id]: {
              ...current,
              abilityIncreases: bumped(
                current.abilityIncreases,
                action.rule,
                action.abilityId,
                action.delta,
                action.scores,
              ),
            },
          },
        };
      }
      case 'toggle-multiclass':
        return {
          ...state,
          multiclass: {
            ...state.multiclass,
            [action.field]: toggled(state.multiclass[action.field], action.id),
          },
        };
      case 'toggle-mastery':
        return { ...state, weaponMasteries: toggled(state.weaponMasteries, action.id) };
      case 'toggle-spell':
        return {
          ...state,
          spells: withSpell(state.spells, action.classId, action.list, action.id),
        };
    }
  };
}
